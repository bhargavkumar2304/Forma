/** Brings steps and sleep from the phone into the day logs, when the person has switched it on. */
import * as engine from '@/engine';
import { checkHealth, isNative, readHealth, type HealthAccess } from '../native';
import { actions, useApp } from './store';

/** While the app stays open, the step count is read again this often. */
const EVERY_MS = 5 * 60_000;
let running: Promise<HealthAccess | null> | null = null;

async function read(): Promise<HealthAccess | null> {
  const { data, ready, volatile, today } = useApp.getState();
  if (!isNative || !ready || volatile || !data.plan || !data.settings.phoneHealth) return null;
  const access = await checkHealth();
  if (!access.steps && !access.sleep) return access;
  const dates = Array.from({ length: engine.HEALTH_DAYS }, (_, i) => engine.addDays(today, i - engine.HEALTH_DAYS + 1));
  const { steps, sleep } = await readHealth(dates, access);
  const hours = engine.sleepByDay(sleep);
  // Switched off, or everything erased, while the phone was answering.
  if (!useApp.getState().data.settings.phoneHealth) return access;
  actions.applyHealth(dates.map((date) => ({ date, steps: steps.find((x) => x.date === date)?.steps, sleepHours: hours.get(date) })));
  return access;
}

/** Reads now. Several calls at once share one reading. */
export function syncHealth(): Promise<HealthAccess | null> {
  running ??= read()
    .catch(() => null)
    .finally(() => (running = null));
  return running;
}

export function startHealth(): void {
  if (!isNative) return;
  const visible = (): void => {
    if (document.visibilityState === 'visible') void syncHealth();
  };
  document.addEventListener('visibilitychange', visible);
  setInterval(visible, EVERY_MS);
  // The first reading, as soon as the saved data is there.
  const stop = useApp.subscribe((s) => {
    if (!s.ready) return;
    stop();
    visible();
  });
}
