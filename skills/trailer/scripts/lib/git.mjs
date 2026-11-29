import { execFileSync } from 'node:child_process';

const RS = '\x1e', US = '\x1f';
export function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'pipe'] });
}
export function tryGit(repo, args) { try { return git(repo, args).trim(); } catch { return ''; } }

export function readCommits(repo, range, withStats) {
  const fmt = `${RS}%H${US}%at${US}%aI${US}%aN${US}%aE${US}%P${US}%s${US}%(trailers:key=Co-authored-by,valueonly,separator=%x1d)${US}`;
  const raw = git(repo, ['log', '--use-mailmap', `--format=${fmt}`, ...(withStats ? ['--numstat', '-M'] : []), range, '--']);
  const now = Date.now() / 1000 + 86400;
  const out = [];
  for (const rec of raw.split(RS)) {
    if (!rec) continue;
    const [hash, at, iso, name, email, parents, subject, co, rest = ''] = rec.split(US);
    const time = Number(at);
    const files = [];
    if (withStats) for (const line of rest.split('\n')) {
      const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line);
      if (m) files.push({ add: m[1] === '-' ? 0 : Number(m[1]), del: m[2] === '-' ? 0 : Number(m[2]), path: m[3].replace(/\{.*? => (.*?)\}/, '$1').replace(/^.* => /, '') });
    }
    out.push({
      hash, short: hash.slice(0, 7), time, iso, name, email: email.toLowerCase(), merge: parents.includes(' '), subject,
      co: co ? co.split('\x1d').map((s) => /^(.*?)\s*<(.*)>/.exec(s.trim())).filter(Boolean).map((m) => ({ name: m[1], email: m[2].toLowerCase() })) : [],
      files, offset: iso.slice(19) === 'Z' ? '+00:00' : iso.slice(19),
      date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)), minute: Number(iso.slice(14, 16)),
      // Imports and broken clocks produce dates no story should rest on.
      sane: time > 631152000 && time < now,
    });
  }
  return out.sort((a, b) => a.time - b.time);
}
