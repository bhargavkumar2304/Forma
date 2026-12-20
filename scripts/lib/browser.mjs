import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

/** Path of the system Chrome. Override with CHROME_PATH. */
export function chromePath() {
  const candidates = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const c of candidates) if (c && existsSync(c)) return c;
  throw new Error('No Chrome found. Set CHROME_PATH to a Chrome or Chromium executable.');
}

/** Launches headless system Chrome (no Playwright browser download needed). */
export async function launch(options = {}) {
  return chromium.launch({ executablePath: chromePath(), headless: true, args: ['--no-first-run', '--disable-gpu'], ...options });
}

/**
 * Opens a page with FORMA's usual test defaults and collects runtime problems.
 * Returns { browser, context, page, problems } — `problems` fills with uncaught errors and console.error text.
 */
export async function openPage({ width = 390, height = 844, dpr = 2, reducedMotion = false, init = [] } = {}) {
  const browser = await launch();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    colorScheme: 'dark',
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
    hasTouch: width < 700,
    isMobile: width < 700,
  });
  for (const script of init) await context.addInitScript(script);
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    // "Failed to load resource" lines carry no URL; the response listener below reports those properly.
    if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) problems.push(`console.error: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !/\/favicon\.ico$/.test(new URL(res.url()).pathname)) problems.push(`http ${res.status()}: ${res.url()}`);
  });
  page.on('requestfailed', (req) => {
    const failure = req.failure();
    if (failure && !/ERR_ABORTED/.test(failure.errorText)) problems.push(`requestfailed: ${req.url()} ${failure.errorText}`);
  });
  return { browser, context, page, problems };
}
