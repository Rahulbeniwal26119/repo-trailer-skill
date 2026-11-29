// Gives each contributor a movie role from what they really did. Roles are friendly,
// and every number is from git.
import { isProjectCode } from './safety.mjs';

const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5);
const DOC = /(^|\/)(docs?|documentation)\/|\.(md|mdx|rst|adoc)$/i, TEST = /(^|\/)(tests?|__tests__|specs?)\/|[._-](test|spec)\.\w+$/i;

// Roles describe what someone built. Nothing here is about when a person works, rests,
// sleeps or was away: that is their private life, and it is not ours to joke about.
export const ROLES = {
  gatekeeper: { title: 'The Gatekeeper', stat: 'merges', min: 20, text: () => 'merges' },
  demolisher: { title: 'The Demolisher', stat: 'deleted', min: 500, text: () => 'lines deleted' },
  bughunter: { title: 'The Bug Hunter', stat: 'fixes', min: 6, text: () => 'commits that fix something' },
  accelerator: { title: 'The Accelerator', stat: 'speed', min: 5, text: () => 'commits about speed' },
  guardian: { title: 'The Guardian', stat: 'tests', min: 6, text: () => 'commits about tests' },
  storyteller: { title: 'The Storyteller', stat: 'docs', min: 6, text: () => 'commits about documentation' },
  translator: { title: 'The Translator', stat: 'langs', min: 5, text: () => 'commits about translation' },
  polisher: { title: 'The Polisher', stat: 'tidy', min: 6, text: () => 'commits that clean up' },
  builder: { title: 'The Builder', stat: 'added', min: 800, text: () => 'lines added' },
  explorer: { title: 'The Explorer', stat: 'files', min: 40, text: () => 'different files touched' },
  keeper: { title: 'The Keeper', stat: 'commits', min: 30, text: () => 'commits' },
  veteran: { title: 'The Veteran', stat: 'span', min: 365, text: () => 'days from first commit to latest' },
};
// The rarer and more telling a role, the sooner it is handed out.
const WEIGHT = { gatekeeper: 1.3, demolisher: 1.35, bughunter: 1.3, accelerator: 1.45, guardian: 1.2, storyteller: 1.2, translator: 1.4, polisher: 1.1, builder: 0.9, explorer: 0.95, keeper: 0.85, veteran: 0.8 };

export function personStats(commits, people) {
  const stats = new Map();
  for (const c of commits) {
    if (people.get(c.person).role !== 'human') continue;
    let s = stats.get(c.person);
    if (!s) stats.set(c.person, s = { commits: 0, merges: 0, deleted: 0, added: 0, fixes: 0, speed: 0, docs: 0, tests: 0, langs: 0, tidy: 0, span: 0, files: 0, seen: new Set(), first: c, last: null, days: new Map() });
    const d = dayNum(c.date);
    s.commits++; s.days.set(d, (s.days.get(d) || 0) + 1);
    const t = c.merge ? '' : c.text;
    if (c.merge) s.merges++;
    if (/\b(fix(e[sd]|ing)?|bug|bugs|bugfix|hotfix)\b/i.test(t)) s.fixes++;
    if (/\b(perf|performance|faster|speed(s|ing)? ?up|speedup|optimi[sz]\w*)\b/i.test(t)) s.speed++;
    if (/\b(l10n|i18n|translat\w*|locali[sz]\w*)\b/i.test(t)) s.langs++;
    if (/\b(refactor\w*|clean(s|ed|ing)?[ -]?ups?|simplif\w*|tidy|tidied|dedup\w*)\b/i.test(t)) s.tidy++;
    s.deleted += c.del; s.added += c.add;
    // Without file lists (very large projects), the message is the evidence.
    let doc = /\b(docs?|documentation|readme|manual)\b/i.test(t) && !c.files.length, test = /\btests?\b/i.test(t) && !c.files.length;
    for (const f of c.files) { if (DOC.test(f.path)) doc = true; if (TEST.test(f.path)) test = true; if (s.seen.size < 5000 && isProjectCode(f.path, f.add)) s.seen.add(f.path); }
    s.docs += doc; s.tests += test;
    s.last = c;
  }
  for (const s of stats.values()) { s.files = s.seen.size; s.span = dayNum(s.last.date) - dayNum(s.first.date); delete s.seen; }
  return stats;
}

export function castRoles(stats, people, root, max = 24) {
  const list = [...stats].map(([id, s]) => ({ id, s, name: people.get(id).name })).sort((a, b) => b.s.commits - a.s.commits), top = list.slice(0, 60), given = new Map(), used = new Set(), offers = [];
  const offer = (id, key, n, extra = {}) => { given.set(id, { key, title: ROLES[key].title, count: n, label: ROLES[key].text(n), ...extra }); used.add(key); };
  for (const [key, r] of Object.entries(ROLES)) {
    const rank = top.map((p) => ({ p, n: p.s[r.stat] })).filter((x) => x.n >= r.min && (key !== 'demolisher' || x.n >= x.p.s.added * 0.7)).sort((a, b) => b.n - a.n);
    rank.forEach((x, i) => { const next = rank[i + 1]?.n || r.min; offers.push({ key, id: x.p.id, n: x.n, score: WEIGHT[key] * (i === 0 ? 2 : 1 / (i + 1)) * (1 + Math.min(1.5, Math.log2(x.n / next + 1) * 0.5)) * (0.75 + 0.25 * Math.min(1, Math.log10(1 + x.p.s.commits) / 2)), best: i === 0 }); });
  }
  // On a team, whoever made the first commit is the founder. In a pair or alone that says little.
  if (root && list.length >= 4 && stats.has(root.person)) given.set(root.person, { key: 'founder', title: 'The Founder', count: stats.get(root.person).commits, label: stats.get(root.person).commits === 1 ? 'commit' : 'commits, starting with the first', date: root.date });
  for (const o of offers.filter((x) => x.best).sort((a, b) => b.score - a.score)) if (!given.has(o.id) && !used.has(o.key)) offer(o.id, o.key, o.n);
  for (const o of offers.sort((a, b) => b.score - a.score)) if (!given.has(o.id) && !used.has(o.key)) offer(o.id, o.key, o.n);
  for (const p of list.slice(0, max)) if (!given.has(p.id)) given.set(p.id, { key: 'ally', title: 'The Ally', count: p.s.commits, label: p.s.commits === 1 ? 'commit' : 'commits' });
  return list.filter((p) => given.has(p.id)).slice(0, max).map((p) => ({ name: p.name, id: p.id, commits: p.s.commits, since: p.s.first.date, ...given.get(p.id) }));
}
