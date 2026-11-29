// Turns file history into star data. Paths never leave this function: the output
// holds only numbers, so nothing about private folder names can leak.
import { git } from './git.mjs';
import { isProjectFile } from './safety.mjs';

const MAX_STARS = 5000;

// For enormous repositories: the real file list at a few dozen moments. Counts are exact
// at each one; stars born between two of them are spread across the gap.
export function snapshotStars(list) {
  const total = new Set(), groups = new Map(), group = [], ids = new Map(), dates = [], who = [], ev = [], counts = [], SUB = 8;
  const sets = list.map(({ date, files }) => ({ date, files: files.filter(isProjectFile) }));
  for (const s of sets) for (const f of s.files) total.add(f);
  const keep = Math.max(1, Math.ceil(total.size / MAX_STARS)), h = (p) => { let x = 7; for (let i = 0; i < p.length; i++) x = (Math.imul(x, 31) + p.charCodeAt(i)) >>> 0; return x; };
  let live = new Set();
  for (const { date, files } of sets) {
    const now = new Set(files.filter((f) => h(f) % keep === 0)), a = [...now].filter((f) => !live.has(f)), d = [...live].filter((f) => !now.has(f));
    for (let k = 0; k < SUB; k++) {
      const add = a.filter((_, i) => i % SUB === k).map((f) => { if (!ids.has(f)) { const g = f.split('/').slice(0, 1).join('/'); if (!groups.has(g)) groups.set(g, groups.size); ids.set(f, group.length); group.push(groups.get(g)); } return ids.get(f); });
      dates.push(date); who.push(k % 3); counts.push(files.length); ev.push([add, [], d.filter((_, i) => i % SUB === k).map((f) => ids.get(f))]);
    }
    live = now;
  }
  const last = sets[sets.length - 1].files.length;
  return { dates, who, counts, ev, group, files: total.size, now: last, countExact: true, everyStar: keep, snapshots: sets.length };
}

// Merges can change files on their own, which plain history does not show. When the
// result disagrees with the real tree, follow the main line instead: it is exact.
export function readStars(repo, range, personOf, light) {
  const base = light ? ['-M100%'] : ['-M'], plain = walk(repo, range, personOf, base);
  return !plain || plain.countExact ? plain : walk(repo, range, personOf, [...base, '--first-parent', '-m']) || plain;
}

function walk(repo, range, personOf, extra) {
  const raw = git(repo, ['log', '--no-ext-diff', '--no-textconv', ...extra, '--topo-order', '--reverse', '--name-status', '--format=%x1e%at%x1f%ad%x1f%aE', '--date=short', range, '--']);
  const live = new Map(), groups = new Map(), group = [], dates = [], who = [], ev = [], counts = [], people = new Map();
  let day = '';
  const groupOf = (p) => { const k = p.split('/').slice(0, -1).slice(0, 2).join('/'); if (!groups.has(k)) groups.set(k, groups.size); return groups.get(k); };
  const birth = (p) => { const id = group.length; group.push(groupOf(p)); live.set(p, id); return id; };
  for (const rec of raw.split('\x1e')) {
    if (!rec.trim()) continue;
    const nl = rec.indexOf('\n'), [, date, email] = (nl < 0 ? rec : rec.slice(0, nl)).split('\x1f'), a = [], m = [], d = [];
    for (const line of nl < 0 ? [] : rec.slice(nl).split('\n')) {
      const [st, p, q] = line.split('\t');
      if (!p) continue;
      const kill = (x) => { if (live.has(x)) { d.push(live.get(x)); live.delete(x); } };
      if (st[0] === 'D') kill(p);
      else if (st[0] === 'R') { if (live.has(p) && isProjectFile(q)) { const id = live.get(p); live.delete(p); live.set(q, id); m.push(id); } else { kill(p); if (isProjectFile(q) && !live.has(q)) a.push(birth(q)); } }
      else { const f = st[0] === 'C' ? q : p; if (isProjectFile(f)) (live.has(f) ? m.push(live.get(f)) : a.push(birth(f))); }
    }
    if (!a.length && !m.length && !d.length) continue;
    if (date > day) day = date; // author dates can step back after a rebase
    const id = personOf(email.toLowerCase());
    if (!people.has(id)) people.set(id, people.size);
    dates.push(day); who.push(people.get(id)); ev.push([a, m, d]); counts.push(live.size);
  }
  if (!ev.length) return null;
  // Big projects show a sample of stars; the file count on screen is always the full one.
  const keep = Math.max(1, Math.ceil(group.length / MAX_STARS)), map = new Map();
  group.forEach((_, i) => { if (i % keep === 0) map.set(i, map.size); });
  const thin = (l) => l.filter((i) => map.has(i)).map((i) => map.get(i));
  const real = git(repo, ['ls-tree', '-r', '--name-only', '-z', range.includes('..') ? range.split('..').pop() || 'HEAD' : range]).split('\0').filter((p) => p && isProjectFile(p)).length;
  return { dates, who, counts, ev: ev.map((e) => e.map(thin)), group: [...map.keys()].map((i) => group[i]), files: group.length, now: real, countExact: Math.abs(real - live.size) <= Math.max(2, real * 0.02), everyStar: keep };
}
