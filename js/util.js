export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const JUNK = '█▓▒░#%&@§¤?!/\\<>|';
const ZAL = ['\u0300', '\u0301', '\u0302', '\u0303', '\u0308', '\u030a', '\u0315', '\u031b', '\u0334', '\u0336', '\u0337'];

/** Distorted / glitching text. amt 0..1 */
export function glitchText(s, amt = 0.2) {
  if (amt <= 0) return s;
  let o = '';
  for (const ch of s) {
    if (ch === ' ' || ch === '\n') { o += ch; continue; }
    const r = Math.random();
    if (r < amt * 0.35) o += JUNK[Math.floor(Math.random() * JUNK.length)];
    else {
      o += ch;
      if (Math.random() < amt * 0.8) o += ZAL[Math.floor(Math.random() * ZAL.length)];
      if (Math.random() < amt * 0.2) o += ZAL[Math.floor(Math.random() * ZAL.length)];
    }
  }
  return o;
}
