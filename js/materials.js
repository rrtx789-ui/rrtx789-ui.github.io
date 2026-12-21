import * as THREE from 'three';
import { tex } from './textures.js';
import { CONFIG } from './config.js';

// Shared uniforms drive every material at once (PS1 snapping + glitch vertex jitter).
export const U = {
  uTime: { value: 0 },
  uGlitch: { value: 0 },
  uSnap: { value: CONFIG.VERTEX_SNAP },
};

/** Patch a material: PS1 vertex snapping + glitch jitter. Works for Lambert/Basic. */
export function ps1(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uGlitch = U.uGlitch; s.uniforms.uSnap = U.uSnap;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uGlitch;\nuniform float uSnap;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (uSnap > 1.0) {
          vec3 ndc = gl_Position.xyz / gl_Position.w;
          ndc.xy = floor(ndc.xy * uSnap + 0.5) / uSnap;
          float hh = fract(sin(dot(position.xyz + floor(uTime * 12.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          ndc.xy += (hh - 0.5) * uGlitch * 0.06;
          gl_Position.xyz = ndc * gl_Position.w;
        }`);
  };
  m.customProgramCacheKey = () => 'ps1v1';
  return m;
}

const cache = new Map();
/** Lit, textured material. */
export function mat(texName, o = {}) {
  const key = `L|${texName}|${o.color ?? ''}|${o.side ?? ''}|${o.vc ? 1 : 0}|${o.transparent ? 1 : 0}|${o.opacity ?? ''}`;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshLambertMaterial({
    map: tex(texName), color: o.color ?? 0xffffff, flatShading: true,
    side: o.side ?? THREE.FrontSide, vertexColors: !!o.vc, transparent: !!o.transparent, opacity: o.opacity ?? 1,
  });
  ps1(m); cache.set(key, m); return m;
}
/** Full-bright (unlit) material: signs, lamps, sky. */
export function basic(texName, o = {}) {
  const key = `B|${texName}|${o.color ?? ''}|${o.side ?? ''}|${o.fog === false ? 0 : 1}`;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshBasicMaterial({ map: texName ? tex(texName) : null, color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide, fog: o.fog !== false });
  ps1(m); cache.set(key, m); return m;
}

// ---- geometry with world-scaled UVs, so a 256x256 texel always covers `tile` metres
const geoCache = new Map();
export function boxGeo(w, h, d, tile = 2) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${tile}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
  }
  geoCache.set(key, g);
  return g;
}
export function clearGeoCache() { geoCache.forEach((g) => g.dispose()); geoCache.clear(); }
