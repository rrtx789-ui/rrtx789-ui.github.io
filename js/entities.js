import * as THREE from 'three';
import { boxGeo, mat, basic } from './materials.js';
import { clamp } from './util.js';

// Each kind: textures per body part, proportions, pose, default behaviour.
const KINDS = {
  redgreen: { torso: 'glyphRed', arms: 'glyphRed', legs: 'figGreen', head: 'hatchW', face: 'clownFace', scale: 1.0, pose: 'stand', mode: 'stalk', speed: 1.3, extra: 1 },
  clown:    { torso: 'hatchW', arms: 'glyphRed', legs: 'glyphRed', head: 'hatchW', face: 'clownFace', scale: 1.1, armLen: 1.35, pose: 'stand', mode: 'stalk', speed: 1.3, extra: 1 },
  gorilla:  { torso: 'hatchY', arms: 'hatchY', legs: 'hatchY', head: 'hatchY', face: 'gorillaFace', scale: 1.5, wide: 1.6, armLen: 1.5, pose: 'gorilla', mode: 'chase', speed: 2.1 },
  tiny:     { torso: 'hatchY', arms: 'hatchY', legs: 'hatchY', head: 'hatchY', face: 'gorillaFace', scale: 0.5, wide: 1.4, armLen: 1.4, pose: 'gorilla', mode: 'wander', speed: 0.9 },
  maw:      { torso: 'flesh', arms: 'flesh', legs: 'flesh', head: 'flesh', face: 'maw', scale: 1.3, wide: 1.3, armLen: 1.7, pose: 'gorilla', mode: 'stalk', speed: 1.6, extra: 2, bighead: 1.7 },
  shadow:   { torso: 'shadowBlack', arms: 'shadowBlack', legs: 'shadowBlack', head: 'shadowBlack', scale: 1.05, pose: 'stand', mode: 'stalk', speed: 1.0, tendril: true },
  whitered: { torso: 'whiteRed', arms: 'glyphRed', legs: 'whiteRed', head: 'hatchW', face: 'skullFace', scale: 1.1, armLen: 1.3, pose: 'stand', mode: 'stalk', speed: 1.5, extra: 1 },
  sketch:   { torso: 'scribbleW', arms: 'scribbleW', legs: 'scribbleW', head: 'shadowBlack', scale: 1.0, pose: 'crawl', mode: 'stalk', speed: 3.0, extra: 1, bighead: 1.25 },
  sketchRed:{ torso: 'scribbleR', arms: 'glyphRed', legs: 'scribbleR', head: 'shadowBlack', scale: 1.05, pose: 'crawl', mode: 'stalk', speed: 1.4, extra: 1, bighead: 1.25 },
  blue:     { torso: 'hatchBlue', arms: 'hatchBlue', legs: 'hatchBlue', head: 'hatchBlue', face: 'skullFace', scale: 1.25, armLen: 1.5, pose: 'gorilla', mode: 'chase', speed: 1.3 },
  face:     { billboard: 'face', scale: 1.2, mode: 'stalk', speed: 1.6, float: 1.6 },
};

function limb(texName, w, h, d, tile = 1) { const m = new THREE.Mesh(boxGeo(w, h, d, tile), mat(texName)); return m; }

export class Entity {
  constructor(kind, o = {}) {
    const k = KINDS[kind]; if (!k) throw new Error('unknown entity ' + kind);
    this.kind = kind; this.k = k;
    this.scale = (o.scale ?? 1) * k.scale;
    this.mode = o.mode ?? k.mode; this.speed = o.speed ?? k.speed;
    this.floatY = o.y ?? k.float ?? null;
    this.pos = new THREE.Vector3(o.x ?? 0, 0, o.z ?? 0);
    this.root = new THREE.Group(); this.phase = Math.random() * 10; this.moving = false;
    this.threat = 0; this.wanderTarget = null; this.frozenFor = 0; this.pose = k.pose;
    const s = this.scale;
    if (k.billboard) {
      this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1.5 * s, 1.5 * s), basic(k.billboard, { side: THREE.DoubleSide }));
      this.plane.material = this.plane.material; this.root.add(this.plane);
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * s, 2.6 * s), new THREE.MeshBasicMaterial({ color: 0x1a30ff, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
      this.halo.position.z = -0.05; this.root.add(this.halo);
      return;
    }
    const wide = k.wide ?? 1, al = k.armLen ?? 1;
    this.body = new THREE.Group(); this.body.position.y = 0.9 * s; this.root.add(this.body);
    this.torso = limb(k.torso, 0.46 * s * wide, 0.7 * s, 0.26 * s * (wide > 1 ? 1.3 : 1)); this.torso.position.y = 0.35 * s; this.body.add(this.torso);
    this.head = new THREE.Group(); this.head.position.y = 0.82 * s; this.body.add(this.head);
    const bh = k.bighead ?? 1;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17 * s * bh, 6, 5), mat(k.head)); skull.scale.set(0.9, 1.25, 1); this.head.add(skull);
    if (k.face) { const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.3 * s * bh, 0.36 * s * bh), basic(k.face)); fp.position.set(0, 0.01 * s, 0.155 * s * bh); this.head.add(fp); this.facePlane = fp; }
    // extra limbs: the wrong number of arms (disgusting on purpose)
    this.extra = [];
    for (let i = 0; i < (k.extra ?? 0); i++) for (const sd of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(sd * 0.22 * s * wide, (0.4 - i * 0.18) * s, 0.02 * s); this.body.add(piv);
      const a = limb(k.arms, 0.08 * s, 0.75 * s * al, 0.08 * s); a.position.y = -0.37 * s * al; piv.add(a); piv.userData.seed = Math.random() * 9; this.extra.push(piv);
    }
    this.arms = [-1, 1].map((sd) => {
      const piv = new THREE.Group(); piv.position.set(sd * 0.3 * s * wide, 0.66 * s, 0); this.body.add(piv);
      const a = limb(k.arms, 0.1 * s * wide, 0.7 * s * al, 0.1 * s * wide); a.position.y = -0.35 * s * al; piv.add(a); return piv;
    });
    this.legs = [-1, 1].map((sd) => {
      const piv = new THREE.Group(); piv.position.set(sd * 0.13 * s * wide, 0, 0); this.body.add(piv);
      const l = limb(k.legs, 0.13 * s * wide, 0.9 * s, 0.13 * s * wide); l.position.y = -0.45 * s; piv.add(l); return piv;
    });
    if (k.tendril) {
      this.tendril = [];
      for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(boxGeo(0.07 * s, 0.07 * s, 0.22 * s, 1), basic(null, { color: 0xd01010 })); this.root.add(m); this.tendril.push(m); }
    }
    this.applyPose();
  }

  applyPose() {
    if (!this.body) return;
    const p = this.pose;
    this.body.rotation.x = p === 'crawl' ? 1.3 : p === 'gorilla' ? 0.55 : 0;
    this.head.rotation.x = p === 'crawl' ? -1.0 : p === 'gorilla' ? -0.35 : 0;
    if (p === 'crawl') this.body.position.y = 0.55 * this.scale;
    this.armBase = p === 'crawl' ? -1.3 : p === 'gorilla' ? -0.55 : 0;
  }

  /** ctx: {head:Vector3, camDir:Vector3, glitch:0..1, ground:fn, onCaught:fn} */
  update(dt, t, ctx) {
    const head = ctx.head;
    const dx = head.x - this.pos.x, dz = head.z - this.pos.z, dist = Math.hypot(dx, dz) || 0.001;
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.0 * this.scale, this.pos.z);
    const toE = eye.sub(head).normalize();
    const seen = ctx.camDir.dot(toE) > 0.45 && dist < 80;
    this.threat = clamp(1 - dist / 20, 0, 1);

    let move = false;
    if (this.mode === 'chase') move = dist < 90;
    else if (this.mode === 'stalk') move = !seen || ctx.glitch > 0.85;
    else if (this.mode === 'wander') {
      if (!this.wanderTarget || Math.hypot(this.wanderTarget.x - this.pos.x, this.wanderTarget.z - this.pos.z) < 1) this.wanderTarget = { x: this.pos.x + (Math.random() - 0.5) * 20, z: this.pos.z + (Math.random() - 0.5) * 20 };
      const wx = this.wanderTarget.x - this.pos.x, wz = this.wanderTarget.z - this.pos.z, wd = Math.hypot(wx, wz) || 1;
      this.pos.x += (wx / wd) * this.speed * dt; this.pos.z += (wz / wd) * this.speed * dt;
      this.moving = true; this.faceYaw = Math.atan2(wx, wz);
    }
    if (move && dist > 0.4 && this.mode !== 'wander') {
      this.pos.x += (dx / dist) * this.speed * dt; this.pos.z += (dz / dist) * this.speed * dt; this.moving = true;
      this.faceYaw = Math.atan2(dx, dz);
    } else if (this.mode !== 'wander') {
      this.moving = false;
      if (this.mode !== 'chase') this.faceYaw = Math.atan2(dx, dz); // idle/stalk: stare at the player
    }
    this.pos.y = this.floatY != null ? this.floatY : ctx.ground(this.pos.x, this.pos.z);
    this.root.position.copy(this.pos);

    if (this.plane) {
      this.root.rotation.y = Math.atan2(dx, dz);
      this.root.position.y += Math.sin(t * 1.3 + this.phase) * 0.1;
      this.halo.material.opacity = 0.2 + 0.2 * Math.sin(t * 9) * ctx.glitch + 0.1 * this.threat;
      this.plane.scale.set(1 + (Math.random() < 0.03 ? 0.4 : 0), 1 + (Math.random() < 0.03 ? 0.6 : 0), 1);
    } else {
      // turn toward faceYaw (slerp)
      let d = (this.faceYaw ?? 0) - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.root.rotation.y += d * Math.min(1, dt * (this.mode === 'chase' ? 6 : 3));
      this.phase += dt * (this.moving ? 4 + this.speed * 2 : 0.7);
      const sw = this.moving ? 0.8 : 0.08, ph = this.phase;
      this.arms[0].rotation.x = this.armBase + Math.sin(ph) * sw; this.arms[1].rotation.x = this.armBase - Math.sin(ph) * sw;
      this.legs[0].rotation.x = Math.sin(ph + Math.PI) * sw * 0.8; this.legs[1].rotation.x = Math.sin(ph) * sw * 0.8;
      this.body.rotation.z = Math.sin(t * 0.9 + this.phase) * 0.03 + (!this.moving && seen && this.mode === 'stalk' ? (Math.random() - 0.5) * 0.12 : 0);
      this.head.rotation.y = Math.sin(t * 0.5 + this.phase) * 0.3;
      this.body.scale.setScalar(1 + Math.sin(t * 2.2 + this.phase) * 0.025); // wet breathing
      this.extra.forEach((p, i) => { const sd = p.userData.seed; p.rotation.x = this.armBase + 0.4 + Math.sin(t * 5 + sd) * 0.9 * (0.4 + this.threat); p.rotation.z = (i & 1 ? 1 : -1) * (0.5 + Math.sin(t * 3 + sd) * 0.4); });
      if (t > (this.spasmAt ?? 0)) { this.spasmAt = t + 1.5 + Math.random() * 4; this.spasmUntil = t + 0.12 + Math.random() * 0.4; this.spasmZ = (Math.random() - 0.5) * 2.6; this.spasmBack = Math.random() < 0.2; }
      if (t < (this.spasmUntil ?? 0)) { this.head.rotation.z = this.spasmZ; if (this.spasmBack) this.head.rotation.y = Math.PI; } else this.head.rotation.z *= 0.8;
      if (this.facePlane) { const near = this.threat; this.facePlane.scale.set(1 + near * 0.12 * Math.sin(t * 30), 1 + near * 0.5 + (Math.random() < 0.02 ? 0.5 : 0), 1); }
      if (this.tendril) this.tendril.forEach((m, i) => { m.position.set(Math.sin(t * 2 + i * 0.7) * 0.12 * (i + 1) * 0.5, (1.0 - i * 0.04) * this.scale, -0.15 * this.scale - i * 0.2 * this.scale); m.rotation.y = Math.sin(t * 3 + i) * 0.4; });
    }
    // intermittent flicker when frozen & watched, and on global glitches
    const flick = (this.mode === 'stalk' && !this.moving && seen ? 0.06 : 0) + ctx.glitch * 0.3;
    this.root.visible = Math.random() > flick;

    if (ctx.onCaught && dist < 0.55 * this.scale + 0.5 && Math.abs(head.y - (this.pos.y + 0.9 * this.scale)) < 1.7 * this.scale) ctx.onCaught(this);
  }
}
