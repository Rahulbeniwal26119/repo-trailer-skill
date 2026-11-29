// Finds a story without an AI: score what happened, keep the best few beats, and
// put them in date order. Every line still goes through the checker.
import { verify } from './verify.mjs';
import { sceneSeconds } from './schema.mjs';
import { hash } from './stage.mjs';

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COMMON = new Set('about above added adding adds after again also always another article articles because been before being below better between build bump calls change changed changes check class clean cleanup code commit complete completed config could create default delete deleted docs done each error errors example examples feature features file files final finally finished first fixed fixes fixing from function have help improve improved initial instead into issue issues last least main make makes merge method minor missing more move moved name needed never notes only option options other output page pages pass path please readme refactor release remove removed removes rename request return review same script server should simple some spec style support switch test tests than that their them then there these they this those time type types unused update updated updates updating used using value version when where which with without work working would wrong'.split(' '));
const REDO = /^(re-?(write|writes|writing|wrote|written|design|designed|designing|vamp|vamped|vamping|wamp|wamped|wamping|work|worked|working|build|built|building|do|done|structured?|factor)|overhaul(ed)?)$/i;
const HOLIDAY = { '12-24': 'Christmas Eve.', '12-25': 'Christmas Day.', '12-31': "New Year's Eve.", '01-01': "New Year's Day.", '02-14': "Valentine's Day.", '10-31': 'Halloween.', '04-01': "April Fools' Day." };
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const words = (s) => (s.toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []);

function later(a, b) {
  const n = days(a, b), f = (k, w) => `${k} ${w}${k === 1 ? '' : 's'} later.`;
  if (n < 1) return 'The same day.';
  if (n < 14) return f(n, 'day');
  if (n < 61) return f(Math.floor(n / 7), 'week');
  if (n < 731) return f(Math.floor(n / 30.44), 'month');
  return f(Math.floor(n / 365.25), 'year');
}
function moment(d) {
  const [y, m, x] = d.split('-');
  if (HOLIDAY[`${m}-${x}`]) return HOLIDAY[`${m}-${x}`];
  const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
  if (wd === 5 && x === '13') return 'Friday the 13th.';
  return `${MONTH[m - 1]} ${y}.`;
}

export function findBeats(facts, commits) {
  const F = Object.fromEntries(facts.facts.map((f) => [f.id, f])), beats = [], list = Object.entries(commits).map(([h, c]) => ({ id: `commit:${h}`, ...c })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), total = list.length;
  const add = (kind, score, date, scenes, tag, end = date) => beats.push({ kind, score, date, end, scenes, tag });
  const short = (c) => c.text.length <= 58;

  // A version that took a very long time.
  const pre = new Map();
  for (const c of list) { const m = /^(?:release[: ]+|linux )?v?(\d+\.\d+(?:\.\d+)?)[-. ]?(alpha|beta|rc|pre)\d*\b/i.exec(c.text); if (m && short(c)) pre.set(m[1], [...(pre.get(m[1]) || []), c]); }
  for (const [v, l] of pre) {
    const end = list.find((c) => new RegExp(`^(release[: ]+|linux )?v?${v.replace(/\./g, '\\.')}$`, 'i').test(c.text) && c.date >= l[l.length - 1].date), n = end && days(l[0].date, end.date);
    if (!end || n < 240) continue;
    const mid = l.slice(1).filter((_, i, a) => a.length <= 7 || i % Math.ceil(a.length / 7) === 0);
    add('wait', 40 + 16 * Math.log10(n), l[0].date, [{ type: 'card', text: moment(l[0].date), cite: l[0].id, hold: 1.8 }, { type: 'commit', cite: l[0].id, hold: 3.2 }, ...(mid.length >= 3 ? [{ type: 'barrage', cite: mid.map((c) => c.id), hold: 4 }] : []), { type: 'black', hold: 0.6 }, { type: 'card', text: later(l[0].date, end.date), cite: [l[0].id, end.id], hold: 2.1 }, { type: 'commit', cite: end.id, hold: 3 }], 'Good things take time', end.date);
  }

  // "Complete". And then it was not.
  let best = null;
  const rare = new Map(); for (const c of list) for (const w of new Set(words(c.text))) rare.set(w, (rare.get(w) || 0) + 1);
  list.forEach((c, i) => {
    if (c.text.length > 40 || !/(^(finally|final|finished|completed?|done|last (one|time|fix))\b|\b(completed?|done|finished|final|for good)[.! ]*$)/i.test(c.text)) return;
    const all = (t) => words(t).filter((w) => !COMMON.has(w)), own = words(c.text).filter((w) => !COMMON.has(w) && rare.get(w) >= 2 && rare.get(w) <= Math.max(14, total * 0.06));
    for (let j = i + 1; j < Math.min(list.length, i + 60); j++) {
      const o = list[j], n = days(c.date, o.date); if (n > 150) break;
      const hit = own.find((w) => words(o.text).includes(w)); if (!hit || o.text.length > 40 || o.text === c.text || /^(merge|revert|bump)\b/i.test(o.text)) continue;
      const A = new Set(all(c.text)), B = new Set(all(o.text)), same = [...A].filter((w) => B.has(w)).length;
      if (!REDO.test(hit) && (same < 2 || same / Math.min(A.size, B.size) < 0.5)) continue;
      const score = 46 + Math.max(0, 16 - o.text.length / 3) + (REDO.test(hit) ? 16 : 0) + (n >= 1 && n <= 30 ? 8 : 0);
      if (!best || score > best.score) best = { score, c, o };
    }
  });
  if (best) add('promise', best.score, best.c.date, [{ type: 'commit', cite: best.c.id, hold: 3.2 }, { type: 'card', text: later(best.c.date, best.o.date), cite: [best.c.id, best.o.id], hold: 1.9 }, { type: 'commit', cite: best.o.id, hold: 2.8 }], "It's never really finished", best.o.date);

  // Rebuilding the same thing, over and over.
  const redo = list.filter((c) => c.text.length <= 52 && words(c.text).some((w) => REDO.test(w)));
  if (redo.length >= 4 && redo.length <= total * 0.3 && (F.totals?.values.people || 1) <= 40) { const step = Math.max(1, Math.ceil(redo.length / 6)), l = redo.filter((_, i) => i % step === 0).slice(0, 6); if (l.length >= 3) add('redo', 34 + Math.min(16, redo.length), l[0].date, [{ type: 'barrage', cite: l.map((c) => c.id), hold: 4 }], "It's never really finished", l[l.length - 1].date); }

  // Versions, as a montage: the major ones, or a spread when there are few of those.
  const one = (l) => l.filter((c, i, a) => a.findIndex((o) => o.text.toLowerCase() === c.text.toLowerCase()) === i), shipped = one(list.filter((c) => /^([a-z]{1,12} )?v?\d+\.\d+(\.0)?$/i.test(c.text))), whole = shipped.filter((c) => /\b\d+\.0(\.0)?$/.test(c.text)), spread = shipped.filter((_, i) => i % Math.max(1, Math.ceil(shipped.length / 9)) === 0), major = whole.length >= 4 || shipped.length < 8 ? whole : spread;
  if (major.length >= 3) add('versions', 36 + Math.min(12, major.length * 2), major[0].date, [{ type: 'barrage', cite: major.slice(-10).map((c) => c.id), hold: 4.2 }], 'Version after version', major[major.length - 1].date);

  const k = F.streak?.values;
  // "Not one day off" is only fair when the streak is the whole life of the project.
  const always = k && F.totals && k.days >= F.totals.values.spanDays * 0.99, running = k && F.latest && days(k.to, F.latest.values.date) <= 2;
  if (k && k.days >= 60) add('streak', (always ? 34 : 18) + 14 * Math.log10(k.days), null, [...(always ? [{ type: 'card', text: 'Not one day off.', cite: 'streak', hold: 2 }] : []), { type: 'counter', cite: 'streak', value: 'days', hold: 3.6 }], running ? 'Still going' : 'Day after day');
  const tc = F.totals?.values.commits || 0;
  if (tc >= 20000) add('scale', 22 + 6 * Math.log10(tc), null, [{ type: 'counter', cite: 'totals', value: 'commits', hold: 3.2 }], 'One commit at a time');

  const q = F.silence?.values;
  if (q && q.days >= 25) add('silence', 34 + 14 * Math.log10(q.days), q.from, [{ type: 'card', text: ['Then it went quiet.', 'Then, silence.', 'And then... nothing.'][hash(facts.project.folder) % 3], cite: 'silence', hold: 2 }, { type: 'silence', cite: 'silence', hold: 4 }, { type: 'black', hold: 0.6 }, ...(q.message && q.message.length <= 58 ? [{ type: 'commit', cite: F.silence.commits.length > 1 ? `commit:${F.silence.commits[1]}` : 'silence', hold: 3 }] : [])], 'It came back', q.to);

  // A reformat or a move deletes lines without removing anything, so it does not count.
  const razed = ['rewrite', 'goodbye'].find((id) => { const v = F[id]?.values; return v && v.deleted >= 500 && v.deleted > 2 * (v.added || 0) && !/\b(mov(e|ed|ing)|submodule|extract|split|vendor\w*|renam\w*|reformat\w*|format\w*|prettier|lint\w*|black|convert\w*|migrat\w*|port(ed)?|now in)\b/i.test(v.message); }), w = razed && F[razed].values;
  if (w) { const m = moment(w.date), hol = Object.values(HOLIDAY).includes(m) || /13th/.test(m); add('demolition', 26 + 7 * Math.log10(w.deleted) + (hol ? 14 : 0), w.date, [{ type: 'card', text: m, cite: razed, hold: 1.8 }, { type: 'counter', cite: razed, value: 'deleted', hold: 3.2 }], 'Less is more'); }
  const s = F.storm?.values;
  if (s && s.count >= 4) add('storm', ((F.totals?.values.people || 1) > 200 ? 14 : 30) + Math.min(20, s.count * 2), s.date, [{ type: 'card', text: ['One of those days.', 'Just one more fix.', 'Almost there.'][hash(facts.project.folder + 'storm') % 3], cite: 'storm', hold: 1.9 }, { type: 'barrage', cite: 'storm', hold: 4 }], 'It works. For now.');
  const e = F.repeat1?.values;
  if (e && e.count >= 4 && e.message.length <= 34) add('echo', 24 + Math.min(16, e.count), null, [{ type: 'echo', cite: 'repeat1', hold: 3 }], 'Again and again');
  const p = F.stranger?.values;
  if (p && p.daysIn >= 14 && p.message && p.message.length <= 58) add('stranger', 26 + 5 * Math.log10(p.daysIn), p.date, [{ type: 'card', text: 'Then someone else showed up.', cite: 'stranger', hold: 2.1 }, { type: 'commit', cite: 'stranger', hold: 3 }], 'Better together');
  const g = F.night?.values;
  if (g && g.message.length <= 46) add('night', 20 + Math.min(8, g.count / 4), g.date, [{ type: 'clock', cite: 'night', hold: 2.8 }], 'Sleep is optional');
  const b = F.busiest?.values;
  if (b && b.count >= 8) add('busiest', 18 + 8 * Math.log10(b.count), b.date, [{ type: 'counter', cite: 'busiest', value: 'count', hold: 2.8 }], 'One day at a time');
  return beats.sort((x, y) => y.score - x.score);
}

export function direct(facts, commits, opt = {}) {
  const F = Object.fromEntries(facts.facts.map((f) => [f.id, f])), raw = opt.title || opt.name || facts.project.remote?.split('/')[1] || facts.project.folder, title = (/[A-Z]/.test(raw) ? raw : raw.charAt(0).toUpperCase() + raw.slice(1)).replace(/[-_]+/g, ' ').slice(0, 32), found = findBeats(facts, commits), skip = new Set();
  const start = F.birth || F.opening, years = (F.totals?.values.spanYears) || 0, crowd = F.totals?.values.people || 1;
  // The most striking roles go on screen; a plain "ally" never does.
  const rank = ['founder', 'gatekeeper', 'accelerator', 'demolisher', 'bughunter', 'translator', 'guardian', 'storyteller', 'polisher', 'builder', 'explorer', 'keeper', 'veteran'], roles = facts.facts.filter((f) => /^role\d+$/.test(f.id) && f.values.key !== 'ally'), floor = Math.max(3, (F.totals?.values.commits || 0) * 0.004);
  const big = roles.filter((f) => f.values.commits >= floor), stars = (big.length ? big : roles.slice(0, 1)).sort((a, b) => rank.indexOf(a.values.key) - rank.indexOf(b.values.key)).slice(0, 3).sort((a, b) => b.values.commits - a.values.commits);
  for (let round = 0; round < 12; round++) {
    const pool = found.filter((x) => !skip.has(x)), lead = pool[0], chosen = [];
    let used = 0;
    for (const x of pool) {
      const secs = x.scenes.reduce((a, sc) => a + sceneSeconds(sc, facts), 0);
      if (used + secs > (stars.length > 1 ? 19 : F.github ? 22 : 24) || chosen.length >= 4 || chosen.some((y) => y.kind === x.kind)) continue;
      // Beats may touch but not overlap: overlapping ones cannot stay in date order.
      if (x.date && chosen.some((y) => y.date && x.date < y.end && y.date < x.end)) continue;
      if (x.kind === 'redo' && chosen.some((y) => y.kind === 'promise') && x.end > chosen.find((y) => y.kind === 'promise').date) continue;
      chosen.push(x); used += secs;
    }
    const dated = chosen.filter((x) => x.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.end < b.end ? -1 : 1)), free = chosen.filter((x) => !x.date && !['streak', 'scale'].includes(x.kind)), late = chosen.filter((x) => ['streak', 'scale'].includes(x.kind)); // totals make the best build-up to the galaxy
    const open = [];
    if (start?.values.message && start.values.message.length <= 70) open.push({ type: 'commit', cite: start.id, hold: 3.8 });
    else if (start) open.push({ type: 'card', text: `${start.values.date.slice(0, 4)}.`, cite: start.id, hold: 1.8 });
    if (start?.values.message && /\b(inital|intial|initail|inital|initiall?|inti(al|tal))\b/i.test(start.values.message) && !/\binitial\b/i.test(start.values.message)) open.push({ type: 'card', text: 'It started with a typo.', cite: start.id, hold: 2 });
    const style = opt.style || (years >= 15 ? 'documentary' : null) || { wait: 'documentary', stranger: 'documentary', streak: 'documentary', scale: 'documentary', silence: 'thriller', promise: 'thriller', redo: 'thriller', night: 'thriller', demolition: 'action', storm: 'action', echo: 'action', busiest: 'action' }[lead?.kind] || (years >= 5 ? 'documentary' : 'thriller');
    const body = [...open, ...free.flatMap((x) => x.scenes), ...dated.flatMap((x) => x.scenes), ...late.flatMap((x) => x.scenes), ...stars.map((f) => ({ type: 'character', cite: f.id, hold: 3.4 }))], owner = []; // owner[i]: the beat behind scene i
    open.forEach(() => owner.push(null)); for (const x of [...free, ...dated, ...late]) x.scenes.forEach(() => owner.push(x));
    const all = F.galaxy && F.galaxy.values.everyStar > 1 ? `One star, ${F.galaxy.values.everyStar} files.` : 'Every star is a file.';
    const tail = [...(F.galaxy ? [{ type: 'galaxy', cite: 'galaxy', text: all, hold: 10 }] : F.pulse ? [{ type: 'pulse', cite: 'pulse', hold: 4.6 }] : []), ...(crowd >= 8 ? [{ type: 'counter', cite: 'totals', value: 'people', hold: 2.6 }] : []), ...(F.github?.values.stars >= 25 ? [{ type: 'sky', cite: 'github', hold: 4.2 }] : []), { type: 'title', tagline: lead?.tag || 'The story so far', hold: F.galaxy ? 5.7 : 4.4, ...(F.galaxy ? { assemble: true } : {}) }, { type: 'billing', cite: 'totals', hold: 4.4, ...(opt.link ? { link: opt.link } : {}) }];
    const script = { title, style, format: opt.format || 'wide', ...(opt.unofficial ? { unofficial: true } : {}), scenes: [...body, ...tail] }, r = verify(script, facts, commits);
    // The crowd number must not split the galaxy from the title it turns into.
    for (const pick of [(x) => x.type === 'counter' && x.cite === 'totals' && x.value === 'people', (x) => x.type === 'sky']) { const gi = script.scenes.findIndex((x) => x.type === 'galaxy'), ci = script.scenes.findIndex(pick); if (gi >= 0 && ci > gi) { const [c] = script.scenes.splice(ci, 1); script.scenes.splice(gi, 0, c); } }
    if (!r.errors.length) return { script, story: chosen.map((x) => x.kind), seconds: r.seconds };
    const bad = r.errors.map((m) => +(/^scene (\d+)/.exec(m)?.[1] || 0) - 1).map((i) => owner[i]).filter(Boolean);
    if (!bad.length) throw new Error(`Could not build a trailer: ${r.errors[0]}`);
    bad.forEach((x) => skip.add(x));
  }
  throw new Error('Could not build a trailer from this history.');
}
