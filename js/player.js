import * as THREE from 'three';
import { MOVE } from './config.js';
import { mat } from './materials.js';
import { Entity } from './entities.js';

const V = () => new THREE.Vector3();

/** One tracked hand. `local` is in rig (tracking) space. */
export class Hand {
  constructor(side) { this.side = side; this.local = V(); this.prev = V(); this.vis = V(); this.valid = false; this.canTouch = true; this.contact = false; this.wasContact = false; this.init = false; }
}

/**
 * Gorilla-Tag style locomotion.
 * Hand touching a surface => the rig moves by the OPPOSITE of the hand's motion (hand stays anchored),
 * and that velocity is kept when you let go. No stick locomotion exists in VR mode.
 */
export class Locomotion {
  constructor(rig, camera, audio) {
    this.rig = rig; this.camera = camera; this.audio = audio;
    this.vel = V(); this.hist = []; this.grounded = false; this.touching = false; this.speed = 0;
    this._p = V(); this._h = V(); this._m = V(); this._n = V();
  }
  teleport(p) { this.rig.position.copy(p); this.vel.set(0, 0, 0); this.hist.length = 0; this.hands && this.hands.forEach((h) => (h.init = false)); }

  step(dt, hands, world) {
    this.hands = hands; dt = Math.min(dt, 0.05);
    const rig = this.rig, move = this._m.set(0, 0, 0); let n = 0;
    for (const h of hands) {
      if (!h.init) { h.prev.copy(h.local); h.init = true; }
      h.contact = false;
      if (h.valid && h.canTouch) {
        this._h.copy(rig.position).add(h.local);
        if (world.collideSphere(this._h, MOVE.HAND_R, this._p)) {
          h.contact = true; n++;
          // player moves opposite to hand motion; clamp absurd single-frame deltas
          const d = this._n.copy(h.local).sub(h.prev); if (d.length() > 0.6) d.setLength(0.6);
          move.sub(d);
          if (!h.wasContact) this.audio && this.audio.hit(Math.min(1, d.length() / dt / 4));
        }
      }
    }
    if (n > 0) {
      move.multiplyScalar(1 / n); rig.position.add(move);
      // keep hands out of the surface after the move
      for (const h of hands) if (h.contact) { this._h.copy(rig.position).add(h.local); if (world.collideSphere(this._h, MOVE.HAND_R, this._p)) rig.position.add(this._p); }
      this.hist.push(move.clone().multiplyScalar(1 / dt)); if (this.hist.length > 6) this.hist.shift();
      this.vel.set(0, 0, 0); this.touching = true;
    } else {
      if (this.touching && this.hist.length) {
        // release: carry the average of the last few contact frames
        const a = V(); const take = this.hist.slice(-4); take.forEach((v) => a.add(v)); a.multiplyScalar(1 / take.length);
        this.vel.copy(a);
      }
      this.hist.length = 0; this.touching = false;
      this.vel.y -= MOVE.GRAVITY * dt;
      this.vel.multiplyScalar(1 - MOVE.DRAG * dt);
    }
    if (this.vel.length() > MOVE.MAX_SPEED) this.vel.setLength(MOVE.MAX_SPEED);
    rig.position.addScaledVector(this.vel, dt);

    // head + body spheres keep you out of walls/floor/ceiling (your "feet" never exist: you're a hunched ape)
    this.grounded = false;
    const hp = this._h;
    const collideBody = (yOff, r) => {
      hp.copy(rig.position).add(this.camera.position); hp.y -= yOff;
      if (world.collideSphere(hp, r, this._p)) {
        rig.position.add(this._p);
        const nn = this._n.copy(this._p).normalize();
        const vn = this.vel.dot(nn); if (vn < 0) this.vel.addScaledVector(nn, -vn);
        if (nn.y > 0.5) { this.grounded = true; const f = Math.max(0, 1 - 8 * dt); this.vel.x *= f; this.vel.z *= f; }
      }
    };
    collideBody(0, MOVE.HEAD_R); collideBody(MOVE.BODY_DROP, MOVE.BODY_R);

    for (const h of hands) {
      h.wasContact = h.contact;
      // visual hand sits ON the surface, never inside it
      this._h.copy(rig.position).add(h.local);
      h.vis.copy(h.local);
      if (world.collideSphere(this._h, MOVE.HAND_R, this._p)) h.vis.add(this._p);
      h.prev.copy(h.local);
    }
    this.speed = this.vel.length();
  }
}

/** Desktop emulation of arm-pushing. Q/LMB = left arm stroke, E/RMB = right, Space = both arms slam down (jump). */
export class DesktopInput {
  constructor(canvas) {
    this.canvas = canvas; this.yaw = 0; this.pitch = 0; this.keys = {}; this.held = [false, false]; this.jump = false; this.assist = true; this.locked = false;
    this.strokes = [null, null]; this.enabled = false;
    canvas.addEventListener('click', () => { if (this.enabled && !this.locked) canvas.requestPointerLock && canvas.requestPointerLock(); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    document.addEventListener('mousemove', (e) => { if (!this.locked) return; this.yaw -= e.movementX * 0.0022; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - e.movementY * 0.0022)); });
    canvas.addEventListener('mousedown', (e) => { if (!this.locked) return; if (e.button === 0) this.held[0] = true; if (e.button === 2) this.held[1] = true; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.held[0] = false; if (e.button === 2) this.held[1] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyQ') this.held[0] = true; if (e.code === 'KeyE') this.held[1] = true;
      if (e.code === 'Space') { this.jump = true; e.preventDefault(); }
      if (e.code === 'F4') this.assist = !this.assist;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'KeyQ') this.held[0] = false; if (e.code === 'KeyE') this.held[1] = false; });
  }

  /** Programmatic stroke (used by tests / touch buttons). */
  stroke(i) { this.held[i] = true; setTimeout(() => (this.held[i] = false), 60); }

  update(dt, camera, hands, loco) {
    camera.rotation.order = 'YXZ'; camera.rotation.set(this.pitch, this.yaw, 0);
    camera.position.set(0, MOVE.EYE, 0);
    const head = camera.position;
    const look = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    if (this.jump) { this.jump = false; this.strokes[0] = this._mk('jump', 0, look, fwd, right); this.strokes[1] = this._mk('jump', 1, look, fwd, right); }
    for (let i = 0; i < 2; i++) {
      if (!this.strokes[i] && this.held[i]) this.strokes[i] = this._mk('arm', i, look, fwd, right);
      const h = hands[i], rest = head.clone().addScaledVector(right, (i ? 1 : -1) * 0.28).addScaledVector(fwd, 0.3).add(new THREE.Vector3(0, -0.6, 0));
      let target = rest; h.canTouch = false; h.valid = true;
      const s = this.strokes[i];
      if (s) {
        s.t += dt;
        const ph = s.phases; let u = s.t;
        const seg = ph.find((p) => u < p.end);
        if (!seg) { this.strokes[i] = null; }
        else {
          const f = (u - seg.start) / (seg.end - seg.start);
          const a = seg.from === 'rest' ? rest : s.pts[seg.from], b = seg.to === 'rest' ? rest : s.pts[seg.to];
          target = a.clone().lerp(b, f); h.canTouch = !!seg.touch;
        }
      }
      // hands follow quickly but not instantly (a bit of weight)
      h.local.copy(target);
    }
    // debug crawl assist (keyboard), nudges the rig a little so desktop isn't torture
    if (this.assist) {
      const mv = new THREE.Vector3((this.keys.KeyD ? 1 : 0) - (this.keys.KeyA ? 1 : 0), 0, (this.keys.KeyS ? 1 : 0) - (this.keys.KeyW ? 1 : 0));
      if (mv.lengthSq() > 0) { mv.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw); loco.rig.position.addScaledVector(mv, (loco.grounded ? 2.6 : 0.8) * dt); }
    }
  }

  _mk(kind, i, look, fwd, right) {
    const head = new THREE.Vector3(0, MOVE.EYE, 0), side = i ? 1 : -1;
    const sh = right.clone().multiplyScalar(side * 0.24);
    if (kind === 'jump') {
      const A = head.clone().add(sh).addScaledVector(fwd, 0.25).add(new THREE.Vector3(0, -0.2, 0));
      const P = head.clone().add(sh).addScaledVector(fwd, 0.15).add(new THREE.Vector3(0, -1.5, 0));
      return { t: 0, pts: { A, P }, phases: [{ start: 0, end: 0.1, from: 'rest', to: 'A' }, { start: 0.1, end: 0.26, from: 'A', to: 'P', touch: true }, { start: 0.26, end: 0.4, from: 'P', to: 'rest' }] };
    }
    const A = head.clone().addScaledVector(look, 0.95).add(sh.clone().multiplyScalar(0.9));
    const Ah = A.clone().add(new THREE.Vector3(0, 0.45, 0)).addScaledVector(look, -0.15);
    const P = head.clone().addScaledVector(fwd, -0.05).add(sh).add(new THREE.Vector3(0, -1.05, 0));
    return { t: 0, pts: { A, Ah, P }, phases: [{ start: 0, end: 0.16, from: 'rest', to: 'Ah' }, { start: 0.16, end: 0.26, from: 'Ah', to: 'A', touch: true }, { start: 0.26, end: 0.5, from: 'A', to: 'P', touch: true }, { start: 0.5, end: 0.72, from: 'P', to: 'rest' }] };
  }
}

// ---------------------------------------------------------------------------------------------
/** The player's own body: wrong. Over-long arms, clawed hands, dangling legs, glitches in and out of existence. */
export class PlayerBody {
  constructor(parent) {
    this.group = new THREE.Group(); parent.add(this.group);
    this.cyl = new THREE.CylinderGeometry(0.045, 0.03, 1, 5); this.cyl.translate(0, 0.5, 0); // base at origin, grows along +Y
    this.matSkin = mat('bladeGlyph'); this.blade = new THREE.CylinderGeometry(0, 0.075, 1, 4); this.blade.translate(0, 0.5, 0); this.blade.scale(1, 1, 0.22); this.matL = this.matSkin; this.matR = this.matSkin;
    const mk = (m) => { const x = new THREE.Mesh(this.cyl, m); x.frustumCulled = false; this.group.add(x); return x; };
    this.arms = [0, 1].map(() => ({ up: null, lo: null, fingers: [] }));
    this.arms.forEach((a, i) => {
      a.up = mk(this.matSkin); a.lo = mk(this.matSkin); a.mid = mk(this.matSkin); a.lo.geometry = this.blade; a.mid.geometry = this.blade;
      for (let f = 0; f < 3; f++) a.fingers.push(mk(this.matSkin));
    });
    this.legs = [0, 1].map(() => [mk(this.matSkin), mk(this.matSkin)]);
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.18), this.matSkin); this.torso.frustumCulled = false; this.group.add(this.torso);
    this.rib = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.2), mat('scribbleR')); this.rib.frustumCulled = false; this.group.add(this.rib);
    this.all = this.group.children;
    this.glitch = 0; this.vis = true; this.nextToggle = 0;
    this._a = V(); this._b = V(); this._c = V(); this._q = new THREE.Quaternion(); this._up = new THREE.Vector3(0, 1, 0);
  }
  setHandTint(l, r) { // per-map hand colours (e.g. gold/black in the void)
    const s = (m) => (m.color ? m : m);
    this.armMats = [l ? mat(l.tex) : this.matSkin, r ? mat(r.tex) : this.matSkin];
    this.arms.forEach((a, i) => [a.up, a.lo, a.mid, ...a.fingers].forEach((m) => (m.material = this.armMats[i])));
  }
  _seg(mesh, a, b, thick = 1) {
    const d = this._c.copy(b).sub(a), L = d.length() || 0.001;
    mesh.position.copy(a); mesh.quaternion.setFromUnitVectors(this._up, d.multiplyScalar(1 / L)); mesh.scale.set(thick, L, thick);
  }
  update(dt, t, headLocal, yaw, hands, glitch) {
    this.glitch = glitch;
    const rotY = (v, a) => v.applyAxisAngle(this._up, a);
    // glitch: individual body parts blink out; whole body sometimes vanishes
    if (t > this.nextToggle) {
      this.nextToggle = t + 0.05 + Math.random() * 0.25;
      this.vis = glitch > 0.2 ? Math.random() > glitch * 0.6 : Math.random() > 0.015;
      this.partMask = this.all.map(() => (glitch > 0.2 ? Math.random() > glitch * 0.8 : true));
    }
    this.all.forEach((m, i) => (m.visible = this.vis && (this.partMask ? this.partMask[i] : true)));
    const J = (k) => (Math.random() - 0.5) * k * (0.01 + glitch * 0.35);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, a = this.arms[i], hand = hands[i];
      const sh = rotY(this._a.set(side * 0.22, -0.28, 0), yaw).add(headLocal).clone();
      const hp = hand.vis.clone();
      const mid = sh.clone().lerp(hp, 0.5);
      // elbows bend the wrong way, arms are ~30% too long
      const out = rotY(new THREE.Vector3(side * 0.22, 0.14, 0.12), yaw);
      const elbow = mid.clone().add(out).add(new THREE.Vector3(J(1), J(1), J(1)));
      const wrist = hp.clone().lerp(elbow, -0.12);
      this._seg(a.up, sh, elbow, 1.0); this._seg(a.lo, elbow, hp.clone().lerp(elbow, -0.35), 1.15);
      this._seg(a.mid, wrist, hp, 0.6);
      // claws: 4 fingers splayed + twitching
      a.fingers.forEach((f, k) => {
        const spread = (k - 1.5) * 0.045;
        const tip = hp.clone().add(rotY(new THREE.Vector3(spread * 2 + J(0.6), -0.16 - Math.sin(t * 9 + k * 2 + i) * 0.03 - glitch * 0.1, -0.12), yaw));
        this._seg(f, hp, tip, 0.5);
      });
    }
    // torso: slowly twitching, hangs below head
    const tp = headLocal.clone().add(rotY(new THREE.Vector3(0, -0.62, 0.05), yaw));
    this.torso.position.copy(tp); this.torso.rotation.set(Math.sin(t * 1.3) * 0.05 + J(2), yaw + J(1), Math.sin(t * 0.8) * 0.06 + J(2));
    this.torso.scale.set(1 + J(1.5), 1 + glitch * 0.5 * Math.random(), 1);
    this.rib.position.copy(tp).add(new THREE.Vector3(0, 0.1, 0)); this.rib.rotation.copy(this.torso.rotation);
    // legs dangle & bend backwards
    this.legs.forEach((l, i) => {
      const hip = headLocal.clone().add(rotY(new THREE.Vector3((i ? 1 : -1) * 0.1, -0.92, 0), yaw));
      const knee = hip.clone().add(rotY(new THREE.Vector3((i ? 1 : -1) * 0.05, -0.38, 0.22 + Math.sin(t * 1.7 + i * 2) * 0.08), yaw));
      const foot = knee.clone().add(rotY(new THREE.Vector3(0, -0.4 + J(1), -0.18 + J(1)), yaw));
      this._seg(l[0], hip, knee, 1.3); this._seg(l[1], knee, foot, 1.0);
    });
  }
}

/** Echo: a delayed copy of where you were, stalking you. Only shows up when you're not looking. */
export class Echo {
  constructor(scene) {
    this.entity = new Entity('sketch', { x: 0, z: 0 }); this.entity.mode = 'idle'; scene.add(this.entity.root);
    this.buf = []; this.delay = 4.0; this.entity.root.visible = false; this.ok = false;
  }
  setActive(v) { this.ok = v; if (!v) this.entity.root.visible = false; }
  update(dt, t, headWorld, camDir, ground) {
    this.buf.push({ t, p: headWorld.clone() }); while (this.buf.length > 2 && this.buf[1].t < t - this.delay) this.buf.shift();
    const old = this.buf[0]; if (!this.ok || !old) return;
    const e = this.entity, p = old.p, dist = Math.hypot(p.x - headWorld.x, p.z - headWorld.z);
    e.pos.set(p.x, ground(p.x, p.z), p.z); e.root.position.copy(e.pos);
    const toE = new THREE.Vector3(p.x - headWorld.x, 0.6, p.z - headWorld.z).normalize();
    const watched = camDir.dot(toE) > 0.6;
    e.root.rotation.y = Math.atan2(headWorld.x - p.x, headWorld.z - p.z);
    e.phase += dt * 3; e.arms[0].rotation.x = e.armBase + Math.sin(e.phase) * 0.6; e.arms[1].rotation.x = e.armBase - Math.sin(e.phase) * 0.6;
    e.root.visible = dist > 3.5 && !watched && Math.random() > 0.15;
  }
}
