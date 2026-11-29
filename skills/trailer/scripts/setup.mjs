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
// Agent sandboxes (Codex, for one) block downloads and writes outside the project.
const blocked = (why) => {
  console.error(`\nSetup could not finish: ${why}`);
  console.error('If an agent sandbox is on, allow this one command to run outside it, or run it yourself in a terminal:');
  console.error(`  node "${path.resolve(process.argv[1])}"`);
  console.error('It is needed once. After that, everything works inside the sandbox with no network.');
  process.exit(1);
};
try {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'repo-trailer-cache', private: true }, null, 2));
} catch (e) { blocked(`cannot write to ${dir} (${e.code})`); }

const run = (args) => {
  const win = process.platform === 'win32';
  const r = spawnSync(win ? 'npm.cmd' : 'npm', args, { cwd: dir, stdio: 'inherit', shell: win });
  if (r.status !== 0) blocked('the download failed');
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
