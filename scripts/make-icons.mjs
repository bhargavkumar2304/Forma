#!/usr/bin/env node
/** Renders public/icons/icon.svg to the PNG sizes the manifest and iOS need. Run: node scripts/make-icons.mjs */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib/browser.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(resolve(root, 'public/icons/icon.svg'), 'utf8');
const targets = [
  { file: 'icon-192.png', size: 192, pad: 0 },
  { file: 'icon-512.png', size: 512, pad: 0 },
  { file: 'icon-maskable-512.png', size: 512, pad: 0.1 },
  { file: 'apple-touch-icon.png', size: 180, pad: 0 },
  { file: 'favicon-48.png', size: 48, pad: 0 },
];

const browser = await launch();
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 });
  const inner = Math.round(t.size * (1 - 2 * t.pad));
  await page.setContent(
    `<style>html,body{margin:0;background:#0a0c0e}div{width:${t.size}px;height:${t.size}px;display:grid;place-items:center}svg{width:${inner}px;height:${inner}px;display:block}</style><div>${svg}</div>`,
  );
  await page.screenshot({ path: resolve(root, 'public/icons', t.file) });
  await page.close();
  console.log(`public/icons/${t.file}`);
}
await browser.close();
