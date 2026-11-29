import { FONT, clamp, lerp, outExpo, outCubic, inCubic, inOut, fade, rng, fit, block, say, width, DAY_FMT, LONG } from './stage.mjs';
import { LOOKS, slug, finish } from './looks.mjs';
import { drawSky } from './sky.mjs';
import { drawCharacter, drawPoster } from './portrait.mjs';
import { drawGalaxy, drawAssembly, ASSEMBLE } from './galaxy.mjs';

const cased = (F, t) => (F.look.upper ? t.toLocaleUpperCase('en-US') : t);
const mid = (F) => [F.box.x + F.box.w / 2, F.box.y + F.box.h / 2];
const shake = (F, amp, t) => { const r = rng(Math.floor(F.T * 24) + 5), a = amp * F.u * Math.exp(-t * 8); F.ctx.translate((r() - 0.5) * 2 * a, (r() - 0.5) * 2 * a); };

function hotFill(ctx, top, h) {
  const g = ctx.createLinearGradient(0, top, 0, top + h);
  g.addColorStop(0, '#fffbe8'); g.addColorStop(0.42, '#ffd447'); g.addColorStop(0.55, '#ff8a1f'); g.addColorStop(1, '#c41a0d');
  return g;
}
function hotText(F, f, cx, cy, skew = -0.13) {
  const { ctx, u } = F;
  ctx.save(); ctx.translate(cx, cy); ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.textBaseline = 'alphabetic';
  const top = -(f.lines.length * f.lineH) / 2 + f.lineH * 0.5 + f.size * 0.35;
  f.lines.forEach((l, i) => {
    const y = top + i * f.lineH;
    ctx.fillStyle = '#4a0d05'; for (let k = 7; k > 0; k--) say(ctx, l, k * 1.1 * u, y + k * 1.5 * u, { tracking: f.tracking });
    ctx.strokeStyle = '#140302'; ctx.fillStyle = hotFill(ctx, y - f.size * 0.86, f.size * 0.92);
    say(ctx, l, 0, y, { tracking: f.tracking, stroke: 9 * u });
  });
  ctx.restore();
}

function bigText(F, text, { size = F.look.size, cy = null, lines = F.tall ? 5 : 3, maxW = F.box.w * 0.94, maxH = F.box.h * 0.86, t = F.t, d = F.d } = {}) {
  const { ctx, look, u } = F, [cx, my] = mid(F), y = cy ?? my;
  text = cased(F, text);
  if (F.style === 'thriller') {
    // Letters drift apart for the whole shot; sized for the widest moment.
    const f = fit(ctx, text, look.display, { maxW, maxH, size: size * u, lines, leading: 1.32, tracking: look.tracking * 1.9 });
    const tr = f.size * look.tracking * lerp(1, 1.9, outCubic(t / d));
    ctx.font = look.display(f.size); ctx.globalAlpha = fade(t, d, 0.45, 0.28);
    const w = Math.max(...f.lines.map((l) => width(ctx, l, tr))), x = cx - w / 2 + w * lerp(-0.4, 1.4, t / d), g = ctx.createLinearGradient(x - w * 0.22, 0, x + w * 0.22, 0);
    g.addColorStop(0, '#b9c7cb'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#b9c7cb');
    ctx.fillStyle = g; block(ctx, { ...f, tracking: tr }, cx, y);
  } else if (F.style === 'action') {
    const f = fit(ctx, text, look.display, { maxW: maxW * 0.9, maxH, size: size * u, lines, leading: 1.1, tracking: look.tracking });
    ctx.save(); shake(F, 34, t); ctx.translate(cx, y); const k = lerp(2.3, 1, outExpo(t / 0.2)) * (1 + 0.035 * (t / d)); ctx.scale(k, k);
    ctx.globalAlpha = clamp(t / 0.07); ctx.font = look.display(f.size); hotText(F, f, 0, 0); ctx.restore();
  } else {
    const f = fit(ctx, text, look.display, { maxW: maxW * 0.9, maxH, size: size * u, lines: lines + 1, leading: 1.14, tracking: look.tracking });
    ctx.save(); ctx.translate(F.box.x, y); const k = 1 + 0.025 * (t / d); ctx.scale(k, k);
    ctx.font = look.display(f.size); ctx.fillStyle = look.ink; ctx.textBaseline = 'alphabetic';
    const top = -(f.lines.length * f.lineH) / 2 + f.lineH * 0.5 + f.size * 0.3;
    f.lines.forEach((l, i) => { const p = outCubic((t - i * 0.2) / 0.6); ctx.globalAlpha = p * clamp((d - t) / 0.25); say(ctx, l, 0, top + i * f.lineH + (1 - p) * 16 * u, { align: 'left', tracking: f.tracking }); });
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// Wraps monospace text but remembers character positions for typing.
function monoLines(ctx, text, maxW) {
  const cw = width(ctx, 'M'), cols = Math.max(8, Math.floor(maxW / cw)), out = [];
  let i = 0;
  while (i < text.length) { let e = Math.min(text.length, i + cols); if (e < text.length) { const sp = text.lastIndexOf(' ', e); if (sp > i + cols * 0.4) e = sp + 1; } out.push({ at: i, s: text.slice(i, e) }); i = e; }
  return { lines: out, cw };
}
function slip(F, x, y, w, h, rot, fill = '#f9f4e7') {
  const { ctx, u } = F;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  for (let k = 5; k > 0; k--) { ctx.fillStyle = `rgba(60,40,20,${0.035})`; ctx.fillRect(-w / 2 - k * u, -h / 2 + k * 2.5 * u, w + k * 2 * u, h + k * 2 * u); }
  ctx.fillStyle = fill; ctx.fillRect(-w / 2, -h / 2, w, h);
}

const SCENE = {
  black() {},
  card(F) { bigText(F, F.s.text); slug(F, clamp((F.d - F.t) / 0.25)); },

  commit(F) {
    const { ctx, look, u, s, t, d, box } = F, [cx, cy] = mid(F), typed = s.keys.filter((k) => k <= t).length, sent = t > s.enterAt;
    if (F.style === 'documentary') {
      const w = Math.min(box.w * 0.82, 1180 * u), k = lerp(0.97, 1.03, t / d); ctx.font = FONT.mono(50 * u); const rows = monoLines(ctx, s.v.message, w - 96 * u).lines.length, h = Math.max(Math.min(box.h * 0.66, 470 * u), (rows * 62 + 330) * u); // long messages get a taller card, so the stamp never covers them
      ctx.globalAlpha = fade(t, d, 0.4, 0.25); ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
      slip(F, 0, 0, w, h, -0.022);
      ctx.strokeStyle = 'rgba(179,38,30,0.5)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.26); ctx.lineTo(w / 2, -h * 0.26); ctx.stroke();
      ctx.strokeStyle = 'rgba(70,110,150,0.22)'; for (let y = -h * 0.26 + 62 * u; y < h / 2 - 10 * u; y += 62 * u) { ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(w / 2, y); ctx.stroke(); }
      ctx.fillStyle = look.dim; ctx.font = FONT.mono(28 * u); ctx.textBaseline = 'alphabetic'; say(ctx, LONG(s.v.date), -w / 2 + 48 * u, -h * 0.34, { align: 'left' });
      ctx.font = FONT.mono(50 * u); ctx.fillStyle = look.ink; const m = monoLines(ctx, s.v.message, w - 96 * u);
      m.lines.forEach((l, i) => say(ctx, l.s.slice(0, Math.max(0, typed - l.at)), -w / 2 + 48 * u, -h * 0.26 + 62 * u * (i * 1 + 2) - 12 * u, { align: 'left' }));
      if (sent && s.source) { const p = outExpo((t - s.enterAt) / 0.14); ctx.save(); ctx.translate(Math.min(w * 0.32, w / 2 - (width(ctx, s.source) * 0.5 + 60 * u)), h / 2 - 78 * u); ctx.rotate(-0.12); ctx.scale(lerp(1.7, 1, p), lerp(1.7, 1, p)); ctx.globalAlpha = 0.82 * p; ctx.strokeStyle = ctx.fillStyle = look.accent; ctx.lineWidth = 4 * u; ctx.font = FONT.mono(38 * u, 500); const sw = width(ctx, s.source) + 46 * u; ctx.strokeRect(-sw / 2, -38 * u, sw, 64 * u); say(ctx, s.source, 0, 8 * u); ctx.restore(); }
      ctx.restore(); ctx.restore(); ctx.globalAlpha = 1; return;
    }
    const pre = '$ git commit -m ', full = `${pre}"${s.v.message}"`, size = Math.min((F.tall ? 46 : 66) * u, Math.max((F.tall ? 40 : 50) * u, fit(ctx, full.replace(/ /g, '_'), (z) => FONT.mono(z), { maxW: box.w * 0.92, size: 66 * u, min: 20, lines: 1 }).size)), x = box.x + box.w * 0.04;
    ctx.font = FONT.mono(size); const m = monoLines(ctx, full, box.w * 0.92), lh = size * 1.6, top = cy - (m.lines.length * lh) / 2 + lh * 0.45;
    ctx.globalAlpha = clamp((d - t) / 0.2);
    ctx.fillStyle = look.dim; ctx.font = F.style === 'action' ? look.small(44 * u) : look.small(32 * u); ctx.textBaseline = 'alphabetic';
    say(ctx, LONG(s.v.date).toUpperCase(), x, top - lh * 1.35, { align: 'left', tracking: (F.style === 'action' ? 2 : 7) * u });
    const vis = t < 0.25 ? 2 : t < s.typeAt ? Math.round(lerp(2, pre.length, clamp((t - 0.25) / (s.typeAt - 0.3)))) : pre.length + 1 + typed + (typed === s.v.message.length ? 1 : 0);
    ctx.font = FONT.mono(size); let curX = x, curY = top;
    m.lines.forEach((l, i) => {
      [...l.s.slice(0, Math.max(0, vis - l.at))].forEach((ch, j) => { const k = l.at + j; ctx.fillStyle = k < pre.length ? look.dim : look.ink; if (ch !== ' ') say(ctx, ch, x + j * m.cw, top + i * lh, { align: 'left' }); curX = x + (j + 1) * m.cw; curY = top + i * lh; });
    });
    if (!sent && Math.floor(t * 2.4) % 2 === 0 | typed > 0 && !sent) { ctx.fillStyle = look.accent; ctx.fillRect(curX + 4 * u, curY - size * 0.82, m.cw * 0.9, size * 1.08); }
    if (sent) { const a = clamp((t - s.enterAt) / 0.08); ctx.globalAlpha *= a; ctx.fillStyle = look.good; ctx.font = FONT.mono(size * 0.72); const o = monoLines(ctx, `[${s.source || 'ok'}] ${s.v.message}`, box.w * 0.92); o.lines.forEach((l, i) => say(ctx, l.s, x, top + m.lines.length * lh + i * lh * 0.75 + 6 * u, { align: 'left' })); }
    ctx.globalAlpha = 1;
  },

  counter(F) {
    const { ctx, look, u, s, t, d, box } = F, [cx, cy] = mid(F), p = outCubic(t / (d * 0.62)), done = t > d * 0.62, n = Math.round(s.n * p), gone = s.sign === '-', r = rng(s.seed);
    const rows = F.tall ? 26 : 15, cols = F.tall ? 2 : 4, rh = box.h / rows, after = Math.max(0, t - d * 0.62);
    for (let i = 0; i < rows * cols; i++) {
      const th = r(), w = box.w / cols * (0.25 + r() * 0.6), ind = Math.floor(r() * 4) * 22 * u, on = th < p, x = box.x + (i % cols) * (box.w / cols) + ind, y = box.y + Math.floor(i / cols) * rh + rh * 0.3, vx = (x + w / 2 - cx) / box.w, vy = (y - cy) / box.h;
      let dx = 0, dy = 0, a = gone ? (on ? 0.62 : 0.2) : on ? 0.5 : 0;
      if (gone && on) { const k = p - th; dy = k * k * 260 * u; a *= clamp(1.15 - k * 1.2); }
      if (F.style === 'action' && done) { const e = outCubic(after / 0.9); dx = vx * e * 1500 * u; dy += vy * e * 900 * u; a = 0.75 * (1 - clamp(after / 0.9)); }
      ctx.globalAlpha = a * fade(t, d, 0.25, 0.2); ctx.fillStyle = on ? (gone ? look.accent : look.good) : look.dim; ctx.fillRect(x + dx, y + dy, Math.min(w, box.w - (x - box.x)), rh * 0.34);
    }
    const txt = `${s.sign}${n.toLocaleString('en-US')}`, size = Math.min(330 * u, box.h * 0.46), f = fit(ctx, `${s.sign}${s.n.toLocaleString('en-US')}`, look.num, { maxW: box.w * 0.92, size, lines: 1 });
    ctx.font = look.num(f.size); ctx.globalAlpha = fade(t, d, 0.2, 0.2); ctx.save(); if (done) shake(F, F.style === 'action' ? 40 : F.style === 'thriller' ? 12 : 0, after);
    if (F.style === 'action') { ctx.translate(cx, cy - 20 * u); const k = done ? 1 + 0.12 * Math.exp(-after * 9) : 1; ctx.scale(k, k); hotText(F, { ...f, lines: [txt] }, 0, 0, -0.1); }
    else {
      // A soft patch behind the digits keeps them readable over the bars.
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, f.size * 1.9), base = look.light ? '231,221,200' : '5,11,15'; g.addColorStop(0, `rgba(${base},0.9)`); g.addColorStop(1, `rgba(${base},0)`); ctx.fillStyle = g; ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = gone ? look.accent : look.ink; ctx.textBaseline = 'alphabetic'; say(ctx, txt, cx, cy + f.size * 0.28);
    }
    ctx.restore();
    ctx.globalAlpha = fade(t, d, 0.4, 0.2); ctx.fillStyle = look.ink; ctx.font = look.small((F.style === 'action' ? 58 : 42) * u); ctx.textBaseline = 'alphabetic';
    say(ctx, cased(F, s.label), cx, cy + f.size * 0.28 + 92 * u, { tracking: (F.style === 'thriller' ? 9 : F.style === 'action' ? 3 : 0) * u });
    ctx.globalAlpha = 1; slug(F, clamp((d - t) / 0.2));
  },

  barrage(F) {
    const { ctx, look, u, s, t, d, box } = F, [cx, cy] = mid(F), live = s.hits.filter((h) => h <= t).length, r = rng(s.seed), out = clamp((d - t) / 0.15);
    s.messages.forEach((m, i) => {
      const a = r(), b = r(), c = r(); if (i >= live) return;
      const age = t - s.hits[i], back = live - 1 - i;
      if (F.style === 'documentary') {
        const f = fit(ctx, m, (z) => FONT.mono(z), { maxW: box.w * 0.6, size: 46 * u, lines: 2, leading: 1.3 }), w = Math.max(...f.lines.map((l) => width(ctx, l))) + 110 * u, h = f.lines.length * f.lineH + 80 * u, p = outExpo(age / 0.16);
        ctx.globalAlpha = p * out; slip(F, cx + (a - 0.5) * box.w * 0.3, cy + (b - 0.5) * box.h * 0.42 - (1 - p) * 60 * u, w, h, (c - 0.5) * 0.16); ctx.font = FONT.mono(f.size); ctx.fillStyle = look.ink; block(ctx, f, 0, 0); ctx.restore();
      } else if (F.style === 'action') {
        const f = fit(ctx, m.toUpperCase(), FONT.anton, { maxW: box.w * 0.8, size: 170 * u, lines: 2, leading: 1.08 }), p = outExpo(age / 0.14); ctx.font = FONT.anton(f.size);
        ctx.save(); if (!back) shake(F, 24, age); ctx.translate(cx + (a - 0.5) * box.w * 0.1 * Math.min(1, back), cy + (b - 0.5) * box.h * 0.3 * Math.min(1, back)); ctx.rotate((c - 0.5) * 0.14); const k = lerp(2, 1, p); ctx.scale(k, k); ctx.globalAlpha = out * (back ? Math.max(0, 0.2 - back * 0.05) : 1); hotText(F, f, 0, 0); ctx.restore();
      } else {
        const z = (back ? 38 : 74) * u, f = fit(ctx, m, (q) => FONT.mono(q, back ? 400 : 500), { maxW: box.w * 0.86, size: z, lines: 1 }); ctx.font = FONT.mono(f.size, back ? 400 : 500);
        const ease = outExpo((t - s.hits[live - 1]) / 0.25), y = cy + (back ? -70 * u - (back - 1 + ease) * 58 * u + 10 * u : 24 * u); if (y < box.y - 30 * u) return;
        ctx.globalAlpha = out * (back ? Math.max(0.05, 0.5 - back * 0.11) : clamp(age / 0.04)); ctx.fillStyle = back ? look.ink : '#fff'; ctx.textBaseline = 'alphabetic'; say(ctx, f.lines[0], cx, y);
      }
    });
    ctx.globalAlpha = 1;
    const now = s.sources[live - 1]; if (now) slug({ ...F, s: { ...s, ...now } }, out);
  },

  echo(F) {
    const { ctx, look, u, s, t, d, box } = F, n = s.shown, live = s.hits.filter((h) => h <= t).length, cols = n <= 6 ? 1 : n <= 14 ? 2 : 3, rows = Math.ceil(n / cols), area = box.h * 0.74, rh = Math.min(area / rows, 120 * u), cw = box.w / cols, out = clamp((d - t) / 0.2), top = box.y + box.h * 0.4 - (rows * rh) / 2, r = rng(s.seed);
    const f = fit(ctx, s.v.message, (z) => FONT.mono(z), { maxW: cw * 0.86, size: Math.min(62 * u, rh * 0.6), lines: 1 });
    for (let i = 0; i < live; i++) {
      const age = t - s.hits[i], p = outExpo(age / 0.15), x = box.x + cw * ((i % cols) + 0.5), y = top + Math.floor(i / cols) * rh + rh * 0.6, j = r() - 0.5;
      ctx.save(); ctx.translate(x, y); ctx.rotate(F.style === 'documentary' ? j * 0.03 : 0); const k = lerp(1.35, 1, p); ctx.scale(k, k); ctx.globalAlpha = p * out * (i === live - 1 ? 1 : 0.62); ctx.font = FONT.mono(f.size); ctx.fillStyle = i === live - 1 ? (look.light ? look.accent : '#fff') : look.ink; ctx.textBaseline = 'alphabetic'; say(ctx, f.lines[0], 0, 0); ctx.restore();
    }
    if (live) { const shown = live === n ? s.v.count : live; ctx.globalAlpha = out; ctx.font = look.num(190 * u); ctx.fillStyle = look.accent; ctx.textBaseline = 'alphabetic'; say(ctx, `× ${shown}`, box.x + box.w / 2, box.y + box.h * 0.97); }
    ctx.globalAlpha = 1;
  },

  silence(F) {
    const { ctx, look, u, s, t, d, box } = F, [cx] = mid(F), n = s.v.days, p = inOut(t / (d * 0.8)), live = Math.round(n * p), out = fade(t, d, 0.3, 0.3), dots = Math.min(n, 1200), per = n / dots;
    const ah = box.h * 0.36, cols = Math.max(10, Math.ceil(Math.sqrt(dots * (box.w / ah)))), rows = Math.ceil(dots / cols), g = Math.min(box.w / cols, ah / rows, 46 * u), x0 = cx - (cols * g) / 2, y0 = box.y + box.h * 0.6;
    for (let i = 0; i < dots; i++) { const on = i * per < live, x = x0 + (i % cols + 0.5) * g, y = y0 + (Math.floor(i / cols) + 0.5) * g; ctx.globalAlpha = out * (on ? 0.75 : 0.12); ctx.strokeStyle = on ? look.ink : look.dim; ctx.lineWidth = Math.max(1, 1.6 * u); ctx.beginPath(); ctx.arc(x, y, g * 0.24, 0, 6.283); ctx.stroke(); }
    ctx.globalAlpha = out; ctx.fillStyle = look.ink; ctx.textBaseline = 'alphabetic'; ctx.font = look.num(250 * u); say(ctx, live.toLocaleString('en-US'), cx, box.y + box.h * 0.36);
    ctx.font = look.small((F.style === 'action' ? 52 : 38) * u); ctx.fillStyle = look.dim; say(ctx, cased(F, 'days without a commit'), cx, box.y + box.h * 0.49, { tracking: (F.style === 'thriller' ? 8 : 1) * u });
    ctx.globalAlpha = 1; slug({ ...F, s: { ...s, source: null, date: null } });
  },

  clock(F) {
    const { ctx, look, u, s, t, d, box } = F, [cx, cy] = mid(F), [hh, mm] = s.v.time.split(':'), out = fade(t, d, 0.25, 0.25), size = Math.min(380 * u, box.w * 0.3);
    ctx.font = F.style === 'documentary' ? FONT.news(size, 400) : F.style === 'action' ? FONT.anton(size) : FONT.barlow(size, 300);
    const gap = size * 0.13, y = cy + size * 0.1; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = F.style === 'action' ? look.accent : look.ink; ctx.globalAlpha = out;
    say(ctx, hh, cx - gap, y, { align: 'right' }); say(ctx, mm, cx + gap, y, { align: 'left' });
    if (t % 1 < 0.5) { ctx.fillStyle = look.accent; for (const k of [-0.18, -0.5]) { ctx.beginPath(); ctx.arc(cx, y + size * k, size * 0.038, 0, 6.283); ctx.fill(); } }
    const c = clamp((t - 0.7) / 0.5); ctx.globalAlpha = out * c; const f = fit(ctx, `"${s.v.message}"`, (z) => FONT.mono(z), { maxW: box.w * 0.86, size: 46 * u, lines: 2, leading: 1.35 }); ctx.font = FONT.mono(f.size); ctx.fillStyle = look.ink; block(ctx, f, cx, y + 120 * u);
    ctx.globalAlpha = 1; slug(F, out);
  },

  pulse(F) {
    const { ctx, look, u, s, t, d, box } = F, v = s.v.series, n = v.length, peak = Math.max(...v, 1), p = inOut(t / (d * 0.82)), out = fade(t, d, 0.25, 0.25), hasText = !!s.text, gh = box.h * (hasText ? 0.5 : 0.66), base = box.y + box.h * 0.86, x0 = box.x, w = box.w;
    // Several weeks may share a pixel column, so keep each column's peak.
    const cols = Math.min(n, 260), pts = Array.from({ length: cols }, (_, i) => Math.max(...v.slice(Math.floor(i * n / cols), Math.max(Math.floor(i * n / cols) + 1, Math.floor((i + 1) * n / cols)))));
    ctx.globalAlpha = out; ctx.strokeStyle = look.faint; ctx.lineWidth = 1.5 * u;
    if (look.light) { for (let i = 0; i <= 30; i++) { ctx.beginPath(); ctx.moveTo(x0 + (w * i) / 30, base - gh); ctx.lineTo(x0 + (w * i) / 30, base); ctx.stroke(); } for (let i = 0; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(x0, base - (gh * i) / 8); ctx.lineTo(x0 + w, base - (gh * i) / 8); ctx.stroke(); } } else { ctx.beginPath(); ctx.moveTo(x0, base); ctx.lineTo(x0 + w, base); ctx.stroke(); }
    const at = (i) => [x0 + (w * (i + 0.5)) / cols, base - (pts[i] / peak) * gh], end = p * cols;
    const path = () => { ctx.beginPath(); ctx.moveTo(x0, base); for (let i = 0; i < Math.min(cols, Math.ceil(end)); i++) { const [x, y] = at(i), k = Math.min(1, end - i), bw = (w / cols) * 0.5; ctx.lineTo(x - bw, base); ctx.lineTo(x, lerp(base, y, k)); ctx.lineTo(x + bw, base); } };
    if (!look.light) { path(); ctx.strokeStyle = look.accent; ctx.globalAlpha = out * 0.16; ctx.lineWidth = 12 * u; ctx.lineJoin = 'round'; ctx.stroke(); }
    path(); ctx.globalAlpha = out; ctx.strokeStyle = look.light ? look.ink : look.accent; ctx.lineWidth = 2.6 * u; ctx.lineJoin = 'round'; ctx.stroke();
    const hx = x0 + w * p; ctx.fillStyle = look.accent; ctx.beginPath(); ctx.arc(hx, base, 7 * u, 0, 6.283); ctx.fill();
    ctx.font = FONT.mono(24 * u); ctx.fillStyle = look.dim; ctx.textBaseline = 'alphabetic'; say(ctx, DAY_FMT(s.v.from), x0, base + 44 * u, { align: 'left' }); if (p > 0.93) say(ctx, DAY_FMT(s.v.to), x0 + w, base + 44 * u, { align: 'right' });
    if (p < 0.93 && p > 0.12) say(ctx, 'commits per week', clamp(hx, x0 + 130 * u, x0 + w - 130 * u), base + 44 * u);
    if (hasText) bigText(F, s.text, { size: F.look.size * 0.6, cy: box.y + box.h * 0.15, lines: 2, maxH: box.h * 0.28, t: Math.max(0, t - 0.2), d: d - 0.2 });
    ctx.globalAlpha = 1;
  },

  galaxy: drawGalaxy,
  sky: drawSky,
  character: drawCharacter,

  starring(F) {
    const { ctx, look, u, s, t, box } = F, [cx, cy] = mid(F), i = Math.min(s.names.length - 1, Math.floor(t / s.step)), lt = t - i * s.step, name = s.names[i], first = i === 0, lastOne = i === s.names.length - 1 && i > 0, role = first ? 'starring' : lastOne && !s.more ? 'and' : 'with', out = clamp((s.step - lt) / 0.15);
    if (F.style === 'action') {
      // Freeze-frame name card.
      const p = outExpo(lt / 0.22), side = i % 2 ? -1 : 1; ctx.save(); ctx.globalAlpha = 0.94; ctx.fillStyle = i % 2 ? '#0c8f8c' : '#d42a12'; ctx.translate(cx + side * lerp(F.W, 0, p), cy); ctx.transform(1, 0, -0.2, 1, 0, 0); ctx.fillRect(-F.W * 0.7, -box.h * 0.3, F.W * 1.4, box.h * 0.6); ctx.restore();
      const f = fit(ctx, name.toUpperCase(), FONT.anton, { maxW: box.w * 0.84, size: 230 * u, lines: 2, leading: 1.05 }); ctx.font = FONT.anton(f.size); ctx.save(); ctx.translate(-side * lerp(F.W * 0.5, 0, outExpo((lt - 0.06) / 0.28)) - side * lt * 22 * u, 0); hotText(F, f, cx, cy + 24 * u); ctx.restore();
      ctx.globalAlpha = p; ctx.fillStyle = '#fff3d6'; ctx.font = look.small(54 * u); ctx.textBaseline = 'alphabetic'; say(ctx, role.toUpperCase(), cx, cy - f.lines.length * f.lineH * 0.5 - 18 * u, { tracking: 6 * u });
    } else if (F.style === 'thriller') {
      const f = fit(ctx, name.toUpperCase(), look.display, { maxW: box.w * 0.9, size: 118 * u, lines: 2, leading: 1.25, tracking: 0.2 }), tr = f.size * lerp(0.1, 0.2, outCubic(lt / s.step)); ctx.font = look.display(f.size); ctx.globalAlpha = fade(lt, s.step, 0.2, 0.2); ctx.fillStyle = look.ink; block(ctx, { ...f, tracking: tr }, cx, cy + 20 * u);
      ctx.font = look.small(30 * u); ctx.fillStyle = look.dim; ctx.textBaseline = 'alphabetic'; say(ctx, role.toUpperCase(), cx, cy - f.size * 0.75 * f.lines.length - 16 * u, { tracking: 14 * u });
    } else {
      const f = fit(ctx, name, (z) => FONT.news(z, 500), { maxW: box.w * 0.9, size: 130 * u, lines: 2, leading: 1.1 }), p = outCubic(lt / 0.35); ctx.globalAlpha = p * out; ctx.font = FONT.news(f.size, 500); ctx.fillStyle = look.ink; block(ctx, f, box.x, cy + 20 * u, { align: 'left' });
      ctx.font = FONT.news(40 * u, 400, true); ctx.fillStyle = look.accent; ctx.textBaseline = 'alphabetic'; say(ctx, first ? 'the people' : role, box.x, cy - f.lines.length * f.lineH * 0.5 - 22 * u, { align: 'left' });
      ctx.strokeStyle = look.ink; ctx.lineWidth = 2 * u; const y = cy + f.lines.length * f.lineH * 0.5 + 46 * u; ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w * 0.4 * outCubic(lt / 0.6), y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },

  title(F) {
    const { ctx, look, u, s, t, d, box, W, H } = F, [cx, cy] = mid(F), text = F.script.title, out = clamp((d - t) / 0.35), ty = s.tagline ? cy - box.h * 0.08 : cy;
    if (s.assemble) return assembled(F, text, cx, ty, out);
    if (F.style === 'thriller') {
      const p = outCubic(t / (d * 0.7)), f = fit(ctx, text.toUpperCase(), look.display, { maxW: box.w * 0.98, size: 210 * u, lines: F.tall ? 3 : 1, leading: 1.15, tracking: 0.26 }), tr = f.size * lerp(0.04, 0.26, p);
      const g = ctx.createRadialGradient(cx, ty, 0, cx, ty, W * 0.5), glow = Math.exp(-t * 1.3); g.addColorStop(0, `rgba(150,225,235,${0.5 * glow + 0.1})`); g.addColorStop(1, 'rgba(150,225,235,0)'); ctx.globalAlpha = out; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const flare = ctx.createLinearGradient(0, 0, W, 0), fw = 0.5 * outExpo(t / 0.7); flare.addColorStop(clamp(0.5 - fw), 'rgba(190,240,250,0)'); flare.addColorStop(0.5, `rgba(220,250,255,${0.85 * glow + 0.12})`); flare.addColorStop(clamp(0.5 + fw, 0.5001), 'rgba(190,240,250,0)'); ctx.fillStyle = flare; ctx.fillRect(0, ty - 1.5 * u, W, 3 * u);
      ctx.font = look.display(f.size); ctx.globalAlpha = out * clamp(t / 0.12); ctx.fillStyle = '#fff'; block(ctx, { ...f, tracking: tr }, cx, ty);
    } else if (F.style === 'action') {
      const f = fit(ctx, text.toUpperCase(), FONT.anton, { maxW: box.w * 0.9, size: 330 * u, maxH: box.h * 0.7, lines: F.tall ? 3 : 2, leading: 1.02 }); ctx.font = FONT.anton(f.size);
      const r = rng(s.seed), e = outCubic(t / 1.1); for (let i = 0; i < 110; i++) { const a = r() * 6.283, q = (0.2 + r()) * W * 0.6 * e, z = (6 + r() * 34) * u; ctx.globalAlpha = (1 - clamp(t / 1.1)) * out; ctx.fillStyle = r() > 0.5 ? look.accent : look.good; ctx.save(); ctx.translate(cx + Math.cos(a) * q, ty + Math.sin(a) * q * 0.65); ctx.rotate(a); ctx.fillRect(-z, -4 * u, z * 2, 8 * u); ctx.restore(); }
      ctx.save(); ctx.globalAlpha = out; shake(F, 60, t); ctx.translate(cx, ty); const k = lerp(3.4, 1, outExpo(t / 0.24)) * (1 + 0.05 * (t / d)); ctx.scale(k, k); hotText(F, f, 0, 0); ctx.restore();
    } else {
      const f = fit(ctx, text, (z) => FONT.news(z, 500), { maxW: box.w * 0.98, size: 250 * u, lines: F.tall ? 3 : 1, leading: 1.02, tracking: -0.02 }), p = outCubic(t / 0.9); ctx.globalAlpha = p * out; ctx.font = FONT.news(f.size, 500); ctx.fillStyle = look.ink; block(ctx, f, box.x, ty, { align: 'left' });
      ctx.strokeStyle = look.accent; ctx.lineWidth = 5 * u; const y = ty + f.lines.length * f.lineH * 0.5 + 34 * u; ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w * inOut(t / 1.3), y); ctx.stroke();
    }
    if (s.tagline) {
      const c = clamp((t - 1.1) / 0.6), thr = F.style === 'thriller', f = fit(ctx, cased(F, s.tagline), (z) => (thr ? look.small(z) : F.style === 'action' ? look.small(z) : FONT.news(z, 400, true)), { maxW: box.w * 0.92, size: (thr ? 38 : F.style === 'action' ? 62 : 56) * u, lines: F.tall ? 3 : 2, leading: 1.35, tracking: thr ? 0.18 : 0.01 });
      ctx.font = thr || F.style === 'action' ? look.small(f.size) : FONT.news(f.size, 400, true); ctx.globalAlpha = c * out; ctx.fillStyle = thr ? look.dim : look.ink; block(ctx, f, look.light ? box.x : cx, box.y + box.h * 0.82, { align: look.light ? 'left' : 'center' });
    }
    ctx.globalAlpha = 1;
  },

  billing(F) {
    const { ctx, look, u, s, t, d, box } = F, [cx, cy] = mid(F), out = fade(t, d, 0.5, 0.6), c = s.cast, n = s.v.commits;
    const names = c.names.slice(0, F.tall ? 18 : 24), rest = c.total - names.length, seg = [[`a ${n.toLocaleString('en-US')}-commit production`, ''], ['starring', names.join('   ') + (rest > 0 ? `   and ${rest.toLocaleString('en-US')} other${rest > 1 ? 's' : ''}` : '')]];
    if (c.ai.length) seg.push(['with help from', c.ai.slice(0, 5).join('   ')]);
    if (s.born) seg.push(['first commit', LONG(s.born)]);
    seg.push(['shot entirely on', 'git']);
    // Poster billing block: small labels, tall condensed names, justified by wrapping.
    const toks = seg.flatMap(([a, b]) => [[a, 0], ...b.split('   ').filter(Boolean).map((w) => [w, 1])]), maxW = box.w * (F.tall ? 0.98 : 0.86);
    for (let z = 88 * u; ; z *= 0.95) {
      const W1 = ([w, big]) => { ctx.font = FONT.barlow(big ? z : z * 0.52, big ? 500 : 500); return width(ctx, w.toUpperCase(), z * 0.03); }, sp = z * 0.28, lines = [[]]; let x = 0;
      for (const k of toks) { const w = W1(k), row = lines[lines.length - 1], gap = row.length && row[row.length - 1][1] && k[1] ? sp * 2.6 : sp; if (x && x + gap + w > maxW) { lines.push([]); x = 0; } lines[lines.length - 1].push([...k, w, x ? gap : 0]); x += (x ? gap : 0) + w; }
      if ((lines.length * z * 1.16 > box.h * 0.6 || lines.some((l) => l.reduce((a, k) => a + k[2], 0) > maxW)) && z > 16 * u) continue;
      ctx.textBaseline = 'alphabetic'; const top = cy - box.h * 0.06 - (lines.length * z * 1.16) / 2 + z;
      lines.forEach((l, i) => { const tot = l.reduce((a, k) => a + k[2] + k[3], 0); let px = cx - tot / 2; for (const [w, big, ww, gap] of l) { px += gap; ctx.font = FONT.barlow(big ? z : z * 0.52, 500); ctx.globalAlpha = out * (big ? 1 : 0.72); ctx.fillStyle = look.ink; say(ctx, w.toUpperCase(), px, top + i * z * 1.16, { align: 'left', tracking: z * 0.03 }); px += ww; } });
      break;
    }
    ctx.globalAlpha = out; ctx.textBaseline = 'alphabetic';
    if (s.link) { ctx.font = FONT.mono(36 * u, 500); ctx.fillStyle = look.light ? look.accent : look.ink; say(ctx, s.link, cx, box.y + box.h * 0.84); }
    ctx.globalAlpha = out * 0.75; ctx.font = FONT.mono(25 * u); ctx.fillStyle = look.dim; const foot = `all numbers, dates and quotes come from git${F.tl.scenes.some((x) => x.ev[0]?.id === 'github') ? ' and GitHub' : ''}   ·   made with repo-trailer${F.script.unofficial ? '   ·   unofficial' : ''}`, ff = fit(ctx, foot, (z) => FONT.mono(z), { maxW: box.w, size: 25 * u, min: 10, lines: 2, leading: 1.5 }); ctx.font = FONT.mono(ff.size); block(ctx, ff, cx, box.y + box.h * 0.95);
    ctx.globalAlpha = 1;
  },
};

function assembled(F, text, cx, ty, out) {
  const { ctx, look, u, s, t, box, W, H } = F, light = look.light, act = F.style === 'action', shown = look.upper ? text.toUpperCase() : text, face = light ? (z) => FONT.news(z, 500) : look.display;
  const f = fit(ctx, shown, face, { maxW: box.w * (act ? 0.88 : 0.97), maxH: box.h * 0.6, size: (act ? 300 : light ? 230 : 190) * u, lines: F.tall ? 3 : 1, leading: 1.08, tracking: light ? -0.02 : act ? 0.02 : 0.14 }), x = light ? box.x : cx, font = face(f.size);
  const solid = drawAssembly(F, f, font, x, ty, light ? 'left' : 'center', f.tracking), after = t - ASSEMBLE;
  if (after > 0 && !light) { const g = ctx.createRadialGradient(cx, ty, 0, cx, ty, W * 0.5), k = Math.exp(-after * 1.5); g.addColorStop(0, act ? `rgba(255,150,60,${0.5 * k})` : `rgba(150,225,240,${0.5 * k + 0.06})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.globalAlpha = out; ctx.fillRect(0, 0, W, H); }
  if (solid > 0) { ctx.globalAlpha = out * solid; ctx.font = font; ctx.fillStyle = act ? hotFill(ctx, ty - f.size * 0.5, f.size) : light ? look.ink : '#fff'; block(ctx, f, x, ty, { align: light ? 'left' : 'center' }); }
  if (light && after > 0) { ctx.globalAlpha = out; ctx.strokeStyle = look.accent; ctx.lineWidth = 5 * u; const y = ty + f.lines.length * f.lineH * 0.5 + 34 * u; ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w * inOut(after / 1.2), y); ctx.stroke(); }
  if (s.tagline) { const a = clamp((after - 0.7) / 0.6), tf = light ? (z) => FONT.news(z, 400, true) : look.small, q = fit(ctx, cased(F, s.tagline), tf, { maxW: box.w * 0.92, size: (light ? 56 : act ? 62 : 40) * u, lines: F.tall ? 3 : 2, leading: 1.35, tracking: light ? 0 : act ? 0.02 : 0.18 }); ctx.globalAlpha = a * out; ctx.font = tf(q.size); ctx.fillStyle = look.ink; block(ctx, q, x, box.y + box.h * 0.84, { align: light ? 'left' : 'center' }); }
  ctx.globalAlpha = 1;
}

export function makeFrame(ctx, W, H, script, tl, galaxy = null, people = null) {
  const look = LOOKS[script.style], store = new Map(), tall = H > W, u = Math.min(W, H) / 1080, bar = look.bars && W / H > 1.5 ? Math.round((H - W / 2.39) / 2) : 0;
  const px = W * (tall ? 0.08 : 0.085), py = bar ? bar + 46 * u : tall ? H * 0.13 : 130 * u, base = { ctx, W, H, u, look, tall, bar, script, tl, galaxy, people, style: script.style, box: { x: px, y: py, w: W - 2 * px, h: H - 2 * py }, mem: (k, f) => { if (!store.has(k)) store.set(k, f()); return store.get(k); } };
  return (T) => {
    const s = tl.scenes.find((x) => T < x.at + x.d) || tl.scenes[tl.scenes.length - 1], F = { ...base, T, s, t: Math.min(T - s.at, s.d), d: s.d };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (s.type === 'black') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); } else { ctx.save(); look.backdrop(F); SCENE[s.type](F); ctx.restore(); finish(F); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    const impact = s.type === 'title' || (script.style === 'action' && ['card', 'starring'].includes(s.type)), since = s.type === 'starring' ? F.t % s.step : F.t - (s.assemble ? ASSEMBLE : 0);
    if (impact && !look.light && since >= 0) { const a = (s.type === 'title' ? 0.95 : 0.5) * Math.exp(-since * (s.type === 'title' ? 9 : 16)); if (a > 0.01) { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(0, bar, W, H - 2 * bar); } }
    const edge = Math.min(clamp(T / 0.35), clamp((tl.seconds - T) / 0.7)); if (edge < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - edge})`; ctx.fillRect(0, 0, W, H); }
  };
}

export function renderPoster(ctx, W, H, script, people, role, foot) {
  const look = LOOKS[script.style], store = new Map(), u = Math.min(W, H) / 1080, F = { ctx, W, H, u, look, tall: true, bar: 0, script, people, style: script.style, T: 2.4, box: { x: W * 0.08, y: H * 0.115, w: W * 0.84, h: H * 0.79 }, mem: (k, f) => { if (!store.has(k)) store.set(k, f()); return store.get(k); } };
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.save();
  // The poster has its own frame, so it takes the paper but not the film header.
  if (look.light) { ctx.fillStyle = '#e7ddc8'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.5, H * 0.7); g.addColorStop(0, 'rgba(255,249,232,0.75)'); g.addColorStop(1, 'rgba(255,249,232,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } else look.backdrop(F);
  drawPoster(F, role, foot); ctx.restore(); finish(F);
}
