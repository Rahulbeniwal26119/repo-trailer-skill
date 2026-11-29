#!/usr/bin/env node
// Reads git history and writes facts.json (short, for the agent to read) and
// commits.json (every quotable commit, for lookups). Emails are never written.
import fs from 'node:fs';
import path from 'node:path';
import { buildFacts } from './lib/facts.mjs';
import { githubFact } from './lib/github.mjs';
import { parseSource, fetchSource, rangeFor, takeSnapshots, localSnapshots } from './lib/source.mjs';
import { snapshotStars } from './lib/stars.mjs';

const argv = process.argv.slice(2);
const opt = { aliases: [] };
let repo = '.', out = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--out') out = argv[++i];
  else if (a === '--range') opt.range = argv[++i];
  else if (a === '--deep') opt.deep = true;
  else if (a === '--alias') { const [x, y] = argv[++i].split('='); opt.aliases.push([x.trim(), y.trim()]); }
  else if (a === '--help') { console.log('history.mjs [LINK_OR_FOLDER] --out DIR [--range v1.0..v2.0] [--alias "old=New Name"] [--deep]'); process.exit(0); }
  else if (a.startsWith('-')) { console.error(`Unknown option ${a}`); process.exit(2); }
  else repo = a;
}
if (opt.range?.startsWith('-')) { console.error('Invalid range.'); process.exit(2); }
if (!out) { console.error('--out DIR is required, so nothing is written into the repository by accident.'); process.exit(2); }
try {
  const src = parseSource(repo), got = await fetchSource(src, out, console.log);
  const { facts, commits, stars, lives } = buildFacts(got.repo, { snapshots: () => { const l = localSnapshots(got.repo, 24); return l && snapshotStars(l); }, ...opt, range: opt.range || rangeFor(src, got.repo), light: got.light, stars: got.giant && !opt.range && !src.tag ? () => { const l = takeSnapshots(got.repo, src, 24, console.log); return l && snapshotStars(l); } : null });
  if (src.link) { const g = githubFact(src, got.info); if (g) facts.facts.push(g); }
  if (src.link) facts.project = { ...facts.project, folder: src.name, remote: `${src.owner}/${src.name}`, link: src.link };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'facts.json'), JSON.stringify(facts, null, 1));
  fs.writeFileSync(path.join(out, 'commits.json'), JSON.stringify(commits));
  fs.writeFileSync(path.join(out, 'people.json'), JSON.stringify(lives));
  if (stars) fs.writeFileSync(path.join(out, 'stars.json'), JSON.stringify(stars));
  for (const w of facts.warnings) console.log(`! ${w}`);
  const h = facts.heldBack;
  if (h.security + h.personal + h.profanity) console.log(`! Held back from the trailer: ${h.security} security-related, ${h.personal} personal, ${h.profanity} profane messages`);
  for (const f of facts.facts) console.log(`${f.id.padEnd(11)} ${f.claim}`);
  console.log(`\n${facts.odd.length} odd messages and ${facts.sample.length} sampled commits are in ${path.join(out, 'facts.json')}`);
} catch (e) { console.error(`Could not read the history: ${e.message.split('\n')[0]}`); process.exit(1); }
