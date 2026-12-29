import { expect, test, type Page } from '@playwright/test';
import { filming } from './fake-camera';

const MAGGI = '8901058850680';
test.use({ launchOptions: { args: filming(MAGGI) } });

const id = (name: string): string => `[data-testid="${name}"]`;

function watch(page: Page): { problems: string[]; outside: string[] } {
  const seen = { problems: [] as string[], outside: [] as string[] };
  page.on('pageerror', (e) => seen.problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && seen.problems.push(m.text()));
  page.on('request', (r) => /^(blob|data):/.test(r.url()) || new URL(r.url()).hostname === '127.0.0.1' || seen.outside.push(r.url()));
  return seen;
}

test('a barcode in front of the camera finds the packet and logs it', async ({ page }) => {
  const seen = watch(page);
  await page.goto('/?demo=1#/fuel');
  await page.click(id('add-food'));
  await page.click(id('scan-barcode'));
  await expect(page.getByRole('heading', { name: 'Maggi Masala Noodles' })).toBeVisible({ timeout: 20_000 });
  await page.click(id('save-food'));
  await expect(page.locator(id('screen-fuel'))).toContainText('Maggi Masala Noodles');
  expect(seen).toEqual({ problems: [], outside: [] });
});

test('without a camera, an unknown packet is typed in once and known from then on', async ({ page }) => {
  const seen = watch(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await page.goto('/?demo=1#/fuel');
  await page.click(id('add-food'));
  await page.click(id('scan-barcode'));
  await expect(page.locator(id('sheet-add-food'))).toContainText('not allowed to use the camera');
  await page.fill(id('barcode-input'), '4006381333932'); // the last digit is wrong
  await expect(page.locator(id('barcode-find'))).toBeDisabled();
  await page.fill(id('barcode-input'), '4006381333931');
  await page.click(id('barcode-find'));

  await page.fill(id('packet-name'), 'Village rusk');
  await page.fill(id('packet-kcal'), '1757'); // kJ instead of kcal
  await page.fill(id('packet-proteinG'), '9');
  await page.fill(id('packet-carbsG'), '74');
  await page.fill(id('packet-fatG'), '9.5');
  await page.fill(id('packet-servingG'), '30');
  await expect(page.locator(id('sheet-add-food'))).toContainText('looks like kJ');
  await expect(page.locator(id('save-packet'))).toBeDisabled();
  await page.fill(id('packet-kcal'), '420');
  await page.click(id('save-packet'));
  await expect(page.getByRole('heading', { name: 'Village rusk' })).toBeVisible();
  await page.click(id('save-food'));
  await expect(page.locator(id('screen-fuel'))).toContainText('Village rusk');

  await page.click(id('add-food'));
  await page.fill(id('food-search'), 'rusk village');
  await expect(page.locator(id('food-result-m4006381333931'))).toContainText('126 kcal');
  await page.fill(id('food-search'), '4006381333931');
  await expect(page.locator(id('food-result-m4006381333931'))).toBeVisible();
  // A listed packet whose numbers are wrong can be corrected.
  await page.click(id('scan-barcode'));
  await page.fill(id('barcode-input'), MAGGI);
  await page.click(id('barcode-find'));
  await page.click(id('correct-packet'));
  await page.fill(id('packet-kcal'), '390');
  await page.click(id('save-packet'));
  await expect(page.getByRole('heading', { name: 'Maggi Masala Noodles' })).toBeVisible();
  expect(seen).toEqual({ problems: [], outside: [] });
});

test('progress photos: take, compare, survive a reload, delete', async ({ page }) => {
  const seen = watch(page);
  // A saved session, not a demo: the pictures have to be there after a reload.
  await page.goto('/?demo=1#/me');
  const state = await page.evaluate(() => JSON.stringify({ app: 'forma', state: (window as unknown as { __forma: { get: () => unknown } }).__forma.get() }));
  await page.goto('/');
  await expect(page.locator('#root > *').first()).toBeVisible();
  await page.evaluate((text) => (window as unknown as { __forma: { set: (s: unknown) => void } }).__forma.set((JSON.parse(text) as { state: unknown }).state), state);
  await page.goto('/#/me');
  await page.setInputFiles('input[type=file]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(state) });
  await expect(page.getByText('Backup restored')).toBeVisible();

  const take = async (daysAgo: number): Promise<void> => {
    await page.click(id('add-photo'));
    await page.getByText('No timer', { exact: true }).click();
    const box = await page.locator('video').boundingBox();
    expect(box!.height).toBeGreaterThan(300);
    expect(box!.height / box!.width).toBeCloseTo(4 / 3, 1);
    await page.click(id('shutter'));
    await expect(page.getByAltText('The new photo')).toBeVisible();
    if (daysAgo > 0) await page.fill(id('photo-date'), new Date(Date.now() - daysAgo * 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
    await page.click(id('save-photo'));
    await expect(page.locator(id('sheet-photo'))).toBeHidden();
  };
  await page.goto('/#/progress');
  await page.click(id('open-photos'));
  await take(0);
  await expect(page.locator(id('screen-photos'))).toContainText('One more to compare');
  await take(21);
  await expect(page.locator(id('compare'))).toContainText('21 days apart');
  await page.waitForTimeout(700); // the save is written a moment later
  await page.reload();
  await expect(page.locator(`${id('compare')} img`)).toHaveCount(2);
  const size = await page.locator(`${id('compare')} img`).first().evaluate((el) => [(el as HTMLImageElement).naturalWidth, (el as HTMLImageElement).naturalHeight]);
  expect(size).toEqual([360, 480]);

  await page.locator(id('photo-thumb')).last().click();
  await page.click(id('delete-photo'));
  await page.click(id('delete-photo'));
  await expect(page.locator(id('photo-thumb'))).toHaveCount(1);
  await page.goto('/#/me');
  await page.click(id('reset-all'));
  await page.click(id('confirm-reset'));
  await expect(page).toHaveURL(/onboarding/);
  const left = (): Promise<string[]> =>
    page.evaluate(
      () =>
      new Promise<string[]>((done) => {
        const open = indexedDB.open('forma');
        open.onsuccess = () => {
          const keys = open.result.transaction('kv').objectStore('kv').getAllKeys();
          keys.onsuccess = () => done(keys.result.map(String).filter((k) => k.startsWith('photo')));
        };
      }),
  );
  await expect.poll(left).toEqual([]);
  expect(seen).toEqual({ problems: [], outside: [] });
});
