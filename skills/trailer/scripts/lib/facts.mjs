import path from 'node:path';
import { git, tryGit, readCommits } from './git.mjs';
import { holdBackReason, cleanText, roleOf, aiBrand, displayName, isProjectCode } from './safety.mjs';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = (d) => { const [y, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]} ${y}`; };
export const weekday = (d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${d}T12:00:00Z`).getUTCDay()];
const clock = (c) => `${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')}`;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5);
const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;

function resolvePeople(commits, aliases) {
  const parent = new Map();
  const find = (k) => { while (parent.get(k) !== k) k = parent.get(k); return k; };
  const add = (k) => { if (!parent.has(k)) parent.set(k, k); return k; };
  const join = (a, b) => parent.set(find(add(a)), find(add(b)));
  const alias = new Map(aliases.map(([a, b]) => [a.toLowerCase(), b]));
  const keyOf = (n) => `n:${(alias.get(n.toLowerCase()) || n).toLowerCase()}`;
  for (const c of commits) for (const p of [c, ...c.co]) join(`e:${p.email}`, keyOf(p.name));
  const people = new Map();
  for (const c of commits) {
    for (const [p, main] of [[c, true], ...c.co.map((x) => [x, false])]) {
      const id = find(keyOf(p.name));
      const e = people.get(id) || { names: new Map(), commits: 0, coauthored: 0, first: c, offsets: new Set(), emails: [] };
      const shown = alias.get(p.name.toLowerCase()) || p.name;
      e.names.set(shown, (e.names.get(shown) || 0) + 1);
      e.emails.push(p.email);
      if (main) { e.commits++; e.offsets.add(c.offset); c.person = id; } else e.coauthored++;
      people.set(id, e);
    }
  }
  for (const e of people.values()) {
    e.name = displayName([...e.names].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0]);
    e.role = [...e.names.keys()].map((n) => roleOf(n, e.emails[0])).find((r) => r !== 'human') || 'human';
    delete e.emails;
  }
  return people;
}

// Servers, CI and web editors stamp commits +00:00, so "3 AM" there means nothing.
// Trust it only for people whose other commits show a neighbouring zone (UK, Portugal).
const trustsClock = (c, people) => {
  if (c.offset !== '+00:00') return true;
  const others = [...people.get(c.person).offsets].filter((o) => o !== '+00:00');
  return others.length > 0 && others.every((o) => o === '+01:00');
};

export function buildFacts(repo, opts = {}) {
  const warnings = [];
  const range = opts.range || 'HEAD';
  if (!tryGit(repo, ['rev-parse', '--git-dir'])) throw new Error('This folder is not a git repository.');
  if (!tryGit(repo, ['rev-parse', '--verify', '--quiet', 'HEAD'])) throw new Error('This repository has no commits yet.');
  if (opts.range && !tryGit(repo, ['rev-list', '--max-count=1', range, '--'])) throw new Error(`No commits found for "${range}". Use two tags or commits, such as v1.0..v2.0.`);
  const count = Number(git(repo, ['rev-list', '--count', range, '--']).trim());
  if (!count) throw new Error('No commits in that range.');
  const withStats = count <= 15000 || !!opts.deep;
  if (!withStats) warnings.push(`Large history (${count} commits): line counts skipped. Pass --deep to include them.`);
  const shallow = tryGit(repo, ['rev-parse', '--is-shallow-repository']) === 'true';
  if (shallow) warnings.push('Shallow clone: the real beginning is missing, so origin, total and gap facts are left out. Run: git fetch --unshallow');
  const isRange = !!opts.range;
  if (count < 20) warnings.push(`Only ${count} commits. There may not be enough history for a story, so say so before making one.`);

  const all = readCommits(repo, range, withStats);
  const commits = all.filter((c) => c.sane);
  if (commits.length < all.length) warnings.push(`${all.length - commits.length} commits have impossible dates and were ignored.`);
  if (!commits.length) throw new Error('No commits with usable dates.');
  const people = resolvePeople(commits, opts.aliases || []);
  const person = (c) => people.get(c.person);
  const held = { security: 0, personal: 0, profanity: 0 };
  for (const c of commits) {
    c.text = cleanText(c.subject);
    c.hold = c.text ? holdBackReason(c.subject) : 'empty';
    if (held[c.hold] !== undefined) held[c.hold]++;
    c.role = person(c).role;
    c.clockOk = trustsClock(c, people);
    c.add = 0; c.del = 0;
    for (const f of c.files) if (isProjectCode(f.path, f.add)) { c.add += f.add; c.del += f.del; }
  }
  const human = commits.filter((c) => c.role !== 'bot');
  const spoken = human.filter((c) => !c.hold && !c.merge && !/^merge\b/i.test(c.text));

  const facts = [];
  const put = (id, claim, values, list = [], extra = {}) => facts.push({ id, claim, values, commits: list.map((c) => c.short), ...extra });
  const quote = (c) => (c.hold ? null : c.text);
  const first = commits[0], last = commits[commits.length - 1];

  if (!shallow) put(isRange ? 'opening' : 'birth', `${isRange ? 'First commit in range' : 'First commit'}: ${longDate(first.date)}${quote(first) ? `, "${first.text}"` : ' (message held back)'}`,
    { date: first.date, message: quote(first), by: person(first).name, files: first.files.length }, [first]);

  const humans = [...people.values()].filter((p) => p.role === 'human').sort((a, b) => b.commits + b.coauthored - a.commits - a.coauthored);
  const days = new Set(commits.map((c) => c.date));
  const span = dayNum(last.date) - dayNum(first.date) + 1;
  if (!shallow) put('totals', `${plural(commits.length, 'commit')} by ${plural(humans.length, 'person').replace('persons', 'people')} over ${plural(span, 'day')}, active on ${plural(days.size, 'day')}`,
    { commits: commits.length, people: humans.length, spanDays: span, spanMonths: Math.floor(span / 30.44), spanYears: Math.floor(span / 365.25), activeDays: days.size, from: first.date, to: last.date });

  if (withStats) {
    const body = spoken.filter((c) => c !== first);
    const rewrite = body.filter((c) => c.del >= 300).sort((a, b) => b.del - a.del)[0];
    if (rewrite) put('rewrite', `Biggest deletion of project code: -${rewrite.del.toLocaleString('en-US')} lines (and +${rewrite.add.toLocaleString('en-US')}) on ${longDate(rewrite.date)}, "${rewrite.text}"`,
      { deleted: rewrite.del, added: rewrite.add, date: rewrite.date, message: rewrite.text }, [rewrite]);
    const growth = body.filter((c) => c.add >= 300 && c !== rewrite).sort((a, b) => b.add - a.add)[0];
    if (growth) put('growth', `Biggest addition of project code: +${growth.add.toLocaleString('en-US')} lines on ${longDate(growth.date)}, "${growth.text}"`,
      { added: growth.add, deleted: growth.del, date: growth.date, message: growth.text }, [growth]);
    const bye = body.filter((c) => c !== rewrite && c.del >= 150 && c.del > c.add * 2 && /\b(remov|delet|retir|drop|kill|goodbye|bye|clean|purge|sunset)/i.test(c.text)).sort((a, b) => b.del - a.del)[0];
    if (bye) put('goodbye', `Something was let go: -${bye.del.toLocaleString('en-US')} lines on ${longDate(bye.date)}, "${bye.text}"`, { deleted: bye.del, date: bye.date, message: bye.text }, [bye]);
  }

  const byDay = new Map();
  for (const c of human) byDay.set(c.date, [...(byDay.get(c.date) || []), c]);
  const busy = [...byDay].sort((a, b) => b[1].length - a[1].length)[0];
  if (busy && busy[1].length >= 5) put('busiest', `Busiest day: ${plural(busy[1].length, 'commit')} on ${weekday(busy[0])} ${longDate(busy[0])}`, { count: busy[1].length, date: busy[0], weekday: weekday(busy[0]) }, busy[1].slice(0, 12));

  const sorted = [...byDay.keys()].sort();
  let best = null, start = 0;
  for (let i = 1; i <= sorted.length; i++) if (i === sorted.length || dayNum(sorted[i]) - dayNum(sorted[i - 1]) !== 1) {
    if (!best || i - start > best.n) best = { n: i - start, from: sorted[start], to: sorted[i - 1] };
    start = i;
  }
  if (best && best.n >= 5) put('streak', `Longest streak: ${best.n} days in a row, ${longDate(best.from)} to ${longDate(best.to)}`, { days: best.n, from: best.from, to: best.to });

  const nights = human.filter((c) => c.clockOk && c.hour < 5);
  const untrusted = human.filter((c) => !c.clockOk).length;
  if (untrusted) warnings.push(`${untrusted} commits are stamped in UTC and may come from a server, so they were not used for time-of-day facts.`);
  const pick = nights.filter((c) => !c.hold && !c.merge).sort((a, b) => Math.abs(a.hour * 60 + a.minute - 200) - Math.abs(b.hour * 60 + b.minute - 200))[0];
  if (pick) put('night', `${plural(nights.length, 'commit')} between midnight and 5 AM. One at ${clock(pick)} on ${longDate(pick.date)}: "${pick.text}"`,
    { count: nights.length, time: clock(pick), hour: pick.hour, minute: pick.minute, date: pick.date, message: pick.text, by: person(pick).name }, [pick]);

  const fixy = (s) => /\b(fix(e[sd]|ing)?|bug|hotfix|again|retry|try|trying|attempt|pls|please|work|oops|typo|revert|debug)\b/i.test(s);
  let storm = null, run = [];
  for (const c of [...spoken, null]) {
    const prev = run[run.length - 1];
    if (c && fixy(c.text) && (!prev || (c.person === prev.person && c.time - prev.time < 3 * 3600))) { run.push(c); continue; }
    if (run.length >= 3 && (!storm || run.length > storm.length)) storm = run;
    run = c && fixy(c.text) ? [c] : [];
  }
  if (storm) {
    const mins = Math.round((storm[storm.length - 1].time - storm[0].time) / 60);
    put('storm', `${storm.length} fixes in a row in ${plural(mins, 'minute')} on ${longDate(storm[0].date)}`, { count: storm.length, minutes: mins, date: storm[0].date, messages: storm.slice(0, 12).map((c) => c.text) }, storm.slice(0, 12));
  }

  const same = new Map();
  for (const c of spoken) { const k = c.text.toLowerCase(); same.set(k, [...(same.get(k) || []), c]); }
  const repeats = [...same.values()].filter((l) => l.length >= 3).sort((a, b) => b.length - a.length).slice(0, 5);
  repeats.forEach((l, i) => put(`repeat${i + 1}`, `The message "${l[0].text}" was used ${l.length} times`, { count: l.length, message: l[0].text }, l.slice(0, 8)));

  if (!shallow) {
    let gap = null;
    for (let i = 1; i < human.length; i++) { const d = Math.floor((human[i].time - human[i - 1].time) / 86400); if (d >= 14 && (!gap || d > gap.d)) gap = { d, a: human[i - 1], b: human[i] }; }
    if (gap) put('silence', `Longest silence: ${gap.d} days, from ${longDate(gap.a.date)} to ${longDate(gap.b.date)}.${quote(gap.b) ? ` It ended with "${gap.b.text}"` : ' The message that ended it is held back, so do not guess at it'}`,
      { days: gap.d, from: gap.a.date, to: gap.b.date, message: quote(gap.b), before: quote(gap.a) }, gap.b.hold ? [gap.a] : [gap.a, gap.b]);
  }

  const reverts = spoken.filter((c) => /^revert\b/i.test(c.text));
  if (reverts.length) put('reverts', `${plural(reverts.length, 'revert')}, such as "${reverts[0].text}"`, { count: reverts.length, message: reverts[0].text, date: reverts[0].date }, reverts.slice(0, 6));

  const joiners = humans.filter((p) => p.commits > 0).sort((a, b) => a.first.time - b.first.time);
  if (joiners.length > 1 && !shallow) { const p = joiners[1]; put('stranger', `The second person to commit: ${p.name}, on ${longDate(p.first.date)}${quote(p.first) ? `, "${p.first.text}"` : ''}`, { name: p.name, date: p.first.date, message: quote(p.first), daysIn: dayNum(p.first.date) - dayNum(first.date) }, p.first.hold ? [] : [p.first]); }

  if (!shallow && !isRange) for (const n of [100, 500, 1000, 5000, 10000, 50000]) { const c = commits[n - 1]; if (c && !c.hold) put(`commit${n}`, `Commit number ${n.toLocaleString('en-US')}: ${longDate(c.date)}, "${c.text}"`, { number: n, date: c.date, message: c.text }, [c]); }

  const tags = tryGit(repo, ['for-each-ref', '--sort=creatordate', '--format=%(refname:short)%1f%(creatordate:short)', 'refs/tags']).split('\n').filter(Boolean).map((l) => l.split('\x1f')).filter(([n]) => n.length <= 24 && !holdBackReason(n));
  if (tags.length) { const t = tags[tags.length - 1]; put('releases', `${plural(tags.length, 'tag')}; first ${tags[0][0]} on ${longDate(tags[0][1])}, latest ${t[0]} on ${longDate(t[1])}`, { count: tags.length, first: tags[0][0], firstDate: tags[0][1], latest: t[0], latestDate: t[1] }); }

  const w0 = dayNum(first.date), weeks = Math.max(1, Math.ceil(span / 7)), series = Array(weeks).fill(0);
  for (const c of commits) series[Math.min(weeks - 1, Math.max(0, Math.floor((dayNum(c.date) - w0) / 7)))]++;
  if (!shallow) put('pulse', `Commits per week across ${plural(weeks, 'week')}, peak ${Math.max(...series)}`, { series, weeks, peak: Math.max(...series), from: first.date, to: last.date });

  put('latest', `Most recent commit: ${longDate(last.date)}${quote(last) ? `, "${last.text}"` : ''}`, { date: last.date, message: quote(last) }, last.hold ? [] : [last]);
  const top = humans.slice(0, 80);
  const ai = [...new Set([...people.values()].filter((p) => p.role === 'ai').map((p) => aiBrand(p.name)))];
  put('cast', `${plural(humans.length, 'person').replace('persons', 'people')}: ${top.slice(0, 12).map((p) => p.name).join(', ')}${humans.length > 12 ? ' and more' : ''}`, { names: top.map((p) => p.name), total: humans.length, ai });

  const odd = spoken.filter((c) => c.text.length <= 60 && (/^(-|\W+$)|!{2,}|\b(wip|oops|finally|at last|hope|please|pls|sigh|ugh|argh|damn|why|magic|hack|temp|lol|idk|sorry|dead|monster|nightmare|coffee|sleep|tired|love|hate|yolo|again|actually|really|last time|one more)\b/i.test(c.text) || c.text.length <= 4 || (c.text.length > 6 && c.text === c.text.toUpperCase() && /[A-Z]{3}/.test(c.text))));
  const brief = (c) => ({ id: `commit:${c.short}`, date: c.date, text: c.text });
  const step = Math.max(1, Math.floor(spoken.length / 70));

  // Near-identical names are usually one person on two machines.
  const dup = [];
  for (let i = 0; i < humans.length && i < 60; i++) for (let j = i + 1; j < humans.length && j < 60; j++) {
    const a = humans[i].name.toLowerCase().split(/\s+/), b = humans[j].name.toLowerCase().split(/\s+/);
    if (a[0] === b[0] && (a.length === 1 || b.length === 1)) dup.push([humans[j].name, humans[i].name]);
  }
  if (dup.length) warnings.push(`Possibly the same person: ${dup.slice(0, 5).map(([a, b]) => `"${a}" and "${b}"`).join('; ')}. Ask, then rerun with --alias "${dup[0][0]}=${dup[0][1]}".`);

  const pkgName = (() => { try { return JSON.parse(git(repo, ['show', 'HEAD:package.json'])).name; } catch { return null; } })();
  const remote = tryGit(repo, ['config', '--get', 'remote.origin.url']).replace(/\.git$/, '').match(/[:/]([^/:]+\/[^/]+)$/)?.[1] || null;
  return {
    facts: {
      tool: 'repo-trailer', version: 1,
      project: { folder: path.basename(path.resolve(repo)), package: pkgName, remote }, range: opts.range || null,
      warnings, heldBack: held, facts, odd: odd.slice(0, 30).map(brief), sample: spoken.filter((_, i) => i % step === 0).map(brief),
    },
    commits: Object.fromEntries(spoken.map((c) => [c.short, { date: c.date, text: c.text, time: c.clockOk ? clock(c) : null, ...(withStats ? { added: c.add, deleted: c.del } : {}) }])),
  };
}
