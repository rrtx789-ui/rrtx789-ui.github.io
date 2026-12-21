// Thursday-VR-project :: config
// URL options:  ?tex=128|256|512  ?map=1..8  ?dist=0..1  ?scale=0.5  ?snap=0  ?debug
const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) && !isNaN(+q.get(k)) ? +q.get(k) : d);

export const CONFIG = {
  BUILD: '0.0.7-wip',
  // ALL surface textures are generated at this size. 256 is the default PS1/VR look.
  // Try ?tex=128 for crunchier, ?tex=512 to compare. (HUD / subtitle canvases are exempt.)
  TEX: [64, 128, 256, 512].includes(num('tex', 256)) ? num('tex', 256) : 256,
  START_MAP: Math.max(0, Math.min(7, num('map', 1) - 1)),
  DISTORTION: Math.max(0, Math.min(1, num('dist', 1))), // global horror-distortion multiplier (comfort slider)
  DESKTOP_RES_H: num('scale', 0) > 0 ? Math.round(1080 * num('scale', 0.25)) : 300, // internal desktop render height
  VERTEX_SNAP: num('snap', 160), // PS1 vertex snapping grid (0 = off)
  XR_SCALE: 0.8,
  DEBUG: true,
};

// Gorilla-style locomotion tuning
export const MOVE = {
  HAND_R: 0.1,
  HEAD_R: 0.22,
  BODY_R: 0.3,
  BODY_DROP: 0.55, // body sphere centre is this far below the head
  GRAVITY: 9.81,
  MAX_SPEED: 9.0,
  DRAG: 0.12,
  EYE: 1.6,
};
