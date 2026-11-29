// All sound is synthesized here, so there is nothing to license.
import { BPM } from './timeline.mjs';
import { rng } from './stage.mjs';

const SR = 44100, TAU = Math.PI * 2;
class Bus {
  constructor(sec) { this.n = Math.ceil(sec * SR); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); }
  put(t, dur, fn, gain = 1, pan = 0) {
    const a = Math.floor(t * SR), len = Math.floor(dur * SR), gl = gain * Math.cos((pan + 1) * Math.PI / 4), gr = gain * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = Math.max(0, -a); i < len && a + i < this.n; i++) { const v = fn(i / SR, i); this.l[a + i] += v * gl; this.r[a + i] += v * gr; }
  }
}
const saw = (p) => 2 * (p - Math.floor(p + 0.5));
const clip = (x) => Math.tanh(x);
function lowpass(cut) { let y = 0; return (x, c = cut) => (y += (1 - Math.exp(-TAU * c / SR)) * (x - y)); }

function kit(bus, wet, r) {
  const noise = () => r() * 2 - 1;
  const both = (t, d, f, g, send, pan) => { bus.put(t, d, f, g, pan); if (send) wet.put(t, d, f, g * send, pan); };
  return {
    boom(t, g = 1) { let ph = 0; const lp = lowpass(240); both(t, 2.4, (s) => { ph += (30 + 75 * Math.exp(-s * 9)) / SR; return clip(Math.sin(ph * TAU) * Math.exp(-s * 1.9) * 1.6 + lp(noise()) * Math.exp(-s * 22) * 1.4); }, 0.75 * g, 0.35); },
    braam(t, g = 1, root = 55) { const lp = lowpass(900), fr = [root, root * 1.006, root * 1.498, root * 2.004, root * 0.5]; both(t, 2.8, (s) => { let v = 0; for (const f of fr) v += saw(f * s); const env = Math.min(1, s / 0.04) * Math.exp(-s * 1.15); return clip(lp(v, 250 + 1600 * Math.exp(-s * 2.2)) * env * 0.9); }, 0.5 * g, 0.5); },
    key(t, g = 1) { const lp = lowpass(5200), f = 1500 + r() * 700; both(t, 0.05, (s) => (lp(noise()) * Math.exp(-s * 190) + Math.sin(TAU * f * s) * Math.exp(-s * 260) * 0.3), 0.3 * g, 0.12, (r() - 0.5) * 0.5); },
    enter(t, g = 1) { const lp = lowpass(1900); both(t, 0.22, (s) => lp(noise()) * Math.exp(-s * 45) + Math.sin(TAU * 150 * s) * Math.exp(-s * 30) * 0.8, 0.5 * g, 0.3); },
    tick(t, g = 1) { both(t, 0.06, (s) => Math.sin(TAU * 2100 * s) * Math.exp(-s * 120) + Math.sin(TAU * 950 * s) * Math.exp(-s * 90) * 0.6, 0.16 * g, 0.5); },
    heart(t, g = 1) { for (const [o, k] of [[0, 1], [0.24, 0.65]]) both(t + o, 0.4, (s) => Math.sin(TAU * 52 * s * (1 + Math.exp(-s * 40))) * Math.exp(-s * 13), 0.85 * g * k, 0.2); },
    riser(t, d, g = 1) { let y = 0, ph = 0; both(t, d, (s) => { const k = s / d; y += (0.01 + 0.35 * k * k) * (noise() - y); ph += (160 + 640 * k * k) / SR; return (y * 1.5 + Math.sin(ph * TAU) * 0.22) * k ** 2.2; }, 0.4 * g, 0.4); },
    whoosh(t, g = 1) { let y = 0; both(t - 0.16, 0.5, (s) => { const e = Math.exp(-(((s - 0.16) / 0.1) ** 2)); y += (0.04 + 0.4 * e) * (noise() - y); return y * e; }, 0.6 * g, 0.3); },
    hit(t, g = 1) { let ph = 0; both(t, 0.7, (s) => { ph += (48 + 150 * Math.exp(-s * 30)) / SR; return clip((Math.sin(ph * TAU) * Math.exp(-s * 7) + noise() * Math.exp(-s * 34) * 0.7) * 1.8); }, 0.55 * g, 0.35); },
    stamp(t, g = 1) { const lp = lowpass(1400); both(t, 0.16, (s) => lp(noise()) * Math.exp(-s * 55) * 1.5 + Math.sin(TAU * 95 * s) * Math.exp(-s * 34), 0.5 * g, 0.18); },
    pluck(t, f, g = 1, pan = 0) { const n = Math.max(2, Math.round(SR / f)), b = Float32Array.from({ length: n }, noise); let k = 0; for (let j = 0; j < 2; j++) for (let i = 1; i < n; i++) b[i] = (b[i] + b[i - 1]) / 2; both(t, 2.6, () => { const v = b[k], nx = (k + 1) % n; b[k] = (b[k] + b[nx]) * 0.4985; k = nx; return v; }, 0.42 * g, 0.55, pan); },
    pad(t, d, f, g = 1) { const lp = lowpass(700); both(t, d, (s) => { const e = Math.min(1, s / 1.2) * Math.min(1, (d - s) / 1.2); return lp(saw(f * s) + saw(f * 1.004 * s + 0.3) + saw(f * 0.5 * s)) * e; }, 0.075 * g, 0.7); },
    kick(t, g = 1) { let ph = 0; bus.put(t, 0.3, (s) => { ph += (46 + 130 * Math.exp(-s * 38)) / SR; return clip(Math.sin(ph * TAU) * Math.exp(-s * 10) * 2); }, 0.55 * g); },
    snare(t, g = 1) { both(t, 0.24, (s) => noise() * Math.exp(-s * 20) * 0.8 + Math.sin(TAU * 190 * s) * Math.exp(-s * 26) * 0.6, 0.36 * g, 0.3); },
    hat(t, g = 1) { let p = 0; bus.put(t, 0.05, (s) => { const x = noise(), v = x - p; p = x; return v * Math.exp(-s * 95); }, 0.12 * g, 0.25); },
    bass(t, d, f, g = 1) { const lp = lowpass(900); bus.put(t, d, (s) => lp(clip((saw(f * s) + saw(f * 1.007 * s) + Math.sin(TAU * f * 0.5 * s)) * 1.5)) * Math.min(1, s / 0.004) * Math.exp(-s * 5), 0.3 * g); },
    ping(t, f, g = 1, pan = 0) { both(t, 0.7, (s) => (Math.sin(TAU * f * s) + 0.35 * Math.sin(TAU * f * 2.01 * s)) * Math.exp(-s * 9) * Math.min(1, s / 0.004), 0.085 * g, 1.1, pan); },
    chord(t, d, f, g = 1) { const lp = lowpass(2100); both(t, d, (s) => lp(clip((saw(f * s) + saw(f * 1.5 * s) + saw(f * 2.005 * s)) * 2.4)) * Math.exp(-s * 1.3), 0.17 * g, 0.4); },
  };
}

function reverb(wet, out) {
  for (const [src, dst, sh] of [[wet.l, out.l, 0], [wet.r, out.r, 23]]) {
    const sum = new Float32Array(src.length);
    for (const d0 of [1557, 1617, 1491, 1422, 1277]) { const d = d0 + sh, b = new Float32Array(d); let k = 0, lp = 0; for (let i = 0; i < src.length; i++) { const o = b[k]; lp = o * 0.72 + lp * 0.28; b[k] = src[i] + lp * 0.86; k = (k + 1) % d; sum[i] += o; } }
    for (const d0 of [225, 556]) { const d = d0 + sh, b = new Float32Array(d); let k = 0; for (let i = 0; i < sum.length; i++) { const o = b[k], v = sum[i]; b[k] = v + o * 0.5; sum[i] = o - v * 0.5; k = (k + 1) % d; } }
    for (let i = 0; i < src.length; i++) dst[i] += sum[i] * 0.17;
  }
}

export function score(style, tl) {
  const total = tl.seconds + 0.4, bus = new Bus(total), wet = new Bus(total), k = kit(bus, wet, rng(4242)), beat = 60 / BPM[style];
  const S = tl.scenes, titleAt = S.find((s) => s.type === 'title')?.at ?? tl.seconds;
  const quiet = (t) => { const s = S.find((x) => t >= x.at - 1e-6 && t < x.at + x.d - 1e-6); return !s || ['silence', 'black', 'clock'].includes(s.type) ? 0 : s.type === 'billing' ? 0.35 : 1; };
  const build = (t) => Math.min(1, 0.35 + 0.65 * (t / Math.max(1, titleAt)));

  if (style === 'thriller') {
    for (const s of S) {
      const g = { silence: 0.12, black: 0, clock: 0.4, billing: 0.6, title: 0.9 }[s.type] ?? 0.45 + 0.4 * build(s.at);
      if (g) for (const [f, p] of [[55, -0.4], [55.35, 0.4], [82.6, 0]]) { const lp = lowpass(260); bus.put(s.at, s.d, (x) => lp(saw(f * (x + s.at)), 150 + 110 * Math.sin((x + s.at) * 0.7) + 160 * build(s.at)) * Math.min(1, x / 0.15) * Math.min(1, (s.d - x) / 0.15), 0.12 * g, p); }
    }
    for (let t = 0, i = 0; t < titleAt - 0.01; t += beat / 2, i++) if (quiet(t) && t > titleAt * 0.4) { k.tick(t, 0.35 + build(t) * 0.5); if (t > titleAt * 0.6) { const f = [110, 110, 130.8, 110, 98, 110, 146.8, 130.8][i % 8]; const lp = lowpass(900); bus.put(t, beat * 0.4, (x) => lp(saw(f * x) + saw(f * 1.005 * x)) * Math.exp(-x * 9), 0.15 * build(t), i % 2 ? 0.3 : -0.3); } }
  }
  if (style === 'documentary') {
    const prog = [[146.8, 220, 293.7, 370], [123.5, 185, 293.7, 370], [98, 196, 293.7, 392], [110, 220, 277.2, 330]];
    for (let t = 0, i = 0; t < tl.seconds - 1.5; t += beat / 2, i++) { const q = quiet(t); if (!q) continue; const c = prog[Math.floor(i / 8) % 4], n = [0, 2, 1, 3, 2, 1, 3, 2][i % 8]; if (i % 8 === 0) k.pad(t, beat * 4, c[0], q * build(t)); if (t < titleAt * 0.35 ? i % 2 === 0 : true) k.pluck(t, c[n], q * (0.45 + 0.4 * build(t)), (i % 4 - 1.5) * 0.3); }
  }
  if (style === 'action') {
    const riff = [82.4, 82.4, 98, 82.4, 110, 82.4, 123.5, 110], from = S[1]?.at ?? 0;
    for (let t = from, i = 0; t < tl.seconds - 1; t += beat / 2, i++) { const q = quiet(t); if (!q) continue; const g = q * (0.6 + 0.4 * build(t)); if (i % 2 === 0) k.kick(t, g); if (i % 4 === 2) k.snare(t, g * 0.9); k.hat(t, g); k.bass(t, beat * 0.45, riff[i % 8], g); if (i % 16 === 0) k.chord(t, beat * 3.5, riff[0] * 2, g); }
  }

  const impact = (t, g) => { if (style === 'thriller') { k.boom(t, g); k.braam(t, g * 0.8); } else if (style === 'action') { k.hit(t, g); k.boom(t, g * 0.6); } else k.stamp(t, g * 0.5); };
  for (const s of S) {
    if (s.type === 'card') impact(s.at, style === 'documentary' ? 0.5 : 0.55 + 0.3 * build(s.at));
    if (s.type === 'commit') { s.keys.forEach((x) => k.key(s.at + x)); k.enter(s.at + s.enterAt); if (style !== 'documentary') k.boom(s.at + s.enterAt, 0.5); }
    if (s.type === 'counter') { k.riser(s.at, s.d * 0.62, 0.8); impact(s.at + s.d * 0.62, 0.9); }
    if (s.type === 'barrage') { s.hits.forEach((x, i) => (style === 'documentary' ? k.stamp(s.at + x, 0.8) : k.hit(s.at + x, 0.35 + 0.5 * i / s.hits.length))); k.riser(s.at, s.d * 0.8, 0.7); }
    if (s.type === 'echo') s.hits.forEach((x) => k.stamp(s.at + x, 0.9));
    if (s.type === 'silence') for (let x = 0.2; x < s.d - 0.8; x += 1.15) k.heart(s.at + x, 0.8);
    if (s.type === 'clock') for (let x = 0; x < s.d - 0.1; x += 0.5) k.tick(s.at + x, 1.1);
    if (s.type === 'pulse') k.riser(s.at, s.d * 0.85, 0.75);
    if (s.type === 'starring') s.names.forEach((_, i) => (style === 'documentary' ? k.pluck(s.at + i * s.step, 293.7, 0.9) : (k.whoosh(s.at + i * s.step, 0.8), impact(s.at + i * s.step, 0.55))));
    if (s.type === 'galaxy' && s.beats) {
      const scale = style === 'documentary' ? [587, 740, 880, 1109, 1175, 1480, 1760] : [440, 523, 659, 784, 880, 1047, 1319, 1568], rr = rng(99);
      k.riser(s.at, 0.6, 1.1); k.boom(s.at + 0.6, 1.25); if (style !== 'documentary') k.braam(s.at + 0.6, 0.8); k.riser(s.at + 1, s.d - 1.2, 0.85);
      for (const b of s.beats) { if (b.add + b.mod) k.ping(s.at + b.t, scale[Math.floor(rr() * scale.length)] * (rr() > 0.7 ? 2 : 1), Math.min(1.6, 0.45 + 0.22 * Math.log2(1 + b.add + b.mod * 0.3)), (rr() - 0.5) * 1.4); if (b.big) { k.hit(s.at + b.t, 0.6); k.boom(s.at + b.t, 0.7); } }
    }
    if (s.type === 'sky') { k.riser(s.at, s.d * 0.68, 0.7); const rr = rng(7); for (let x = 0.1; x < s.d * 0.68; x += Math.max(0.05, 0.22 - x * 0.06)) k.ping(s.at + x, [659, 784, 880, 1047, 1319, 1568, 1760][Math.floor(rr() * 7)] * (rr() > 0.6 ? 2 : 1), 0.55, (rr() - 0.5) * 1.6); impact(s.at + s.d * 0.68, 0.7); }
    if (s.type === 'character') { if (style === 'documentary') [293.7, 370, 440].forEach((f, i) => k.pluck(s.at + 0.1 + i * 0.12, f, 0.8, (i - 1) * 0.3)); else { k.whoosh(s.at, 0.8); impact(s.at + 0.1, 0.5); } const rr = rng(s.seed % 997 + 3); for (let x = 0.3; x < s.d * 0.6; x += 0.13) k.ping(s.at + x, [587, 740, 880, 1109, 1175, 1480][Math.floor(rr() * 6)], 0.42, (rr() - 0.5)); impact(s.at + 0.75, 0.4); }
    if (s.type === 'title' && s.assemble) { k.riser(s.at, 1.5, 1.2); for (let x = 0.1; x < 1.45; x += 0.06) k.ping(s.at + x, 400 + x * 1500 + ((x * 977) % 1) * 300, 0.5 + x * 0.4, Math.sin(x * 9) * 0.7); }
    if (s.type === 'title') { const at = s.at + (s.assemble ? 1.5 : 0); if (!s.assemble) k.riser(Math.max(0, at - 1.6), 1.6, 1); k.boom(at, 1.3); if (style !== 'documentary') { k.braam(at, 1.25); k.hit(at, 0.9); } else [146.8, 220, 293.7, 370, 440].forEach((f, i) => k.pluck(at + i * 0.05, f, 1)); }
  }
  reverb(wet, bus);
  let peak = 0;
  const tail = Math.floor(SR * 1.2);
  for (let i = 0; i < bus.n; i++) { const f = Math.min(1, (bus.n - i) / tail); bus.l[i] = clip(bus.l[i] * 0.8) * f; bus.r[i] = clip(bus.r[i] * 0.8) * f; peak = Math.max(peak, Math.abs(bus.l[i]), Math.abs(bus.r[i])); }
  const g = peak ? 0.9 / peak : 1, out = Buffer.alloc(44 + bus.n * 4);
  out.write('RIFF', 0); out.writeUInt32LE(36 + bus.n * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(bus.n * 4, 40);
  for (let i = 0; i < bus.n; i++) { out.writeInt16LE(Math.round(bus.l[i] * g * 32767), 44 + i * 4); out.writeInt16LE(Math.round(bus.r[i] * g * 32767), 46 + i * 4); }
  return out;
}
