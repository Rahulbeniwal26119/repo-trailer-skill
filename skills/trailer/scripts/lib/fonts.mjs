// Extra writing systems, downloaded only when a trailer needs them. Each file is
// pinned to a version and a checksum.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cacheDir } from './deps.mjs';

const CDN = 'https://cdn.jsdelivr.net/npm/@expo-google-fonts';
export const EXTRA = [
  { id: 'kr', family: 'RT KR', test: /[ᄀ-ᇿ가-힯]/, url: `${CDN}/noto-sans-kr@0.4.4/400Regular/NotoSansKR_400Regular.ttf`, sha: 'b4a747e78805bc25b610dcfc3003cb5fb2e2ec034763774b24216ed15889eef4', mb: 6 },
  { id: 'jp', family: 'RT JP', test: /[぀-ヿ]/, url: `${CDN}/noto-sans-jp@0.4.4/400Regular/NotoSansJP_400Regular.ttf`, sha: '6255ea4692e97ef27330304fb96fd650f9111f868cd585fcf2802d42823930e5', mb: 6 },
  { id: 'sc', family: 'RT SC', test: /[　-〿㐀-鿿豈-﫿＀-￯]/, url: `${CDN}/noto-sans-sc@0.4.4/400Regular/NotoSansSC_400Regular.ttf`, sha: 'd45f67f0a7c0ca3f256950777ce6a61cc7ce5f9696d02900cbbaac25f8aa7d16', mb: 10 },
  { id: 'dev', family: 'RT Dev', test: /[ऀ-ॿ]/, url: `${CDN}/noto-sans-devanagari@0.4.2/400Regular/NotoSansDevanagari_400Regular.ttf`, sha: '30f20b135b2b7b8c370ea30dd8c88f5174c1209f0373534ad4c814717f375b9e', mb: 1 },
];
const file = (f) => path.join(cacheDir(), 'fonts', `${f.id}.ttf`);

export async function fontsFor(text, log = () => {}) {
  for (const f of EXTRA.filter((x) => x.test.test(text) && !fs.existsSync(file(x)))) {
    try {
      log(`Downloading a font for names and messages in another script (${f.mb} MB, once)`);
      const r = await fetch(f.url, { headers: { 'User-Agent': 'repo-trailer' }, signal: AbortSignal.timeout(120e3) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const b = Buffer.from(await r.arrayBuffer());
      if (createHash('sha256').update(b).digest('hex') !== f.sha) throw new Error('checksum mismatch');
      fs.mkdirSync(path.dirname(file(f)), { recursive: true });
      fs.writeFileSync(`${file(f)}.part`, b); fs.renameSync(`${file(f)}.part`, file(f));
    } catch (e) { log(`warning: that font could not be downloaded (${e.message}), so some characters may show as boxes`); }
  }
}
export const extraFamilies = () => EXTRA.map((f) => `"${f.family}"`).join(', ');
export function registerExtra(GlobalFonts) { for (const f of EXTRA) if (fs.existsSync(file(f))) GlobalFonts.registerFromPath(file(f), f.family); }
