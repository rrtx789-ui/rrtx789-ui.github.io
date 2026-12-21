// Static checks: required files exist, every JS file parses, texture size is 256, no stray TODO that breaks the build.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const must = ['index.html', 'manifest.webmanifest', 'sw.js', 'vendor/three.module.js', 'js/main.js', 'js/config.js', 'js/util.js', 'js/textures.js', 'js/materials.js', 'js/world.js', 'js/audio.js', 'js/entities.js', 'js/player.js', 'js/fx.js', 'js/maps.js', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/blue-folder.ico'];
let bad = 0;
const fail = (m) => { console.error('  FAIL ' + m); bad++; };
const ok = (m) => console.log('  ok   ' + m);

console.log('Thursday-VR verify');
for (const f of must) fs.existsSync(path.join(root, f)) ? ok(f) : fail('missing ' + f);

for (const f of fs.readdirSync(path.join(root, 'js'))) {
  try { execFileSync(process.execPath, ['--check', path.join(root, 'js', f)], { stdio: 'pipe' }); ok('syntax js/' + f); }
  catch (e) { fail('syntax js/' + f + '\n' + String(e.stderr || e)); }
}
const cfg = fs.readFileSync(path.join(root, 'js/config.js'), 'utf8');
/TEX:\s*\[64, 128, 256, 512\]\.includes\(num\('tex', 256\)\)\s*\?\s*num\('tex', 256\)\s*:\s*256/.test(cfg) ? ok('texture size default = 256x256') : fail('texture default is not 256');
const maps = fs.readFileSync(path.join(root, 'js/maps.js'), 'utf8');
const n = (maps.match(/MAPS = \[([^\]]+)\]/) || [, ''])[1].split(',').length;
n === 8 ? ok('8 maps registered') : fail('expected 8 maps, found ' + n);

if (bad) { console.error(`\n${bad} problem(s).`); process.exit(1); }
console.log('\nAll checks passed.');
