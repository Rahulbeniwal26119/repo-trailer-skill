// Scene types, shared by the checker and the renderer.
// `cite`: which facts a scene may use. `text`: words the agent may write.
export const STYLES = ['thriller', 'documentary', 'action'];
export const FORMATS = { wide: [1920, 1080], vertical: [1080, 1920], square: [1080, 1080] };
export const SCENES = {
  card:     { hold: 2.4, min: 1.2, max: 5, text: { text: 70 }, cite: 'any' },
  commit:   { hold: 3.6, min: 2.4, max: 6, text: {}, cite: 'message' },
  counter:  { hold: 3.0, min: 2.2, max: 5, text: {}, cite: 'number' },
  barrage:  { hold: 4.0, min: 2.5, max: 6, text: {}, cite: 'messages' },
  echo:     { hold: 3.2, min: 2.2, max: 5, text: {}, cite: 'repeat' },
  silence:  { hold: 4.2, min: 3.0, max: 6, text: {}, cite: 'silence' },
  clock:    { hold: 3.2, min: 2.2, max: 5, text: {}, cite: 'time' },
  pulse:    { hold: 4.6, min: 3.0, max: 7, text: { text: 60 }, cite: 'pulse' },
  galaxy:   { hold: 9, min: 6, max: 14, text: { text: 50 }, cite: 'galaxy' },
  sky:      { hold: 4.2, min: 3, max: 7, text: {}, cite: 'github' },
  character: { hold: 3.4, min: 2.6, max: 6, text: {}, cite: 'role' },
  starring: { hold: 3.0, min: 1.6, max: 9, text: {}, cite: 'cast' },
  title:    { hold: 4.2, min: 3.0, max: 6, text: { tagline: 70 }, cite: 'optional' },
  billing:  { hold: 3.4, min: 2.5, max: 6, text: { link: 60 }, cite: 'totals' },
  black:    { hold: 0.7, min: 0.3, max: 2, text: {}, cite: 'none' },
};
export const COUNTERS = {
  deleted: ['lines deleted', '-'], added: ['lines added', '+'], commits: ['commits', ''], activeDays: ['days of work', ''],
  spanDays: ['days', ''], days: ['days', ''], count: ['commits', ''], people: ['people', ''], filesEver: ['files created', ''], filesNow: ['files', ''], number: ['commits', ''], daysIn: ['days alone', ''], minutes: ['minutes', ''],
};
export const holdOf = (s) => s.hold ?? (s.type === 'starring' ? undefined : SCENES[s.type].hold);

export function lookup(id, facts, commits) {
  if (id.startsWith('commit:')) {
    const h = id.slice(7), c = commits[h];
    return c ? { id, values: { message: c.text, date: c.date, ...(c.time ? { time: c.time } : {}), ...(c.added != null ? { added: c.added, deleted: c.deleted } : {}) }, commits: [h] } : null;
  }
  return facts.facts.find((f) => f.id === id) || null;
}
export const citesOf = (s) => (s.cite == null ? [] : Array.isArray(s.cite) ? s.cite : [s.cite]);
export function sceneSeconds(s, facts) {
  if (s.hold != null) return s.hold;
  if (s.type === 'starring') { const n = Math.min(s.max ?? 5, facts.facts.find((f) => f.id === 'cast')?.values.names.length ?? 1); return Math.max(1.8, n * 1.15 + 0.5); }
  return SCENES[s.type].hold;
}
