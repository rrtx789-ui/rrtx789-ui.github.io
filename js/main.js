import * as THREE from 'three';
import { CONFIG, MOVE } from './config.js';
import { U, clearGeoCache } from './materials.js';
import { TEX } from './textures.js';
import { GameAudio } from './audio.js';
import { MAPS, MAP_NAMES } from './maps.js';
import { makeSky } from './world.js';
import { Entity } from './entities.js';
import { Hand, Locomotion, DesktopInput, PlayerBody, Echo } from './player.js';
import { PostFX, VROverlay, Captions, WristPanel, Portal } from './fx.js';
import { clamp } from './util.js';

const $ = (id) => document.getElementById(id);
const GRADES = [{ tint: [1, 1, 1], a: 0, sat: 0 }, { tint: [1, 0.04, 0.1], a: 0.8, sat: 1 }, { tint: [0.25, 0.25, 1], a: 0.7, sat: 1 }];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Game {
  constructor() {
    const canvas = ($('c'));
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1); this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.xr.enabled = true; this.renderer.xr.setReferenceSpaceType('local-floor'); this.renderer.xr.setFramebufferScaleFactor(CONFIG.XR_SCALE);
    this.scene = new THREE.Scene();
    this.rig = new THREE.Group(); this.scene.add(this.rig);
    this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 500); this.camera.position.set(0, MOVE.EYE, 0); this.rig.add(this.camera);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.dir = new THREE.DirectionalLight(0xffffff, 0.5); this.dir.position.set(30, 60, 20);
    this.scene.add(this.hemi, this.dir);

    this.audio = new GameAudio(); this.post = new PostFX(this.renderer); this.overlay = new VROverlay(this.camera); this.captions = new Captions(this.camera);
    this.hands = [new Hand('left'), new Hand('right')];
    this.loco = new Locomotion(this.rig, this.camera, this.audio);
    this.desk = new DesktopInput(canvas);
    this.body = new PlayerBody(this.rig);
    this.echo = new Echo(this.scene);
    this.wrist = new WristPanel();
    this.dist = CONFIG.DISTORTION;
    this.state = 'menu'; this.transitioning = false; this.entities = []; this.deaths = 0; this.fear = 0; this.glitch = 0;
    this.nextGlitch = 3; this.glitchEnd = 0; this.glitchAmp = 0; this.invuln = 0; this.fadeV = 1; this.fadeTo = 0; this.t = 0; this.last = 0; this.fps = 60; this.frames = 0; this.fpsT = 0;
    this.camDir = new THREE.Vector3(0, 0, -1); this.head = new THREE.Vector3(); this.slotOf = {};
    this.mapIndex = -1; this.hudOn = true;
    this.setupXRControllers();
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  setupXRControllers() {
    this.ctrl = []; this.grip = [];
    for (let i = 0; i < 2; i++) {
      const c = this.renderer.xr.getController(i), g = this.renderer.xr.getControllerGrip(i);
      this.rig.add(c, g); this.ctrl.push(c); this.grip.push(g);
      c.addEventListener('connected', (e) => {
        const slot = e.data.handedness === 'left' ? 0 : e.data.handedness === 'right' ? 1 : i;
        this.slotOf[i] = slot; if (slot === 0) g.add(this.wrist.mesh);
      });
      c.addEventListener('disconnected', () => { const s = this.slotOf[i]; if (s != null) this.hands[s].valid = false; delete this.slotOf[i]; });
    }
  }

  onResize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight; this.camera.updateProjectionMatrix(); this.post.resize();
  }

  onKey(e) {
    if (this.state !== 'play') return;
    if (e.code === 'KeyN') this.goto((this.mapIndex + 1) % MAPS.length);
    else if (e.code === 'KeyR') this.respawn('manual respawn');
    else if (e.code === 'F3') { this.hudOn = !this.hudOn; $('hud').style.display = this.hudOn ? 'block' : 'none'; e.preventDefault(); }
    else if (/^Digit[1-8]$/.test(e.code)) this.goto(+e.code[5] - 1);
  }

  // ---------------------------------------------------------------- maps
  unloadMap() {
    if (!this.mapB) return;
    this.mapB.meta.onLeave && this.mapB.meta.onLeave(this);
    this.scene.remove(this.mapB.group);
    this.mapB.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.map.isCanvasTexture && !o.material.isMeshLambertMaterial) o.material.map.dispose(); });
    this.entities.forEach((e) => this.scene.remove(e.root)); this.entities = [];
    if (this.portal) { this.scene.remove(this.portal.group); this.portal.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.portal = null; }
    if (this.sky) { this.scene.remove(this.sky); this.sky = null; }
    clearGeoCache();
  }

  loadMap(i, { music = true } = {}) {
    this.unloadMap();
    const b = MAPS[i](); this.mapB = b; this.mapIndex = i; this.world = b.world; const m = b.meta;
    this.scene.add(b.group);
    if (m.sky) { this.sky = makeSky(m.sky); this.scene.add(this.sky); }
    this.scene.background = new THREE.Color(m.fog[0]); this.scene.fog = new THREE.Fog(m.fog[0], m.fog[1], m.fog[2]);
    this.hemi.color.set(m.hemi[0]); this.hemi.groundColor.set(m.hemi[1]); this.hemi.intensity = m.hemi[2]; this.dir.intensity = m.sky ? 0.7 : 0;
    this.entities = b.entities.map((s) => { const e = new Entity(s.kind, s); this.scene.add(e.root); return e; });
    this.portal = new Portal(m.portalColor, i === 7 ? 'END (loops)' : `-> MAP ${i + 2}`, b.portal); this.scene.add(this.portal.group);
    this.captions.setPool(m.captions); this.captions.extra = '';
    const tint = m.tint; for (const u of [this.post.uniforms, this.overlay.uniforms]) { u.uTint.value.set(tint[0], tint[1], tint[2]); u.uTintA.value = tint[3]; u.uSquares.value = m.squares || 0.15; }
    this.post.uniforms.uSat.value = m.sat ?? 1;
    this.body.setHandTint(m.handTint ? { tex: m.handTint[0] } : null, m.handTint ? { tex: m.handTint[1] } : null);
    this.echo.setActive(true); this.echo.buf.length = 0;
    this.spawnPoint = new THREE.Vector3(m.spawn[0], (m.spawnY ?? b.world.ground(m.spawn[0], m.spawn[1])) - MOVE.EYE + 0.85 + 0.05, m.spawn[1]);
    this.loco.teleport(this.spawnPoint);
    if (music) this.audio.setScene(m.music);
    this.mapStart = this.t;
    const sel = $('mapSel'); if (sel) sel.value = String(i);
  }

  async goto(i) {
    if (this.transitioning) return; this.transitioning = true;
    this.audio.whoosh(); this.fadeTo = 1; await sleep(450);
    this.audio.setScene('loading'); this.captions.say(`[ creating map ${i + 1}/8 ... textures ${TEX}x${TEX} ]`, 1.6, this.t);
    await sleep(1300);
    this.loadMap(i); this.captions.say(MAP_NAMES[i], 3, this.t);
    await sleep(250); this.fadeTo = 0; this.transitioning = false;
  }

  respawn(msg) {
    if (!this.spawnPoint) return;
    this.loco.teleport(this.spawnPoint); this.fadeV = 1; this.glitchEnd = this.t + 0.4; this.glitchAmp = 1;
    if (msg) this.captions.say(msg, 3, this.t);
  }

  caught(e) {
    if (this.t < this.invuln || this.transitioning) return;
    this.invuln = this.t + 3; this.deaths++; this.audio.stinger();
    this.captions.say(e.kind === 'face' ? 'toyman found a toy' : 'you were found', 3, this.t);
    this.respawn(); this.glitchEnd = this.t + 0.8; this.glitchAmp = 1;
  }

  // ---------------------------------------------------------------- sessions
  async enterDesktop() {
    await this.audio.start(); this.state = 'play'; this.desk.enabled = true; this.audio.setScene(this.mapB.meta.music);
    $('boot').style.display = 'none'; $('hud').style.display = this.hudOn ? 'block' : 'none'; $('help').style.display = 'block';
    this.captions.say(MAP_NAMES[this.mapIndex], 3, this.t);
    $('c').requestPointerLock && $('c').requestPointerLock();
  }
  async enterVR() {
    await this.audio.start();
    if (!navigator.xr) { alert('WebXR not available in this browser. Use Quest Browser / a WebXR-capable browser over https or localhost.'); return; }
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    await this.beginSession(session);
  }
  /** Used both by the ENTER VR button and by Quest "immersive app" launch (offerSession). */
  async beginSession(session) {
    if (this.renderer.xr.isPresenting) return;
    // Audio needs a user gesture: retry on the first controller press inside VR.
    const wakeAudio = () => this.audio.start().then(() => this.audio.setScene(this.mapB.meta.music)).catch(() => {});
    session.addEventListener('selectstart', wakeAudio); session.addEventListener('squeezestart', wakeAudio);
    this.audio.start().catch(() => {});
    await this.renderer.xr.setSession(session);
    this.state = 'play'; this.desk.enabled = false; this.overlay.mesh.visible = true; this.audio.setScene(this.mapB.meta.music);
    $('boot').style.display = 'none'; $('hud').style.display = 'none'; $('help').style.display = 'none';
    session.addEventListener('end', () => { this.overlay.mesh.visible = false; this.state = 'menu'; this.audio.setScene('menu'); $('boot').style.display = 'flex'; this.hands.forEach((h) => (h.valid = false)); });
  }

  // ---------------------------------------------------------------- frame
  updateXRHands() {
    this.hands.forEach((h) => (h.valid = false));
    for (let i = 0; i < 2; i++) {
      const s = this.slotOf[i]; if (s == null) continue;
      const g = this.grip[i], h = this.hands[s];
      if (g.visible !== false) { h.local.copy(g.position); h.valid = true; h.canTouch = true; }
    }
  }

  frame(ms) {
    try { this._frame(ms); }
    catch (e) {
      const msg = String(e && e.message || e).slice(0, 60);
      if (msg !== this._lastErr) { this._lastErr = msg; console.error('frame error', e); this.captions.say('ERR: ' + msg, 20, this.t || 0); }
      try { this.renderer.xr.isPresenting ? this.renderer.render(this.scene, this.camera) : this.post.render(this.scene, this.camera); } catch (e2) {}
    }
  }

  _frame(ms) {
    const t = ms / 1000, dt = Math.min(0.05, t - this.last || 0.016); this.last = t; this.t = t; U.uTime.value = t;
    const inXR = this.renderer.xr.isPresenting;
    this.frames++; this.fpsT += dt; if (this.fpsT > 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
    const playing = this.state === 'play' && !!this.world;

    if (playing) {
      if (inXR) this.updateXRHands(); else this.desk.update(dt, this.camera, this.hands, this.loco);
      this.loco.step(dt, this.hands, this.world);
    } else if (this.world) {
      this.camera.rotation.set(-0.08, t * 0.12, 0, 'YXZ'); this.camera.position.set(0, MOVE.EYE, 0); this.hands.forEach((h) => { h.valid = false; h.local.set(0, 0.9, -0.3); h.vis.set(0, 0.9, -0.3); });
    }
    if (!inXR) this.camera.rotation.z = Math.sin(t * 0.9) * 0.04 + this.glitch * this.dist * 0.18 * Math.sin(t * 37); // desktop only: never roll the camera in VR
    this.head.copy(this.rig.position).add(this.camera.position);
    this.camera.getWorldDirection(this.camDir);
    if (!inXR && !playing) this.camDir.set(-Math.sin(t * 0.12), -0.08, -Math.cos(t * 0.12)).normalize();

    // ---- entities / fear / glitch
    let threat = 0;
    if (this.world) {
      const ctx = { head: this.head, camDir: this.camDir, glitch: this.glitch, ground: this.world.ground, onCaught: playing ? (e) => this.caught(e) : null };
      for (const e of this.entities) { e.update(dt, t, ctx); threat = Math.max(threat, e.threat); }
      this.mapB.updaters.forEach((u) => u(dt, t, this));
      this.echo.update(dt, t, this.head, this.camDir, this.world.ground);
    }
    this.fear += (threat - this.fear) * Math.min(1, dt * 2.5);
    if (t > this.nextGlitch) {
      this.glitchEnd = t + 0.08 + Math.random() * 0.4; this.glitchAmp = 0.35 + Math.random() * 0.65;
      this.nextGlitch = t + (2 + Math.random() * 5) / (1 + this.fear * 3);
      this.audio.glitchBurst(this.glitchEnd - t, this.glitchAmp);
      // hard cut to a single-hue world (blue / greyscale / red), like the reference video
      if (Math.random() < 0.4 * this.dist) { this.grade = GRADES[(Math.random() * GRADES.length) | 0]; this.gradeUntil = t + 0.5 + Math.random() * 2.2; }
    }
    if (this.grade && t > this.gradeUntil) this.grade = null;
    {
      const m = this.mapB ? this.mapB.meta : null, d = m ? m.tint : [1, 1, 1, 0], gr = this.grade;
      const tint = gr ? gr.tint : d.slice(0, 3), ta = gr ? gr.a : d[3], sat = gr ? gr.sat : (m && m.sat) ?? 1;
      this.post.uniforms.uTint.value.set(...tint); this.post.uniforms.uTintA.value = ta; this.post.uniforms.uSat.value = sat;
      this.overlay.uniforms.uTint.value.set(...tint); this.overlay.uniforms.uTintA.value = gr ? gr.a : d[3];
    }
    const g = Math.max(t < this.glitchEnd ? this.glitchAmp : 0, this.fear * 0.25);
    this.glitch += (g - this.glitch) * Math.min(1, dt * 30);
    const gd = this.glitch * this.dist;
    U.uGlitch.value = gd;
    this.fadeV += (this.fadeTo - this.fadeV) * Math.min(1, dt * 4); if (Math.abs(this.fadeTo - this.fadeV) < 0.01) this.fadeV = this.fadeTo;
    for (const u of [this.post.uniforms, this.overlay.uniforms]) { u.uTime.value = t; u.uGlitch.value = gd; u.uFear.value = this.fear * this.dist; u.uFade.value = this.fadeV; }
    this.audio.setFear(this.fear); this.audio.setDistortionScale(this.dist); this.audio.update(dt);

    // ---- player body + portal
    const yaw = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ').y;
    this.body.group.visible = playing;
    if (playing) this.body.update(dt, t, this.camera.position, yaw, this.hands, gd);
    if (this.sky) this.sky.position.copy(this.head);
    if (this.portal && playing && !this.transitioning) {
      const hw = this.hands.map((h) => this.rig.position.clone().add(h.vis));
      if (this.portal.update(dt, t, this.head, hw, this.camera)) {
        const next = (this.mapIndex + 1) % MAPS.length;
        if (this.mapB.meta.loops) this.captions.say('END OF BUILD. TODO: ending. looping.', 3, t);
        this.goto(next);
      }
    }
    this.captions.update(t, this.fear, this.glitch, this.dist);

    // ---- HUD
    const lines = [
      `THURSDAY-VR ${CONFIG.BUILD} [WIP]`,
      `map ${this.mapIndex + 1}/8 ${this.mapB ? this.mapB.meta.name : ''}`,
      `fps ${this.fps}  tex ${TEX}x${TEX}`,
      `spd ${this.loco.speed.toFixed(1)}m/s  ${this.hands[0].contact ? 'L' : '-'}${this.hands[1].contact ? 'R' : '-'}  ${this.loco.grounded ? 'ground' : 'air'}`,
      `fear ${this.fear.toFixed(2)}  glitch ${this.glitch.toFixed(2)}  deaths ${this.deaths}`,
    ];
    if (inXR) this.wrist.draw(lines, t);
    else if (this.hudOn && this.state === 'play' && t - (this._hudT || 0) > 0.2) { this._hudT = t; $('hud').textContent = lines.join('\n') + `\ndist ${this.dist.toFixed(2)}  assist ${this.desk.assist ? 'on' : 'off'} (F4)`; }

    if (inXR) this.renderer.render(this.scene, this.camera); else this.post.render(this.scene, this.camera);
  }
}

// ------------------------------------------------------------------------------------------- boot
const game = new Game();
window.__game = game; // debug / tests

const log = $('bootlog');
const BOOT = [
  `THURSDAY-VR  build ${CONFIG.BUILD}  (UNFINISHED)`,
  `[ok]   procedural textures ${TEX}x${TEX}, nearest-filter, no mipmaps`,
  `[ok]   gorilla locomotion: arm-push v2`,
  `[warn] collider_mesh.obj missing ... using boxes (TODO)`,
  `[warn] player_model.fbx not found ... using placeholder (it is wrong on purpose)`,
  `[warn] map 7 has no floor. this is known.`,
  `[ok]   audio synth ready (needs a click)`,
  ``,
  `WARNING: flashing visuals, heavy audio distortion, camera warp.`,
  `         lower DISTORTION in the menu if you are sensitive.`,
  ``,
  `[ CLICK OR PRESS ANY KEY TO WAKE AUDIO ]`,
];
let bi = 0; const bt = setInterval(() => { log.textContent += BOOT[bi++] + '\n'; if (bi >= BOOT.length) clearInterval(bt); }, 90);

// build a menu background map right away
const sel = $('mapSel'); MAP_NAMES.forEach((n, i) => { const o = document.createElement('option'); o.value = i; o.textContent = n; sel.appendChild(o); });
game.loadMap(CONFIG.START_MAP, { music: false }); game.fadeV = 0;
$('dist').value = Math.round(CONFIG.DISTORTION * 100); $('texSel').value = String(TEX);

let woke = false;
async function wake() {
  if (woke) return; woke = true;
  await game.audio.start(); game.audio.setScene('menu'); // music while you decide
  $('wake').style.display = 'none'; $('menu').style.display = 'block'; log.style.display = 'none';
}
window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake);

sel.addEventListener('change', () => game.loadMap(+sel.value, { music: false }));
$('dist').addEventListener('input', (e) => { game.dist = +e.target.value / 100; });
$('texSel').addEventListener('change', (e) => { const u = new URL(location.href); u.searchParams.set('tex', e.target.value); u.searchParams.set('map', +sel.value + 1); location.href = u.toString(); });
$('btnDesk').addEventListener('click', () => game.enterDesktop());
$('btnVR').addEventListener('click', () => game.enterVR().catch((e) => alert('Could not start VR: ' + e.message)));
if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-vr').then((ok) => { $('btnVR').textContent = ok ? 'ENTER VR' : 'ENTER VR (not detected)'; }).catch(() => {});

game.renderer.setAnimationLoop((ms) => game.frame(ms));
// Quest immersive apps launch straight into VR: the headset hands us a session via offerSession().
if (window.__xrOffer) {
  window.__xrOffer.then((s) => { woke = true; return game.beginSession(s); })
    .catch((e) => { try { game.captions.say('ERR: ' + String(e && e.message || e).slice(0, 60), 20, 0); } catch (_) {} });
} else if (navigator.xr && navigator.xr.offerSession) {
  navigator.xr.offerSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] })
    .then((s) => { woke = true; return game.beginSession(s); }).catch(() => {});
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !location.search.includes('nosw')) navigator.serviceWorker.register('./sw.js').catch(() => {});
