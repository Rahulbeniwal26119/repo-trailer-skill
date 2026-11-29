import { FONT, clamp, lerp, inOut, outCubic, outExpo, rng, fit, say, block, width, canvasApi, DAY_FMT } from './stage.mjs';

export const SKY = {
  thriller: { blend: 'lighter', tones: ['#fff0d4', '#f4f7ff', '#bfe9f5', '#74c3e0', '#4d93c9'], dead: '#ff4058', comet: '#ffffff', beam: 'rgba(190,240,255,0.30)', dot: 1 },
  action: { blend: 'lighter', tones: ['#fffbe0', '#ffd76a', '#ff9a3c', '#ff5a26', '#24c8b8'], dead: '#ff2a12', comet: '#fff3c0', beam: 'rgba(255,190,110,0.34)', dot: 1.15 },
  // An antique star chart: ink on paper instead of light on black.
  documentary: { blend: 'multiply', tones: ['#1d1610', '#2c2218', '#3b2f22', '#2f5d50', '#54473a'], dead: '#b3261e', comet: '#b3261e', beam: 'rgba(179,38,30,0.26)', dot: 0.95, ink: true },
};
const gauss = (r) => (r() + r() + r() + r() - 2) * 1.1;

export function sprite(color, ink) {
  const { createCanvas } = canvasApi(), c = createCanvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  const [r, gg, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));
  if (ink) { g.addColorStop(0, `rgba(${r},${gg},${b},1)`); g.addColorStop(0.3, `rgba(${r},${gg},${b},0.9)`); g.addColorStop(0.36, `rgba(${r},${gg},${b},0)`); }
  else { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.1, `rgba(${r},${gg},${b},0.95)`); g.addColorStop(0.3, `rgba(${r},${gg},${b},0.24)`); g.addColorStop(1, `rgba(${r},${gg},${b},0)`); }
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}

// Soft cloud with no bright core, so nebulae never read as extra stars.
function cloud(color) {
  const { createCanvas } = canvasApi(), c = createCanvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64), [r, gg, b] = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16));
  for (let k = 0; k <= 8; k++) g.addColorStop(k / 8, `rgba(${r},${gg},${b},${(0.5 + 0.5 * Math.cos((k / 8) * Math.PI)) ** 1.6})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return c;
}

// Everything is a pure function of time, so any frame can be drawn on its own.
export function prepare(data, d, seed) {
  const r = rng(seed + 17), n = data.ev.length, N = data.group.length, t0 = 0.6, t1 = Math.max(t0 + 1, d - 1.5), at = (i) => t0 + (n > 1 ? i / (n - 1) : 0) * (t1 - t0);
  const size = new Map(); for (const g of data.group) size.set(g, (size.get(g) || 0) + 1);
  const order = [...size].sort((a, b) => b[1] - a[1]), home = new Map(); let sum = 0;
  order.forEach(([g, c], k) => { sum += c; const sp = 8 * Math.sqrt(c) + 5, R = k ? 11 * Math.sqrt(sum) + sp * 0.5 : 0, a = k * 2.39996 + R * 0.004; home.set(g, [Math.cos(a) * R, Math.sin(a) * R, sp]); });
  const pos = new Float32Array(N * 3), tone = new Uint8Array(N), mag = new Float32Array(N), born = Array.from({ length: N }, () => []), dies = Array.from({ length: N }, () => []), mods = Array.from({ length: N }, () => []);
  for (let i = 0; i < N; i++) { const [x, z, s] = home.get(data.group[i]); pos[i * 3] = x + gauss(r) * s; pos[i * 3 + 1] = gauss(r) * s * 0.22; pos[i * 3 + 2] = z + gauss(r) * s; mag[i] = 0.7 + r() ** 3 * 2.1; }
  const far = Math.max(...Array.from({ length: N }, (_, i) => Math.hypot(pos[i * 3], pos[i * 3 + 2])), 1);
  for (let i = 0; i < N; i++) tone[i] = clamp(Math.floor((Math.hypot(pos[i * 3], pos[i * 3 + 2]) / far) * 4 + r() * 1.3), 0, 4);
  const mid = (l) => { let x = 0, y = 0, z = 0; for (const i of l) { x += pos[i * 3]; y += pos[i * 3 + 1]; z += pos[i * 3 + 2]; } return [x / l.length, y / l.length, z / l.length]; };
  const paths = new Map(), shocks = [];
  data.ev.forEach(([a, m, x], i) => {
    const t = at(i); a.forEach((k) => born[k].push(t)); m.forEach((k) => mods[k].push(t)); x.forEach((k) => dies[k].push(t));
    const hit = [...a, ...m, ...x]; if (!hit.length) return;
    const w = data.who[i]; if (!paths.has(w)) paths.set(w, []); paths.get(w).push({ t, p: mid(hit), hit: hit.slice(0, 26) });
    if (x.length >= Math.max(8, N * 0.02)) shocks.push({ t, p: mid(x), k: clamp(x.length / (N * 0.12), 0.35, 1) });
  });
  // Each star joins the nearest older star in its folder, which draws constellations.
  const link = new Int32Array(N).fill(-1), seenIn = new Map();
  for (let i = 0; i < N; i++) {
    const l = seenIn.get(data.group[i]) || []; let bd = Infinity;
    for (const j of l.length > 220 ? l.slice(-220) : l) { const q = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 1] - pos[j * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2; if (q < bd) { bd = q; link[i] = j; } }
    l.push(i); seenIn.set(data.group[i], l);
  }
  const steps = 120, ext = [];
  for (let s = 0; s <= steps; s++) { const t = (s / steps) * d, rad = []; for (let i = 0; i < N; i++) if (born[i].length && born[i][0] <= t && !(dies[i].length && dies[i][dies[i].length - 1] < t)) rad.push(Math.hypot(pos[i * 3], pos[i * 3 + 2])); rad.sort((a, b) => a - b); ext.push(Math.max(26, rad[Math.floor(rad.length * 0.95)] || 0)); }
  const smooth = ext.map((_, i) => { let a = 0, c = 0; for (let k = -9; k <= 9; k++) { const v = ext[clamp(i + k, 0, steps)]; a += v; c++; } return a / c; });
  const extent = (t) => { const s = clamp(t / d) * steps, i = Math.floor(s); return lerp(smooth[i], smooth[Math.min(steps, i + 1)], s - i); };
  return { data, d, n, N, t0, t1, at, pos, tone, mag, born, dies, mods, link, paths: [...paths.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 14).map(([, v]) => v), shocks, extent, home, order };
}

const look = (F) => F.look.light;
function camera(F, G, t) {
  const E = G.extent(t), zoom = (Math.min(F.box.w * (F.tall ? 0.5 : 0.39), F.box.h * (F.tall ? 0.5 : look(F) ? 0.6 : 0.66)) / E) * (1 + 0.1 * inOut((t - G.t1) / 1.5)), yaw = 0.4 + t * 0.2, tilt = lerp(1.02, 0.72, t / G.d), f = E * 3.1, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), cx = F.box.x + F.box.w / 2, my = F.box.y + F.box.h * (F.tall ? 0.48 : 0.43);
  return (x, y, z) => { const x1 = x * cy - z * sy, z1 = x * sy + z * cy, y2 = y * ct - z1 * st, z2 = y * st + z1 * ct, p = f / Math.max(f * 0.15, f + z2); return [cx + x1 * zoom * p, my + y2 * zoom * p, p]; };
}
function lastBefore(l, t) { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m] <= t) lo = m + 1; else hi = m; } return lo ? l[lo - 1] : -1; }
function cometAt(path, t) {
  let lo = 0, hi = path.length; while (lo < hi) { const m = (lo + hi) >> 1; if (path[m].t <= t) lo = m + 1; else hi = m; }
  const a = path[Math.max(0, lo - 1)], b = path[Math.min(path.length - 1, lo)], k = b.t > a.t ? inOut(clamp((t - a.t) / Math.min(b.t - a.t, 0.9))) : 0;
  return [0, 1, 2].map((i) => lerp(a.p[i], b.p[i], k));
}

export function drawGalaxy(F) {
  const { ctx, u, t, d, box, look, s } = F, sky = SKY[F.style], G = F.mem(`galaxy${s.i}`, () => prepare(F.galaxy, d, s.seed)), img = F.mem('tones', () => sky.tones.map((c) => sprite(c, sky.ink))), dead = F.mem('dead', () => sprite(sky.dead, sky.ink)), comet = F.mem('comet', () => sprite(sky.comet, false)), P = camera(F, G, t), out = clamp((d - t) / 0.3);
  const cxy = P(0, 0, 0), clouds = F.mem('clouds', () => sky.tones.map(cloud));
  if (sky.ink) { // celestial chart rings
    ctx.strokeStyle = look.faint; ctx.lineWidth = 1.4 * u; ctx.globalAlpha = out * 0.9;
    const E = G.extent(t); for (const k of [0.33, 0.66, 1, 1.33]) { ctx.beginPath(); for (let a = 0; a <= 64; a++) { const [x, y] = P(Math.cos(a / 64 * 6.2832) * E * k, 0, Math.sin(a / 64 * 6.2832) * E * k); a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
  } else {
    ctx.globalCompositeOperation = 'lighter';
    G.order.slice(0, 18).forEach(([g, c], k) => { const [x, z, sp] = G.home.get(g), [px, py, q] = P(x, 0, z), alive = clamp((t - G.t0) / (G.t1 - G.t0) * 1.4), w = (sp * 4 + 20) * (Math.min(box.w * 0.4, box.h * 0.7) / G.extent(t)) * q; ctx.globalAlpha = out * 0.10 * alive; ctx.drawImage(clouds[1 + (k % 4)], px - w, py - w * 0.62, w * 2, w * 1.24); });
    ctx.globalCompositeOperation = 'source-over';
  }
  // The spark before the first commit.
  if (t < G.t0 + 0.5) { const k = t < G.t0 ? clamp(t / G.t0) : 1 + (t - G.t0) * 9, w = 34 * u * k; ctx.globalCompositeOperation = sky.ink ? 'source-over' : 'lighter'; ctx.globalAlpha = t < G.t0 ? 0.5 + 0.5 * Math.sin(t * 30) ** 2 : clamp(1 - (t - G.t0) / 0.5); ctx.drawImage(sky.ink ? dead : comet, cxy[0] - w, cxy[1] - w, w * 2, w * 2); }

  ctx.strokeStyle = sky.ink ? 'rgba(36,28,20,0.30)' : F.style === 'action' ? 'rgba(255,170,90,0.26)' : 'rgba(150,215,235,0.24)'; ctx.lineWidth = 1.1 * u; ctx.globalAlpha = out; ctx.beginPath();
  for (let i = 0; i < G.N; i++) {
    const j = G.link[i]; if (j < 0) continue;
    const bi = lastBefore(G.born[i], t), bj = lastBefore(G.born[j], t); if (bi < 0 || bj < 0 || t - Math.max(bi, bj) < 0.55 || lastBefore(G.dies[i], t) >= bi || lastBefore(G.dies[j], t) >= bj) continue;
    const a = P(G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]), c = P(G.pos[j * 3], G.pos[j * 3 + 1], G.pos[j * 3 + 2]); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
  }
  ctx.stroke();
  ctx.globalCompositeOperation = sky.blend;
  for (let i = 0; i < G.N; i++) {
    const b = lastBefore(G.born[i], t); if (b < 0) continue;
    const x = lastBefore(G.dies[i], t), gone = x >= b, age = t - b, since = t - x;
    if (gone && since > 1.1) continue;
    let X = G.pos[i * 3], Y = G.pos[i * 3 + 1], Z = G.pos[i * 3 + 2];
    const fly = outExpo(age / 0.9); X *= fly; Y = Y * fly + (1 - fly) * 8; Z *= fly;
    if (gone) { const k = 1 + since * since * 0.55; X *= k; Z *= k; Y += since * 10; }
    const [px, py, q] = P(X, Y, Z); if (px < -40 || py < -40 || px > F.W + 40 || py > F.H + 40) continue;
    const m = lastBefore(G.mods[i], t), pulse = m >= 0 ? Math.exp(-(t - m) * 5) : 0, pop = Math.exp(-age * 4);
    const w = (sky.ink ? 9 : 11.5) * sky.dot * u * G.mag[i] * Math.min(q, 2.2) * (1 + pulse * 1.3 + pop * 2 + (gone ? 1.6 * Math.exp(-since * 3) : 0));
    ctx.globalAlpha = out * clamp((gone ? 1 - since / 1.1 : 0.62 + 0.2 * Math.sin(t * 2.1 + i) + pulse * 0.4 + pop * 0.4) * Math.min(1, 0.35 + q * 0.6));
    ctx.drawImage(gone ? dead : img[G.tone[i]], px - w, py - w, w * 2, w * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const k of G.shocks) { const a = t - k.t; if (a < 0 || a > 1) continue; const [px, py] = P(...k.p), rad = outCubic(a) * 430 * u * k.k; ctx.globalAlpha = out * (1 - a) * 0.7; ctx.strokeStyle = sky.dead; ctx.lineWidth = (1 - a) * 7 * u; ctx.beginPath(); ctx.ellipse(px, py, rad, rad * 0.6, 0, 0, 6.2832); ctx.stroke(); }
  // Comets are the people. No names, only motion.
  for (const path of G.paths) {
    const a = path[0].t, z = path[path.length - 1].t, vis = clamp((t - a) / 0.25 + 0.01) * clamp((z + 0.9 - t) / 0.6); if (t < a || vis <= 0) continue;
    const head = P(...cometAt(path, t)), cur = path.filter((e) => e.t <= t && t - e.t < 0.16).slice(-3);
    ctx.strokeStyle = sky.beam; ctx.lineWidth = 1.2 * u; ctx.globalAlpha = out * vis;
    for (const e of cur) for (const i of e.hit) { const [px, py] = P(G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]); ctx.beginPath(); ctx.moveTo(head[0], head[1]); ctx.lineTo(px, py); ctx.stroke(); }
    ctx.globalCompositeOperation = sky.ink ? 'source-over' : 'lighter';
    for (let k = 9; k >= 0; k--) { const h = k ? P(...cometAt(path, Math.max(a, t - k * 0.035))) : head, w = (k ? 15 - k * 1.1 : 36) * u; ctx.globalAlpha = out * vis * (k ? 0.34 * (1 - k / 10) : 1); ctx.drawImage(sky.ink ? dead : comet, h[0] - w, h[1] - w, w * 2, w * 2); }
    ctx.globalCompositeOperation = 'source-over';
  }
  const idx = clamp(Math.floor(((t - G.t0) / (G.t1 - G.t0)) * (G.n - 1)), 0, G.n - 1), hud = out * clamp((t - G.t0) / 0.4);
  ctx.globalAlpha = hud; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = look.ink; const base = box.y + box.h + (look.light ? 8 : -6) * u;
  ctx.font = look.light ? FONT.news(54 * u, 400) : FONT.barlow(62 * u, 300); say(ctx, DAY_FMT(F.galaxy.dates[idx]), box.x, base, { align: 'left' });
  if (F.galaxy.countExact) { const c = F.galaxy.counts[idx]; say(ctx, `${c.toLocaleString('en-US')} file${c === 1 ? '' : 's'}`, box.x + box.w, base, { align: 'right' }); }
  if (s.text) { const a = clamp((t - G.t1 + 0.2) / 0.5) * out, f = fit(ctx, look.upper ? s.text.toUpperCase() : s.text, look.display, { maxW: box.w * 0.9, size: (F.style === 'action' ? 96 : 66) * u, lines: 2, leading: 1.2, tracking: look.tracking }); ctx.globalAlpha = a; ctx.font = look.display(f.size); ctx.fillStyle = look.ink; if (!look.light) { ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 24 * u; } block(ctx, f, look.light ? box.x : box.x + box.w / 2, box.y + box.h * 0.1, { align: look.light ? 'left' : 'center' }); ctx.shadowBlur = 0; }
  ctx.globalAlpha = 1;
}

// The stars leave the galaxy and spell the title.
export const ASSEMBLE = 1.5;
export function drawAssembly(F, f, font, x, y, align, tracking) {
  const { ctx, t, u, W, H, d } = F, sky = SKY[F.style], img = F.mem('tones', () => sky.tones.map((c) => sprite(c, sky.ink)));
  const pts = F.mem('points', () => {
    const { createCanvas } = canvasApi(), c = createCanvas(W, H), o = c.getContext('2d'); o.font = font; o.fillStyle = '#fff'; block(o, { ...f, tracking }, x, y, { align });
    const px = o.getImageData(0, 0, W, H).data, all = [], step = Math.max(2, Math.round(3 * u)); for (let b = 0; b < H; b += step) for (let a = 0; a < W; a += step) if (px[(b * W + a) * 4 + 3] > 130) all.push([a, b]);
    const r = rng(F.s.seed + 5), want = Math.min(all.length, 3400); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const gs = F.tl.scenes.find((q) => q.type === 'galaxy'); let from;
    if (gs && F.galaxy) { const G = F.mem(`galaxy${gs.i}`, () => prepare(F.galaxy, gs.d, gs.seed)), P = camera(F, G, gs.d), alive = []; for (let i = 0; i < G.N; i++) if (G.born[i].length && !(G.dies[i].length && G.dies[i][G.dies[i].length - 1] >= G.born[i][G.born[i].length - 1])) alive.push(i); if (alive.length) from = (k) => { const i = alive[k % alive.length], [a, b] = P(G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]); return [a, b, G.tone[i]]; }; }
    if (!from) from = () => { const a = r() * 6.2832, q = (0.15 + r() * 0.5) * W * 0.6; return [W / 2 + Math.cos(a) * q, H / 2 + Math.sin(a) * q * 0.6, Math.floor(r() * 5)]; };
    return all.slice(0, want).map(([a, b], k) => { const [fx, fy, tn] = from(k); return { a, b, fx, fy, tn, w: r(), s: 0.5 + r() ** 2, g: k }; });
  });
  ctx.globalCompositeOperation = sky.blend;
  const out = clamp((d - t) / 0.35), settle = clamp((t - ASSEMBLE) / 0.4);
  for (const p of pts) {
    const k = inOut(clamp((t - p.w * 0.4) / (ASSEMBLE - 0.45))), arc = Math.sin(k * Math.PI) * 170 * u * (p.w - 0.3), dx = p.a - p.fx, dy = p.b - p.fy, L = Math.hypot(dx, dy) || 1;
    const px = lerp(p.fx, p.a, k) - (dy / L) * arc, py = lerp(p.fy, p.b, k) + (dx / L) * arc, w = (sky.ink ? 6 : 8.5) * u * p.s * (1 - 0.35 * k);
    ctx.globalAlpha = out * (0.85 - 0.7 * settle) * (0.75 + 0.25 * Math.sin(t * 7 + p.g)); ctx.drawImage(img[p.tn], px - w, py - w, w * 2, w * 2);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  return settle;
}
