// Headless smoke test (needs Playwright + Chromium installed). Usage: node test/smoke.mjs [outDir]
// Loads the game, visits all 8 maps, screenshots each, checks for console errors, and proves arm-push locomotion moves the rig.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(process.env.NODE_PATH || '/usr/lib/node_modules', 'playwright'))); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, 'test', 'out')); fs.mkdirSync(out, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/index.html'; fs.readFile(path.join(root, p), (e, d) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }).end(d); }); });
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/?nosw`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('console', (m) => { if (/GPU stall|GL Driver Message/i.test(m.text())) return; if (m.type() === 'error' || m.type() === 'warning' && /THREE|shader|WebGL/i.test(m.text())) errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

let fails = 0; const check = (name, ok, extra = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) fails++; };

await page.goto(url); await page.waitForTimeout(1500);
await page.mouse.click(400, 300); await page.waitForTimeout(500);
check('menu visible after wake click', await page.evaluate(() => getComputedStyle(document.getElementById('menu')).display !== 'none'));
check('audio context running (music while deciding)', await page.evaluate(() => window.__game.audio.ctx && window.__game.audio.ctx.state === 'running'), await page.evaluate(() => window.__game.audio.ctx && window.__game.audio.ctx.state));
await page.screenshot({ path: path.join(out, '00-menu.png') });
await page.evaluate(() => window.__game.enterDesktop()); await page.waitForTimeout(500);

for (let i = 0; i < 8; i++) {
  await page.evaluate((i) => { const g = window.__game; g.loadMap(i); g.fadeV = 0; g.fadeTo = 0; }, i);
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => {
    const g = window.__game;
    return { name: g.mapB.meta.name, solids: g.world.solids.length, ents: g.entities.length, y: +(g.rig.position.y + g.camera.position.y).toFixed(2), music: g.audio.presetName, notes: g.audio.stats.notes, tex: [...new Set(Object.values({}).concat([]))] };
  });
  await page.evaluate(() => { const g = window.__game; g.glitchEnd = 0; });
  await page.screenshot({ path: path.join(out, `map${i + 1}.png`) });
  check(`map ${i + 1} ${info.name}`, info.solids > 0 || i === 0, `solids=${info.solids} entities=${info.ents} headY=${info.y} music=${info.music}`);
}

// texture resolution: every generated texture must be TEXxTEX
const texs = await page.evaluate(async () => { const m = await import('/js/textures.js'); const names = m.listTextures(); return names.map((n) => { const t = m.tex(n); return [n, t.image.width, t.image.height]; }); });
check(`all ${texs.length} textures are 256x256`, texs.every(([, w, h]) => w === 256 && h === 256), texs.filter(([, w, h]) => w !== 256 || h !== 256).join(';'));

// locomotion: arm strokes on the field must move you horizontally; jump must raise you
await page.evaluate(() => { const g = window.__game; g.loadMap(0); g.fadeV = 0; g.desk.assist = false; g.entities.forEach((e) => (e.speed = 0)); g.desk.yaw = 0; g.desk.pitch = -0.7; });
await page.waitForTimeout(1500); // settle onto the ground
const settle = await page.evaluate(() => { const g = window.__game; return { y: g.head.y, grounded: g.loco.grounded, ground: g.world.ground(0, 0) }; });
check('player settles on the ground (head ~0.85m above)', settle.grounded && Math.abs(settle.y - settle.ground - 0.85) < 0.25, JSON.stringify(settle));
const p0 = await page.evaluate(() => window.__game.head.clone());
for (let k = 0; k < 6; k++) { await page.evaluate((k) => window.__game.desk.stroke(k % 2), k); await page.waitForTimeout(800); }
const p1 = await page.evaluate(() => window.__game.head.clone());
const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
check('6 arm strokes move the player along the ground', moved > 1.0, `moved ${moved.toFixed(2)}m`);
await page.evaluate(() => { const g = window.__game; g.desk.pitch = 0; g.desk.jump = true; });
let maxY = -9; for (let k = 0; k < 24; k++) { await page.waitForTimeout(50); maxY = Math.max(maxY, await page.evaluate(() => window.__game.head.y)); }
check('jump (both arms slam) launches the player upward', maxY - p1.y > 1.2, `rise ${(maxY - p1.y).toFixed(2)}m`);

// portal -> next map transition really switches maps
await page.evaluate(() => { const g = window.__game; g.loadMap(0); g.fadeV = 0; g.loco.teleport(g.portal.group.position.clone().add({ x: 0, y: -0.85 - 0.2, z: 1.5, isVector3: false }).constructor === Object ? g.portal.group.position.clone() : g.portal.group.position.clone()); });
await page.evaluate(() => { const g = window.__game; const p = g.portal.group.position; g.rig.position.set(p.x, p.y - 1.6, p.z); });
await page.waitForTimeout(3500);
check('touching the portal transitions to map 2', (await page.evaluate(() => window.__game.mapIndex)) === 1);

await page.screenshot({ path: path.join(out, 'final.png') });
check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close(); server.close();
console.log(fails ? `\n${fails} FAILED` : '\nSMOKE TEST PASSED');
process.exit(fails ? 1 : 0);
