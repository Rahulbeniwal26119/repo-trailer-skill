// Accepts a folder or a link. Links are cloned bare: no files are checked out and
// no hooks or submodules can run, because the repository belongs to a stranger.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { tryGit } from './git.mjs';

const HOSTS = ['github.com', 'gitlab.com', 'codeberg.org', 'bitbucket.org'];
const PART = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;
const REF = /^[A-Za-z0-9_][A-Za-z0-9._/@+-]{0,120}$/;

export function parseSource(input) {
  const s = String(input).trim().replace(/^<|>$/g, '');
  const ssh = /^git@([\w.-]+):([^/]+)\/(.+?)(?:\.git)?\/?$/.exec(s);
  const bare = /^(?:https?:\/\/)?(?:www\.)?([\w.-]+\.[a-z]{2,})\/(.+)$/i.exec(s);
  let host, rest;
  if (ssh) { host = ssh[1]; rest = [ssh[2], ssh[3]]; }
  else if (bare && (HOSTS.includes(bare[1].toLowerCase()) || /^https?:/i.test(s))) { host = bare[1].toLowerCase(); rest = bare[2].split(/[?#]/)[0].split('/').filter(Boolean).map(decodeURIComponent); }
  else if (fs.existsSync(s)) return { local: path.resolve(s) };
  else if (/^[\w.-]+\/[\w.-]+$/.test(s)) { host = 'github.com'; rest = s.split('/'); }
  else throw new Error(`"${s}" is neither a folder nor a repository link.`);
  if (!HOSTS.includes(host)) throw new Error(`Links to ${host} are not supported. Use ${HOSTS.join(', ')}, or clone it yourself and pass the folder.`);
  const [owner, name0, kind, ...tail] = rest, name = (name0 || '').replace(/\.git$/, '');
  if (!PART.test(owner || '') || !PART.test(name)) throw new Error(`"${s}" is not a repository link.`);
  const out = { host, owner, name, url: `https://${host}/${owner}/${name}.git`, link: `${host}/${owner}/${name}` };
  const last = tail.join('/');
  if (kind === 'compare') { const [a, b] = last.split(/\.{2,3}/); if (!REF.test(a || '') || !REF.test(b || '')) throw new Error('That compare link needs two tags or branches, such as v1.0...v2.0.'); out.range = `${a}..${b}`; }
  if (kind === 'releases' && tail[0] === 'tag') { out.tag = tail.slice(1).join('/'); if (!REF.test(out.tag)) throw new Error('That release link has an unusual tag name.'); }
  return out;
}

async function about(src) {
  if (src.host !== 'github.com') return {};
  try {
    const r = await fetch(`https://api.github.com/repos/${src.owner}/${src.name}`, { headers: { 'User-Agent': 'repo-trailer', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return { hidden: true };
    if (!r.ok) return {};
    const j = await r.json();
    return { mb: j.size / 1024, name: j.name, stars: j.stargazers_count, forks: j.forks_count };
  } catch { return {}; }
}

// .mailmap says which names are one person. A clone without file contents lacks it, and
// credits go wrong without it, so this one small file is fetched on purpose.
function needMailmap(dir) {
  const r = spawnSync('git', ['-C', dir, '-c', 'protocol.ext.allow=never', '-c', 'protocol.file.allow=never', 'ls-tree', '--name-only', 'HEAD', '--', '.mailmap'], { encoding: 'utf8', timeout: 60e3, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.status === 0 && r.stdout.trim()) { const m = spawnSync('git', ['-C', dir, '-c', 'protocol.ext.allow=never', '-c', 'protocol.file.allow=never', 'cat-file', 'blob', 'HEAD:.mailmap'], { encoding: 'utf8', timeout: 60e3, maxBuffer: 2 ** 26, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }); if (m.status !== 0) console.log('! The project\'s name list (.mailmap) could not be read, so some people may be counted twice.'); }
}

export async function fetchSource(src, work, log = () => {}) {
  if (src.local) return { repo: src.local, light: false };
  const info = await about(src), dir = path.join(work, 'repo.git'), giant = info.mb > 1000, light = info.mb > 250;
  if (info.mb > 20000) throw new Error(`${src.link} is ${(info.mb / 1024).toFixed(1)} GB, which is too large.`);
  if (info.hidden) log(`! ${src.link} is not public. The trailer will show its commit messages.`);
  if (fs.existsSync(path.join(dir, 'HEAD'))) { if (fs.existsSync(path.join(dir, 'light'))) needMailmap(dir); }
  if (fs.existsSync(path.join(dir, 'HEAD'))) return { repo: dir, light: fs.existsSync(path.join(dir, 'light')), giant: fs.existsSync(path.join(dir, 'giant')), info };
  log(`Downloading the history of ${src.link}${info.mb ? ` (${giant ? `${(info.mb / 1024).toFixed(1)} GB in full, so commits only. This can take several minutes` : `about ${info.mb < 1 ? 'under 1' : Math.round(info.mb)} MB${light ? ', so without file contents' : ''}`})` : ''}`);
  fs.mkdirSync(work, { recursive: true });
  const args = ['-c', 'core.hooksPath=/dev/null', '-c', 'protocol.ext.allow=never', '-c', 'protocol.file.allow=never', 'clone', '--quiet', '--bare', ...(giant ? ['--filter=tree:0', '--single-branch'] : light ? ['--filter=blob:none'] : []), '--', src.url, dir];
  const r = spawnSync('git', args, { encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' }, timeout: 15 * 60e3 });
  if (r.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    const e = r.stderr || '';
    if (/resolve host|Could not connect|unable to access.*(resolve|connect)/i.test(e)) throw new Error('Could not reach the internet. If an agent sandbox is on, allow this one command to use the network.');
    if (/not found|could not read Username|Authentication|403|404/i.test(e)) throw new Error(`${src.link} does not exist, or it is private and you are not signed in to git.`);
    throw new Error(r.error?.code === 'ETIMEDOUT' ? 'The download took longer than 15 minutes.' : `git clone failed: ${e.trim().split('\n').pop()}`);
  }
  if (light) { fs.writeFileSync(path.join(dir, 'light'), ''); needMailmap(dir); }
  if (giant) fs.writeFileSync(path.join(dir, 'giant'), '');
  return { repo: dir, light, giant, info };
}

// File lists at moments spread along the main line, fetched without file contents.
export function takeSnapshots(repo, src, n, log = () => {}) {
  const line = tryGit(repo, ['log', '--first-parent', '--format=%H %cs', 'HEAD', '--']).split('\n').filter(Boolean).reverse(), out = [], tmp = path.join(path.dirname(repo), 'snapshots.git');
  if (line.length < 2) return null;
  const picks = [...new Set(Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * (line.length - 1))))].map((i) => line[i].split(' '));
  fs.rmSync(tmp, { recursive: true, force: true });
  if (spawnSync('git', ['init', '--quiet', '--bare', tmp]).status !== 0) return null;
  const run = (a) => spawnSync('git', ['-C', tmp, '-c', 'protocol.ext.allow=never', '-c', 'protocol.file.allow=never', ...a], { encoding: 'utf8', maxBuffer: 2 ** 28, timeout: 180e3, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  log(`Reading the file list at ${picks.length} moments`);
  const got = run(['fetch', '--quiet', '--depth=1', '--filter=blob:none', '--no-tags', src.url, ...picks.map(([h]) => h)]).status === 0;
  for (const [h, date] of picks) {
    if (!got && run(['fetch', '--quiet', '--depth=1', '--filter=blob:none', '--no-tags', src.url, h]).status !== 0) continue;
    const r = run(['ls-tree', '-r', '--name-only', '-z', h]); if (r.status === 0) out.push({ date, files: r.stdout.split('\0').filter(Boolean) });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return out.length >= 5 ? out : null;
}

// The same, for a repository whose file lists are already here. No network.
export function localSnapshots(repo, n) {
  const line = tryGit(repo, ['log', '--first-parent', '--format=%H %cs', 'HEAD', '--']).split('\n').filter(Boolean).reverse();
  if (line.length < 2) return null;
  const picks = [...new Set(Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * (line.length - 1))))].map((i) => line[i].split(' '));
  const out = picks.map(([h, date]) => ({ date, files: tryGit(repo, ['ls-tree', '-r', '--name-only', '-z', h]).split('\0').filter(Boolean) })).filter((s) => s.files.length);
  return out.length >= 5 ? out : null;
}

// A release page means "everything since the release before it".
export function rangeFor(src, repo) {
  if (src.range) return src.range;
  if (!src.tag) return null;
  const before = tryGit(repo, ['describe', '--tags', '--abbrev=0', `${src.tag}^`]);
  return before ? `${before}..${src.tag}` : src.tag;
}
