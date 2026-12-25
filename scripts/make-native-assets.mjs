#!/usr/bin/env node
/**
 * Renders the launcher icons and launch screens of the Android and iOS projects from
 * public/icons/icon.svg, so both apps always match the web icon.
 * Run after `npx cap add …` or whenever the icon changes:  node scripts/make-native-assets.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { launch } from './lib/browser.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BG = '#0a0c0e';
const art = readFileSync(resolve(root, 'public/icons/icon.svg'), 'utf8');
/** The mark alone on a clear ground: no carbon square, no grid. */
const mark = art.replace(/<rect[^>]*\/>/, '').replace(/<g stroke="#161b20"[\s\S]*?<\/g>/, '');

// ── PNG without an alpha channel (the App Store refuses icons that have one) ──
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};
function opaque(png) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (png[25] === 2) return png; // already RGB
  if (png[24] !== 8 || png[25] !== 6) throw new Error('expected an 8-bit RGB or RGBA screenshot');
  const parts = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const out = Buffer.alloc(height * (1 + width * 3));
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? line[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + add) & 255;
    }
    const row = y * (1 + width * 3);
    for (let x = 0; x < width; x++) line.copy(out, row + 1 + x * 3, x * 4, x * 4 + 3);
    prev = line;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  return Buffer.concat([png.subarray(0, 8), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ── rendering ──
const browser = await launch();
async function render(file, width, height, body, { clear = false, noAlpha = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<style>html,body{margin:0;background:${clear ? 'transparent' : BG}}.box{width:${width}px;height:${height}px;display:grid;place-items:center;overflow:hidden}svg{display:block}</style><div class="box">${body}</div>`);
  const png = await page.screenshot({ omitBackground: clear });
  await page.close();
  writeFileSync(resolve(root, file), noAlpha ? opaque(png) : png);
  console.log(file);
}
const sized = (svg, px) => svg.replace('<svg ', `<svg width="${px}" height="${px}" `);
/** Launch screen: the mark, centred, about a quarter of the short side. */
const splash = (w, h) => sized(mark, Math.round(Math.min(w, h) * 0.56));

const android = 'android/app/src/main/res';
if (existsSync(resolve(root, android))) {
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [name, k] of Object.entries(densities)) {
    const legacy = 48 * k;
    const fg = 108 * k;
    await render(`${android}/mipmap-${name}/ic_launcher.png`, legacy, legacy, `<div style="width:${legacy}px;height:${legacy}px;border-radius:22%;overflow:hidden">${sized(art, legacy)}</div>`, { clear: true });
    await render(`${android}/mipmap-${name}/ic_launcher_round.png`, legacy, legacy, `<div style="width:${legacy}px;height:${legacy}px;border-radius:50%;overflow:hidden">${sized(art, legacy)}</div>`, { clear: true });
    // Adaptive icon: the launcher crops to its own shape, so the mark sits inside the middle two thirds.
    await render(`${android}/mipmap-${name}/ic_launcher_foreground.png`, fg, fg, sized(mark, Math.round(fg * 0.84)), { clear: true });
  }
  const screens = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
  for (const [name, [w, h]] of Object.entries(screens)) {
    await render(`${android}/drawable-port-${name}/splash.png`, w, h, splash(w, h));
    await render(`${android}/drawable-land-${name}/splash.png`, h, w, splash(h, w));
  }
  await render(`${android}/drawable/splash.png`, 480, 320, splash(480, 320));
  writeFileSync(resolve(root, android, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
}

const ios = 'ios/App/App/Assets.xcassets';
if (existsSync(resolve(root, ios))) {
  await render(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, sized(art, 1024), { noAlpha: true });
  for (const file of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await render(`${ios}/Splash.imageset/${file}`, 2732, 2732, sized(mark, 760), { noAlpha: true });
  }
}
await browser.close();
