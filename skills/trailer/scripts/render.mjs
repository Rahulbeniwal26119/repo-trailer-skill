#!/usr/bin/env node
// Renders a checked script to a storyboard PNG or an MP4.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { verify } from './lib/verify.mjs';
import { FORMATS } from './lib/schema.mjs';
import { buildTimeline } from './lib/timeline.mjs';
import { ffmpegPath, missing } from './lib/deps.mjs';

const argv = process.argv.slice(2), opt = { fps: 24, scale: 1 }, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-o' || a === '--out') opt.out = argv[++i];
  else if (a === '--storyboard') opt.storyboard = argv[++i];
  else if (a === '--format') opt.format = argv[++i];
  else if (a === '--style') opt.style = argv[++i];
  else if (a === '--draft') opt.scale = 0.5;
  else if (a === '--at') opt.at = argv[++i].split(',').map(Number);
  else if (a === '--no-audio') opt.silent = true;
  else if (a.startsWith('-')) { console.error(`Unknown option ${a}`); process.exit(2); } else pos.push(a);
}
const [scriptPath, dir] = pos;
if (!scriptPath || !dir || !(opt.out || opt.storyboard)) { console.error('render.mjs script.json DIR_WITH_FACTS (-o out.mp4 | --storyboard out.png) [--format wide|vertical|square] [--style NAME] [--draft] [--at 1.2,5.0]'); process.exit(2); }
const m = missing();
if (m.length) { console.error(`Not set up yet (missing ${m.join(', ')}). Run: node ${path.join(import.meta.dirname, 'setup.mjs')}`); process.exit(1); }
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const script = read(scriptPath), facts = read(path.join(dir, 'facts.json')), commits = read(path.join(dir, 'commits.json'));
if (opt.style) script.style = opt.style;
const bad = verify(script, facts, commits).errors;
if (bad.length) { console.error(`Not rendering: ${bad.length} unsupported claims. Run check.mjs.\n${bad.slice(0, 6).join('\n')}`); process.exit(1); }

const fmt = opt.format || script.format || 'wide';
if (!FORMATS[fmt]) { console.error(`Unknown format ${fmt}`); process.exit(2); }
const [W, H] = FORMATS[fmt].map((v) => Math.round((v * opt.scale) / 2) * 2);
const starFile = path.join(dir, 'stars.json'), galaxy = fs.existsSync(starFile) ? read(starFile) : null;
if (script.scenes.some((s) => s.type === 'galaxy') && !galaxy) { console.error('stars.json is missing. Run history.mjs again.'); process.exit(1); }
const lifeFile = path.join(dir, 'people.json'), people = fs.existsSync(lifeFile) ? read(lifeFile) : null;
if (script.scenes.some((s) => s.type === 'character') && !people) { console.error('people.json is missing. Run history.mjs again.'); process.exit(1); }
const tl = buildTimeline(script, facts, commits, galaxy);
const { fontsFor } = await import('./lib/fonts.mjs');
await fontsFor(JSON.stringify([script, tl.scenes.map((s) => [s.v.message, s.messages, s.names, s.v.name, s.cast?.names.slice(0, 24)])]), console.log);
const { canvasApi } = await import('./lib/stage.mjs');
const { makeFrame } = await import('./lib/scenes.mjs');
const { createCanvas } = canvasApi();

if (opt.storyboard) {
  const shots = opt.at ? opt.at.map((T) => ({ T, name: `${T}s` })) : tl.scenes.filter((s) => s.type !== 'black').flatMap((s) => (s.type === 'galaxy' ? [0.12, 0.45, 0.88].map((k) => ({ T: s.at + s.d * k, name: `${s.i + 1} galaxy` })) : s.type === 'title' && s.assemble ? [0.75, 3.4].map((k) => ({ T: s.at + Math.min(k, s.d - 0.5), name: `${s.i + 1} title` })) : s.type === 'starring' ? s.names.slice(0, 3).map((_, i) => ({ T: s.at + (i + 0.6) * s.step, name: 'starring' })) : [{ T: s.at + s.d * ({ barrage: 0.84, echo: 0.9, counter: 0.6, pulse: 0.86, silence: 0.84, commit: 0.9, character: 0.75 }[s.type] ?? 0.6), name: `${s.i + 1} ${s.type}` }]));
  const cols = opt.at && shots.length === 1 ? 1 : H > W ? 5 : 3, tw = cols === 1 ? W : H > W ? 384 : 640, th = Math.round((tw * H) / W), pad = 10, lab = 28, rows = Math.ceil(shots.length / cols);
  const board = createCanvas(cols * (tw + pad) + pad, rows * (th + lab + pad) + pad), b = board.getContext('2d'), c = createCanvas(W, H), draw = makeFrame(c.getContext('2d'), W, H, script, tl, galaxy, people);
  b.fillStyle = '#1b1b1b'; b.fillRect(0, 0, board.width, board.height);
  shots.forEach((s, i) => { draw(s.T); const x = pad + (i % cols) * (tw + pad), y = pad + Math.floor(i / cols) * (th + lab + pad); b.drawImage(c, x, y, tw, th); b.fillStyle = '#ccc'; b.font = '18px sans-serif'; b.fillText(`${s.name}   ${s.T.toFixed(1)}s`, x + 4, y + th + 20); });
  fs.writeFileSync(opt.storyboard, board.toBuffer('image/png'));
  console.log(`storyboard: ${opt.storyboard} (${shots.length} shots, ${tl.seconds.toFixed(1)}s)`);
}
if (opt.out) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-trailer-')), wav = path.join(tmp, 'score.wav'), started = Date.now();
  try {
    if (!opt.silent) { const { score } = await import('./lib/audio.mjs'); fs.writeFileSync(wav, score(script.style, tl)); }
    const total = Math.round(tl.seconds * opt.fps);
    // Keeps the file under 10 MB, so it can be uploaded to a README or posted anywhere.
    const rate = Math.min(4_000_000, Math.floor((9.2 * 8 * 1048576) / tl.seconds) - 200_000);
    const args = ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(opt.fps), '-i', '-', ...(opt.silent ? [] : ['-i', wav]), '-c:v', 'libx264', '-preset', opt.scale < 1 ? 'veryfast' : 'medium', '-crf', opt.scale < 1 ? '25' : '21', '-maxrate', String(rate), '-bufsize', String(rate * 2), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', ...(opt.silent ? [] : ['-af', 'loudnorm=I=-15:TP=-2.5:LRA=11,aresample=48000,alimiter=limit=0.7:attack=2:release=60:level=disabled', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest']), opt.out];
    const ff = spawn(ffmpegPath(), args, { stdio: ['pipe', 'inherit', 'inherit'] }), closed = new Promise((r) => ff.on('close', r));
    ff.stdin.on('error', () => {});
    const c = createCanvas(W, H), draw = makeFrame(c.getContext('2d'), W, H, script, tl, galaxy, people);
    for (let i = 0; i < total; i++) { draw(i / opt.fps); if (!ff.stdin.write(Buffer.from(c.data()))) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), closed]); if (ff.exitCode != null) break; if (i && i % (opt.fps * 10) === 0) console.log(`${Math.round((i / total) * 100)}%`); }
    ff.stdin.end();
    if (await closed) { console.error('ffmpeg failed.'); process.exitCode = 1; } else console.log(`${opt.out}  ${W}x${H}  ${tl.seconds.toFixed(1)}s  ${(fs.statSync(opt.out).size / 1048576).toFixed(1)} MB  rendered in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
