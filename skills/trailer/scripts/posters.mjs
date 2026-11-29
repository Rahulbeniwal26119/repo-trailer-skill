#!/usr/bin/env node
// One shareable poster per person. Made only when asked for.
import fs from 'node:fs';
import path from 'node:path';
import { missing } from './lib/deps.mjs';
import { STYLES } from './lib/schema.mjs';

const argv = process.argv.slice(2), opt = { max: 12, only: [] }, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-o' || a === '--out') opt.out = argv[++i];
  else if (a === '--style') opt.style = argv[++i];
  else if (a === '--max') opt.max = Number(argv[++i]);
  else if (a === '--only') opt.only.push(argv[++i].toLowerCase());
  else if (a.startsWith('-')) { console.error(`Unknown option ${a}`); process.exit(2); } else pos.push(a);
}
const work = pos[0];
if (!work || !opt.out) { console.error('posters.mjs WORK -o FOLDER [--style NAME] [--max 12] [--only "Name"]'); process.exit(2); }
if (missing().length) { console.error(`Not set up yet. Run: node ${path.join(import.meta.dirname, 'setup.mjs')}`); process.exit(1); }
const read = (n) => { try { return JSON.parse(fs.readFileSync(path.join(work, n), 'utf8')); } catch { return null; } };
const facts = read('facts.json'), people = read('people.json'), saved = read('script.json');
if (!facts || !people) { console.error('Run make.mjs or history.mjs first.'); process.exit(1); }
const script = { title: facts.project.folder, style: 'documentary', ...(saved || {}) };
if (opt.style) script.style = opt.style;
if (!STYLES.includes(script.style)) { console.error(`style must be one of ${STYLES.join(', ')}`); process.exit(2); }
const roles = facts.facts.filter((f) => /^role\d+$/.test(f.id)).map((f) => f.values).filter((v) => !opt.only.length || opt.only.includes(v.name.toLowerCase())).slice(0, opt.max);
if (!roles.length) { console.error('Nobody matches.'); process.exit(1); }
const { fontsFor } = await import('./lib/fonts.mjs');
await fontsFor(JSON.stringify([script.title, roles]), console.log);
const { canvasApi } = await import('./lib/stage.mjs'), { renderPoster } = await import('./lib/scenes.mjs'), { createCanvas } = canvasApi();
fs.mkdirSync(opt.out, { recursive: true });
const total = facts.facts.find((f) => f.id === 'totals')?.values.commits, link = script.scenes?.find((s) => s.type === 'billing')?.link, foot = [link, total ? `a ${total.toLocaleString('en-US')}-commit production` : null, 'made with repo-trailer', script.unofficial ? 'unofficial' : null].filter(Boolean).join('   ·   '), used = new Set();
for (const v of roles) {
  const c = createCanvas(1080, 1350); renderPoster(c.getContext('2d'), 1080, 1350, script, people, v, foot);
  let base = v.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'poster'; for (let n = 2; used.has(base); n++) base = `${base}-${n}`; used.add(base);
  fs.writeFileSync(path.join(opt.out, `${base}.png`), c.toBuffer('image/png'));
  console.log(`${v.name.padEnd(26)} ${v.role.padEnd(20)} ${v.count.toLocaleString('en-US')} ${v.label}`);
}
console.log(`\n${roles.length} posters in ${opt.out}`);
