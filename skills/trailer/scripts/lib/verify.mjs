import { SCENES, STYLES, FORMATS, COUNTERS, lookup, citesOf, sceneSeconds } from './schema.mjs';
import { holdBackReason, cleanText } from './safety.mjs';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WORDS = { zero: 0, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1e6 };
const VAGUE = /\b(dozens|hundreds|thousands|millions|billions|countless|everyone|nobody|no one|the world'?s? (first|best|fastest)|never before|award|acclaimed|best[- ]selling|users love|critics)\b/i;

function evidence(list) {
  const numbers = new Set(), quotes = new Set(), months = new Set(), days = new Set(), years = new Set();
  const visit = (v) => {
    if (typeof v === 'number') numbers.add(v);
    else if (Array.isArray(v)) v.slice(0, 200).forEach(visit);
    else if (typeof v === 'string') {
      const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v), t = /^(\d\d):(\d\d)$/.exec(v);
      if (d) { years.add(+d[1]); months.add(+d[2]); numbers.add(+d[3]); days.add(new Date(`${v}T12:00:00Z`).getUTCDay()); }
      else if (t) { numbers.add(+t[1]); numbers.add(+t[2]); if (+t[1] > 12) numbers.add(+t[1] - 12); if (+t[1] === 0) numbers.add(12); }
      else { quotes.add(v.toLowerCase()); for (const n of v.match(/\d[\d,]*/g) || []) numbers.add(+n.replace(/,/g, '')); }
    }
  };
  for (const f of list) for (const [k, v] of Object.entries(f.values)) if (k !== 'series') visit(v);
  // "Two weeks later" is checkable when both dates are cited.
  const dates = [...new Set(list.flatMap((f) => Object.values(f.values)).filter((v) => /^\d{4}-\d\d-\d\d$/.test(v)))].map((d) => Date.parse(d) / 864e5);
  for (const a of dates) for (const b of dates) if (b > a) { const n = Math.round(b - a); numbers.add(n); if (n >= 7) numbers.add(Math.floor(n / 7)); if (n >= 28) numbers.add(Math.floor(n / 30.44)); if (n >= 365) numbers.add(Math.floor(n / 365.25)); }
  return { numbers, quotes, months, days, years };
}

export function verify(script, facts, commits) {
  const errors = [], warnings = [];
  const err = (i, m) => errors.push(i == null ? m : `scene ${i + 1} (${script.scenes[i]?.type}): ${m}`);
  if (!STYLES.includes(script.style)) err(null, `style must be one of ${STYLES.join(', ')}`);
  if (script.format && !FORMATS[script.format]) err(null, `format must be one of ${Object.keys(FORMATS).join(', ')}`);
  if (!script.title || script.title.length > 32) err(null, 'title is required and must be 32 characters or fewer');
  if (!Array.isArray(script.scenes) || !script.scenes.length) { err(null, 'scenes must be a list'); return { errors, warnings, seconds: 0 }; }

  let seconds = 0;
  script.scenes.forEach((s, i) => {
    const def = SCENES[s.type];
    if (!def) return err(i, `unknown scene type "${s.type}"`);
    for (const k of Object.keys(s)) if (!['type', 'cite', 'hold', 'value', 'max', 'note', 'assemble', ...Object.keys(def.text)].includes(k)) err(i, `unknown field "${k}"`);
    if (s.hold != null && (typeof s.hold !== 'number' || s.hold < def.min || s.hold > def.max)) err(i, `hold must be between ${def.min} and ${def.max} seconds`);
    seconds += sceneSeconds(s, facts);

    const cites = citesOf(s), found = cites.map((id) => lookup(id, facts, commits));
    cites.forEach((id, k) => { if (!found[k]) err(i, `cites "${id}", which is not in facts.json or commits.json (held-back commits cannot be cited)`); });
    const ev = found.filter(Boolean), f0 = ev[0];
    if (def.cite !== 'none' && def.cite !== 'optional' && !cites.length) err(i, 'needs a "cite"');
    if (f0) {
      if (def.cite === 'message' && !f0.values.message) err(i, `"${f0.id}" has no quotable message`);
      if (def.cite === 'messages' && !ev.some((f) => f.values.messages) && ev.filter((f) => f.values.message).length < 3) err(i, 'needs a fact with several messages, or at least 3 commit: citations');
      if (def.cite === 'repeat' && !/^repeat/.test(f0.id)) err(i, 'needs a repeat fact');
      if (def.cite === 'role' && !/^role\d+$/.test(f0.id)) err(i, 'needs a role fact, such as role1');
      if (def.cite === 'silence' && f0.id !== 'silence') err(i, 'needs the silence fact');
      if (def.cite === 'time' && !f0.values.time) err(i, `"${f0.id}" has no trusted time of day`);
      if (['pulse', 'cast', 'totals', 'galaxy', 'github'].includes(def.cite) && f0.id !== def.cite) err(i, `must cite "${def.cite}"`);
      if (def.cite === 'number') {
        if (!s.value || !COUNTERS[s.value]) err(i, `"value" must be one of ${Object.keys(COUNTERS).join(', ')}`);
        else if (typeof f0.values[s.value] !== 'number') err(i, `"${f0.id}" has no number called "${s.value}"`);
      }
    }

    if (s.type === 'sky' && f0 && !/^\d{4}-\d\d-\d\d$/.test(f0.values.asOf || '')) err(i, 'the GitHub numbers have no valid date');
    if (s.type === 'sky' && f0 && !(f0.values.stars > 0)) err(i, 'there are no stars to show');
    if (s.assemble && s.type !== 'title') err(i, '"assemble" only works on the title scene');
    if (s.type === 'galaxy' && f0?.values.everyStar > 1 && /\b(every|each|all) star|star is a file/i.test(s.text || '')) err(i, `the galaxy shows 1 in ${f0.values.everyStar} files, so do not say every star is a file`);
    for (const [field, limit] of Object.entries(def.text)) {
      const text = s[field];
      if (text == null) { if (s.type === 'card') err(i, 'needs "text"'); continue; }
      if (typeof text !== 'string') { err(i, `"${field}" must be text`); continue; }
      if (text.length > limit) err(i, `"${field}" is ${text.length} characters; the limit is ${limit}`);
      if (cleanText(text) !== text) err(i, `"${field}" contains emoji, control characters or double spaces`);
      if (field === 'link') { if (!/^[\w.-]+\.[a-z]{2,}(\/[\w./~-]*)?$/i.test(text)) err(i, 'link must look like github.com/owner/repo'); continue; }
      if (holdBackReason(text)) err(i, `"${field}" touches on ${holdBackReason(text)} details`);
      if (VAGUE.test(text)) err(i, `"${field}" makes a claim git history cannot support ("${text.match(VAGUE)[0]}")`);
      const e = evidence(ev);
      for (const m of text.matchAll(/["“]([^"”]+)["”]/g)) {
        const q = m[1].toLowerCase().replace(/[.,!?…]+$/, '');
        if (![...e.quotes].some((x) => x === q || x.replace(/[.,!?…]+$/, '') === q)) err(i, `quotes "${m[1]}", which is not an exact message in the cited facts`);
      }
      const bare = text.replace(/["“][^"”]+["”]/g, ' ');
      for (const m of bare.matchAll(/((?:over|more than|nearly|almost)\s+)?(\d[\d,]*)(\+)?/gi)) {
        const n = +m[2].replace(/,/g, ''), about = m[1] || m[3];
        const below = about && /nearly|almost/i.test(about);
        const ok = e.numbers.has(n) || e.years.has(n) || (about && [...e.numbers].some((x) => (below ? x < n && x >= n * 0.9 : x >= n && x <= n * 1.25)));
        if (!ok) err(i, `the number ${m[2]} is not in the cited facts`);
      }
      for (const w of bare.toLowerCase().match(/[a-z']+/g) || []) {
        if (w in WORDS && !e.numbers.has(WORDS[w])) err(i, `the number "${w}" is not in the cited facts`);
        // "may" is usually the verb; only treat it as a month next to a number.
        const mi = MONTHS.indexOf(w);
        if (mi >= 0 && !(w === 'may' && !/\bmay\s+\d|\d\s+may\b/i.test(bare)) && !e.months.has(mi + 1)) err(i, `the month "${w}" does not match the cited facts`);
        const di = DAYS.indexOf(w.replace(/s$/, ''));
        if (di >= 0 && !e.days.has(di)) err(i, `the weekday "${w}" does not match the cited facts`);
      }
    }
  });

  // True facts in the wrong order still tell a lie, so dated scenes run forward.
  let seen = null;
  script.scenes.forEach((s, i) => {
    if (!['card', 'commit', 'counter', 'barrage', 'silence', 'clock'].includes(s.type)) return;
    const ds = citesOf(s).map((id) => lookup(id, facts, commits)).filter((f) => f && !/^(totals|cast|pulse|galaxy|github|streak|latest|releases|repeat)/.test(f.id)).flatMap((f) => (f.values.date ? [f.values.date] : [f.values.from, f.values.to].filter(Boolean)));
    if (s.type === 'barrage') ds.forEach((d, k) => { if (k && d < ds[k - 1]) err(i, `messages must be in date order (${d} comes after ${ds[k - 1]})`); });
    if (!ds.length) return;
    const lo = ds.reduce((a, b) => (a < b ? a : b)), hi = ds.reduce((a, b) => (a > b ? a : b));
    if (seen && hi < seen.d) err(i, `happens on ${hi}, but scene ${seen.i + 1} is already at ${seen.d}; keep scenes in date order so the sequence does not imply something false`);
    const reach = s.type === 'silence' ? hi : s.type === 'card' ? lo : hi;
    if (!seen || reach > seen.d) seen = { d: reach, i };
  });

  const types = script.scenes.map((s) => s.type);
  for (const t of ['title', 'billing']) if (!types.includes(t)) err(null, `a ${t} scene is required`);
  if (types[types.length - 1] !== 'billing') err(null, 'the last scene must be billing, because that is where contributors are credited');
  if (seconds < 18 || seconds > 75) err(null, `total length is ${seconds.toFixed(1)}s; it must be between 18 and 75`);
  for (let i = 2; i < types.length; i++) if (types[i] === 'card' && types[i - 1] === 'card' && types[i - 2] === 'card') warnings.push(`scenes ${i - 1} to ${i + 1} are three text cards in a row; show something instead`);
  const shown = new Set(types.filter((t) => !['black', 'card', 'billing', 'title'].includes(t)));
  if (shown.size < 3) warnings.push('fewer than 3 kinds of visual scene; the trailer will feel like slides');
  return { errors, warnings, seconds };
}
