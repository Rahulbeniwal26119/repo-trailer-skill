import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFacts } from '../skills/trailer/scripts/lib/facts.mjs';
import { parseSource, rangeFor } from '../skills/trailer/scripts/lib/source.mjs';
import { githubFact } from '../skills/trailer/scripts/lib/github.mjs';
import { personStats, castRoles } from '../skills/trailer/scripts/lib/roles.mjs';
import { direct, findBeats } from '../skills/trailer/scripts/lib/director.mjs';
import { verify } from '../skills/trailer/scripts/lib/verify.mjs';
import { holdBackReason, roleOf, isProjectCode, cleanText } from '../skills/trailer/scripts/lib/safety.mjs';

function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trailer-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (args, env = {}) => execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', ...env }, stdio: 'pipe' });
  git(['init', '-q', '-b', 'main']);
  const commit = (msg, date, { name = 'Ada', email = 'ada@example.com', files = {} } = {}) => {
    for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
    git(['add', '-A']);
    git(['commit', '-q', '--allow-empty', '-m', msg], { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date });
  };
  return { dir, commit, git };
}
const fact = (r, id) => r.facts.facts.find((f) => f.id === id);
const lines = (n) => Array.from({ length: n }, (_, i) => `let a${i} = ${i};`).join('\n') + '\n';

test('finds the beginning, the silence and the cast', (t) => {
  const r = repo(t);
  r.commit('hello world', '2024-01-01T10:00:00+05:30');
  r.commit('second', '2024-01-02T10:00:00+05:30', { name: 'Bob', email: 'bob@example.com' });
  r.commit('back again', '2024-06-01T10:00:00+05:30');
  const out = buildFacts(r.dir);
  assert.equal(fact(out, 'birth').values.message, 'hello world');
  assert.equal(fact(out, 'silence').values.days, 151);
  assert.deepEqual(fact(out, 'cast').values.names, ['Ada', 'Bob']);
  assert.equal(fact(out, 'stranger').values.name, 'Bob');
});

test('never writes an email address', (t) => {
  const r = repo(t);
  r.commit('start', '2024-01-01T10:00:00+00:00', { name: 'ada@example.com' });
  r.commit('mail me at bob@corp.io', '2024-01-02T10:00:00+00:00');
  assert.doesNotMatch(JSON.stringify(buildFacts(r.dir)), /@example|@corp/);
});

test('holds back security messages, even as the end of a silence', (t) => {
  const r = repo(t);
  r.commit('start', '2024-01-01T10:00:00+05:30');
  r.commit('removed secrets', '2024-06-01T10:00:00+05:30');
  const out = buildFacts(r.dir);
  assert.equal(fact(out, 'silence').values.message, null);
  assert.equal(fact(out, 'latest').values.message, null);
  assert.doesNotMatch(JSON.stringify(out), /secrets/);
  assert.equal(out.facts.heldBack.security, 1);
});

test('does not call a server timestamp a late night', (t) => {
  const r = repo(t);
  r.commit('start', '2024-01-01T10:00:00+05:30');
  r.commit('from the server', '2024-01-02T03:00:00+00:00');
  assert.equal(fact(buildFacts(r.dir), 'night'), undefined);
  r.commit('real night', '2024-01-03T03:12:00+05:30');
  assert.equal(fact(buildFacts(r.dir), 'night').values.time, '03:12');
});

test('trusts UTC for someone who also commits at +01:00', (t) => {
  const r = repo(t);
  r.commit('summer', '2024-07-01T10:00:00+01:00');
  r.commit('winter night', '2024-12-01T03:00:00+00:00');
  assert.equal(fact(buildFacts(r.dir), 'night').values.time, '03:00');
});

test('ignores lockfiles, tool folders and pasted files in line counts', (t) => {
  const r = repo(t);
  r.commit('start', '2024-01-01T10:00:00+05:30', { files: { 'a.js': lines(5) } });
  r.commit('installed a tool', '2024-01-02T10:00:00+05:30', { files: { '.claude/skills/x/live.js': lines(900), '.agents/x.js': lines(900), 'vendor/lib.js': lines(900), 'package-lock.json': lines(900), 'big.js': lines(4500) } });
  assert.equal(fact(buildFacts(r.dir), 'growth'), undefined);
  r.commit('real work', '2024-01-03T10:00:00+05:30', { files: { 'src/app.js': lines(400) } });
  assert.equal(fact(buildFacts(r.dir), 'growth').values.added, 400);
});

test('merges one person by shared email, and asks about the rest', (t) => {
  const r = repo(t);
  r.commit('a', '2024-01-01T10:00:00+05:30', { name: 'ada', email: 'x@example.com' });
  r.commit('b', '2024-01-02T10:00:00+05:30', { name: 'Ada Lovelace', email: 'x@example.com' });
  r.commit('c', '2024-01-03T10:00:00+05:30', { name: 'Grace Hopper', email: 'g@example.com' });
  r.commit('d', '2024-01-04T10:00:00+05:30', { name: 'grace', email: 'other@example.com' });
  const out = buildFacts(r.dir);
  assert.equal(fact(out, 'totals').values.people, 3);
  assert.match(out.facts.warnings.join(), /Possibly the same person/);
  assert.equal(fact(buildFacts(r.dir, { aliases: [['grace', 'Grace Hopper']] }), 'totals').values.people, 2);
});

test('leaves out the origin of a shallow clone', (t) => {
  const r = repo(t);
  for (let i = 1; i <= 4; i++) r.commit(`c${i}`, `2024-01-0${i}T10:00:00+05:30`);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'shallow-'));
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  execFileSync('git', ['clone', '-q', '--depth', '2', `file://${r.dir}`, copy], { stdio: 'pipe' });
  const out = buildFacts(copy);
  assert.equal(fact(out, 'birth'), undefined);
  assert.match(out.facts.warnings.join(), /Shallow/);
});

test('bots and AI agents are not people', () => {
  for (const n of ['dependabot[bot]', 'CRM Auto Commit', 'github-actions', 'server', 'root']) assert.equal(roleOf(n), 'bot');
  for (const n of ['Claude Code', 'Claude Opus 5 (1M context)', 'Cursor Agent', 'Copilot', 'devin-ai-integration[bot]']) assert.equal(roleOf(n), 'ai', n);
  assert.equal(roleOf('Claude', 'noreply@anthropic.com'), 'ai');
  for (const n of ['Claudette Moreau', 'Abbott', 'Robotham', 'Claude', 'Claude Warren', 'Jules Irenge', 'Devin Heitmueller', 'Devin', 'Gemini Smith']) assert.equal(roleOf(n, 'x@example.com'), 'human', n);
});

test('hides Windows logins in names', (t) => {
  const r = repo(t); r.commit('a', '2024-01-01T10:00:00+05:30', { name: 'TOPSAIL\\ada' });
  assert.deepEqual(fact(buildFacts(r.dir), 'cast').values.names, ['ada']);
});

test('safety filters', () => {
  for (const s of ['removed secrets', 'rotate API key', 'fix XSS in search', 'add .env', 'key sk-abc123def456ghi', 'ping 10.0.0.12', 'mail bob@corp.io', 'call +91 98765 43210']) assert.ok(holdBackReason(s), s);
  for (const s of ['fix memory leak', 'fix keyboard shortcut', 'add tokenizer', 'environment check for tests', '--amend', 'deps: send@1.2.0', 'deps: qs@~6.14.0', 'release 2014-05-03 1200']) assert.equal(holdBackReason(s), null, s);
  assert.equal(cleanText('ship it 🚀‮ now'), 'ship it now');
  assert.equal(isProjectCode('src/a.ts'), true);
  assert.equal(isProjectCode('.claude/skills/a.ts'), false);
});

const FACTS = { facts: [
  { id: 'birth', values: { date: '2024-12-30', message: 'inital commit', by: 'Ada' }, commits: ['abc1234'] },
  { id: 'rewrite', values: { deleted: 5728, added: 14, date: '2025-12-24', message: 'removed unused code' }, commits: [] },
  { id: 'totals', values: { commits: 311, people: 2 }, commits: [] },
  { id: 'cast', values: { names: ['Ada', 'Bob'], total: 2, ai: [] }, commits: [] },
  { id: 'night', values: { time: '01:27', date: '2025-12-14', message: 'removed blog card' }, commits: [] },
] };
const run = (scene) => verify({ style: 'thriller', title: 'X', scenes: [{ type: 'commit', cite: 'birth', hold: 6 }, scene, { type: 'counter', cite: 'totals', value: 'commits', hold: 5 }, { type: 'title', hold: 6 }, { type: 'billing', cite: 'totals', hold: 6 }] }, FACTS, { aaaaaaa: { text: 'done', date: '2026-05-30' }, bbbbbbb: { text: 'again', date: '2026-06-13' } }).errors;

test('checker accepts supported claims', () => {
  for (const s of [
    { type: 'card', text: 'December 2024.', cite: 'birth' }, { type: 'card', text: 'It began with "inital commit"', cite: 'birth' },
    { type: 'card', text: '5,728 lines. Gone.', cite: 'rewrite' }, { type: 'card', text: 'Over 300 commits', cite: 'totals' },
    { type: 'card', text: 'Two people', cite: 'totals' }, { type: 'card', text: 'Two weeks later', cite: ['totals', 'commit:aaaaaaa', 'commit:bbbbbbb'] }, { type: 'card', text: 'It may never end', cite: 'totals' }, { type: 'clock', cite: 'night' },
  ]) assert.deepEqual(run(s), [], s.text);
});

test('checker rejects invented claims', () => {
  for (const s of [
    { type: 'card', text: 'In March 2024', cite: 'birth' }, { type: 'card', text: '18,204 lines', cite: 'rewrite' },
    { type: 'card', text: 'He wrote "it works"', cite: 'birth' }, { type: 'card', text: 'Over 1,000 commits', cite: 'totals' },
    { type: 'card', text: 'Seven people', cite: 'totals' }, { type: 'card', text: 'Three weeks later', cite: ['commit:aaaaaaa', 'commit:bbbbbbb'] }, { type: 'card', text: 'Loved by millions', cite: 'totals' },
    { type: 'card', text: 'One sunny Friday', cite: 'birth' }, { type: 'card', text: 'No evidence' }, { type: 'card', text: 'Hi', cite: 'commit:fffffff' },
    { type: 'clock', cite: 'birth' }, { type: 'counter', cite: 'rewrite', value: 'people' }, { type: 'card', text: 'The secrets', cite: 'birth' },
  ]) assert.ok(run(s).length, JSON.stringify(s));
});

test('checker rejects true facts in a misleading order', () => {
  const script = (a, b) => ({ style: 'thriller', title: 'X', scenes: [{ type: 'commit', cite: a, hold: 6 }, { type: 'commit', cite: b, hold: 6 }, { type: 'title', hold: 6 }, { type: 'billing', cite: 'totals', hold: 6 }] });
  const commits = { aaaaaaa: { text: 'done', date: '2026-05-30' }, bbbbbbb: { text: 'again', date: '2026-06-13' } };
  assert.deepEqual(verify(script('commit:aaaaaaa', 'commit:bbbbbbb'), FACTS, commits).errors, []);
  assert.match(verify(script('commit:bbbbbbb', 'commit:aaaaaaa'), FACTS, commits).errors.join(), /date order/);
});

test('AI credits use the product name', (t) => {
  const r = repo(t);
  r.commit('start\n\nCo-authored-by: Claude Opus 5 (1M context) <noreply@anthropic.com>', '2024-01-01T10:00:00+05:30');
  assert.deepEqual(fact(buildFacts(r.dir), 'cast').values.ai, ['Claude']);
});

test('explains an empty or missing repository', (t) => {
  const r = repo(t);
  assert.throws(() => buildFacts(r.dir), /no commits yet/);
  assert.throws(() => buildFacts(os.tmpdir()), /not a git repository/);
  r.commit('a', '2024-01-01T10:00:00+05:30');
  assert.throws(() => buildFacts(r.dir, { range: 'v1..v2' }), /No commits found/);
});

test('the galaxy follows files and never leaks a path', (t) => {
  const r = repo(t);
  r.commit('start', '2024-01-01T10:00:00+05:30', { files: { 'src/secretproject/a.js': 'a', 'src/b.js': 'b', '.claude/x.js': 'x', 'package-lock.json': '{}' } });
  fs.rmSync(path.join(r.dir, 'src/b.js')); r.commit('drop b', '2024-01-02T10:00:00+05:30');
  fs.renameSync(path.join(r.dir, 'src/secretproject/a.js'), path.join(r.dir, 'src/c.js')); r.commit('rename', '2024-01-03T10:00:00+05:30');
  const { stars } = buildFacts(r.dir);
  assert.deepEqual(stars.counts, [2, 1, 1]);
  assert.equal(stars.now, 1);
  assert.equal(stars.countExact, true);
  assert.doesNotMatch(JSON.stringify(stars), /secretproject|src|example/);
});

test('does not claim every star is a file when the galaxy is a sample', () => {
  const at = (everyStar) => verify({ style: 'thriller', title: 'X', scenes: [{ type: 'galaxy', cite: 'galaxy', hold: 12, text: 'Every star is a file.' }, { type: 'title', assemble: true, hold: 6 }, { type: 'billing', cite: 'totals', hold: 6 }] }, { facts: [...FACTS.facts, { id: 'galaxy', values: { filesNow: 9, everyStar }, commits: [] }] }, {}).errors;
  assert.deepEqual(at(1), []);
  assert.match(at(4).join(), /1 in 4/);
});

test('the galaxy count stays exact when a merge deletes a file', (t) => {
  const r = repo(t), env = { GIT_AUTHOR_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'a@example.com', GIT_COMMITTER_NAME: 'Ada', GIT_COMMITTER_EMAIL: 'a@example.com' };
  r.commit('start', '2024-01-01T10:00:00+05:30', { files: { 'a.js': 'a', 'b.js': 'b', 'c.js': 'c', 'd.js': 'd', 'e.js': 'e' } });
  r.git(['checkout', '-q', '-b', 'side']); r.commit('side', '2024-01-02T10:00:00+05:30', { files: { 's.js': 's' } });
  r.git(['checkout', '-q', 'main']); r.commit('main', '2024-01-03T10:00:00+05:30', { files: { 'm.js': 'm' } });
  r.git(['merge', '-q', '--no-commit', '--no-ff', 'side'], env); r.git(['rm', '-q', '-f', 'a.js', 'b.js', 'c.js', 'd.js']); r.git(['commit', '-q', '-m', 'merge'], env);
  const { stars } = buildFacts(r.dir);
  assert.equal(stars.now, 3);
  assert.equal(stars.counts.at(-1), 3);
  assert.equal(stars.countExact, true);
});

test('understands repository links', () => {
  for (const l of ['https://github.com/expressjs/express', 'http://www.github.com/expressjs/express/', 'github.com/expressjs/express.git', 'git@github.com:expressjs/express.git', 'https://github.com/expressjs/express/tree/master/lib?x=1#y', 'expressjs/express']) {
    const s = parseSource(l); assert.equal(s.url, 'https://github.com/expressjs/express.git', l); assert.equal(s.link, 'github.com/expressjs/express');
  }
  assert.equal(parseSource('https://github.com/a/b/compare/v1.0...v2.0').range, 'v1.0..v2.0');
  assert.equal(parseSource('https://github.com/a/b/releases/tag/v2.0').tag, 'v2.0');
  assert.equal(parseSource(os.tmpdir()).local, path.resolve(os.tmpdir()));
});

test('refuses links that could be used as an attack', () => {
  for (const l of ['https://github.com/--upload-pack=x/y', 'https://github.com/a/-b', 'https://evil.example/a/b', 'ext::sh -c id', 'file:///etc', 'https://github.com/a/b/compare/--output=x...v2', 'https://github.com/../..', 'https://github.com/a', '-oProxyCommand=x', 'https://github.com/a/b%0a--x'])
    assert.throws(() => parseSource(l), undefined, l);
});

test('a release link means everything since the previous release', (t) => {
  const r = repo(t);
  r.commit('a', '2024-01-01T10:00:00+05:30'); r.git(['tag', 'v1']); r.commit('b', '2024-01-02T10:00:00+05:30'); r.git(['tag', 'v2']);
  assert.equal(rangeFor({ tag: 'v2' }, r.dir), 'v1..v2');
  assert.equal(rangeFor({ tag: 'v1' }, r.dir), 'v1');
});

test('the automatic story passes the checker and stays in date order', (t) => {
  const r = repo(t);
  r.commit('inital commit', '2024-01-01T10:00:00+05:30', { files: { 'a.js': lines(5), 'b.js': lines(1200) } });
  r.commit('add login', '2024-01-05T10:00:00+05:30'); r.commit('redesign complete', '2024-06-01T10:00:00+05:30'); r.commit('redesign', '2024-06-15T10:00:00+05:30');
  fs.rmSync(path.join(r.dir, 'b.js')); r.commit('remove dead code', '2024-12-24T10:00:00+05:30');
  const { facts, commits } = buildFacts(r.dir), out = direct(facts, commits, { title: 'Demo' });
  assert.deepEqual(verify(out.script, facts, commits).errors, []);
  const texts = out.script.scenes.map((x) => x.text).filter(Boolean);
  for (const x of ['It started with a typo.', '2 weeks later.', 'Christmas Eve.']) assert.ok(texts.includes(x), x);
  assert.ok(out.seconds >= 18 && out.seconds <= 75);
  const g = out.script.scenes.findIndex((x) => x.type === 'galaxy'); assert.equal(out.script.scenes[g + 1].type, 'title');
});

test('a reformat is not a demolition, and unrelated messages are not a punchline', (t) => {
  const r = repo(t);
  r.commit('start', '2024-01-01T10:00:00+05:30', { files: { 'a.js': lines(1500) } });
  r.commit('Reformat with black', '2024-02-01T10:00:00+05:30', { files: { 'a.js': lines(1500).replace(/let/g, 'var') } });
  r.commit('finished documentation', '2024-03-01T10:00:00+05:30'); r.commit('testing documentation', '2024-03-03T10:00:00+05:30');
  const { facts, commits } = buildFacts(r.dir), kinds = findBeats(facts, commits).map((b) => b.kind);
  assert.ok(!kinds.includes('demolition')); assert.ok(!kinds.includes('promise'));
});

test('a tiny repository still gets a valid trailer', (t) => {
  const r = repo(t); r.commit('start', '2024-01-01T10:00:00+05:30', { files: { 'a.js': 'x' } });
  const { facts, commits } = buildFacts(r.dir), out = direct(facts, commits, { title: 'Tiny' });
  assert.deepEqual(verify(out.script, facts, commits).errors, []);
});

test('no GitHub numbers for private or unknown repositories', () => {
  assert.equal(githubFact({ host: 'github.com', owner: 'a', name: 'b' }, { hidden: true }), null);
  assert.equal(githubFact({ host: 'gitlab.com', owner: 'a', name: 'b' }, { stars: 5 }), null);
});

test('star scenes need real numbers', () => {
  const at = (values, scene) => verify({ style: 'documentary', title: 'X', scenes: [scene, { type: 'title', hold: 6 }, { type: 'card', text: 'Two people', cite: 'totals', hold: 5 }, { type: 'billing', cite: 'totals', hold: 6 }] }, { facts: [...FACTS.facts, { id: 'github', values, commits: [] }] }, {}).errors;
  assert.deepEqual(at({ stars: 9, forks: 1, asOf: '2026-11-29' }, { type: 'sky', cite: 'github', hold: 5 }), []);
  assert.ok(at({ stars: 0, asOf: '2026-11-29' }, { type: 'sky', cite: 'github', hold: 5 }).length);
});

test('the first commit is the root, even when another clock says earlier', (t) => {
  const r = repo(t);
  r.commit('the real beginning', '2024-01-01T15:00:00+05:30'); r.commit('wrong clock', '2024-01-01T09:00:00+05:30');
  assert.equal(fact(buildFacts(r.dir), 'birth').values.message, 'the real beginning');
});

test('a patch series with one timestamp is not a storm of fixes', (t) => {
  const r = repo(t);
  for (let i = 0; i < 6; i++) r.commit(`fix part ${i}`, '2024-01-01T10:00:00+05:30');
  assert.equal(fact(buildFacts(r.dir), 'storm'), undefined);
  for (let i = 0; i < 4; i++) r.commit(`fix again ${i}`, `2024-02-01T10:0${i * 2}:00+05:30`);
  assert.equal(fact(buildFacts(r.dir), 'storm').values.count, 4);
});

test('snapshots give exact counts and keep paths private', async () => {
  const { snapshotStars } = await import('../skills/trailer/scripts/lib/stars.mjs');
  const s = snapshotStars([{ date: '2024-01-01', files: ['src/secretproject/a.c', 'b.c'] }, { date: '2025-01-01', files: ['b.c', 'c.c', 'd.c'] }]);
  assert.equal(s.now, 3); assert.equal(s.counts[0], 2); assert.equal(s.counts.at(-1), 3);
  assert.doesNotMatch(JSON.stringify(s), /secretproject|b\.c/);
});

test('"not one day off" needs a streak that covers the whole project', (t) => {
  const mk = (gap) => { const r = repo(t); for (let i = 0; i < 70; i++) r.commit(`day ${i}`, new Date(Date.UTC(2024, 0, 1 + i, 6)).toISOString().replace('.000Z', '+05:30')); if (gap) r.commit('much later', '2024-12-01T10:00:00+05:30'); const { facts, commits } = buildFacts(r.dir); return findBeats(facts, commits).find((b) => b.kind === 'streak'); };
  assert.ok(mk(false).scenes.some((x) => x.text === 'Not one day off.'));
  const broken = mk(true); assert.ok(!broken.scenes.some((x) => x.text)); assert.equal(broken.tag, 'Day after day');
});

test('roles come from real work, skip machines, and use each title once', (t) => {
  const r = repo(t), day = (i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), who = (n) => ({ name: n, email: `${n.toLowerCase()}@example.com` });
  r.commit('start', `${day(0)}T10:00:00+05:30`, who('Ada'));
  for (let i = 1; i <= 8; i++) { r.commit(`fix bug ${i}`, `${day(i)}T12:00:00+05:30`, who('Kim')); r.commit(`make search faster ${i}`, `${day(i)}T13:00:00+05:30`, who('Nia')); r.commit(`update French translation ${i}`, `${day(i)}T14:00:00+05:30`, who('Lee')); }
  r.commit('one', `${day(5)}T12:00:00+05:30`, who('Zed'));
  for (let i = 0; i < 9; i++) r.commit(`fix bump ${i}`, `${day(i)}T03:00:00+05:30`, { name: 'dependabot[bot]', email: 'x@example.com' });
  const roles = buildFacts(r.dir).facts.facts.filter((f) => /^role\d/.test(f.id)).map((f) => f.values), of = (n) => roles.find((x) => x.name === n);
  assert.equal(of('Ada').role, 'The Founder'); assert.equal(of('Kim').role, 'The Bug Hunter'); assert.equal(of('Kim').count, 8);
  assert.equal(of('Nia').role, 'The Accelerator'); assert.equal(of('Lee').role, 'The Translator'); assert.equal(of('Zed').role, 'The Ally');
  assert.ok(!roles.some((x) => /bot/.test(x.name)));
  const named = roles.filter((x) => x.key !== 'ally').map((x) => x.role); assert.equal(new Set(named).size, named.length);
});

test('no role says when someone works, rests or was away', async () => {
  const { ROLES } = await import('../skills/trailer/scripts/lib/roles.mjs');
  for (const r of Object.values(ROLES)) assert.doesNotMatch(`${r.title} ${r.text(2)}`, /night|midnight|weekend|holiday|sleep|away|comeback|in a row|in one day|hours?/i, r.title);
});

test('a character scene needs a role, and the life chart holds no emails', (t) => {
  const r = repo(t); r.commit('start', '2024-01-01T10:00:00+05:30'); r.commit('more', '2024-03-01T10:00:00+05:30');
  const { facts, commits, lives } = buildFacts(r.dir), at = (cite) => verify({ style: 'documentary', title: 'X', scenes: [{ type: 'commit', cite: 'birth', hold: 6 }, { type: 'character', cite, hold: 4 }, { type: 'title', hold: 6 }, { type: 'billing', cite: 'totals', hold: 6 }] }, facts, commits).errors;
  assert.deepEqual(at('role1'), []); assert.ok(at('birth').length); assert.ok(at('role9').length);
  assert.deepEqual(lives.people.Ada, [[0, 1], [60, 1]]); assert.doesNotMatch(JSON.stringify(lives), /@/);
});

test('the GitHub date is always a date, never anything else', () => {
  const f = githubFact({ host: 'github.com', owner: 'a', name: 'b' }, { stars: 5, forks: 1 });
  assert.match(f.values.asOf, /^\d{4}-\d\d-\d\d$/);
  const at = (asOf) => verify({ style: 'documentary', title: 'X', scenes: [{ type: 'sky', cite: 'github', hold: 6 }, { type: 'title', hold: 6 }, { type: 'billing', cite: 'totals', hold: 6 }] }, { facts: [...FACTS.facts, { id: 'github', values: { stars: 5, forks: 1, asOf }, commits: [] }] }, {}).errors;
  assert.deepEqual(at('2026-11-29'), []); assert.match(at('/home/someone/repo.git').join(), /valid date/);
});

test('no script passes a folder where the date belongs', () => {
  for (const f of ['make.mjs', 'history.mjs']) { const src = fs.readFileSync(new URL(`../skills/trailer/scripts/${f}`, import.meta.url), 'utf8'); for (const m of src.matchAll(/githubFact\(([^)]*)\)/g)) assert.equal(m[1].split(',').length, 2, `${f}: ${m[0]}`); }
});

test('one commit with a colleague\'s address does not merge two people', (t) => {
  const r = repo(t);
  for (let i = 1; i <= 9; i++) { r.commit(`a${i}`, `2024-01-0${i}T10:00:00+05:30`, { name: 'Ada', email: 'ada@example.com' }); r.commit(`b${i}`, `2024-02-0${i}T10:00:00+05:30`, { name: 'Bob', email: 'bob@example.com' }); r.commit(`c${i}`, `2024-03-0${i}T10:00:00+05:30`, { name: 'Bob', email: 'bob@home.example' }); }
  r.commit('slip', '2024-04-01T10:00:00+05:30', { name: 'Bob', email: 'ada@example.com' });
  const f = fact(buildFacts(r.dir), 'totals').values; assert.equal(f.people, 2);
});

test('the mailmap is honoured', (t) => {
  const r = repo(t); r.commit('a', '2024-01-01T10:00:00+05:30', { name: 'ada', email: 'old@example.com', files: { '.mailmap': 'Ada Lovelace <ada@example.com> <old@example.com>\n' } });
  r.commit('b', '2024-01-02T10:00:00+05:30', { name: 'Ada Lovelace', email: 'ada@example.com' });
  assert.deepEqual(fact(buildFacts(r.dir), 'cast').values.names, ['Ada Lovelace']);
});
