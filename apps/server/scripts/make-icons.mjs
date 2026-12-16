// The VIGYAN LENS icon (a lens ring around a pendulum and its translucent "prediction ghost") at every size: the web
// icons, the Android launcher icons (legacy, round and adaptive foreground) and the splash screens.
// Run from apps/server: node scripts/make-icons.mjs
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const WEB = path.resolve('../web/public/icons');
const RES = path.resolve('../web/android/app/src/main/res');
const BG = '#0d1117';

/** The mark on a 1024 canvas; `scale` shrinks it about the centre (adaptive icons keep to the middle 66%). */
const mark = (scale = 1) => `
<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
  <circle cx="512" cy="512" r="330" fill="none" stroke="#3fb950" stroke-width="64"/>
  <circle cx="512" cy="512" r="330" fill="none" stroke="#7ee787" stroke-width="10" stroke-dasharray="30 40" opacity="0.5"/>
  <rect x="392" y="282" width="240" height="26" rx="13" fill="#e6edf3"/>
  <line x1="512" y1="300" x2="604" y2="640" stroke="#58d6ff" stroke-width="18" stroke-linecap="round" opacity="0.45"/>
  <circle cx="604" cy="652" r="62" fill="#58d6ff" opacity="0.45"/>
  <line x1="512" y1="300" x2="452" y2="660" stroke="#e6edf3" stroke-width="20" stroke-linecap="round"/>
  <circle cx="448" cy="676" r="74" fill="#ffa94d"/>
</g>`;
const svg = ({ bg = true, round = false, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
${bg ? (round ? `<circle cx="512" cy="512" r="512" fill="${BG}"/>` : `<rect width="1024" height="1024" rx="${scale < 1 ? 0 : 220}" fill="${BG}"/>`) : ''}
${mark(scale)}
</svg>`;

const png = (s, size, out) => sharp(Buffer.from(s)).resize(size, size).png().toFile(out);

fs.mkdirSync(WEB, { recursive: true });
fs.writeFileSync(path.join(WEB, 'icon.svg'), svg());
await png(svg(), 192, path.join(WEB, 'icon-192.png'));
await png(svg(), 512, path.join(WEB, 'icon-512.png'));
await png(svg({ scale: 0.78 }), 512, path.join(WEB, 'maskable-512.png'));
await png(svg(), 180, path.join(WEB, 'apple-touch-icon.png'));
await png(svg(), 32, path.join(WEB, 'favicon-32.png'));

// Android launcher icons: legacy (48dp), round, and the adaptive foreground (108dp, the mark in the middle 66%)
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENS)) {
  const dir = path.join(RES, `mipmap-${d}`);
  await png(svg(), Math.round(48 * k), path.join(dir, 'ic_launcher.png'));
  await png(svg({ round: true }), Math.round(48 * k), path.join(dir, 'ic_launcher_round.png'));
  await png(svg({ bg: false, scale: 0.62 }), Math.round(108 * k), path.join(dir, 'ic_launcher_foreground.png'));
}
fs.writeFileSync(path.join(RES, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);

// splash screens: the mark on the app's dark background
const splash = async (w, h, out) => {
  const size = Math.round(Math.min(w, h) * 0.36);
  const icon = await sharp(Buffer.from(svg({ bg: false }))).resize(size, size).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 4, background: BG } }).composite([{ input: icon, gravity: 'center' }]).png().toFile(out);
};
const SPLASH = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
for (const [d, [w, h]] of Object.entries(SPLASH)) {
  await splash(w, h, path.join(RES, `drawable-port-${d}`, 'splash.png'));
  await splash(h, w, path.join(RES, `drawable-land-${d}`, 'splash.png'));
}
await splash(480, 320, path.join(RES, 'drawable', 'splash.png'));
console.log('icons and splash screens written');
