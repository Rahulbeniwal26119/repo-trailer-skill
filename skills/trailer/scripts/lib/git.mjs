import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';

const RS = '\x1e', US = '\x1f', NONE = Object.freeze([]);
export function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' } });
}
export function tryGit(repo, args) { try { return git(repo, args).trim(); } catch { return ''; } }

// Large logs go through a file and are read in pieces: a million commits do not fit
// in one string.
function* records(repo, args) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-trailer-log-')), file = path.join(dir, 'log');
  try {
    const out = fs.openSync(file, 'w'), r = spawnSync('git', ['-C', repo, ...args], { stdio: ['ignore', out, 'pipe'], env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } });
    fs.closeSync(out);
    if (r.status !== 0) throw new Error(`git log failed: ${String(r.stderr).split('\n')[0]}`);
    const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(1 << 24), dec = new StringDecoder('utf8'); let rest = '', n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) { const parts = (rest + dec.write(buf.subarray(0, n))).split(RS); rest = parts.pop(); yield* parts; }
    fs.closeSync(fd); yield rest;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// Names and addresses repeat thousands of times, so each is stored once.
const pool = new Map(), intern = (s) => { const v = pool.get(s); if (v !== undefined) return v; pool.set(s, s); return s; };

export function readCommits(repo, range, withStats, huge = false) {
  const fmt = `${RS}%H${US}%at${US}%aI${US}%aN${US}%aE${US}%P${US}%s${US}${huge ? '' : '%(trailers:key=Co-authored-by,valueonly,separator=%x1d)'}${US}`;
  const args = ['log', '--no-ext-diff', '--no-textconv', '--use-mailmap', `--format=${fmt}`, ...(withStats ? ['--numstat', '-M'] : []), range, '--'];
  const now = Date.now() / 1000 + 86400;
  const out = [];
  for (const rec of records(repo, args)) {
    if (!rec) continue;
    const [hash, at, iso, name, email, parents, subject, co, rest = ''] = rec.split(US);
    const time = Number(at);
    const files = withStats ? [] : NONE;
    if (withStats) for (const line of rest.split('\n')) {
      const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line);
      if (m) files.push({ add: m[1] === '-' ? 0 : Number(m[1]), del: m[2] === '-' ? 0 : Number(m[2]), path: m[3].replace(/\{.*? => (.*?)\}/, '$1').replace(/^.* => /, '') });
    }
    out.push({
      short: hash.slice(0, huge ? 12 : 7), time, name: intern(name), email: intern(email.toLowerCase()), merge: parents.includes(' '), root: !parents, subject,
      co: co ? co.split('\x1d').map((s) => /^(.*?)\s*<(.*)>/.exec(s.trim())).filter(Boolean).map((m) => ({ name: m[1], email: m[2].toLowerCase() })) : NONE,
      files, offset: intern(iso.slice(19) === 'Z' ? '+00:00' : iso.slice(19)),
      date: intern(iso.slice(0, 10)), hour: Number(iso.slice(11, 13)), minute: Number(iso.slice(14, 16)),
      // Imports and broken clocks produce dates no story should rest on.
      sane: time > 631152000 && time < now,
    });
  }
  return out.sort((a, b) => a.time - b.time);
}
