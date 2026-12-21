import * as THREE from 'three';
import { boxGeo, mat, basic } from './materials.js';
import { tex } from './textures.js';
import { clamp, mulberry32 } from './util.js';

/** Collision world: AABB solids + an analytic ground height function. Everything is climbable/pushable. */
export class World {
  constructor() {
    this.solids = [];            // {min:Vector3, max:Vector3}
    this.ground = () => 0;       // (x,z) => y   (-Infinity = no ground: void)
    this._push = new THREE.Vector3();
  }
  /** Sphere vs world. Writes the push-out vector into `out`, returns true when touching. */
  collideSphere(c, r, out) {
    out.set(0, 0, 0);
    let hit = false;
    const gh = this.ground(c.x, c.z);
    if (c.y - r < gh) { out.y += gh + r - c.y; hit = true; }
    for (let i = 0; i < this.solids.length; i++) {
      const s = this.solids[i], mn = s.min, mx = s.max;
      if (c.x + r < mn.x || c.x - r > mx.x || c.y + r < mn.y || c.y - r > mx.y || c.z + r < mn.z || c.z - r > mx.z) continue;
      const cx = clamp(c.x, mn.x, mx.x), cy = clamp(c.y, mn.y, mx.y), cz = clamp(c.z, mn.z, mx.z);
      const dx = c.x - cx, dy = c.y - cy, dz = c.z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), pen = r - d;
        out.x += (dx / d) * pen; out.y += (dy / d) * pen; out.z += (dz / d) * pen;
      } else {
        // centre inside the box: leave through the nearest face
        const dl = [c.x - mn.x, mx.x - c.x, c.y - mn.y, mx.y - c.y, c.z - mn.z, mx.z - c.z];
        let k = 0; for (let j = 1; j < 6; j++) if (dl[j] < dl[k]) k = j;
        const p = dl[k] + r;
        if (k === 0) out.x -= p; else if (k === 1) out.x += p; else if (k === 2) out.y -= p; else if (k === 3) out.y += p; else if (k === 4) out.z -= p; else out.z += p;
      }
    }
    const L = out.length(); if (L > r * 2) out.multiplyScalar((r * 2) / L);
    return hit;
  }
}

/** Map builder helpers: every box added with solid=true is both visible and collidable. */
export class MapBuilder {
  constructor() {
    this.group = new THREE.Group();
    this.world = new World();
    this.entities = [];     // specs: {kind, x, z, y?, mode, speed, scale}
    this.lights = [];
    this.updaters = [];     // (dt, t, game) => void
    this.portal = new THREE.Vector3(0, 1.5, -20);
    this.meta = {};
  }
  get solids() { return this.world.solids; }
  setGround(fn) { this.world.ground = fn; }

  boxMM(x0, y0, z0, x1, y1, z1, texName, o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const m = new THREE.Mesh(boxGeo(w, h, d, o.tile ?? 2), o.material ?? mat(texName, { color: o.color }));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.group.add(m);
    if (o.solid !== false) this.solids.push({ min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) });
    return m;
  }
  box(cx, cy, cz, w, h, d, texName, o = {}) {
    return this.boxMM(cx - w / 2, cy - h / 2, cz - d / 2, cx + w / 2, cy + h / 2, cz + d / 2, texName, o);
  }
  /** Straight wall with door gaps. axis 'x' => runs along x at z=fixed; 'z' => along z at x=fixed. gaps: [[from,to,topY?]] */
  wall(axis, fixed, a0, a1, h, gaps, texName, t = 0.3) {
    const gs = [...gaps].sort((p, q) => p[0] - q[0]); let cur = a0;
    const seg = (s, e, y0, y1) => {
      if (e - s < 0.01) return;
      axis === 'x' ? this.boxMM(s, y0, fixed - t / 2, e, y1, fixed + t / 2, texName) : this.boxMM(fixed - t / 2, y0, s, fixed + t / 2, y1, e, texName);
    };
    for (const [g0, g1, top = 2.4] of gs) { seg(cur, g0, 0, h); seg(g0, g1, top, h); cur = g1; }
    seg(cur, a1, 0, h);
  }
  floorDeco(x0, z0, x1, z1, texName, y = 0.02, tile = 2) {
    const m = new THREE.Mesh(boxGeo(x1 - x0, 0.04, z1 - z0, tile), mat(texName));
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); this.group.add(m); return m;
  }
  /** Flat-shaded terrain mesh whose heights match world.ground. colorFn(x,z)->[r,g,b] multiplies the texture. */
  terrain(size, seg, hFn, texName, colorFn, tile = 6, cx = 0, cz = 0) {
    const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, colors = new Float32Array(p.count * 3), uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cx, z = p.getZ(i) + cz;
      p.setXYZ(i, p.getX(i) + cx, hFn(x, z), p.getZ(i) + cz);
      const c = colorFn ? colorFn(x, z) : [1, 1, 1];
      colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
      uv.setXY(i, x / tile, z / tile);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(texName, { vc: true }));
    this.group.add(m); return m;
  }
  /** Simple low-poly tree (trunk + leaf blob). Both are solid, so trees are climbable. */
  tree(x, z, h, { trunkTex = 'trunk', leafTex = 'leaf', y0 } = {}) {
    const y = y0 ?? this.world.ground(x, z);
    this.boxMM(x - 0.3, y - 0.3, z - 0.3, x + 0.3, y + h, z + 0.3, trunkTex, { tile: 1.5 });
    const r = h * 0.38;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(leafTex));
    m.position.set(x, y + h + r * 0.4, z); m.scale.y = 0.85; this.group.add(m);
    const q = r * 0.62;
    this.solids.push({ min: new THREE.Vector3(x - q, y + h - q * 0.4, z - q), max: new THREE.Vector3(x + q, y + h + q * 1.4, z + q) });
  }
  light(color, intensity, x, y, z, dist = 18) {
    const l = new THREE.PointLight(color, intensity, dist, 1.6); l.position.set(x, y, z); this.group.add(l); this.lights.push(l); return l;
  }
  /** A deliberately-unfinished placeholder prop (missing-texture cube + TODO tag). */
  placeholder(x, y, z, s = 0.8) {
    const m = new THREE.Mesh(boxGeo(s, s, s, s), basic('missing')); m.position.set(x, y, z); this.group.add(m);
    this.updaters.push((dt, t) => { m.rotation.y = t * 0.4; });
    return m;
  }
  entity(kind, x, z, o = {}) { this.entities.push({ kind, x, z, ...o }); }
}

export function makeSky(texName) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 12, 8), basic(texName, { side: THREE.BackSide, fog: false }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}

export { mulberry32, tex };
