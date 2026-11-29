// Dependencies live in a user cache, not in the skill folder: skill folders are
// often copied, synced or read-only, and nobody wants node_modules in them.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PINNED = {
  '@napi-rs/canvas': '1.1.1',
  '@fontsource/cinzel': '5.3.0',
  '@fontsource/anton': '5.3.0',
  '@fontsource/newsreader': '5.3.0',
  '@fontsource/jetbrains-mono': '5.3.0',
  '@fontsource/barlow-condensed': '5.3.0',
};
export const FFMPEG_PIN = { 'ffmpeg-static': '5.3.0' };

export function cacheDir() {
  if (process.env.REPO_TRAILER_CACHE) return process.env.REPO_TRAILER_CACHE;
  const base = process.platform === 'win32'
    ? process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    : process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'repo-trailer', 'v1');
}

const requireFromCache = () => createRequire(path.join(cacheDir(), 'package.json'));

export function installed(name, version) {
  try {
    const pkg = path.join(cacheDir(), 'node_modules', ...name.split('/'), 'package.json');
    return JSON.parse(fs.readFileSync(pkg, 'utf8')).version === version;
  } catch { return false; }
}

export function systemFfmpeg() {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  return r.status === 0 && /libx264/.test(r.stdout) ? 'ffmpeg' : null;
}

export function ffmpegPath() {
  const sys = systemFfmpeg();
  if (sys) return sys;
  try {
    const p = requireFromCache()('ffmpeg-static');
    if (p && fs.existsSync(p)) return p;
  } catch { /* reported by the caller */ }
  return null;
}

export function missing() {
  const out = Object.entries(PINNED).filter(([n, v]) => !installed(n, v)).map(([n]) => n);
  if (!ffmpegPath()) out.push('ffmpeg');
  return out;
}

export function loadCanvas() {
  if (!installed('@napi-rs/canvas', PINNED['@napi-rs/canvas'])) {
    throw new Error(`Not set up yet. Run: node ${path.join(import.meta.dirname, '..', 'setup.mjs')}`);
  }
  return requireFromCache()('@napi-rs/canvas');
}

export function fontFile(pkg, file) {
  return path.join(cacheDir(), 'node_modules', '@fontsource', pkg, 'files', file);
}
