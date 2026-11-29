// Two public numbers from GitHub, with no login: stars and forks. Read once, dated,
// and kept apart from git facts.
export function githubFact(src, info, today = new Date().toISOString().slice(0, 10)) {
  if (src.host !== 'github.com' || !info || info.hidden || info.stars == null) return null;
  const n = (x) => x.toLocaleString('en-US');
  return { id: 'github', claim: `On GitHub on ${today}: ${n(info.stars)} stars, ${n(info.forks)} forks`, values: { stars: info.stars, forks: info.forks, asOf: today }, commits: [] };
}
