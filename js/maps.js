// The 8 zones from the reference video. All textures 256x256 (see textures.js). Every map is: terrain/rooms + solids + sky + entities + portal.
import * as THREE from 'three';
import { MapBuilder } from './world.js';
import { mat, basic, boxGeo } from './materials.js';
import { textTexture } from './textures.js';
import { smooth, mulberry32 } from './util.js';

const P = (x, y, z) => new THREE.Vector3(x, y, z);

function signPlane(b, x, y, z, ry, size, lines, style, animate) {
  const tt = textTexture(); tt.draw(lines, style);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tt.texture, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; b.group.add(m);
  if (animate) { let n = 0; b.updaters.push((dt, t) => { n += dt; if (n > 0.18) { n = 0; tt.draw(animate(), style); } }); }
  return m;
}

// =============================================================================================
// 1. GRASSY FIELD & CREATURES
function field() {
  const b = new MapBuilder(), r = mulberry32(11);
  const h = (x, z) => (1.4 * Math.sin(x * 0.045) * Math.cos(z * 0.037) + 0.7 * Math.sin(x * 0.11 + z * 0.08) + 0.35 * Math.sin(z * 0.21)) * smooth(10, 28, Math.hypot(x, z));
  b.setGround(h);
  b.terrain(260, 76, h, 'grass', (x, z) => {
    const n = Math.sin(x * 0.07) * Math.sin(z * 0.06) + (Math.random() - 0.5) * 0.35;
    if (n > 0.45) return [1.2, 1.15, 0.55];   // yellow-green patches
    if (n < -0.45) return [0.7, 0.62, 0.4];   // olive / brownish
    return [0.9 + Math.random() * 0.25, 1, 0.9];
  }, 6);
  for (let i = 0; i < 80; i++) { const x = (r() - 0.5) * 220, z = (r() - 0.5) * 220; if (Math.hypot(x, z) < 14 || (Math.abs(x) < 4 && z < 0 && z > -70)) continue; b.tree(x, z, 3.5 + r() * 3); }
  b.portal.set(0, h(0, -70) + 1.5, -70);
  b.entity('redgreen', 14, -22); b.entity('gorilla', -30, -50); b.entity('gorilla', 36, -38, { mode: 'idle' });
  for (let i = 0; i < 4; i++) b.entity('tiny', -60 + i * 40, -95 - (i % 2) * 14);
  b.placeholder(6, h(6, 4) + 1.2, 4);
  Object.assign(b.meta, {
    name: 'GRASSY FIELD', sky: 'sky_field', fog: [0x9cb890, 18, 130], hemi: [0xbfd8ff, 0x405020, 2.1], music: 'field', portalColor: 0x44ff66,
    captions: ['the grass remembers where you step', 'where\'s the other guy go', 'guys why you looking at me like that the hell', 'red and green. red and green. red and green.', 'it has too many arms'],
    tint: [1, 1, 0.9, 0.0], spawn: [0, 0],
  });
  return b;
}

// =============================================================================================
// 2. CHUNKY INDOOR ROOMS & HALLWAYS
function rooms() {
  const b = new MapBuilder(), H = 3.2;
  const room = (x0, z0, x1, z1, gaps, tex = 'concreteRust') => {
    b.wall('x', z0, x0, x1, H, gaps.N || [], tex); b.wall('x', z1, x0, x1, H, gaps.S || [], tex);
    b.wall('z', x0, z0, z1, H, gaps.W || [], tex); b.wall('z', x1, z0, z1, H, gaps.E || [], tex);
    b.boxMM(x0 - 0.15, H, z0 - 0.15, x1 + 0.15, H + 0.3, z1 + 0.15, 'ceilGrey');
    b.floorDeco(x0, z0, x1, z1, 'concreteRust', 0.02, 2);
  };
  const hall = (axis, fixedLo, fixedHi, a0, a1, tex = 'concreteRust') => {
    if (axis === 'z') { b.wall('z', fixedLo, a0, a1, H, [], tex); b.wall('z', fixedHi, a0, a1, H, [], tex); b.boxMM(fixedLo, H, a0, fixedHi, H + 0.3, a1, 'ceilGrey'); b.floorDeco(fixedLo, a0, fixedHi, a1, 'concreteRust', 0.02, 2); }
    else { b.wall('x', fixedLo, a0, a1, H, [], tex); b.wall('x', fixedHi, a0, a1, H, [], tex); b.boxMM(a0, H, fixedLo, a1, H + 0.3, fixedHi, 'ceilGrey'); b.floorDeco(a0, fixedLo, a1, fixedHi, 'concreteRust', 0.02, 2); }
  };
  b.setGround((x, z) => 0);
  b.floorDeco(-60, -70, 40, 40, 'doorDark', -0.02, 8); // endless dark outside
  room(-5, -5, 5, 5, { N: [[-1.2, 1.2]] });
  hall('z', -1.2, 1.2, -20, -5);
  room(-7, -33, 7, -20, { S: [[-1.2, 1.2]], W: [[-28, -25.8]] });
  hall('x', -28, -25.8, -22, -7);
  room(-32, -34, -22, -20, { E: [[-28, -25.8]] });
  // dark doorways painted on walls (non-solid)
  [[-4.85, 1.1, 2.5, Math.PI / 2], [4.85, 1.1, -2, -Math.PI / 2], [6.85, 1.1, -24, -Math.PI / 2], [-31.85, 1.1, -22, Math.PI / 2]].forEach(([x, y, z, ry]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2), mat('doorDark', { side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; b.group.add(m);
  });
  const l1 = b.light(0xff8a3a, 14, 0, 2.5, 0, 14), l2 = b.light(0xff6a20, 14, 0, 2.5, -27, 16), l3 = b.light(0xff9a50, 12, -27, 2.5, -27, 14);
  b.updaters.push((dt, t) => { l1.intensity = 12 + Math.sin(t * 7) * 3 * (Math.random() > 0.9 ? 3 : 1); l2.intensity = 12 + (Math.random() > 0.97 ? -10 : 0); });
  b.portal.set(-29, 1.5, -27);
  b.entity('clown', 0, -14, { mode: 'stalk' }); b.entity('shadow', 5, -31, { mode: 'stalk' }); b.entity('whitered', -27, -30, { mode: 'stalk', speed: 1.1 });
  b.placeholder(0, 1.4, -2.5);
  Object.assign(b.meta, {
    name: 'CHUNKY ROOMS', sky: null, fog: [0x120a06, 8, 40], hemi: [0xb08070, 0x402820, 3.0], music: 'rooms', portalColor: 0xff7a20,
    captions: ['the door was not here before', 'where\'s the other guy go', 'what is this what the hell', 'do not look away from the hallway', 'it is smiling'],
    tint: [0.8, 0.4, 0.35, 0.08], spawn: [0, 2],
  });
  return b;
}

// =============================================================================================
// 3. RED CORRIDOR & TALL RED TOWER
function tower() {
  const b = new MapBuilder(), H = 3.2, TZ = -88;
  const h = (x, z) => 3.0 * Math.sin(x * 0.09) * Math.cos(z * 0.07) * smooth(-52, -75, z) * smooth(8, 30, Math.hypot(x, z - TZ));
  b.setGround(h);
  b.terrain(300, 80, h, 'camo', (x, z) => { const v = 0.8 + Math.random() * 0.4; return [v, v, v]; }, 6);
  // corridor
  b.wall('z', -2, -4, -46, H, [], 'redCorr'); b.wall('z', 2, -4, -46, H, [], 'redCorr');
  b.wall('x', -4, -2, 2, H, [], 'redCorr');
  b.boxMM(-2.3, H, -46, 2.3, H + 0.3, -4, 'redCorr');
  b.floorDeco(-2, -46, 2, -4, 'redCorr', 0.03, 2);
  const rl = [-8, -20, -32, -44].map((z) => b.light(0xff2010, 9, 0, 2.6, z, 14));
  b.updaters.push((dt, t) => rl.forEach((l, i) => (l.intensity = 8 + Math.sin(t * 3 + i * 2) * 3 + (Math.random() > 0.98 ? -8 : 0))));
  // tower: 4 legs, rungs every 2m on every face, scaffold slabs alternating sides every 3.5m
  const T = 28, S = 3.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.boxMM(sx * S - 0.3, -1, TZ + sz * S - 0.3, sx * S + 0.3, T, TZ + sz * S + 0.3, 'redMetal', { tile: 3 });
  for (let y = 2; y < T; y += 2) {
    b.boxMM(-S, y, TZ - S - 0.15, S, y + 0.25, TZ - S + 0.15, 'redMetal'); b.boxMM(-S, y, TZ + S - 0.15, S, y + 0.25, TZ + S + 0.15, 'redMetal');
    b.boxMM(-S - 0.15, y, TZ - S, -S + 0.15, y + 0.25, TZ + S, 'redMetal'); b.boxMM(S - 0.15, y, TZ - S, S + 0.15, y + 0.25, TZ + S, 'redMetal');
  }
  for (let i = 1; i <= 7; i++) { const y = i * 3.5, sd = i % 2 ? -1 : 1; b.boxMM(sd * 2.4 - 1.5, y, TZ - 3.1, sd * 2.4 + 1.5, y + 0.3, TZ + 3.1, 'redMetal'); }
  // top platform + portal
  b.boxMM(-4.2, T, TZ - 4.2, 4.2, T + 0.4, TZ + 4.2, 'redMetal');
  // decorative diagonal bracing (visual only, rotated, no collider)
  for (let y = 0; y < T - 4; y += 4) for (const sd of [-1, 1]) { const m = new THREE.Mesh(boxGeo(0.14, 5.6, 0.14, 1), mat('redMetal')); m.position.set(sd * S, y + 2, TZ + S + 0.2); m.rotation.x = sd * 0.8; b.group.add(m); const m2 = m.clone(); m2.position.z = TZ - S - 0.2; b.group.add(m2); }
  b.portal.set(0, T + 1.9, TZ);
  b.entity('shadow', 8, -70, { mode: 'stalk', speed: 1.3 });
  b.placeholder(0, 1.5, -6);
  Object.assign(b.meta, {
    name: 'RED CORRIDOR + TOWER', sky: 'sky_red', fog: [0x5a3a3a, 10, 110], hemi: [0xff4a3a, 0x303030, 1.8], music: 'red', portalColor: 0xff3030,
    captions: ['climb', 'what is this what the hell', 'the tower was here before the ground', 'do not look down (collider missing)'],
    tint: [1, 0.25, 0.2, 0.14], spawn: [0, -6],
  });
  return b;
}

// =============================================================================================
// 4. CLIFF / GRASS LEDGE & RED OBJECT
function cliff() {
  const b = new MapBuilder(), r = mulberry32(44);
  const h = (x, z) => 0.5 * Math.sin(x * 0.12) * Math.cos(z * 0.1) * smooth(6, 22, Math.hypot(x, z));
  b.setGround(h);
  b.terrain(260, 60, h, 'dirtTan', (x, z) => { const n = Math.sin(x * 0.2) * Math.sin(z * 0.17); return n > 0.5 ? [0.9, 1.1, 0.6] : [0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.2, 0.85]; }, 5);
  b.boxMM(-40, -1, -80, 40, 9, -30, 'strata', { tile: 4 });
  for (let x = -40; x < 40; x += 3.2) if (x < -9 || x > 3) b.boxMM(x, 9.4, -33.5, x + 3.2, 11.0, -30.6, 'leaf', { tile: 1.5 });
  b.boxMM(-40, 9, -80, 40, 9.4, -30, 'grass', { tile: 5 });
  // stepping rocks up the cliff face (each ~2.3m higher)
  b.boxMM(-14, -1, -30, -9, 2.4, -26, 'dirtTan', { tile: 2 }); b.boxMM(-9, -1, -30, -4, 4.8, -27.8, 'dirtTan', { tile: 2 }); b.boxMM(-4, -1, -30, 1, 7.1, -28.5, 'dirtTan', { tile: 2 });
  // jagged red chunk
  const g = new THREE.IcosahedronGeometry(1.4, 0); const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * (0.7 + r() * 0.6), pos.getY(i) * (1.2 + r() * 0.8), pos.getZ(i) * (0.7 + r() * 0.6));
  g.computeVertexNormals();
  const chunk = new THREE.Mesh(g, mat('redChunk')); chunk.position.set(12, h(12, -12) + 1.5, -12); chunk.rotation.set(0.3, 0.8, 0.2); b.group.add(chunk);
  b.solids.push({ min: P(10.8, h(12, -12), -13.2), max: P(13.2, h(12, -12) + 3, -10.8) });
  for (let i = 0; i < 20; i++) { const x = -38 + r() * 76, z = -34 - r() * 40; b.tree(x, z, 3.5 + r() * 2.5, { y0: 9.4 }); }
  b.portal.set(0, 9.4 + 1.5, -50);
  b.entity('gorilla', -10, -12, { mode: 'chase', speed: 1.7 }); b.entity('tiny', 30, -10); b.entity('tiny', -30, -20);
  b.placeholder(-6, 1.0, 6);
  Object.assign(b.meta, {
    name: 'CLIFF LEDGE', sky: 'sky_dusk', fog: [0xd8b890, 20, 140], hemi: [0xffe0b8, 0x604020, 2.0], music: 'cliff', portalColor: 0x66ff88,
    captions: ['the red thing was not on the map', 'I see it', 'back up', 'it follows by arms, not by legs'],
    tint: [1, 0.85, 0.6, 0.08], spawn: [0, 4],
  });
  return b;
}

// =============================================================================================
// 5. BLACK & WHITE (GREYSCALE)
function mono() {
  const b = new MapBuilder(), r = mulberry32(55);
  const h = (x, z) => 0.8 * Math.sin(x * 0.1) * Math.cos(z * 0.08) * smooth(6, 25, Math.hypot(x, z));
  b.setGround(h);
  b.terrain(260, 60, h, 'monoGround', (x, z) => { const v = 0.8 + Math.random() * 0.35; return [v, v, v]; }, 5);
  b.boxMM(-45, -1, -31, 45, 4.1, -29.5, 'monoStone', { tile: 3 });      // retaining wall (front face)
  b.boxMM(-45, -1, -75, 45, 4, -31, 'monoStone', { tile: 4 });           // ridge body
  b.boxMM(-45, 4, -75, 45, 4.3, -29.5, 'monoGround', { tile: 5 });       // ridge top
  // stairs on the right: 3 rising blocks against the wall
  b.boxMM(24, -1, -29.5, 30, 1.4, -26, 'monoStone'); b.boxMM(30, -1, -29.5, 36, 2.8, -27.2, 'monoStone'); b.boxMM(36, -1, -29.5, 42, 4.2, -28.2, 'monoStone');
  for (let i = 0; i < 26; i++) b.tree(-42 + r() * 84, -33 - r() * 38, 4 + r() * 3, { trunkTex: 'monoTrunk', leafTex: 'monoLeaf', y0: 4.3 });
  b.portal.set(0, 4.3 + 1.5, -70);
  b.entity('sketch', -8, -18, { mode: 'stalk', speed: 3.4 });
  b.placeholder(4, 1.2, 5);
  Object.assign(b.meta, {
    name: 'BLACK & WHITE', sky: 'sky_mono', fog: [0x909090, 10, 95], hemi: [0xffffff, 0x404040, 1.9], music: 'mono', portalColor: 0xffffff,
    captions: ['it runs when you blink', 'guys why you looking at me like that the hell', 'on all fours. on all fours.', 'colour.dll not found'],
    tint: [1, 1, 1, 0.0], spawn: [0, 4],
  });
  return b;
}

// =============================================================================================
// 6. BRIGHT PATTERNED CORRIDOR ("777 TOYS")
function toys() {
  const b = new MapBuilder(), H = 3.2, L = -64;
  b.setGround(() => 0);
  b.wall('z', -1.75, 3, L, H, [], 'wallGreyPurple'); b.wall('z', 1.75, 3, L, H, [], 'wallGreyPurple'); b.wall('x', 3, -1.75, 1.75, H, [], 'wallGreyPurple'); b.wall('x', L, -1.75, 1.75, H, [], 'wallGreyPurple');
  b.boxMM(-2, H, L, 2, H + 0.3, 3, 'purpleCeil'); b.floorDeco(-1.75, L, 1.75, 3, 'carpetRoad', 0.02, 2.5);
  b.floorDeco(-1.5, -30, 1.5, -22, 'ballpit', 0.05, 2); b.boxMM(-1.75, 0, -30.3, 1.75, 0.4, -30, 'wood'); b.boxMM(-1.75, 0, -22, 1.75, 0.4, -21.7, 'wood');
  const texts = [['7/7 toys'], ['toyman', 'require', 'toy'], ['Ему это', 'нужно'], ['0/7 toys'], ['777', 'toys'], ['ТОЙМАН', 'ТРЕБУЕТ', 'ИГРУШКУ']];
  const styles = [{ bg: '#e8c820', fg: '#1a1a80', accent: '#c01818' }, { bg: '#1f3fbf', fg: '#ffe040', accent: '#7a2fa0' }, { bg: '#7a2fa0', fg: '#ffffff', accent: '#e8c820' }, { bg: '#c01818', fg: '#ffffff', accent: '#1f3fbf' }];
  for (let i = 0; i < 12; i++) {
    const z = -4 - i * 5, side = i % 2 ? 1 : -1, tx = texts[i % texts.length];
    signPlane(b, side * 1.72, 1.6, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 1.4, tx, styles[i % styles.length], i % 3 === 0 ? () => tx.map((s) => (Math.random() < 0.25 ? s.split('').map((c) => (Math.random() < 0.3 ? '#%@?'[Math.floor(Math.random() * 4)] : c)).join('') : s)) : null);
  }
  const bl = b.light(0x4060ff, 18, 0, 2.6, -20, 30), pl = b.light(0xb040ff, 12, 0, 2.6, -45, 30);
  b.updaters.push((dt, t) => { bl.color.setHSL(0.62 + Math.sin(t * 0.7) * 0.08, 1, 0.5); bl.intensity = 14 + Math.sin(t * 5) * 4; pl.intensity = 10 + (Math.random() > 0.96 ? 12 : 0); });
  b.portal.set(0, 1.5, L + 3);
  b.entity('blue', 0, -42, { mode: 'chase', speed: 1.15 }); b.entity('face', 0, -22, { mode: 'stalk', speed: 1.5 }); b.entity('clown', 0, -12, { mode: 'stalk', speed: 1.0 });
  b.placeholder(0, 1.2, -3);
  Object.assign(b.meta, {
    name: '777 TOYS', sky: null, fog: [0x201a50, 4, 40], hemi: [0x9a90ff, 0x302860, 1.6], music: 'toys', portalColor: 0x40a0ff,
    captions: ['toyman require toy', 'Ему это нужно', 'oh my god what is that', 'it\'s behind you run', 'yo hello is anyone there'],
    tint: [0.5, 0.5, 1, 0.16], spawn: [0, 0], squares: 0.6,
  });
  return b;
}

// =============================================================================================
// 7. DARK VOID WITH CYAN GRID & COORDINATES
function voidGrid() {
  const b = new MapBuilder();
  b.setGround(() => -Infinity);
  const plat = (x0, y0, z0, x1, y1, z1) => b.boxMM(x0, y0, z0, x1, y1, z1, 'tealTile', { tile: 6 });
  plat(-8, -1, -8, 8, 0, 8);                                            // start grid floor
  const pts = [[0, 1.0, -13], [-4, 2.2, -19], [1, 3.4, -25], [6, 4.6, -31], [1, 5.8, -37], [-5, 7.0, -43], [0, 8.2, -49], [5, 9.4, -55]];
  pts.forEach(([x, y, z]) => plat(x - 2, y - 0.4, z - 2, x + 2, y, z + 2));
  b.boxMM(-4, 10.2, -66, 4, 10.7, -58, 'redChunk');                        // red ledge above
  b.portal.set(0, 12, -62);
  // floating red shape (decor)
  const shape = new THREE.Mesh(new THREE.OctahedronGeometry(2.5, 0), mat('redChunk')); shape.position.set(-12, 14, -50); b.group.add(shape);
  b.updaters.push((dt, t, game) => {
    shape.rotation.y = t * 0.5; shape.rotation.x = t * 0.3;
    const p = game.rig.position, c = game.camera.position;
    game.captions.extra = `2/3  X:${(p.x + c.x).toFixed(1)} Y:${(p.y + c.y).toFixed(1)} Z:${(p.z + c.z).toFixed(1)}`;
    if (game.rig.position.y + game.camera.position.y < -22) game.respawn('you fell out of the grid');
  });
  b.entity('tiny', 4, -13, { y: 1.0, mode: 'idle' }); b.entity('tiny', -5, -37, { y: 6.8, mode: 'idle' });
  b.placeholder(-3, 1.2, -2);
  Object.assign(b.meta, {
    name: 'VOID GRID', sky: null, fog: [0x000208, 20, 90], hemi: [0x40a0c0, 0x001020, 1.8], music: 'void', portalColor: 0xffd040,
    captions: ['yo hello is anyone there', 'the hell am I looking at', 'move your hand to continue', 'instruction missing'],
    tint: [0.3, 0.8, 1, 0.1], spawn: [0, 0], spawnY: 0, handTint: ['handGold', 'handBlack'], squares: 1.6, onLeave: (game) => (game.captions.extra = ''),
  });
  return b;
}

// =============================================================================================
// 8. DARK BOOKSHELF ROOM & SKETCHY FIGURE
function library() {
  const b = new MapBuilder(), H = 11;
  b.setGround(() => 0);
  b.wall('x', -10, -10, 10, H, [], 'wood'); b.wall('x', 10, -10, 10, H, [], 'wood'); b.wall('z', -10, -10, 10, H, [], 'wood'); b.wall('z', 10, -10, 10, H, [], 'wood');
  b.boxMM(-10.3, H, -10.3, 10.3, H + 0.3, 10.3, 'wood'); b.floorDeco(-10, -10, 10, 10, 'darkFloor', 0.02, 3);
  const shelf = (x0, z0, x1, z1, hh) => b.boxMM(x0, 0, z0, x1, hh, z1, 'books', { tile: 2.4 });
  // north wall: three ascending towers of shelves (a stair of books to the portal)
  shelf(-9.5, -9.6, -6.5, -8.0, 3.0); shelf(-6.5, -9.6, -3.5, -8.0, 5.0); shelf(-3.5, -9.6, -0.5, -8.0, 7.0); shelf(-0.5, -9.6, 3, -8, 9.0);
  shelf(-9.7, -6, -8.2, 6, 3.4); shelf(8.2, -6, 9.7, 6, 3.4);           // side walls
  shelf(-4, -3, -2.6, 5, 2.8); shelf(2.6, -3, 4, 5, 2.8); shelf(-1, 3.5, 1, 4.8, 2.0); // rows in the middle
  for (const [x, y, z] of [[-8, 3.5, 5], [8, 3.5, -4], [-3, 3.0, 4], [3, 3.0, -2]]) {
    const lamp = new THREE.Mesh(boxGeo(0.3, 0.25, 0.3, 1), basic(null, { color: 0xffd070 })); lamp.position.set(x, y, z); b.group.add(lamp);
  }
  const l1 = b.light(0xffb060, 30, -8, 4.6, 5, 22), l2 = b.light(0xffa040, 26, 8, 4.6, -4, 22); b.light(0xffc080, 22, 0, 6.5, 0, 26);
  b.updaters.push((dt, t) => { l1.intensity = 28 + Math.sin(t * 9) * 3 + (Math.random() > 0.97 ? -20 : 0); });
  b.portal.set(1.2, 9 + 1.9, -8.8);
  b.entity('sketchRed', 7, 6, { mode: 'stalk', speed: 1.3 }); b.entity('maw', -6, 4, { mode: 'stalk', speed: 1.1 });
  b.placeholder(0, 1.2, 0);
  Object.assign(b.meta, {
    name: 'LIBRARY', sky: null, fog: [0x0a0604, 8, 44], hemi: [0xd09070, 0x402818, 3.2], music: 'library', portalColor: 0xffffff, loops: true,
    captions: ['it is reading you', 'the books have no words. only the figure does.', 'it was a sketch. now it is behind you.', 'END OF BUILD. TODO: ending.'],
    tint: [1, 0.75, 0.5, 0.1], spawn: [0, 5],
  });
  return b;
}

export const MAPS = [field, rooms, tower, cliff, mono, toys, voidGrid, library];
export const MAP_NAMES = ['1 GRASSY FIELD', '2 CHUNKY ROOMS', '3 RED CORRIDOR + TOWER', '4 CLIFF LEDGE', '5 BLACK & WHITE', '6 777 TOYS', '7 VOID GRID', '8 LIBRARY'];
