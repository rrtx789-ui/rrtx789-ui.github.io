// Procedural PS1-style textures. EVERY texture is TEX x TEX (default 256x256), nearest-filtered, no mipmaps.
// Nothing is loaded from disk: it's all generated, so the project has zero binary assets (raw WIP energy).
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mulberry32 } from './util.js';

export const TEX = CONFIG.TEX;
const K = TEX / 256;
const px = (n) => Math.max(1, Math.round(n * K));
const cache = new Map();

const fill = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, TEX, TEX); };
const choose = (r, a) => a[(r() * a.length) | 0];

function blocks(g, r, cols, bs) {
  bs = px(bs);
  for (let y = 0; y < TEX; y += bs) for (let x = 0; x < TEX; x += bs) { g.fillStyle = choose(r, cols); g.fillRect(x, y, bs, bs); }
}
function patches(g, r, cols, n, minS, maxS) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = choose(r, cols);
    const x = r() * TEX, y = r() * TEX;
    const w = px(minS + r() * (maxS - minS)), h = px(minS + r() * (maxS - minS));
    for (let j = 0; j < 5; j++) g.fillRect(Math.round(x + (r() - 0.5) * w), Math.round(y + (r() - 0.5) * h), Math.round(w * (0.4 + r() * 0.7)), Math.round(h * (0.4 + r() * 0.7)));
  }
}
function speckle(g, r, cols, n, s = 2) {
  s = px(s);
  for (let i = 0; i < n; i++) { g.fillStyle = choose(r, cols); g.fillRect((r() * TEX) | 0, (r() * TEX) | 0, s, s); }
}
function streaks(g, r, cols, n, len, vertical, w = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = choose(r, cols);
    const x = (r() * TEX) | 0, y = (r() * TEX) | 0, l = px(len * (0.4 + r())), ww = px(w * (0.5 + r()));
    vertical ? g.fillRect(x, y, ww, l) : g.fillRect(x, y, l, ww);
  }
}
function scribble(g, r, bg, fg, n, w) {
  fill(g, bg); g.strokeStyle = fg; g.lineWidth = px(w); g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    g.beginPath(); let x = r() * TEX, y = r() * TEX; g.moveTo(x, y);
    const segs = 3 + ((r() * 4) | 0);
    for (let j = 0; j < segs; j++) { x += (r() - 0.5) * TEX * 0.4; y += (r() - 0.5) * TEX * 0.4; g.lineTo(x, y); }
    g.stroke();
  }
}

function glyphs(g, r, col, n) { // red meander / zigzag markings seen on the creatures' arms and bodies
  g.strokeStyle = col; g.lineWidth = px(3); g.lineCap = 'square';
  for (let i = 0; i < n; i++) { let x = r() * TEX, y = r() * TEX; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 7; j++) { j & 1 ? (y += (r() - 0.5) * px(40)) : (x += (r() - 0.3) * px(40)); g.lineTo(x, y); } g.stroke(); }
}
function sky(g, stops, cloud, r) {
  const gr = g.createLinearGradient(0, 0, 0, TEX);
  stops.forEach(([p, c]) => gr.addColorStop(p, c));
  g.fillStyle = gr; g.fillRect(0, 0, TEX, TEX);
  g.fillStyle = cloud;
  for (let i = 0; i < 14; i++) { const w = px(30 + r() * 60), h = px(6 + r() * 10); g.fillRect(r() * TEX, TEX * (0.2 + r() * 0.5), w, h); }
}
function grid(g, bg, line, cells, thick) {
  fill(g, bg); g.fillStyle = line;
  const c = TEX / cells;
  for (let i = 0; i <= cells; i++) { g.fillRect(Math.round(i * c) - px(1), 0, px(thick), TEX); g.fillRect(0, Math.round(i * c) - px(1), TEX, px(thick)); }
}

const DEFS = {
  // ---- map 1: field
  grass: (g, r) => { fill(g, '#3f8a2e'); patches(g, r, ['#9bb83a', '#5a5a22', '#6b5a2a', '#2e6e24', '#7fa63a'], 70, 14, 46); blocks(g, r, ['#00000000', '#00000000', '#0a2a0a22', '#ffff0011'], 4); speckle(g, r, ['#c8d65a', '#254d1a', '#5b4a22'], 500, 2); },
  dirtTan: (g, r) => { fill(g, '#b79a62'); patches(g, r, ['#a6844e', '#c9b07a', '#7a5a35', '#d0b884'], 60, 12, 40); speckle(g, r, ['#5a4326', '#e3d29a'], 400, 2); },
  trunk: (g, r) => { fill(g, '#4a3220'); streaks(g, r, ['#2e1e12', '#614630', '#3a2818'], 90, 90, true, 3); },
  leaf: (g, r) => { blocks(g, r, ['#1d4d1a', '#2b6a22', '#173d14', '#4b7a1e'], 8); speckle(g, r, ['#a8c850', '#0e2a0c'], 300, 2); },
  sky_field: (g, r) => sky(g, [[0, '#4a78c8'], [0.55, '#9cc0e8'], [1, '#d8e8c0']], '#ffffffaa', r),
  // ---- map 2: rooms
  wallBeige: (g, r) => { blocks(g, r, ['#b9ab8b', '#a39a86', '#cbbf9d', '#9c9484'], 8); patches(g, r, ['#8a8272', '#d4c9a8'], 30, 20, 50); streaks(g, r, ['#7a6a52', '#c88a4a'], 30, 60, true, 2); },
  wallOrange: (g, r) => { fill(g, '#b0743a'); streaks(g, r, ['#d49a52', '#8a5a2c', '#e0b878', '#6a4220', '#c0803a'], 220, 110, true, 3); speckle(g, r, ['#3a2410'], 120, 2); },
  floorOrange: (g, r) => { fill(g, '#9a6a38'); streaks(g, r, ['#c8924a', '#7a4e26', '#d9b070', '#5e3c1e'], 240, 100, false, 3); speckle(g, r, ['#2a180a'], 120, 2); },
  doorDark: (g, r) => { fill(g, '#0b0705'); streaks(g, r, ['#1c120a', '#000000', '#2a1a0e'], 50, 80, true, 3); g.fillStyle = '#3a2810'; g.fillRect(px(8), px(8), px(6), TEX - px(16)); },
  ceilGrey: (g, r) => { blocks(g, r, ['#6e6a62', '#5e5a54', '#7a766c'], 8); speckle(g, r, ['#2a2822'], 250, 2); },
  // ---- map 3: red corridor / tower / grey lowlands
  redCorr: (g, r) => { blocks(g, r, ['#5a0a0a', '#6a1010', '#480606', '#7a1616'], 8); streaks(g, r, ['#240000', '#8a2020'], 50, 80, true, 2); },
  redMetal: (g, r) => { fill(g, '#8a1414'); g.strokeStyle = '#240404'; g.lineWidth = px(3); for (let i = 0; i < 4; i++) { g.strokeRect(px(i * 4), px(i * 4), TEX - px(i * 8), TEX - px(i * 8)); } g.beginPath(); g.moveTo(0, 0); g.lineTo(TEX, TEX); g.moveTo(TEX, 0); g.lineTo(0, TEX); g.stroke(); patches(g, r, ['#5a1008', '#b03a20'], 25, 8, 24); speckle(g, r, ['#000'], 120, 2); },
  greyGrit: (g, r) => { blocks(g, r, ['#4e4e4e', '#5a5a5a', '#444', '#666'], 4); patches(g, r, ['#3a3a3a', '#707070'], 40, 10, 34); speckle(g, r, ['#fff', '#000'], 300, 1); },
  sky_red: (g, r) => sky(g, [[0, '#d01818'], [0.5, '#e84a3a'], [1, '#6a6a6a']], '#ff9a8a66', r),
  // ---- map 4: cliff
  redChunk: (g, r) => { blocks(g, r, ['#c01a14', '#8a0e0a', '#e02a1e', '#5a0806'], 6); patches(g, r, ['#240000', '#ff5a40'], 20, 8, 26); },
  sky_dusk: (g, r) => sky(g, [[0, '#5a6aa8'], [0.6, '#d8a880'], [1, '#e8d8a8']], '#ffffff55', r),
  // ---- map 5: monochrome
  monoGround: (g, r) => { blocks(g, r, ['#8a8a8a', '#7a7a7a', '#999', '#6e6e6e'], 6); patches(g, r, ['#555', '#b0b0b0', '#333'], 50, 10, 40); speckle(g, r, ['#fff', '#000'], 400, 1); },
  monoStone: (g, r) => { fill(g, '#9a9a9a'); blocks(g, r, ['#8a8a8a', '#a8a8a8', '#777'], 16); g.fillStyle = '#222'; for (let y = 0; y < TEX; y += px(32)) g.fillRect(0, y, TEX, px(2)); for (let y = 0; y < TEX; y += px(64)) for (let x = ((y / px(64)) & 1) * px(32); x < TEX; x += px(64)) g.fillRect(x, y, px(2), px(32)); speckle(g, r, ['#000', '#ddd'], 300, 1); },
  monoLeaf: (g, r) => { blocks(g, r, ['#d8d8d8', '#bdbdbd', '#f0f0f0', '#a0a0a0'], 8); speckle(g, r, ['#333'], 250, 2); },
  monoTrunk: (g, r) => { fill(g, '#505050'); streaks(g, r, ['#222', '#888'], 90, 90, true, 3); },
  sky_mono: (g, r) => sky(g, [[0, '#6a6a6a'], [0.6, '#a8a8a8'], [1, '#d0d0d0']], '#ffffff44', r),
  // ---- map 6: 777 toys
  pattern777: (g, r) => { const cols = ['#1f3fbf', '#e8c820', '#7a2fa0', '#c01818']; const s = px(32); for (let y = 0; y < TEX; y += s) for (let x = 0; x < TEX; x += s) { const a = ((x / s) + (y / s)) & 3; g.fillStyle = cols[a]; g.fillRect(x, y, s, s); g.fillStyle = cols[(a + 2) & 3]; g.fillRect(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5); g.fillStyle = cols[(a + 1) & 3]; g.fillRect(x + s * 0.4, y + s * 0.4, s * 0.2, s * 0.2); } speckle(g, r, ['#00000055'], 200, 1); },
  purpleCeil: (g, r) => { blocks(g, r, ['#b8a6d8', '#c6b6e4', '#a898cc'], 8); speckle(g, r, ['#6a5a90'], 200, 2); },
  wallGreyPurple: (g, r) => { blocks(g, r, ['#6c6580', '#5e5872', '#7a7490', '#524c66'], 8); streaks(g, r, ['#3a3450', '#8a84a0'], 50, 70, true, 2); },
  face: (g, r) => { fill(g, '#9ab0e0'); g.fillStyle = '#e8eefc'; g.beginPath(); g.ellipse(TEX / 2, TEX / 2, TEX * 0.42, TEX * 0.48, 0, 0, 7); g.fill(); g.fillStyle = '#0a0a18'; g.fillRect(TEX * 0.22, TEX * 0.3, TEX * 0.2, TEX * 0.26); g.fillRect(TEX * 0.58, TEX * 0.3, TEX * 0.2, TEX * 0.26); g.fillStyle = '#3050b0'; g.fillRect(TEX * 0.1, TEX * 0.58, TEX * 0.8, TEX * 0.05); g.fillStyle = '#0a0a18'; g.fillRect(TEX * 0.3, TEX * 0.7, TEX * 0.4, TEX * 0.05); g.fillRect(TEX * 0.26, TEX * 0.66, TEX * 0.05, TEX * 0.08); g.fillRect(TEX * 0.69, TEX * 0.66, TEX * 0.05, TEX * 0.08); speckle(g, r, ['#4060c0', '#fff'], 300, 2); },
  // ---- map 7: void grid
  cyanGrid: (g) => { grid(g, '#02060c', '#22d3ee', 8, 2); g.fillStyle = '#0a5a78'; g.fillRect(0, 0, TEX, px(1)); },
  // ---- map 8: library
  wood: (g, r) => { fill(g, '#4a2c16'); streaks(g, r, ['#3a2210', '#5e3a1e', '#2a180a', '#6e4624'], 200, 120, false, 2); },
  books: (g, r) => { fill(g, '#1a0f08'); const rows = 4, rh = TEX / rows; for (let row = 0; row < rows; row++) { let x = 0; while (x < TEX) { const w = px(6 + r() * 10); g.fillStyle = choose(r, ['#5a1a14', '#1a3a4a', '#3a4a1a', '#6a5a2a', '#2a1a3a', '#7a7a6a', '#401010']); const h = rh * (0.7 + r() * 0.28); g.fillRect(x, row * rh + (rh - h), w - px(1), h); x += w; } g.fillStyle = '#2a1608'; g.fillRect(0, row * rh + rh - px(3), TEX, px(3)); } },
  darkFloor: (g, r) => { blocks(g, r, ['#1c130c', '#241810', '#150e08'], 16); streaks(g, r, ['#3a2814'], 40, 90, false, 2); },
  // ---- creatures / player
  scribbleW: (g, r) => scribble(g, r, '#050505', '#f2f2f2', 140, 1.6),
  scribbleR: (g, r) => { scribble(g, r, '#e8e8e8', '#101010', 120, 1.5); g.fillStyle = '#c01010'; for (let i = 0; i < 7; i++) g.fillRect(r() * TEX, r() * TEX, px(18 + r() * 30), px(4 + r() * 8)); },
  scribbleG: (g, r) => scribble(g, r, '#243a14', '#b8d040', 90, 1.5),
  gorillaSkin: (g, r) => { blocks(g, r, ['#4a6a20', '#5a7a28', '#3a5818', '#8a9a30'], 6); patches(g, r, ['#c0c040', '#2a3a10'], 30, 10, 30); },
  gorillaArm: (g, r) => { fill(g, '#6a8a28'); blocks(g, r, ['#5a7a22', '#7a9a30'], 8); g.fillStyle = '#1a2208'; for (let y = px(20); y < TEX; y += px(44)) g.fillRect(0, y, TEX, px(10)); g.fillStyle = '#d8d040'; for (let y = px(34); y < TEX; y += px(44)) g.fillRect(0, y, TEX, px(3)); },
  figRed: (g, r) => { blocks(g, r, ['#c01414', '#a01010', '#d82020'], 6); speckle(g, r, ['#400000'], 200, 2); },
  figGreen: (g, r) => { blocks(g, r, ['#1e8a2e', '#157022', '#28a03a'], 6); speckle(g, r, ['#052a0a'], 200, 2); },
  shadowBlack: (g, r) => { blocks(g, r, ['#050505', '#0a0a0a', '#000'], 8); speckle(g, r, ['#1a1a1a'], 80, 2); },
  whiteRed: (g, r) => { blocks(g, r, ['#eeeeee', '#dddddd', '#f8f8f8'], 6); g.fillStyle = '#c80000'; for (let y = 0; y < TEX; y += px(48)) g.fillRect(0, y, TEX, px(12)); speckle(g, r, ['#999'], 150, 2); },
  blueCreature: (g, r) => { blocks(g, r, ['#1a3acc', '#2a4ae0', '#102a9a', '#4a6af0'], 6); patches(g, r, ['#0a1050', '#8aa0ff'], 25, 8, 26); },
  skinPlayer: (g, r) => { scribble(g, r, '#c8c0b8', '#201818', 110, 1.3); g.strokeStyle = '#7a1a1a'; g.lineWidth = px(1); for (let i = 0; i < 18; i++) { g.beginPath(); let x = r() * TEX, y = r() * TEX; g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (r() - 0.5) * 40 * K; y += r() * 40 * K; g.lineTo(x, y); } g.stroke(); } },
  handGold: (g, r) => { blocks(g, r, ['#e8c030', '#d0a820', '#f8d850'], 6); speckle(g, r, ['#604800'], 150, 2); },
  handBlack: (g, r) => { blocks(g, r, ['#080808', '#141414', '#000'], 6); speckle(g, r, ['#333'], 80, 1); },

  // ---- from the reference videos (watched frame by frame)
  hatchY: (g, r) => { scribble(g, r, '#c4d238', '#1a2406', 170, 1.4); glyphs(g, r, '#c01010', 9); },
  hatchBlue: (g, r) => { scribble(g, r, '#14307a', '#9fc0ff', 150, 1.4); },
  glyphRed: (g, r) => { fill(g, '#d01010'); speckle(g, r, ['#700000', '#f04030'], 300, 2); glyphs(g, r, '#ffe0a0', 10); },
  bladeGlyph: (g, r) => { scribble(g, r, '#f0f0f0', '#202020', 70, 1.3); glyphs(g, r, '#b01018', 12); },
  hatchW: (g, r) => scribble(g, r, '#ececec', '#181818', 130, 1.4),
  flesh: (g, r) => { fill(g, '#b06a60'); patches(g, r, ['#8a3a3a', '#d09088', '#5a1a1a', '#c08070'], 60, 8, 30); g.strokeStyle = '#401018'; g.lineWidth = px(1); for (let i = 0; i < 30; i++) { g.beginPath(); let x = r() * TEX, y = r() * TEX; g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (r() - 0.5) * 50 * K; y += (r() - 0.3) * 50 * K; g.lineTo(x, y); } g.stroke(); } speckle(g, r, ['#300808', '#e8b0a0'], 200, 2); },
  concreteRust: (g, r) => { blocks(g, r, ['#3a3a38', '#2e2e2c', '#444240', '#262624'], 8); patches(g, r, ['#1a1a18', '#555450'], 40, 14, 44); streaks(g, r, ['#7a3a14', '#9a4a18', '#5a2a0e'], 70, 120, true, 3); streaks(g, r, ['#6a0808', '#8a1010', '#400404'], 36, 150, true, 2); speckle(g, r, ['#000', '#777'], 300, 1); },
  ballpit: (g, r) => { fill(g, '#06102a'); for (let i = 0; i < 380; i++) { g.fillStyle = choose(r, ['#2a4aff', '#20c040', '#e02020', '#f0d020', '#40c0ff', '#ffffff']); g.fillRect((r() * TEX) | 0, (r() * TEX) | 0, px(6), px(6)); } },
  carpetRoad: (g, r) => { fill(g, '#1a2ad0'); patches(g, r, ['#10209a', '#2a40f0'], 30, 20, 50); g.strokeStyle = '#30d0f0'; g.lineWidth = px(10); g.beginPath(); g.moveTo(0, TEX * 0.3); g.lineTo(TEX * 0.5, TEX * 0.3); g.lineTo(TEX * 0.5, TEX * 0.8); g.lineTo(TEX, TEX * 0.8); g.stroke(); g.strokeStyle = '#f0d820'; g.lineWidth = px(2); g.setLineDash([px(8), px(6)]); g.stroke(); g.setLineDash([]); g.fillStyle = '#e8e8ff'; for (let i = 0; i < 14; i++) g.fillRect(r() * TEX, r() * TEX, px(10 + r() * 14), px(10 + r() * 14)); g.fillStyle = '#e02020'; for (let i = 0; i < 6; i++) g.fillRect(r() * TEX, r() * TEX, px(12), px(8)); speckle(g, r, ['#fff', '#000'], 200, 2); },
  tealTile: (g, r) => { const s = px(32); for (let y = 0; y < TEX; y += s) for (let x = 0; x < TEX; x += s) { g.fillStyle = '#03323c'; g.fillRect(x, y, s, s); g.fillStyle = (x / s + y / s) & 1 ? '#0a7a8a' : '#0d9aa8'; g.fillRect(x + px(3), y + px(3), s - px(6), s - px(6)); g.fillStyle = '#18c0c8'; g.fillRect(x + px(8), y + px(8), s - px(16), s - px(16)); } },
  strata: (g, r) => { fill(g, '#b8a070'); streaks(g, r, ['#9a8458', '#d0b886', '#7a6844', '#c8b080'], 200, 140, false, 3); streaks(g, r, ['#3a4a1a', '#2a3a10', '#5a6a2a'], 60, 110, true, 3); speckle(g, r, ['#2a2010', '#e8d8a8'], 250, 2); },
  camo: (g, r) => { blocks(g, r, ['#5a5e52', '#7a8070', '#3e4638', '#9aa09a', '#2e3438', '#c8ccc8'], 16); speckle(g, r, ['#fff', '#000'], 250, 3); },
  clownFace: (g, r) => { scribble(g, r, '#efefef', '#202020', 110, 1.3); g.fillStyle = '#000'; for (const x of [0.28, 0.62]) { g.beginPath(); g.ellipse(TEX * (x + 0.05), TEX * 0.38, TEX * 0.1, TEX * 0.075, 0, 0, 7); g.fill(); } g.strokeStyle = '#000'; g.lineWidth = px(4); g.beginPath(); g.arc(TEX * 0.33, TEX * 0.3, TEX * 0.1, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.beginPath(); g.arc(TEX * 0.67, TEX * 0.3, TEX * 0.1, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.fillStyle = '#d81010'; g.beginPath(); g.arc(TEX / 2, TEX * 0.55, TEX * 0.075, 0, 7); g.fill(); g.strokeStyle = '#000'; g.beginPath(); g.arc(TEX / 2, TEX * 0.6, TEX * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); },
  skullFace: (g, r) => { scribble(g, r, '#d8dcec', '#10142a', 90, 1.2); g.fillStyle = '#000'; g.beginPath(); g.ellipse(TEX * 0.32, TEX * 0.4, TEX * 0.11, TEX * 0.14, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(TEX * 0.68, TEX * 0.4, TEX * 0.11, TEX * 0.14, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(TEX / 2, TEX * 0.78, TEX * 0.14, TEX * 0.12, 0, 0, 7); g.fill(); g.fillStyle = '#ddd'; for (let i = 0; i < 5; i++) g.fillRect(TEX * (0.4 + i * 0.04), TEX * 0.68, px(3), px(7)); g.fillStyle = '#000'; g.fillRect(TEX * 0.47, TEX * 0.55, px(5), px(9)); g.fillRect(TEX * 0.52, TEX * 0.55, px(5), px(9)); },
  gorillaFace: (g, r) => { fill(g, '#b8c830'); speckle(g, r, ['#202a06', '#e0e860'], 300, 2); g.fillStyle = '#000'; g.fillRect(TEX * 0.12, TEX * 0.3, TEX * 0.76, TEX * 0.14); g.fillStyle = '#e8e8c0'; g.fillRect(TEX * 0.25, TEX * 0.35, TEX * 0.1, px(4)); g.fillRect(TEX * 0.65, TEX * 0.35, TEX * 0.1, px(4)); g.strokeStyle = '#300'; g.lineWidth = px(5); g.beginPath(); g.arc(TEX / 2, TEX * 0.55, TEX * 0.2, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke(); g.fillStyle = '#c01010'; g.fillRect(TEX * 0.4, TEX * 0.7, TEX * 0.2, px(8)); },
  maw: (g, r) => { fill(g, '#a85a52'); patches(g, r, ['#7a2a2a', '#c88078'], 40, 10, 34); g.fillStyle = '#100000'; g.beginPath(); g.ellipse(TEX / 2, TEX * 0.64, TEX * 0.4, TEX * 0.22, 0, 0, 7); g.fill(); g.fillStyle = '#e8e0c0'; for (let i = 0; i < 12; i++) { g.fillRect(TEX * (0.14 + i * 0.062), TEX * 0.46, px(6), px(14 + r() * 10)); g.fillRect(TEX * (0.14 + i * 0.062), TEX * 0.76, px(6), -px(10 + r() * 10)); } g.fillStyle = '#f0f0f0'; for (const [x, y, s] of [[0.22, 0.22, 0.09], [0.6, 0.16, 0.12], [0.42, 0.3, 0.06]]) { g.beginPath(); g.arc(TEX * x, TEX * y, TEX * s, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(TEX * (x + 0.01), TEX * (y + 0.02), TEX * s * 0.45, 0, 7); g.fill(); g.fillStyle = '#f0f0f0'; } },
  // ---- placeholders
  missing: (g) => { const s = TEX / 8; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) & 1 ? '#000' : '#ff00ff'; g.fillRect(x * s, y * s, s, s); } },
  untextured: (g) => { grid(g, '#808080', '#a0a0a0', 4, 1); },
};

export function tex(name) {
  if (cache.has(name)) return cache.get(name);
  const def = DEFS[name] || DEFS.missing; // unknown name => the classic missing-texture checker
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  let seed = 0; for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  def(g, mulberry32(seed || 1));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.size = TEX;
  cache.set(name, t);
  return t;
}

/** Dynamic square text texture (also TEX x TEX). Returns {texture, draw(lines, opts)}. */
export function textTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  const draw = (lines, { bg = '#101018', fg = '#ffffff', accent = null } = {}) => {
    g.fillStyle = bg; g.fillRect(0, 0, TEX, TEX);
    if (accent) { g.fillStyle = accent; g.fillRect(0, 0, TEX, px(8)); g.fillRect(0, TEX - px(8), TEX, px(8)); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      let size = px(54);
      g.font = `bold ${size}px monospace`;
      while (g.measureText(ln).width > TEX * 0.92 && size > 8) { size -= 2; g.font = `bold ${size}px monospace`; }
      g.fillText(ln, TEX / 2 + (Math.random() < 0.02 ? px(6) : 0), TEX * ((i + 1) / (n + 1)));
    });
    t.needsUpdate = true;
  };
  return { texture: t, draw };
}

export function listTextures() { return Object.keys(DEFS); }
