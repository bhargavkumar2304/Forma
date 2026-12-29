/** Brings steps and sleep from the phone into the day logs, when the person has switched it on. */
import { create } from 'zustand';
import * as engine from '@/engine';
import type { HealthDay, IsoDate } from '@/engine';
import { checkHealth, isNative, readHealth, readStepApps, type HealthAccess } from '../native';
import { actions, useApp } from './store';

/** While the app stays open, the step count is read again this often. */
const EVERY_MS = 5 * 60_000;
/** Health Connect refuses while the app is still coming to the front, so a refusal is tried once more. */
const RETRY_MS = 1500;

/** What the phone itself had for one day, whatever is in the log. */
export interface PhoneDay extends HealthDay {
  stepApps: string[];
  sleepApps: string[];
}
interface Report {
  access: HealthAccess | null;
  /** The last reading, or null before the first one. */
  days: PhoneDay[] | null;
  failed: boolean;
}
export const useHealthReport = create<Report>(() => ({ access: null, days: null, failed: false }));

/** The days that can be filled in: the last week, but never before the plan began. */
export function healthDates(today: IsoDate, planStart: IsoDate): IsoDate[] {
  return Array.from({ length: engine.HEALTH_DAYS }, (_, i) => engine.addDays(today, i - engine.HEALTH_DAYS + 1)).filter((d) => d >= planStart);
}

async function read(detail: boolean): Promise<void> {
  const { data, ready, volatile, today } = useApp.getState();
  if (!isNative || !ready || volatile || !data.plan || !data.settings.phoneHealth) return;
  const access = await checkHealth();
  useHealthReport.setState({ access });
  if (!access.steps && !access.sleep) return;
  const dates = healthDates(today, data.plan.startDate);
  let got = await readHealth(dates, access);
  if (got.failed) {
    await new Promise((next) => setTimeout(next, RETRY_MS));
    got = await readHealth(dates, access);
  }
  const hours = engine.sleepByDay(got.sleep);
  const sleepApps = engine.sleepAppsByDay(got.sleep);
  const before = useHealthReport.getState().days;
  const stepApps = await Promise.all(dates.map((d) => (detail && access.steps ? readStepApps(d).catch(() => []) : (before?.find((x) => x.date === d)?.stepApps ?? []))));
  // Switched off, or everything erased, while the phone was answering.
  if (!useApp.getState().data.settings.phoneHealth) return;
  const days = dates.map((date, i) => ({ date, steps: got.steps.find((x) => x.date === date)?.steps || undefined, sleepHours: hours.get(date), stepApps: stepApps[i]!, sleepApps: sleepApps.get(date) ?? [] }));
  // After a refusal, what is already on screen is better than an empty list.
  useHealthReport.setState({ failed: got.failed, ...(got.failed && before ? {} : { days }) });
  actions.applyHealth(days.map(({ date, steps, sleepHours }) => ({ date, steps, sleepHours })));
}

let queue: Promise<void> = Promise.resolve();
let waiting = false;

/** Reads now, one reading at a time. `detail` also looks up which apps counted the steps. */
export function syncHealth(detail = false): Promise<void> {
  if (waiting && !detail) return queue;
  waiting = true;
  queue = queue
    .then(() => {
      waiting = false;
      return read(detail);
    })
    .catch(() => useHealthReport.setState({ failed: true }));
  return queue;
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
