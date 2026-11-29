#!/usr/bin/env node
// Reads git history and writes facts.json (short, for the agent to read) and
// commits.json (every quotable commit, for lookups). Emails are never written.
import fs from 'node:fs';
import path from 'node:path';
import { buildFacts } from './lib/facts.mjs';

const argv = process.argv.slice(2);
const opt = { aliases: [] };
let repo = '.', out = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--out') out = argv[++i];
  else if (a === '--range') opt.range = argv[++i];
  else if (a === '--deep') opt.deep = true;
  else if (a === '--alias') { const [x, y] = argv[++i].split('='); opt.aliases.push([x.trim(), y.trim()]); }
  else if (a === '--help') { console.log('history.mjs [repo] --out DIR [--range v1.0..v2.0] [--alias "old=New Name"] [--deep]'); process.exit(0); }
  else if (a.startsWith('-')) { console.error(`Unknown option ${a}`); process.exit(2); }
  else repo = a;
}
if (opt.range?.startsWith('-')) { console.error('Invalid range.'); process.exit(2); }
if (!out) { console.error('--out DIR is required, so nothing is written into the repository by accident.'); process.exit(2); }
try {
  const { facts, commits } = buildFacts(repo, opt);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'facts.json'), JSON.stringify(facts, null, 1));
  fs.writeFileSync(path.join(out, 'commits.json'), JSON.stringify(commits));
  for (const w of facts.warnings) console.log(`! ${w}`);
  const h = facts.heldBack;
  if (h.security + h.personal + h.profanity) console.log(`! Held back from the trailer: ${h.security} security-related, ${h.personal} personal, ${h.profanity} profane messages`);
  for (const f of facts.facts) console.log(`${f.id.padEnd(11)} ${f.claim}`);
  console.log(`\n${facts.odd.length} odd messages and ${facts.sample.length} sampled commits are in ${path.join(out, 'facts.json')}`);
} catch (e) { console.error(`Could not read the history: ${e.message.split('\n')[0]}`); process.exit(1); }
