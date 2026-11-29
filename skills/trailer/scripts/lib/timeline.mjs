import { lookup, citesOf, sceneSeconds, COUNTERS } from './schema.mjs';
import { rng, hash, clamp } from './stage.mjs';

// Cuts land on the beat, so picture and generated music agree.
export const BPM = { thriller: 100, documentary: 84, action: 132 };

export function typingTimes(text, seconds, seed) {
  const r = rng(seed), raw = [...text].map((c) => 0.6 + r() * 0.9 + (c === ' ' ? 0.5 : 0)), sum = raw.reduce((a, b) => a + b, 0);
  let t = 0; return raw.map((x) => (t += (x / sum) * seconds));
}
// Messages come faster and faster.
export function barrageTimes(n, d) {
  const g = 0.8, raw = Array.from({ length: n }, (_, i) => g ** i), sum = raw.reduce((a, b) => a + b, 0), usable = d * 0.78;
  let t = 0; return raw.map((x) => { const at = t; t += (x / sum) * usable; return at; });
}

export function buildTimeline(script, facts, commits, galaxy = null) {
  const half = 60 / BPM[script.style] / 2, scenes = [];
  let t = 0;
  script.scenes.forEach((s, i) => {
    const d = Math.max(half, Math.round(sceneSeconds(s, facts) / half) * half);
    const ev = citesOf(s).map((id) => lookup(id, facts, commits)).filter(Boolean), v = ev[0]?.values || {};
    const x = { ...s, i, at: t, d, ev, v, seed: hash(`${script.title}${i}`), source: ev[0]?.commits?.[0] || null, date: v.date || null };
    if (s.type === 'commit') { const type = clamp(v.message.length * 0.065, 0.7, d * 0.5); x.typeAt = Math.min(0.9, d * 0.22); x.keys = typingTimes(v.message, type, x.seed).map((k) => k + x.typeAt); x.enterAt = x.typeAt + type + 0.3; }
    if (s.type === 'barrage') { x.messages = (ev.find((f) => f.values.messages)?.values.messages || ev.map((f) => f.values.message).filter(Boolean)).slice(0, 12); x.hits = barrageTimes(x.messages.length, d); const multi = ev.find((f) => f.values.messages); x.sources = multi ? x.messages.map((_, k) => ({ source: multi.commits[k] || null, date: multi.values.date })) : ev.map((f) => ({ source: f.commits[0], date: f.values.date })); }
    if (s.type === 'echo') { x.hits = barrageTimes(Math.min(v.count, 24), d * 0.9); x.shown = x.hits.length; }
    if (s.type === 'counter') { x.n = v[s.value]; [x.label, x.sign] = COUNTERS[s.value]; if (s.value === 'count') x.label = { busiest: 'commits in one day', night: 'commits after midnight', storm: 'fixes in a row', reverts: 'reverts', releases: 'releases tagged' }[ev[0].id] || 'times'; if (s.value === 'days') x.label = { streak: 'days in a row', silence: 'days without a commit' }[ev[0].id] || 'days'; if (x.n === 1) x.label = x.label.replace(/s$/, ''); }
    if (s.type === 'starring') { const all = facts.facts.find((f) => f.id === 'cast').values; x.names = all.names.slice(0, s.max ?? 5); x.more = all.total - x.names.length; x.step = d / x.names.length; }
    if (s.type === 'galaxy' && galaxy) {
      // Sound events, grouped so that busy projects shimmer instead of buzzing.
      const n = galaxy.ev.length, t0 = 0.6, t1 = Math.max(t0 + 1, d - 1.5), slots = new Map(), big = Math.max(8, galaxy.group.length * 0.02);
      galaxy.ev.forEach(([a, m, del], k) => { const at = t0 + (n > 1 ? k / (n - 1) : 0) * (t1 - t0), q = Math.round(at * 11) / 11, b = slots.get(q) || { t: q, add: 0, mod: 0, big: false }; b.add += a.length; b.mod += m.length; b.big ||= del.length >= big; slots.set(q, b); });
      x.beats = [...slots.values()];
    }
    if (s.type === 'billing') { x.cast = facts.facts.find((f) => f.id === 'cast')?.values || { names: [], total: 0, ai: [] }; x.born = facts.facts.find((f) => f.id === 'birth')?.values.date || null; }
    scenes.push(x); t += d;
  });
  return { scenes, seconds: t, half };
}
