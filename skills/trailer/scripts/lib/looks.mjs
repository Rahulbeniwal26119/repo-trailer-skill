// The three styles. Each owns its backdrop, type and finish, so trailers do not
// end up as one layout in three colors.
import { FONT, clamp, lerp, rng, makeNoise, say, DAY_FMT, outCubic } from './stage.mjs';

const dust = (n, seed) => { const r = rng(seed); return Array.from({ length: n }, () => ({ x: r(), y: r(), z: 0.3 + r() * 0.7, p: r() * 6.28, v: 0.2 + r() })); };

export const LOOKS = {
  thriller: {
    ink: '#e6eef0', dim: 'rgba(214,228,232,0.62)', faint: 'rgba(214,228,232,0.16)', accent: '#e0324a', good: '#58c4b0', bars: true, upper: true, light: false,
    display: (s) => FONT.cinzel(s, 700), small: (s) => FONT.cinzel(s, 500), num: (s) => FONT.barlow(s, 300), tracking: 0.1, size: 122,
    backdrop(F) {
      const { ctx, W, H, u, T } = F;
      ctx.fillStyle = '#03060a'; ctx.fillRect(0, 0, W, H);
      const x = W * (0.5 + 0.2 * Math.sin(T * 0.23)), y = H * (0.42 + 0.06 * Math.sin(T * 0.31));
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * 0.6);
      g.addColorStop(0, 'rgba(44,92,104,0.62)'); g.addColorStop(0.45, 'rgba(20,48,58,0.34)'); g.addColorStop(1, 'rgba(3,6,10,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#dff';
      for (const p of F.mem('dust', () => dust(80, 9))) {
        ctx.globalAlpha = 0.05 + 0.22 * p.z * (0.5 + 0.5 * Math.sin(T * p.v + p.p));
        const px = ((p.x + T * 0.006 * p.v) % 1) * W, py = ((p.y - T * 0.009 * p.z + 10) % 1) * H, s = u * (0.8 + 1.8 * p.z);
        ctx.fillRect(px, py, s, s);
      }
      ctx.globalAlpha = 1;
    },
    grain: { alpha: 15, mode: 'overlay' }, vignette: [0.82, '0,0,0'],
  },
  documentary: {
    ink: '#241c14', dim: 'rgba(36,28,20,0.58)', faint: 'rgba(36,28,20,0.16)', accent: '#b3261e', good: '#2f5d50', bars: false, upper: false, light: true,
    display: (s) => FONT.news(s, 400, true), small: (s) => FONT.news(s, 400), num: (s) => FONT.news(s, 400), tracking: -0.01, size: 116,
    backdrop(F) {
      const { ctx, W, H, u, T, box } = F;
      ctx.fillStyle = '#e7ddc8'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W * 0.45, H * 0.4, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,249,232,0.75)'); g.addColorStop(1, 'rgba(255,249,232,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Film gate weave, stepped at 12 fps like a worn projector.
      const r = rng(Math.floor(T * 12) + 1); ctx.translate((r() - 0.5) * 2.4 * u, (r() - 0.5) * 2 * u);
      ctx.strokeStyle = 'rgba(36,28,20,0.34)'; ctx.lineWidth = 1.5 * u;
      const top = box.y - 54 * u, bot = box.y + box.h + 34 * u;
      ctx.beginPath(); ctx.moveTo(box.x, top); ctx.lineTo(box.x + box.w, top); ctx.moveTo(box.x, bot); ctx.lineTo(box.x + box.w, bot); ctx.stroke();
      ctx.fillStyle = 'rgba(36,28,20,0.6)'; ctx.font = FONT.news(26 * u, 400); ctx.textBaseline = 'alphabetic';
      say(ctx, F.script.title, box.x, top - 16 * u, { align: 'left' });
      ctx.font = FONT.news(26 * u, 400, true); say(ctx, 'from the commit archive', box.x + box.w, top - 16 * u, { align: 'right' });
      if (r() > 0.86) { ctx.strokeStyle = 'rgba(60,45,30,0.16)'; ctx.lineWidth = 1.2 * u; const x = r() * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 5 * u, H); ctx.stroke(); }
    },
    grain: { alpha: 9, mode: 'multiply', warm: true }, vignette: [0.42, '74,48,20'],
  },
  action: {
    ink: '#fff3d6', dim: 'rgba(255,232,196,0.6)', faint: 'rgba(255,180,110,0.2)', accent: '#ff3b1f', good: '#22c7b8', bars: true, upper: true, light: false,
    display: (s) => FONT.anton(s), small: (s) => FONT.barlow(s, 600, true), num: (s) => FONT.anton(s), tracking: 0.005, size: 190,
    backdrop(F) {
      const { ctx, W, H, u, T } = F, M = Math.max(W, H);
      ctx.fillStyle = '#0b0504'; ctx.fillRect(0, 0, W, H);
      let g = ctx.createRadialGradient(W * 0.5, H * 1.02, 0, W * 0.5, H * 1.02, M * 0.62);
      const k = 0.9 + 0.1 * Math.sin(T * 9) * Math.sin(T * 5.3);
      g.addColorStop(0, `rgba(255,96,22,${0.85 * k})`); g.addColorStop(0.4, `rgba(176,30,10,${0.5 * k})`); g.addColorStop(1, 'rgba(40,4,2,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      g = ctx.createRadialGradient(W * 0.12, H * 0.1, 0, W * 0.12, H * 0.1, M * 0.5);
      g.addColorStop(0, 'rgba(10,120,128,0.5)'); g.addColorStop(1, 'rgba(10,120,128,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const r = rng(Math.floor(T * 24) + 3);
      ctx.strokeStyle = '#ffd9a0';
      for (let i = 0; i < 40; i++) { const a = r() * 6.283, q = M * (0.34 + r() * 0.2), e = q + M * (0.1 + r() * 0.4); ctx.globalAlpha = 0.03 + r() * 0.07; ctx.lineWidth = (1 + r() * 4) * u; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * q, H / 2 + Math.sin(a) * q * 0.7); ctx.lineTo(W / 2 + Math.cos(a) * e, H / 2 + Math.sin(a) * e * 0.7); ctx.stroke(); }
      for (const p of F.mem('embers', () => dust(90, 31))) {
        const life = (p.y + T * 0.22 * p.v) % 1;
        ctx.globalAlpha = (1 - life) * 0.9 * p.z; ctx.fillStyle = life < 0.4 ? '#ffd089' : '#ff6a2a';
        const s = u * (1.5 + 3.5 * p.z); ctx.fillRect(((p.x + 0.03 * Math.sin(T * 2 + p.p)) % 1) * W, H * (1.02 - life * 0.95), s, s * 1.6);
      }
      ctx.globalAlpha = 1;
    },
    grain: { alpha: 15, mode: 'overlay' }, vignette: [0.72, '0,0,0'],
  },
};

// Every shot carries its source. It is what separates this from a made-up promo.
export function slug(F, show = 1) {
  const { ctx, s, u, box, look } = F;
  if (!s.source && !s.date) return;
  const parts = [s.source, s.date ? DAY_FMT(s.date) : null].filter(Boolean);
  ctx.globalAlpha = show * outCubic(F.t / 0.5); ctx.fillStyle = look.dim; ctx.font = FONT.mono(25 * u); ctx.textBaseline = 'alphabetic';
  say(ctx, parts.join('   '), box.x, box.y + box.h + (look.light ? 76 : 0) * u, { align: 'left', tracking: 1 * u });
  ctx.globalAlpha = 1;
}

export function finish(F) {
  const { ctx, W, H, look, T, bar } = F;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  const [a, rgb] = look.vignette, g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const n = F.mem('noise', () => makeNoise(512, look.grain.alpha, 77, look.grain.warm)), r = rng(Math.floor(T * 6) + 11); // grain that changes every frame cannot be compressed
  ctx.globalCompositeOperation = look.grain.mode;
  const ox = Math.floor(r() * 512), oy = Math.floor(r() * 512);
  for (let y = -oy; y < H; y += 512) for (let x = -ox; x < W; x += 512) ctx.drawImage(n, x, y);
  ctx.globalCompositeOperation = 'source-over';
  if (bar) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar); }
}
export { lerp, clamp };
