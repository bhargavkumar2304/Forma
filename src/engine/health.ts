/** Turns what a phone or watch measured into the two numbers a day log holds: steps and hours slept. */
import { todayIso } from './dates';
import type { IsoDate } from './types';
import { round } from './units';

export interface HealthDay {
  date: IsoDate;
  steps?: number;
  sleepHours?: number;
}

/** A stretch of being asleep, in milliseconds since 1970. */
export interface SleepSpan {
  start: number;
  end: number;
}

/** How many days back the phone is asked for, today included. */
export const HEALTH_DAYS = 7;
const HOUR = 3_600_000;
/** Sleep that ends after 18:00 belongs to the night ahead, so it counts for the next day. */
const EVENING_MS = 6 * HOUR;
/** Less than this is a gap in the data, or a nap, and not a night worth reporting. */
const SHORTEST_HOURS = 1;

/** Hours asleep by the day of waking up. Two apps reporting the same night count once. */
export function sleepByDay(spans: readonly SleepSpan[]): Map<IsoDate, number> {
  const merged: SleepSpan[] = [];
  for (const s of [...spans].filter((x) => x.end > x.start).sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else merged.push({ ...s });
  }
  const ms = new Map<IsoDate, number>();
  for (const s of merged) {
    const day = todayIso(new Date(s.end + EVENING_MS));
    ms.set(day, (ms.get(day) ?? 0) + s.end - s.start);
  }
  const hours = [...ms].map(([day, n]) => [day, round(Math.min(n / HOUR, 16), 1)] as const);
  return new Map(hours.filter(([, h]) => h >= SHORTEST_HOURS));
}
