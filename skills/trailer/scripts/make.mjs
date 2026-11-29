#!/usr/bin/env node
// Link or folder in, trailer out. No questions and no AI.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseSource, fetchSource, rangeFor, takeSnapshots, localSnapshots } from './lib/source.mjs';
import { snapshotStars } from './lib/stars.mjs';
import { buildFacts } from './lib/facts.mjs';
import { missing } from './lib/deps.mjs';
import { githubFact } from './lib/github.mjs';

const argv = process.argv.slice(2), opt = { aliases: [] };
let input = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], next = () => { if (argv[i + 1] == null) { console.error(`${a} needs a value.`); process.exit(2); } return argv[++i]; };
  if (a === '-o' || a === '--out') opt.out = next();
  else if (['--style', '--format', '--title', '--range', '--work'].includes(a)) opt[a.slice(2)] = next();
  else if (a === '--alias') { const [x, y = ''] = next().split('='); opt.aliases.push([x.trim(), y.trim()]); }
  else if (a === '--draft') opt.draft = true;
  else if (a === '--official') opt.official = true;
  else if (a === '--plan') opt.plan = true;
  else if (a === '--posters') opt.posters = true;
  else if (a === '--no-github') opt['no-github'] = true;
  else if (a.startsWith('-')) { console.error(`Unknown option ${a}`); process.exit(2); }
  else input = a;
}
if (!input) { console.error('make.mjs LINK_OR_FOLDER [-o out.mp4] [--style thriller|documentary|action] [--format wide|vertical|square] [--title NAME] [--range v1..v2] [--alias "old=Name"] [--draft] [--plan] [--official] [--no-github] [--posters]'); process.exit(2); }
const here = import.meta.dirname;
try {
  if (!missing().length || spawnSync(process.execPath, [path.join(here, 'setup.mjs')], { stdio: 'inherit' }).status === 0) { /* ready */ } else process.exit(1);
  const { direct } = await import('./lib/director.mjs');
  const src = parseSource(input), work = opt.work || fs.mkdtempSync(path.join(os.tmpdir(), 'repo-trailer-work-'));
  const { repo, light, giant, info } = await fetchSource(src, work, console.log);
  const range = opt.range || rangeFor(src, repo);
  const { facts, commits, stars, lives } = buildFacts(repo, { snapshots: () => { const l = localSnapshots(repo, 24); return l && snapshotStars(l); }, range, aliases: opt.aliases, light, stars: giant && !range ? () => { const l = takeSnapshots(repo, src, 24, console.log); return l && snapshotStars(l); } : null });
  if (src.link) { const g = opt['no-github'] ? null : githubFact(src, info); if (g) { facts.facts.push(g); console.log(g.claim); } }
  fs.mkdirSync(work, { recursive: true });
  const save = (n, v) => fs.writeFileSync(path.join(work, n), JSON.stringify(v, null, n === 'script.json' ? 1 : 0));
  save('facts.json', facts); save('commits.json', commits); save('people.json', lives); if (stars) save('stars.json', stars);
  for (const w of facts.warnings) console.log(`! ${w}`);
  const h = facts.heldBack; if (h.security + h.personal + h.profanity) console.log(`! Held back: ${h.security} security-related, ${h.personal} personal and ${h.profanity} profane messages`);
  const { script, story } = direct(facts, commits, { ...opt, name: info?.name || src.name, link: src.local ? null : src.link, unofficial: !src.local && !opt.official });
  save('script.json', script);
  console.log(`Story: ${story.join(', ') || 'the beginning, and what it became'}. Style: ${script.style}.`);
  console.log(`Script: ${path.join(work, 'script.json')}`);
  const render = (args) => spawnSync(process.execPath, [path.join(here, 'render.mjs'), path.join(work, 'script.json'), work, ...args], { stdio: 'inherit' }).status;
  if (opt.plan) process.exit(render(['--storyboard', path.join(work, 'board.png')]));
  let out = opt.out;
  if (!out) { const base = `${(src.name || facts.project.folder).toLowerCase()}-trailer`; out = `${base}.mp4`; for (let n = 2; fs.existsSync(out); n++) out = `${base}-${n}.mp4`; }
  const status = render(['--storyboard', path.join(work, 'board.png'), '-o', out, ...(opt.draft ? ['--draft'] : [])]);
  if (!status && opt.posters) spawnSync(process.execPath, [path.join(here, 'posters.mjs'), work, '-o', out.replace(/(\.mp4)?$/i, '-posters')], { stdio: 'inherit' });
  process.exit(status);
} catch (e) { console.error(e.message.split('\n')[0]); process.exit(1); }
