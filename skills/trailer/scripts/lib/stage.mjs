import { loadCanvas, fontFile } from './deps.mjs';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const outExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * clamp(t)));
export const outCubic = (t) => 1 - (1 - clamp(t)) ** 3;
export const inCubic = (t) => clamp(t) ** 3;
export const inOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };
export const fade = (t, d, i = 0.3, o = 0.3) => clamp(t / i) * clamp((d - t) / o);
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7);

let canvasLib;
export function canvasApi() {
  if (canvasLib) return canvasLib;
  canvasLib = loadCanvas();
  const reg = (pkg, name, weights, italic) => {
    for (const sub of ['latin', 'latin-ext']) for (const w of weights) for (const st of italic ? ['normal', 'italic'] : ['normal']) {
      try { canvasLib.GlobalFonts.registerFromPath(fontFile(pkg, `${pkg}-${sub}-${w}-${st}.woff2`), sub === 'latin' ? name : `${name} Ext`); } catch { /* not every subset exists */ }
    }
  };
  reg('cinzel', 'RT Cinzel', [500, 700]);
  reg('anton', 'RT Anton', [400]);
  reg('newsreader', 'RT News', [400, 500], true);
  reg('jetbrains-mono', 'RT Mono', [400, 500]);
  reg('barlow-condensed', 'RT Barlow', [300, 500, 600], true);
  return canvasLib;
}
const family = (n, generic) => `"${n}", "${n} Ext", "Noto Sans CJK SC", "Noto Sans", "PingFang SC", "Microsoft YaHei", "DejaVu Sans", ${generic}`;
export const FONT = {
  cinzel: (s, w = 700) => `${w} ${s}px ${family('RT Cinzel', 'serif')}`,
  anton: (s) => `400 ${s}px ${family('RT Anton', 'sans-serif')}`,
  news: (s, w = 400, i = false) => `${i ? 'italic ' : ''}${w} ${s}px ${family('RT News', 'serif')}`,
  mono: (s, w = 400) => `${w} ${s}px ${family('RT Mono', 'monospace')}`,
  barlow: (s, w = 500, i = false) => `${i ? 'italic ' : ''}${w} ${s}px ${family('RT Barlow', 'sans-serif')}`,
};
export function unsupportedScript(text) {
  if (!/[֐-ࣿऀ-෿฀-๿぀-ヿ㐀-鿿가-힯]/.test(text)) return false;
  return !canvasApi().GlobalFonts.families.some((f) => /cjk|noto sans|pingfang|yahei|hiragino|malgun/i.test(f.family));
}

export function width(ctx, text, tracking = 0) {
  ctx.letterSpacing = '0px';
  return ctx.measureText(text).width + Math.max(0, [...text].length - 1) * tracking;
}
function wrap(ctx, words, max, tr) {
  const lines = []; let line = '';
  for (const w of words) { const t = line ? `${line} ${w}` : w; if (line && width(ctx, t, tr) > max) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
// Largest size that fits, then rebalanced so no line is left with a lone word.
export function fit(ctx, text, font, { maxW, maxH = Infinity, size, min = 14, lines = 3, leading = 1.1, tracking = 0 }) {
  const words = text.split(' ');
  for (let s = size; ; s *= 0.95) {
    ctx.font = font(s);
    const tr = tracking * s;
    const l = wrap(ctx, words, maxW, tr);
    const wide = Math.max(...l.map((x) => width(ctx, x, tr)));
    if ((l.length <= lines && wide <= maxW && l.length * s * leading <= maxH) || s <= min) {
      let lo = wide * 0.5, hi = maxW, bal = l;
      for (let i = 0; i < 12 && l.length > 1; i++) { const mid = (lo + hi) / 2, t = wrap(ctx, words, mid, tr); if (t.length <= l.length && Math.max(...t.map((x) => width(ctx, x, tr))) <= mid + 1) { hi = mid; bal = t; } else lo = mid; }
      return { size: s, lines: bal, lineH: s * leading, tracking: tr };
    }
  }
}
// letterSpacing also pads the last letter, so centered text is nudged back.
export function say(ctx, text, x, y, { align = 'center', tracking = 0, stroke = 0 } = {}) {
  ctx.textAlign = align; ctx.letterSpacing = `${tracking}px`;
  const dx = align === 'center' ? tracking / 2 : align === 'right' ? tracking : 0;
  if (stroke) { ctx.lineWidth = stroke; ctx.lineJoin = 'round'; ctx.strokeText(text, x + dx, y); }
  ctx.fillText(text, x + dx, y);
  ctx.letterSpacing = '0px';
}
export function block(ctx, f, x, cy, opts = {}) {
  ctx.textBaseline = 'alphabetic';
  const top = cy - (f.lines.length * f.lineH) / 2 + f.lineH * 0.5 + f.size * 0.35;
  f.lines.forEach((l, i) => say(ctx, l, x, top + i * f.lineH, { tracking: f.tracking, ...opts }));
}
export function makeNoise(size, alpha, seed, warm = false) {
  const { createCanvas } = canvasApi(), c = createCanvas(size, size), x = c.getContext('2d'), d = x.createImageData(size, size), r = rng(seed);
  for (let i = 0; i < d.data.length; i += 4) { const v = (r() + r()) * 127; d.data[i] = v; d.data[i + 1] = v * (warm ? 0.95 : 1); d.data[i + 2] = v * (warm ? 0.85 : 1); d.data[i + 3] = alpha; }
  x.putImageData(d, 0, 0);
  return c;
}
export const DAY_FMT = (d) => { const [y, m, x] = d.split('-').map(Number); return `${x} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][m - 1]} ${y}`; };
export const LONG = (d) => { const [y, m, x] = d.split('-').map(Number); return `${x} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`; };
