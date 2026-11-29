import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFacts } from '../skills/trailer/scripts/lib/facts.mjs';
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
  for (const n of ['Claude', 'Cursor Agent', 'Copilot']) assert.equal(roleOf(n), 'ai');
  for (const n of ['Claudette Moreau', 'Abbott', 'Robotham']) assert.equal(roleOf(n), 'human');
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
