import { expect, test, type Page } from '@playwright/test';

/** Fails the test on any uncaught error or console error in the page. */
function watchErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  return problems;
}

const id = (name: string): string => `[data-testid="${name}"]`;

async function onboard(page: Page): Promise<void> {
  const next = (): Promise<void> => page.click(id('onboarding-next'));
  await page.click(id('onboarding-start'));
  await page.fill(id('input-name'), 'Riya');
  await page.fill(id('input-age'), '29');
  await page.fill(id('input-height'), '176');
  await page.fill(id('input-weight'), '86');
  await next();
  await page.click(id('look-25'));
  await next();
  await page.fill(id('input-pushups'), '10');
  await next();
  await page.waitForSelector(id('onboarding-schedule'));
  await next();
  await page.waitForSelector(id('onboarding-equipment'));
  await page.getByText('Dumbbells').first().click();
  await next();
  await page.waitForSelector(id('onboarding-goal'));
  await page.click(id('archetype-athletic'));
  await next();
  await page.waitForSelector(id('onboarding-food'));
  await expect(page.locator(id('onboarding-next'))).toBeDisabled(); // allergies have to be answered
  await page.getByRole('button', { name: 'No allergies' }).click();
  await next();
  await page.waitForSelector(id('onboarding-safety'));
  await page.click(id('agree'));
  await next();
  await page.waitForSelector(id('onboarding-reveal'));
  await next();
  await page.waitForSelector(id('screen-today'));
}

test('onboarding builds a plan that survives a reload', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/');
  await onboard(page);
  await expect(page.locator(id('screen-today'))).toContainText('Riya');
  await expect(page.locator(id('start-workout'))).toBeVisible();

  // Saved on the device: a reload lands on Today, not on the welcome screen.
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator(id('screen-today'))).toBeVisible();

  await page.goto('/#/plan');
  await expect(page.locator(id('screen-plan'))).toContainText('Phases');
  await expect(page.locator(id('phase-0'))).toBeVisible();
  expect(problems).toEqual([]);
});

test('a workout can be logged from the first set to the summary', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/today');
  await page.click(id('start-workout'));
  await page.waitForSelector(id('screen-workout'));
  await expect(page.locator(id('coach'))).not.toBeEmpty();

  // Change the first set, then log it: the rest timer starts.
  const reps = page.locator(id('set-reps')).locator('input, [role=spinbutton]').first();
  if (await reps.count()) await expect(reps).toBeVisible();
  await page.click(id('log-set'));
  await expect(page.locator(id('rest-timer'))).toBeVisible();
  await page.click(id('skip-rest'));
  await expect(page.locator(id('rest-timer'))).toHaveCount(0);

  // Swap the exercise for an alternative.
  const before = await page.locator(id('exercise-name')).textContent();
  await page.click(id('open-swap'));
  await page.locator(`${id('sheet-swap')} button[data-testid^="swap-"]`).first().click();
  await expect(page.locator(id('exercise-name'))).not.toHaveText(before ?? '');

  // Log everything that is left.
  for (let guard = 0; guard < 80; guard++) {
    if (await page.locator(id('skip-rest')).count()) await page.click(id('skip-rest'));
    if (await page.locator(id('finish-workout')).count()) break;
    if (await page.locator(id('log-set')).count()) await page.click(id('log-set'));
    else await page.click(id('next-exercise'));
  }
  await page.click(id('finish-workout'));
  await page.getByRole('radio', { name: 'Solid' }).click();
  await page.click(id('save-workout'));
  await expect(page.locator(id('summary-xp'))).toContainText('XP');
  await page.click(id('summary-done'));
  await expect(page.locator(id('screen-today'))).toBeVisible();
  await expect(page.locator(id('start-workout'))).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('leaving a workout keeps it, discarding removes it', async ({ page }) => {
  await page.goto('/?demo=1#/today');
  await page.click(id('start-workout'));
  await page.click(id('log-set'));
  await page.getByRole('button', { name: 'Leave workout' }).click();
  await page.click(id('leave-keep'));
  await expect(page.locator(id('screen-today'))).toContainText(/in progress|continue/i);
  // Coming back finds the logged set still there.
  await page.evaluate(() => {
    window.location.hash = '#/workout';
  });
  await expect(page.locator(id('screen-workout'))).toContainText('1/');
  await page.getByRole('button', { name: 'Leave workout' }).click();
  await page.click(id('leave-discard'));
  await expect(page.locator(id('start-workout'))).toBeVisible();
});

test('food can be logged by search and from the meal plan', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/fuel');
  await page.waitForSelector(id('screen-fuel'));
  await page.click(id('add-food'));
  await page.fill(id('food-search'), 'oats');
  await page.locator('[data-testid^="food-result-"]').first().click();
  await page.click(id('save-food'));
  await expect(page.locator(id('screen-fuel'))).not.toContainText('Nothing logged yet');

  await page.getByRole('radio', { name: 'Meal plan' }).click();
  await page.waitForSelector(id('meal-plan'));
  const log = page.locator(id('log-meal-0'));
  await log.click();
  await expect(log).toBeDisabled();
  await expect(log).toHaveText('Logged');
  expect(problems).toEqual([]);
});

test('a weigh-in is saved and shows on the progress screen', async ({ page }) => {
  await page.goto('/?demo=1#/today');
  await page.click(id('open-weigh-in'));
  await page.click(id('save-weight'));
  await page.goto('/?demo=1#/progress');
  await expect(page.locator('main')).toContainText('Weigh-ins');
});

test('every main screen renders without errors, at phone and desktop width', async ({ page }) => {
  const problems = watchErrors(page);
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    for (const route of ['today', 'plan', 'plan?tab=training', 'plan?tab=why', 'fuel', 'progress', 'me', 'library', 'exercise/pushup', 'exercise/barbell-back-squat', 'science', 'replan']) {
      await page.goto(`/?demo=1#/${route}`);
      await page.waitForSelector('main, [data-testid^="onboarding-"]');
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${route} overflows sideways at ${size.width}px`).toBeLessThanOrEqual(1);
    }
  }
  expect(problems).toEqual([]);
});

test('the field being typed in stays visible when the keyboard opens', async ({ page }) => {
  await page.goto('/?fresh=1');
  await page.click(id('onboarding-start'));
  await page.click(id('input-weight'));
  await page.setViewportSize({ width: 390, height: 560 }); // what a phone does when its keyboard opens
  await expect
    .poll(async () => {
      const field = await page.locator(id('input-weight')).boundingBox();
      const button = await page.locator(id('onboarding-next')).boundingBox();
      return field && button ? field.y >= 0 && field.y + field.height <= button.y : false;
    })
    .toBe(true);
});

test('units switch to imperial across the app', async ({ page }) => {
  await page.goto('/?demo=1#/me');
  await page.locator(id('units-toggle')).getByRole('radio', { name: 'lb' }).click();
  await page.locator('nav a', { hasText: 'Today' }).click();
  await expect(page.locator(id('screen-today'))).toContainText('lb');
});

test('the plan can be rebuilt with a new goal without losing history', async ({ page }) => {
  await page.goto('/?demo=1#/progress');
  const history = await page.evaluate(() => (window as unknown as { __forma: { get: () => { workouts: unknown[] } } }).__forma.get().workouts.length);
  expect(history).toBeGreaterThan(10);
  await page.evaluate(() => {
    window.location.hash = '#/replan';
  });
  for (let guard = 0; guard < 12; guard++) {
    if (await page.locator(id('screen-plan')).count()) break;
    if (await page.locator(id('onboarding-goal')).count()) await page.click(id('archetype-muscular'));
    await page.click(id('onboarding-next'));
    await page.waitForTimeout(120);
  }
  await expect(page.locator(id('screen-plan'))).toBeVisible();
  const after = await page.evaluate(() => {
    const st = (window as unknown as { __forma: { get: () => { workouts: unknown[]; plan: { goal: { archetype: string } } } } }).__forma.get();
    return { workouts: st.workouts.length, archetype: st.plan.goal.archetype };
  });
  expect(after).toEqual({ workouts: history, archetype: 'muscular' });
});

test('theme: switches, follows the device and is there before the app loads', async ({ page }) => {
  const root = page.locator('html');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.locator(id('theme-button')).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f3f5f0');
  // A chosen theme beats the device, and is set by the inline script even if the app never starts.
  await page.route('**/src/main.tsx*', (r) => r.abort());
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'light');
});

test('settings: theme and text size from the Me screen', async ({ page }) => {
  await page.goto('/?demo=1#/me');
  await page.locator(id('theme-picker')).getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator(id('text-size')).getByRole('radio', { name: 'Large' }).click();
  for (const screen of ['today', 'plan', 'fuel', 'progress', 'me', 'library']) {
    await page.goto(`/?demo=1#/${screen}`);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), screen).toBeLessThanOrEqual(0);
  }
});

test('help explains a term, and the first steps can be hidden', async ({ page }) => {
  await page.goto('/?demo=1#/plan');
  await page.locator(id('help-phases')).click();
  await expect(page.locator(id('sheet-help'))).toContainText('eat a little less than you burn');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const f = (window as unknown as { __forma: { get: () => object; set: (s: object) => void } }).__forma;
    f.set({ ...f.get(), days: {} });
    location.hash = '#/today';
  });
  await expect(page.locator(id('first-steps'))).toBeVisible();
  await page.locator(id('close-guide')).click();
  await expect(page.locator(id('first-steps'))).toHaveCount(0);
});

test('get there sooner: an option rebuilds the plan with the promised date', async ({ page }) => {
  await page.goto('/?demo=gym#/plan');
  const option = page.locator('[data-testid^="sooner-"]').last();
  const promised = (await option.textContent())!.match(/Goal by (.+?) ·/)![1]!;
  await option.click();
  await page.locator(id('apply-sooner')).click();
  await expect(page.locator(id('screen-plan')).getByText(promised).first()).toBeVisible();
  await page.locator('nav a', { hasText: 'Today' }).click();
  await expect(page.locator(id('screen-today'))).toContainText(promised);
});

test('diet and allergies: Indian meals without the allergen, and a warning in the food log', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/me');
  await page.click(id('open-diet'));
  await page.getByRole('radio', { name: /Vegetarian, no eggs/ }).click();
  await page.locator(id('cuisine')).getByRole('radio', { name: 'Indian' }).click();
  await page.locator(id('allergies')).getByRole('button', { name: 'Peanut' }).click();
  await page.locator(id('allergies')).getByRole('button', { name: 'Milk' }).click();
  await page.fill(id('avoid-search'), 'baingan');
  await page.click(id('avoid-eggplant'));
  await expect(page.locator(id('avoid-foods')).getByRole('button', { name: /Eggplant/ })).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = '#/fuel';
  });
  await page.locator(id('fuel-tabs')).getByRole('radio', { name: 'Meal plan' }).click();
  const menu = page.locator(id('meal-plan'));
  await expect(menu).toContainText('Indian · Vegetarian, no eggs');
  await expect(menu).toContainText('Left out: milk, peanut');
  for (let i = 0; i < 6; i++) {
    const foods = (await menu.locator('li').allTextContents()).join(' ').replace(/(soy|oat|almond) milk/gi, ''); // plant milks hold no dairy
    expect(foods).not.toMatch(/paneer|curd|ghee|milk|whey|egg|peanut|yogurt/i);
    await page.click(id('new-plan'));
  }
  await page.locator(id('fuel-tabs')).getByRole('radio', { name: 'Log' }).click();
  await page.click(id('add-food'));
  await page.fill(id('food-search'), 'lassi');
  await expect(page.locator(id('food-result-lassi-sweet'))).toContainText('Contains or may contain milk');
  expect(problems).toEqual([]);
});

test('someone never asked about allergies is asked on the Food screen', async ({ page }) => {
  await page.goto('/?demo=1#/fuel');
  await expect(page.locator(id('allergy-prompt'))).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { __forma: { actions: { updateFoodRules: (p: object) => void } } }).__forma.actions.updateFoodRules({ allergies: undefined }));
  await expect(page.locator(id('allergy-prompt'))).toBeVisible();
  await page.locator(id('allergy-prompt')).getByRole('link').click();
  await page.locator(id('allergies')).getByRole('button', { name: 'No allergies' }).click();
  await page.goBack();
  await expect(page.locator(id('allergy-prompt'))).toHaveCount(0);
});

test('saved meals and repeats log in one tap', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/fuel');
  await page.click(id('repeat-day'));
  await page.click(id('save-meal-breakfast'));
  await page.fill(id('meal-name'), 'Usual breakfast');
  await page.click(id('confirm-save-meal'));
  await expect(page.locator(id('save-meal-breakfast'))).toHaveCount(0);
  const count = (): Promise<number> => page.evaluate(() => Object.values((window as unknown as { __forma: { get: () => { days: Record<string, { foods: unknown[] }> } } }).__forma.get().days).reduce((n, d) => n + d.foods.length, 0));
  const before = await count();
  await page.click(id('add-dinner'));
  await page.locator(id('my-meals')).locator(id('log-saved')).click();
  expect(await count()).toBeGreaterThan(before);
  await page.click(id('add-food'));
  await page.locator(id('my-meals')).locator(id('open-saved')).click();
  await page.getByRole('button', { name: '2× portion', exact: true }).click();
  await page.click(id('delete-saved'));
  await expect(page.locator(id('my-meals'))).toHaveCount(0);
  await expect(page.locator(id('food-search'))).toBeVisible();
  expect(problems).toEqual([]);
});

test('what should I eat now suggests dishes and logs one', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/fuel');
  await page.click(id('eat-now'));
  await expect(page.locator(id('eat-now-left'))).toContainText('left today');
  await expect(page.locator(id('eat-now-idea'))).toHaveCount(3);
  await page.click(id('more-ideas'));
  await page.locator(id('log-idea')).first().click();
  await expect(page.locator(id('sheet-eat-now'))).toHaveCount(0);
  await expect(page.locator(id('fuel-targets'))).not.toContainText('Protein0 /');
  // A tapped reminder opens this address.
  await page.goto('/?demo=1#/fuel/now');
  await expect(page.locator(id('sheet-eat-now'))).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/fuel$/);
  expect(problems).toEqual([]);
});

test('reminders can be switched on and timed', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/me');
  await page.click(id('open-reminders'));
  await page.click(id('reminder-lunch'));
  await page.fill(id('time-lunch'), '12:45');
  await page.click(id('reminder-weighIn'));
  await page.getByRole('radio', { name: 'Every day' }).click();
  const saved = await page.evaluate(() => (window as unknown as { __forma: { get: () => { settings: { reminders: unknown } } } }).__forma.get().settings.reminders);
  expect(saved).toMatchObject({ weighInDaily: true, times: { lunch: { on: true, time: '12:45' }, dinner: { on: false } } });
  await page.goBack();
  await expect(page.locator(id('open-reminders'))).toContainText('2 on');
  expect(problems).toEqual([]);
});

test('steps: a typed number is saved, and an emptied one is not zero', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/today');
  await page.click(id('habit-steps'));
  await page.fill(id('steps-input'), '8400');
  await page.click(id('save-steps'));
  await expect(page.locator(id('habit-steps'))).toContainText('8.4k');
  await page.click(id('habit-steps'));
  await page.fill(id('steps-input'), '');
  await page.click(id('save-steps'));
  await expect(page.locator(id('habit-steps'))).toContainText('–');
  await page.goto('/?demo=1#/me');
  await page.click(id('open-health'));
  await expect(page.locator(id('screen-health'))).toContainText('works only in the FORMA app');
  await expect(page.locator(id('health-days'))).toContainText('Typed in by hand');
  await page.click(id('health-switch'));
  await expect(page.locator(id('health-switch'))).toHaveAttribute('aria-checked', 'true');
  expect(problems).toEqual([]);
});

test('steps and sleep: says where numbers come from, and switches a past day to the phone’s', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/health');
  const [today, day, other] = await page.evaluate(async () => {
    const iso = (back: number): string => new Date(Date.now() - back * 86_400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    // The phone's answer, which a browser cannot give.
    const health = (await import('/src/state/health.ts' as string)) as { useHealthReport: { setState: (s: object) => void } };
    const forma = (window as unknown as { __forma: { actions: Record<string, (...a: unknown[]) => void> } }).__forma;
    forma.actions.updateSettings!({ phoneHealth: true });
    forma.actions.setDay!(iso(1), { sleepHours: 7 });
    forma.actions.setDay!(iso(2), { sleepHours: 5.5 });
    health.useHealthReport.setState({ access: { store: 'ready', steps: true, sleep: true }, failed: false, days: [2, 1, 0].map((n) => ({ date: iso(n), steps: 4000 + n, sleepHours: n === 1 ? 6.4 : undefined, stepApps: ['Google Fit'], sleepApps: n === 1 ? ['Google Fit'] : [] })) });
    return [iso(0), iso(1), iso(2)];
  });
  await expect(page.locator(id(`sleepHours-${other}`))).toContainText('nothing recorded on the phone');
  await expect(page.locator(id(`sleepHours-${today}`))).toContainText('Nothing recorded');
  const row = page.locator(id(`sleepHours-${day}`));
  await expect(row).toContainText('Typed in by hand');
  await row.getByRole('button', { name: /6\.4 h from Google Fit/ }).click();
  await expect(row).toContainText('From Google Fit');
  await expect(row).toContainText('6.4 h');
  await expect(row.getByRole('button')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('the large food list finds, warns, logs and remembers', async ({ page }) => {
  const problems = watchErrors(page);
  await page.goto('/?demo=1#/fuel');
  await page.evaluate(() => (window as unknown as { __forma: { actions: { updateFoodRules: (p: object) => void } } }).__forma.actions.updateFoodRules({ diet: 'vegetarian', allergies: ['treeNut'] }));
  await page.click(id('add-food'));
  await expect(page.locator(id('food-search'))).toHaveAttribute('placeholder', /000\+ foods/);
  await page.fill(id('food-search'), 'rasmalai');
  await expect(page.locator(id('food-result-in-rasmalai'))).toContainText('Contains or may contain tree nuts');
  await page.fill(id('food-search'), 'chicken');
  await expect(page.locator(id('food-result-chicken-breast'))).toContainText('Not in your diet');
  await page.click(id('more-results'));
  expect(await page.locator('[data-testid^="food-result-"]').count()).toBeGreaterThan(25);
  await page.fill(id('food-search'), 'karela sabji');
  await page.click(id('food-result-in-karela-sabzi'));
  await expect(page.locator(id('sheet-add-food'))).toContainText('Not checked for your allergies');
  await page.click(id('save-food'));
  await page.click(id('add-food'));
  await expect(page.locator(id('food-result-in-karela-sabzi'))).toBeVisible(); // under "Recent"
  expect(problems).toEqual([]);
});
