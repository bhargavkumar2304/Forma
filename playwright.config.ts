import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.FORMA_E2E_PORT ?? 5180);

/** End-to-end tests drive the real app in the system Chrome (no browser download needed). */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    actionTimeout: 10_000,
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
  },
  webServer: {
    // --bypass-lock: the tests get their own server even while `npm run dev` is running in another terminal.
    command: `npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
