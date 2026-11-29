#!/usr/bin/env node
// One-time setup. Installs pinned renderer packages into the user cache.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PINNED, FFMPEG_PIN, cacheDir, systemFfmpeg, missing } from './lib/deps.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 11)) {
  console.error(`Node 20.11 or newer is needed (found ${process.version}).`);
  process.exit(1);
}
if (process.argv.includes('--check')) {
  const m = missing();
  console.log(m.length ? `missing: ${m.join(', ')}` : 'ready');
  process.exit(m.length ? 1 : 0);
}
if (!missing().length) { console.log('ready'); process.exit(0); }

const dir = cacheDir();
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'repo-trailer-cache', private: true }, null, 2));

const run = (args) => {
  const win = process.platform === 'win32';
  const r = spawnSync(win ? 'npm.cmd' : 'npm', args, { cwd: dir, stdio: 'inherit', shell: win });
  if (r.status !== 0) { console.error(`\nnpm failed. Nothing outside ${dir} was changed.`); process.exit(1); }
};
const spec = (o) => Object.entries(o).map(([n, v]) => `${n}@${v}`);
const base = ['install', '--no-audit', '--no-fund', '--loglevel=error', '--save-exact'];

console.log(`Installing the renderer into ${dir}`);
run([...base, '--ignore-scripts', ...spec(PINNED)]);
if (!systemFfmpeg()) {
  console.log('No ffmpeg with H.264 found, so downloading one (about 80 MB, used only by this skill)');
  run([...base, ...spec(FFMPEG_PIN)]);
}
const left = missing();
if (left.length) {
  console.error(`Still missing: ${left.join(', ')}.${left.includes('ffmpeg') ? ' Install ffmpeg with your package manager and run setup again.' : ''}`);
  process.exit(1);
}
console.log('ready');
