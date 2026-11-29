import { FONT, clamp, lerp, outCubic, outExpo, inOut, rng, fit, say, block, DAY_FMT } from './stage.mjs';
import { sprite, SKY } from './galaxy.mjs';

const doy = (d) => { const [y, m, x] = d.split('-').map(Number); return (Date.UTC(y, m - 1, x) - Date.UTC(y, 0, 1)) / 864e5; };

// A life in commits. One turn is one year, the center is the beginning, and each dot
// is a day this person committed.
export function drawSpiral(F, cx, cy, R, who, p, T = 0) {
  const { ctx, u, look } = F, data = F.people, sky = SKY[F.style], mine = data.people[who] || [], span = Math.max(1, data.span), start = doy(data.from), img = F.mem('tones', () => sky.tones.map((c) => sprite(c, sky.ink))), own = F.mem('own', () => sprite(sky.ink ? '#1d1610' : F.style === 'action' ? '#ffd76a' : '#e8fbff', sky.ink)), spark = F.mem('spark', () => sprite(sky.dead, sky.ink));
  const at = (d) => { const a = -Math.PI / 2 + ((start + d) / 365.25) * 6.28319, r = R * (0.16 + 0.8 * (d / span)); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  ctx.save(); ctx.strokeStyle = look.faint; ctx.lineWidth = 1.3 * u; ctx.globalAlpha *= 1;
  const base = ctx.globalAlpha;
  ctx.beginPath(); ctx.arc(cx, cy, R * 1.04, 0, 6.2832); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, R * 1.1, 0, 6.2832); ctx.stroke();
  ctx.font = FONT.mono(Math.max(9, R * 0.052)); ctx.fillStyle = look.dim; ctx.textBaseline = 'middle';
  'JFMAMJJASOND'.split('').forEach((m, i) => { const a = -Math.PI / 2 + ((i + 0.5) / 12) * 6.28319, b = -Math.PI / 2 + (i / 12) * 6.28319; ctx.beginPath(); ctx.moveTo(cx + Math.cos(b) * R * 1.04, cy + Math.sin(b) * R * 1.04); ctx.lineTo(cx + Math.cos(b) * R * 1.1, cy + Math.sin(b) * R * 1.1); ctx.stroke(); say(ctx, m, cx + Math.cos(a) * R * 1.165, cy + Math.sin(a) * R * 1.165); });
  ctx.beginPath(); const step = Math.max(1, span / 1600), upTo = span * outCubic(p * 1.15); for (let d = 0; d <= upTo; d += step) { const [x, y] = at(d); d ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.globalAlpha = base * 0.85; ctx.stroke();
  ctx.globalCompositeOperation = sky.blend;
  for (const d of data.all) { if (d > upTo) break; const [x, y] = at(d), w = (sky.ink ? 2.6 : 4) * u; ctx.globalAlpha = base * (sky.ink ? 0.22 : 0.26); ctx.drawImage(img[3], x - w, y - w, w * 2, w * 2); }
  ctx.globalCompositeOperation = 'source-over';
  const shown = mine.filter(([d]) => d <= upTo), far = R * 0.5;
  ctx.globalAlpha = base; ctx.strokeStyle = sky.ink ? 'rgba(36,28,20,0.34)' : F.style === 'action' ? 'rgba(255,190,110,0.36)' : 'rgba(170,228,242,0.34)'; ctx.lineWidth = 1.2 * u; ctx.beginPath();
  // Join neighbours only, so the lines draw figures instead of a tangle.
  if (shown.length < 400) for (let i = 1; i < shown.length; i++) { const a = at(shown[i - 1][0]), b = at(shown[i][0]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < far) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } }
  ctx.stroke();
  ctx.globalCompositeOperation = sky.blend;
  const dense = clamp((sky.ink ? 260 : 140) / Math.max(1, mine.length), sky.ink ? 0.78 : 0.46, 1.35), peak = Math.max(1, ...mine.map((m) => m[1]));
  shown.forEach(([d, n], i) => { const [x, y] = at(d), age = clamp((upTo - d) / (span * 0.04 + 1)), w = (sky.ink ? 13 : 14) * u * dense * (R / 380 / u) ** 0.5 * (0.7 + 1.0 * Math.sqrt(n / peak)) * (1 + 1.2 * (1 - age)); ctx.globalAlpha = base * (0.8 + 0.2 * Math.sin(T * 3 + i)); ctx.drawImage(own, x - w, y - w, w * 2, w * 2); });
  ctx.globalCompositeOperation = 'source-over';
  if (shown.length) { const [x, y] = at(shown[0][0]), w = (sky.ink ? 10 : 16) * u; ctx.globalAlpha = base; ctx.globalCompositeOperation = sky.ink ? 'source-over' : 'lighter'; ctx.drawImage(spark, x - w, y - w, w * 2, w * 2); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
}

const num = (n) => n.toLocaleString('en-US');

// Sized as one block, then shrunk together until it fits the space it has.
function words(F, v, x, y, maxW, maxH, align, k, kicker, z0 = 1) {
  const { ctx, look } = F, u = F.u * z0, thr = F.style === 'thriller', act = F.style === 'action', show = (d) => outCubic((k - d) / 0.45), base = ctx.globalAlpha;
  const nameF = thr ? (z) => FONT.cinzel(z, 700) : act ? FONT.anton : (z) => FONT.news(z, 500), roleF = thr ? (z) => FONT.barlow(z, 300) : act ? (z) => FONT.barlow(z, 600, true) : (z) => FONT.news(z, 400, true);
  const name = look.upper ? v.name.toLocaleUpperCase('en-US') : v.name, role = thr || act ? v.role.toUpperCase() : v.role;
  const n = fit(ctx, name, nameF, { maxW, size: (act ? 150 : thr ? 92 : 112) * u, lines: 2, leading: 1.12, tracking: thr ? 0.06 : 0 }), r = fit(ctx, role, roleF, { maxW, size: (act ? 76 : thr ? 78 : 78) * u, lines: 1, tracking: thr ? 0.12 : act ? 0.02 : 0 }), s = fit(ctx, `${num(v.count)} ${v.label}`, look.light ? (z) => FONT.news(z, 400) : (z) => FONT.barlow(z, 500), { maxW, size: 48 * u, lines: 2, leading: 1.25 });
  const nh = n.lines.length * n.lineH, gap = 30 * u, total = 40 * u + nh + gap + 36 * u + r.size * 1.15 + gap * 0.9 + s.lines.length * s.lineH; if (total > maxH && z0 > 0.35) return words(F, v, x, y, maxW, maxH, align, k, kicker, z0 * 0.94); let top = y - total / 2;
  const sm = look.light ? FONT.news(38 * u, 400, true) : thr ? FONT.cinzel(26 * u, 500) : FONT.barlow(40 * u, 600, true), tr = thr ? 9 * u : act ? 2 * u : 0;
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = base * show(0); ctx.font = sm; ctx.fillStyle = look.dim; say(ctx, look.upper ? kicker.toUpperCase() : kicker, x, top + 30 * u, { align, tracking: tr }); top += 40 * u;
  ctx.globalAlpha = base * show(0.1); ctx.font = nameF(n.size); ctx.fillStyle = act ? '#ffd447' : look.ink; block(ctx, n, x, top + nh / 2, { align }); top += nh + gap;
  ctx.globalAlpha = base * show(0.45); ctx.font = sm; ctx.fillStyle = look.dim; say(ctx, look.upper ? 'AS' : 'as', x, top + 16 * u, { align, tracking: tr }); top += 36 * u;
  ctx.globalAlpha = base * show(0.65); ctx.font = roleF(r.size); ctx.fillStyle = act ? '#fff8e4' : look.accent; say(ctx, role, x, top + r.size * 0.8, { align, tracking: r.tracking }); top += r.size * 1.15 + gap * 0.9;
  ctx.globalAlpha = base * show(1.0); ctx.font = look.light ? FONT.news(s.size, 400) : FONT.barlow(s.size, 500); ctx.fillStyle = look.ink; block(ctx, s, x, top + (s.lines.length * s.lineH) / 2 - 8 * u, { align });
  ctx.globalAlpha = base;
}

export function drawCharacter(F) {
  const { ctx, u, t, d, box, s, look, W } = F, v = s.v, out = clamp(t / 0.15) * clamp((d - t) / 0.22), side = !F.tall, k = t, first = F.tl.scenes.find((q) => q.type === 'character') === s || s.i === F.tl.scenes.find((q) => q.type === 'character')?.i;
  const R = side ? Math.min(box.h * 0.385, box.w * 0.2) : Math.min(box.w * 0.34, box.h * 0.21), flip = side && F.tl.scenes.filter((q) => q.type === 'character').findIndex((q) => q.i === s.i) % 2 === 1, cx = side ? box.x + box.w * (flip ? 0.76 : 0.24) : W / 2, cy = side ? box.y + box.h * 0.47 : box.y + box.h * 0.27;
  if (F.style === 'action') { const e = outExpo(t / 0.25); ctx.save(); ctx.globalAlpha = 0.9 * out; ctx.fillStyle = flip ? '#0c8f8c' : '#b3230f'; ctx.translate(lerp(flip ? W : -W, 0, e), 0); ctx.transform(1, 0, -0.18, 1, 0, 0); const px = side ? (flip ? -W * 0.2 : box.x + box.w * 0.49) : -W * 0.2; ctx.fillRect(px + F.H * 0.09, 0, side ? (flip ? box.x + box.w * 0.5 + W * 0.2 - F.H * 0.02 : W) : W * 1.6, F.H); ctx.restore(); }
  ctx.globalAlpha = out; const drift = 1 + 0.03 * (t / d); ctx.save(); ctx.translate(cx, cy); ctx.scale(drift, drift); ctx.translate(-cx, -cy); drawSpiral(F, cx, cy, R, v.name, clamp(t / (d * 0.62)), F.T); ctx.restore();
  ctx.globalAlpha = out; const tx = side ? box.x + (flip ? 0.03 : 0.555) * box.w : W / 2, maxW = side ? box.w * 0.44 : box.w * 0.96;
  words(F, v, tx, side ? box.y + box.h * 0.46 : box.y + box.h * 0.74, maxW, side ? box.h * 0.8 : box.h * 0.36, side ? 'left' : 'center', k, first ? 'starring' : 'with');
  ctx.globalAlpha = out * clamp((t - 0.8) / 0.5) * 0.9; const cap = `since ${DAY_FMT(v.since)}   each dot is a day of commits, one turn is a year`, cf = fit(ctx, cap, (z) => FONT.mono(z), { maxW: box.w, size: 23 * u, min: 10, lines: 1 }); ctx.font = FONT.mono(cf.size); ctx.fillStyle = look.dim; ctx.textBaseline = 'alphabetic'; say(ctx, cap, box.x, box.y + box.h + (look.light ? 76 : 0) * u, { align: 'left' });
  ctx.globalAlpha = 1;
}

// A single still for one person, made to be shared by that person.
export function drawPoster(F, v, foot) {
  const { ctx, u, W, H, look, script } = F, thr = F.style === 'thriller', act = F.style === 'action', cx = W / 2, R = W * 0.268;
  if (act) { ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = '#b3230f'; ctx.transform(1, -0.1, 0, 1, 0, 0); ctx.fillRect(0, H * 0.7, W, H * 0.6); ctx.restore(); }
  if (look.light) { ctx.strokeStyle = look.ink; ctx.lineWidth = 3 * u; ctx.strokeRect(44 * u, 44 * u, W - 88 * u, H - 88 * u); ctx.lineWidth = 1.2 * u; ctx.strokeRect(56 * u, 56 * u, W - 112 * u, H - 112 * u); }
  const tf = thr ? (z) => FONT.cinzel(z, 700) : act ? FONT.anton : (z) => FONT.news(z, 500), title = look.upper ? script.title.toUpperCase() : script.title, t = fit(ctx, title, tf, { maxW: W * 0.78, size: 62 * u, lines: 1, tracking: thr ? 0.3 : 0.01 });
  ctx.globalAlpha = 1; ctx.font = tf(t.size); ctx.fillStyle = act ? '#ffd447' : look.ink; ctx.textBaseline = 'alphabetic'; say(ctx, title, cx, H * 0.098, { tracking: t.tracking });
  drawSpiral(F, cx, H * 0.372, R, v.name, 1, 1.2);
  words(F, v, cx, H * 0.77, W * 0.8, H * 0.28, 'center', 9, 'starring');
  ctx.globalAlpha = 0.85; ctx.font = FONT.mono(19 * u); ctx.fillStyle = look.dim; say(ctx, `since ${DAY_FMT(v.since)}   each dot is a day of commits, one turn is a year`, cx, H - 104 * u);
  const f = fit(ctx, foot, (z) => FONT.mono(z), { maxW: W * 0.84, size: 19 * u, min: 10, lines: 1 }); ctx.font = FONT.mono(f.size); say(ctx, foot, cx, H - 76 * u); ctx.globalAlpha = 1;
}
