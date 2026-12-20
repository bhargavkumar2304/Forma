#!/usr/bin/env node
/**
 * Screenshot a page in headless system Chrome.
 *
 *   node scripts/shot.mjs <url> <out.png> [options]
 *
 *   --size 390x844     viewport (default 390x844; anything >= 700 wide is treated as desktop)
 *   --dpr 2            device pixel ratio
 *   --full             capture the full scrollable page
 *   --selector CSS     capture just this element
 *   --wait 400         extra milliseconds to wait after load (default 400)
 *   --init 'js'        JavaScript run before any page script (repeatable)
 *   --eval 'js'        JavaScript run in the page after load (repeatable, awaited)
 *   --click CSS        click an element after load (repeatable, after --eval)
 *   --scroll N         scroll the page (or --scroll-target CSS) down by N px before the shot
 *   --reduced-motion   emulate prefers-reduced-motion
 *   --steps file.mjs   module whose default export is `async (page, { shot }) => {}` for multi-step flows;
 *                      `shot(name)` saves <out without .png>-<name>.png
 *
 * Runtime problems (uncaught errors, console.error, failed requests) are printed to stderr and make the
 * exit code 2, so a broken page is never mistaken for a good screenshot.
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openPage } from './lib/browser.mjs';

const argv = process.argv.slice(2);
const positional = [];
const opt = { size: '390x844', dpr: 2, wait: 400, init: [], eval: [], click: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) {
    positional.push(a);
    continue;
  }
  const key = a.slice(2);
  if (key === 'full' || key === 'reduced-motion') opt[key] = true;
  else if (key === 'init' || key === 'eval' || key === 'click') opt[key].push(argv[++i]);
  else opt[key] = argv[++i];
}
const [url, out] = positional;
if (!url || !out) {
  console.error('usage: node scripts/shot.mjs <url> <out.png> [--size WxH] [--full] [--selector CSS] [--wait ms] [--init js] [--eval js] [--click CSS] [--steps file.mjs]');
  process.exit(64);
}
const [width, height] = String(opt.size).split('x').map(Number);
const outPath = resolve(out);
mkdirSync(dirname(outPath), { recursive: true });

const { browser, page, problems } = await openPage({ width, height, dpr: Number(opt.dpr), reducedMotion: Boolean(opt['reduced-motion']), init: opt.init });
let failed = false;
try {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  for (const js of opt.eval) await page.evaluate(`(async () => { ${js} })()`);
  for (const sel of opt.click) await page.click(sel);
  if (opt.scroll) {
    const amount = Number(opt.scroll);
    const target = opt['scroll-target'];
    await page.evaluate(([n, sel]) => {
      const el = sel ? document.querySelector(sel) : document.scrollingElement;
      if (el) el.scrollTop += n;
    }, [amount, target ?? null]);
  }
  await page.waitForTimeout(Number(opt.wait));
  if (opt.steps) {
    const mod = await import(pathToFileURL(resolve(opt.steps)).href);
    const shot = async (name, options = {}) => {
      const file = outPath.replace(/\.png$/i, '') + `-${name}.png`;
      await page.screenshot({ path: file, ...options });
      console.log(file);
      return file;
    };
    await mod.default(page, { shot });
  } else if (opt.selector) {
    await page.locator(opt.selector).first().screenshot({ path: outPath });
    console.log(outPath);
  } else {
    await page.screenshot({ path: outPath, fullPage: Boolean(opt.full) });
    console.log(outPath);
  }
} catch (error) {
  failed = true;
  console.error(`shot failed: ${error instanceof Error ? error.message : error}`);
} finally {
  await browser.close();
}
if (problems.length) {
  console.error(`PAGE PROBLEMS (${problems.length}):`);
  for (const p of problems.slice(0, 20)) console.error(`  ${p}`);
}
process.exit(failed ? 1 : problems.length ? 2 : 0);
