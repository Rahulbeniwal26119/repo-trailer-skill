#!/usr/bin/env node
// Refuses a script that says anything the git history does not.
import fs from 'node:fs';
import path from 'node:path';
import { verify } from './lib/verify.mjs';

const [scriptPath, dir] = process.argv.slice(2);
if (!scriptPath || !dir) { console.error('check.mjs script.json DIR_WITH_FACTS'); process.exit(2); }
const read = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { console.error(`Cannot read ${p}: ${e.message}`); process.exit(2); } };
const r = verify(read(scriptPath), read(path.join(dir, 'facts.json')), read(path.join(dir, 'commits.json')));
for (const w of r.warnings) console.log(`warning: ${w}`);
for (const e of r.errors) console.log(`error: ${e}`);
console.log(r.errors.length ? `\n${r.errors.length} problems. Fix the script; do not work around the check.` : `ok: ${r.seconds.toFixed(1)} seconds; numbers, dates, quotes and order match git`);
process.exit(r.errors.length ? 1 : 0);
