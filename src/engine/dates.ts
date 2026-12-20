import type { IsoDate, Weekday } from './types';

/**
 * Calendar-day helpers. An IsoDate is a local calendar day 'YYYY-MM-DD'. All arithmetic goes through
 * UTC midnight so it is immune to daylight-saving shifts. Only `todayIso` reads the clock, and it lives
 * here so that the rest of the engine never does.
 */

const MS_PER_DAY = 86_400_000;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** Days since 1970-01-01 for a calendar day. */
export function dayNumber(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function fromDayNumber(n: number): IsoDate {
  const dt = new Date(n * MS_PER_DAY);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** The local calendar day of an instant (defaults to now). The only clock read in the engine. */
export function todayIso(now: Date = new Date()): IsoDate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromDayNumber(dayNumber(value)) === value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromDayNumber(dayNumber(date) + days);
}

/** b − a in whole days. */
export function diffDays(a: IsoDate, b: IsoDate): number {
  return dayNumber(b) - dayNumber(a);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(date: IsoDate): Weekday {
  // 1970-01-01 was a Thursday (index 3 when Monday = 0).
  return ((((dayNumber(date) + 3) % 7) + 7) % 7) as Weekday;
}

/** The Monday on or before the date. */
export function startOfWeek(date: IsoDate): IsoDate {
  return addDays(date, -weekdayOf(date));
}

/** Whole weeks elapsed from `start` to `date` (0 during the first seven days; negative before start). */
export function weeksBetween(start: IsoDate, date: IsoDate): number {
  return Math.floor(diffDays(start, date) / 7);
}

/** Inclusive list of days from a to b. Empty when b is before a. */
export function eachDay(a: IsoDate, b: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let n = dayNumber(a), end = dayNumber(b); n <= end; n++) out.push(fromDayNumber(n));
  return out;
}

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEKDAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** '26 Dec' or '26 Dec 2026'. */
export function formatDay(date: IsoDate, withYear = false): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const base = `${d} ${MONTH_SHORT[m - 1]}`;
  return withYear ? `${base} ${y}` : base;
}

/** 'Sat 26 Dec'. */
export function formatDayLong(date: IsoDate): string {
  return `${WEEKDAY_SHORT[weekdayOf(date)]} ${formatDay(date)}`;
}

/** 'Dec 2026'. */
export function formatMonth(date: IsoDate): string {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return `${MONTH_SHORT[m - 1]} ${y}`;
}
