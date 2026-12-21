import * as THREE from 'three';
import { glitchText, clamp } from './util.js';
import { textTexture } from './textures.js';
import { basic } from './materials.js';
import { CONFIG } from './config.js';

const NOISE = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

// ---------------------------------------------------------------------------------------------
// Desktop: render scene to a tiny nearest-filtered target, then warp / split / posterise it.
export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(320, 180, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.uniforms = {
      tDiffuse: { value: this.rt.texture }, uTime: { value: 0 }, uGlitch: { value: 0 }, uFear: { value: 0 }, uFade: { value: 0 }, uSquares: { value: 0 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintA: { value: 0 }, uSat: { value: 1 }, uRes: { value: new THREE.Vector2(320, 180) },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        precision highp float; varying vec2 vUv;
        uniform sampler2D tDiffuse; uniform float uTime, uGlitch, uFear, uFade, uSquares, uTintA, uSat; uniform vec3 uTint; uniform vec2 uRes;
        ${NOISE}
        void main(){
          vec2 uv = vUv; float t = floor(uTime * 12.0);
          float g = uGlitch, f = uFear;
          // wobble (VR-sickness warp)
          uv.x += sin(uv.y * 38.0 + uTime * 5.0) * 0.0025 * (f + g * 3.0 + 0.2);
          uv.y += sin(uv.x * 22.0 + uTime * 3.0) * 0.0015 * (f + g * 2.0);
          // chunky macroblock smear (compression-artifact look from the video)
          vec2 cb = floor(uv * vec2(40.0, 22.0));
          float mb = step(1.0 - (0.015 + 0.3 * g * g + 0.05 * f), h21(cb + t * 0.5));
          uv = mix(uv, (cb + 0.5) / vec2(40.0, 22.0), mb);
          uv.x -= step(0.97 - 0.2 * g, h21(vec2(floor(uv.y * 60.0), t))) * 0.04 * g;
          // horizontal block tearing
          float row = floor(uv.y * 24.0);
          float tear = step(1.0 - g * 0.5, h21(vec2(row, t)));
          uv.x += tear * (h21(vec2(row, t + 7.0)) - 0.5) * 0.25;
          // chromatic split
          float s = 0.0015 + 0.025 * g * g + 0.004 * f;
          vec3 c;
          c.r = texture2D(tDiffuse, uv + vec2(s, 0.0)).r;
          c.g = texture2D(tDiffuse, uv).g;
          c.b = texture2D(tDiffuse, uv - vec2(s, 0.0)).b;
          // saturation + tint (per-map grading)
          float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, uSat);
          c = mix(c, c * uTint * 1.6, uTintA);
          // PS1-ish colour depth + ordered dither
          vec2 px = floor(vUv * uRes);
          float dth = (mod(px.x + 2.0 * mod(px.y, 2.0), 4.0) - 1.5) / 64.0;
          c = floor((c + dth) * 31.0 + 0.5) / 31.0;
          // static, scanlines
          float n = h21(px + t);
          c += (n - 0.5) * (0.008 + 0.12 * g + 0.015 * f);
          c *= 0.92 + 0.08 * sin(vUv.y * uRes.y * 3.14159);
          // invert flash on big glitches
          if (g > 0.8 && h21(vec2(t, 3.0)) > 0.8) c = 1.0 - c;
          // sudden black squares (video: black-square interruptions)
          vec2 cell = floor(vUv * vec2(10.0, 6.0));
          float sq = step(1.0 - (0.03 * uSquares + 0.11 * g * g), h21(cell + t * 1.37));
          c = mix(c, vec3(0.0), sq);
          // vignette
          float v = smoothstep(0.35, 0.95, length(vUv - 0.5) * 1.25); c *= 1.0 - v * (0.55 + 0.3 * f);
          c = mix(c, vec3(0.0), uFade);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight, ph = CONFIG.DESKTOP_RES_H, pw = Math.max(64, Math.round(ph * (w / h)));
    this.rt.setSize(pw, ph); this.uniforms.uRes.value.set(pw, ph);
  }
  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
    r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
}

// ---------------------------------------------------------------------------------------------
// VR: post-processing the eye buffers is fragile, so distortion is a quad glued in front of the camera.
export class VROverlay {
  constructor(camera) {
    this.uniforms = { uTime: { value: 0 }, uGlitch: { value: 0 }, uFear: { value: 0 }, uFade: { value: 0 }, uSquares: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintA: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        precision highp float; varying vec2 vUv; uniform float uTime, uGlitch, uFear, uFade, uSquares, uTintA; uniform vec3 uTint;
        ${NOISE}
        void main(){
          float t = floor(uTime * 12.0), g = uGlitch, f = uFear;
          vec3 col = vec3(0.0); float a = 0.0;
          float n = h21(floor(vUv * vec2(120.0, 120.0)) + t);
          a += n * (0.01 + 0.25 * g + 0.04 * f); col += vec3(n);
          float v = smoothstep(0.30, 0.62, length(vUv - 0.5)); a += v * (0.5 + 0.3 * f);
          a += 0.05 * step(0.5, fract(vUv.y * 90.0));
          float row = floor(vUv.y * 20.0); float tear = step(1.0 - g * 0.35, h21(vec2(row, t)));
          col = mix(col, vec3(h21(vec2(row, t + 2.0))), tear * 0.5); a += tear * 0.45;
          col = mix(col, uTint, uTintA * 0.9); a = max(a, uTintA * 0.32);
          vec2 cell = floor(vUv * vec2(8.0, 8.0));
          float sq = step(1.0 - (0.03 * uSquares + 0.15 * g * g), h21(cell + t * 1.37));
          col = mix(col, vec3(0.0), sq); a = mix(a, 1.0, sq);
          col = mix(col, vec3(0.0), uFade); a = mix(a, 1.0, uFade);
          gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        }`,
    }));
    this.mesh.position.z = -0.45; this.mesh.renderOrder = 999; this.mesh.frustumCulled = false; this.mesh.visible = false;
    camera.add(this.mesh);
  }
}

// ---------------------------------------------------------------------------------------------
/** Bottom subtitles + optional top line (coordinates). Glued to the camera, works in VR and desktop. HUD canvas = 512x96 (exempt from 256 rule). */
export class Captions {
  constructor(camera) {
    this.c = document.createElement('canvas'); this.c.width = 512; this.c.height = 96; this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.mesh.position.set(0, -0.36, -1.1); this.mesh.renderOrder = 1000; this.mesh.frustumCulled = false; camera.add(this.mesh);
    this.text = ''; this.extra = ''; this.until = 0; this.nextAt = 4; this.nextRedraw = 0; this.pool = []; this.shown = false; this.mesh.visible = false;
  }
  setPool(lines) { this.pool = lines; this.nextAt = 3; }
  say(text, secs = 4, t = 0) { this.text = text; this.until = t + secs; this.nextRedraw = 0; }
  update(t, fear, glitch, dist) {
    if (this.pool.length && t > this.nextAt && t > this.until) { this.say(this.pool[(Math.random() * this.pool.length) | 0], 4.5, t); this.nextAt = t + 9 + Math.random() * 8; }
    const on = t < this.until || !!this.extra;
    this.mesh.visible = on;
    if (!on || t < this.nextRedraw) return;
    this.nextRedraw = t + 0.1;
    const g = this.g; g.clearRect(0, 0, 512, 96);
    const amt = clamp((0.06 + fear * 0.4 + glitch * 0.6) * dist, 0, 0.9);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const line = (s, y, size, color) => {
      g.font = `bold ${size}px monospace`;
      const o = (Math.random() - 0.5) * 6 * glitch * dist;
      g.fillStyle = '#000'; g.fillText(s, 256 + o + 2, y + 2); g.fillStyle = color; g.fillText(s, 256 + o, y);
      if (glitch * dist > 0.4 && Math.random() < 0.5) { g.fillStyle = '#ff0030aa'; g.fillText(s, 256 + o + 4, y); }
    };
    if (this.extra) line(this.extra, 18, 24, '#22d3ee');
    if (t < this.until) line(glitchText(this.text, amt), 64, 26, '#f0f0f0');
    this.tex.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------------------
/** VR wrist debug panel (left hand). Desktop gets a DOM <pre> instead. */
export class WristPanel {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 256; this.c.height = 128; this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, side: THREE.DoubleSide }));
    this.mesh.rotation.x = -Math.PI / 2 + 0.5; this.mesh.position.set(0, 0.05, 0.02); this.next = 0;
  }
  draw(lines, t) {
    if (t < this.next) return; this.next = t + 0.25;
    const g = this.g; g.fillStyle = '#000c'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#7CFC8A'; g.font = 'bold 13px monospace'; g.textAlign = 'left';
    lines.forEach((l, i) => g.fillText(l, 6, 16 + i * 15)); this.tex.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------------------
const PORTAL_FRAG = `
  precision highp float; varying vec2 vUv; uniform float uTime; uniform vec3 uColor;
  void main(){
    vec2 p = (floor(vUv * 20.0) / 20.0) - 0.5; float r = length(p), a = atan(p.y, p.x);
    float s = sin(a * 5.0 + r * 18.0 - uTime * 4.0) * 0.5 + 0.5;
    float m = step(r, 0.5) * (0.4 + 0.6 * s);
    if (m < 0.01) discard;
    vec3 c = mix(vec3(0.0), uColor, m); c += step(0.93, fract(sin(dot(floor(vUv * 20.0), vec2(12.9, 78.2)) + floor(uTime * 8.0)) * 4375.5)) * 0.5;
    gl_FragColor = vec4(c, 1.0);
  }`;

export class Portal {
  constructor(color, label, pos) {
    this.group = new THREE.Group(); this.group.position.copy(pos); this.radius = 1.25; this.armed = true;
    this.uniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } };
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: PORTAL_FRAG, side: THREE.DoubleSide }));
    this.group.add(plane); this.plane = plane;
    // unfinished: wireframe cube standing in for the real portal frame mesh
    const cube = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.9, 0.3), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true })); this.group.add(cube); this.cube = cube;
    const tt = textTexture(); tt.draw([label, '[TODO: portal fx]'], { bg: '#000000', fg: '#ff40ff', accent: '#ff00ff' });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: tt.texture, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    tag.position.y = 2.1; this.group.add(tag); this.tag = tag; this.tt = tt; this.label = label;
    // beacon so you can spot it from far away
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 60, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, fog: false })); beam.position.y = 30; this.group.add(beam);
  }
  update(dt, t, headWorld, handWorlds, camera) {
    this.uniforms.uTime.value = t; this.cube.rotation.y = t * 0.6; this.cube.rotation.x = Math.sin(t) * 0.3;
    this.plane.lookAt(camera.getWorldPosition(new THREE.Vector3()).setY(this.group.position.y));
    this.tag.lookAt(camera.getWorldPosition(new THREE.Vector3()));
    const c = this.group.position;
    if (headWorld.distanceTo(c) < this.radius) return true;
    for (const h of handWorlds) if (h.distanceTo(c) < this.radius) return true;
    return false;
  }
}
