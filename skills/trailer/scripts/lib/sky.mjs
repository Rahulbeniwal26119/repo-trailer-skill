import { FONT, clamp, lerp, outCubic, inOut, fade, rng, fit, say, DAY_FMT } from './stage.mjs';
import { sprite, SKY } from './galaxy.mjs';

const n0 = (x) => x.toLocaleString('en-US');

// GitHub stars as a night sky. Up to 3,000 stars are drawn one to one; above that,
// the corner says how many stars each dot stands for.
export function drawSky(F) {
  const { ctx, u, t, d, box, look, s, W, H } = F, { stars, forks, asOf } = s.v, sky = SKY[F.style], per = Math.max(1, Math.ceil(stars / 3000)), N = Math.max(1, Math.round(stars / per)), p = inOut(t / (d * 0.68)), out = fade(t, d, 0.25, 0.3), cx = W / 2, cy = box.y + box.h * 0.46;
  const pts = F.mem(`sky${s.i}`, () => { const r = rng(s.seed + 3); return Array.from({ length: N }, (_, i) => ({ a: r() * 6.2832, q: 0.12 + Math.sqrt((i + r()) / N) * 0.95, m: 0.5 + r() ** 4 * 2.2, k: Math.floor(r() * 5), z: r() })); }), img = F.mem('tones', () => sky.tones.map((c) => sprite(c, sky.ink)));
  const R = Math.hypot(W, H) * 0.52, turn = t * 0.035;
  if (sky.ink) { // engraved star chart
    ctx.strokeStyle = look.faint; ctx.lineWidth = 1.3 * u; ctx.globalAlpha = out;
    for (const k of [0.3, 0.52, 0.74, 0.96]) { ctx.beginPath(); ctx.arc(cx, cy, R * k * outCubic(t / 0.9), 0, 6.2832); ctx.stroke(); }
    for (let i = 0; i < 24; i++) { const a = turn + (i / 24) * 6.2832; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.3, cy + Math.sin(a) * R * 0.3); ctx.lineTo(cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96); ctx.globalAlpha = out * 0.6 * outCubic(t / 1.2); ctx.stroke(); }
  }
  ctx.globalCompositeOperation = sky.blend;
  const lit = Math.floor(p * N);
  for (let i = 0; i < lit; i++) {
    const o = pts[i], x = cx + Math.cos(o.a + turn) * o.q * R, y = cy + Math.sin(o.a + turn) * o.q * R; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const born = clamp((p * N - i) / (N * 0.03)), w = (sky.ink ? 5.2 : 8) * u * o.m * (1 + 1.8 * (1 - born));
    ctx.globalAlpha = out * (0.5 + 0.3 * Math.sin(t * 3 + o.z * 40)) * (o.q < 0.36 ? 0.35 : 1); ctx.drawImage(img[o.k], x - w, y - w, w * 2, w * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  const streaks = Math.min(26, Math.ceil(Math.log2(1 + forks) * 1.7)), r = rng(s.seed + 8);
  for (let i = 0; i < streaks; i++) { const a = r() * 6.2832, q0 = 0.2 + r() * 0.2, at = d * (0.3 + r() * 0.42), k = (t - at) / 0.7; if (k < 0 || k > 1) continue; const h = lerp(q0, q0 + 0.75, outCubic(k)) * R, tl = h - 150 * u * (1 - k); ctx.strokeStyle = sky.ink ? look.accent : '#ffffff'; ctx.globalAlpha = out * (1 - k) * 0.85; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * tl, cy + Math.sin(a) * tl); ctx.lineTo(cx + Math.cos(a) * h, cy + Math.sin(a) * h); ctx.stroke(); }
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, box.w * 0.34), base = look.light ? '236,227,206' : F.style === 'action' ? '24,8,4' : '4,9,13'; g.addColorStop(0, `rgba(${base},0.92)`); g.addColorStop(0.55, `rgba(${base},0.6)`); g.addColorStop(1, `rgba(${base},0)`); ctx.globalAlpha = out; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const f = fit(ctx, n0(stars), look.num, { maxW: box.w * 0.8, size: (F.tall ? 210 : 260) * u, lines: 1 }); ctx.font = look.num(f.size); ctx.fillStyle = look.ink; ctx.textBaseline = 'alphabetic'; say(ctx, n0(Math.round(stars * p)), cx, cy + f.size * 0.2);
  ctx.font = look.small(44 * u); say(ctx, look.upper ? 'STARS ON GITHUB' : 'stars on GitHub', cx, cy + f.size * 0.2 + 84 * u, { tracking: (F.style === 'thriller' ? 8 : 1) * u });
  if (forks) { ctx.globalAlpha = out * clamp((t - d * 0.5) / 0.5); ctx.font = look.light ? FONT.news(50 * u, 400, true) : FONT.barlow(54 * u, 300); ctx.fillStyle = look.dim; say(ctx, `and ${n0(forks)} fork${forks === 1 ? '' : 's'}`, cx, cy + f.size * 0.2 + 166 * u); }
  ctx.globalAlpha = out * 0.9; ctx.font = FONT.mono(23 * u); ctx.fillStyle = look.dim; say(ctx, `GitHub, ${DAY_FMT(asOf)}${per > 1 ? `   1 dot = ${n0(per)} stars` : ''}`, box.x, box.y + box.h + (look.light ? 76 : 0) * u, { align: 'left' });
  ctx.globalAlpha = 1;
}
