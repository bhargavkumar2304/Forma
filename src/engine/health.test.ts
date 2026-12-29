import { describe, expect, it } from 'vitest';
import { applyHealth, dayOf, emptyState, setDay, takeMeasured } from './actions';
import { goalFromArchetype } from './body';
import { addDays } from './dates';
import { sleepAppsByDay, sleepByDay } from './health';
import { simulate } from './simulate';
import type { AppState, Profile } from './types';

const PROFILE: Profile = { name: 'T', sex: 'male', age: 25, heightCm: 170, weightKg: 60, bodyFatPct: 15, bodyFatSource: 'visual', experience: 'beginner', activity: 'light', daysPerWeek: 3, weekdays: [0, 2, 4], sessionMinutes: 45, equipment: [], limitations: [], diet: 'omnivore', mealsPerDay: 4, baseline: {} };
const TODAY = '2026-11-23';
const START = '2026-11-02';
const base: AppState = { ...simulate({ profile: PROFILE, goal: goalFromArchetype(PROFILE, 'athletic'), start: START, days: 21, seed: 3 }), days: {} };
const at = (day: string, time: string): number => new Date(`${day}T${time}:00`).getTime();

describe('steps and sleep from the phone', () => {
  it('fill empty days and keep up with a growing count', () => {
    let s = applyHealth(base, [{ date: TODAY, steps: 2000, sleepHours: 7.4 }], TODAY);
    s = applyHealth(s, [{ date: TODAY, steps: 5200, sleepHours: 7.4 }], TODAY);
    expect(dayOf(s, TODAY)).toMatchObject({ steps: 5200, sleepHours: 7.4, auto: { steps: true, sleepHours: true } });
    expect(s.days[TODAY]!.targets).toBeDefined();
  });
  it('never replace a typed number, until it is emptied', () => {
    let s = applyHealth(base, [{ date: TODAY, steps: 2000, sleepHours: 7 }], TODAY);
    s = setDay(s, TODAY, { steps: 9000 }, TODAY);
    s = applyHealth(s, [{ date: TODAY, steps: 2500, sleepHours: 7.5 }], TODAY);
    expect(dayOf(s, TODAY)).toMatchObject({ steps: 9000, sleepHours: 7.5 });
    s = applyHealth(setDay(s, TODAY, { steps: null }, TODAY), [{ date: TODAY, steps: 2600 }], TODAY);
    expect(dayOf(s, TODAY).steps).toBe(2600);
  });
  it('can take the place of a typed number when asked, on past days too', () => {
    const day = addDays(TODAY, -2);
    const typed = setDay(base, day, { sleepHours: 7, steps: 100 }, TODAY);
    expect(takeMeasured(typed, 'sleepHours', { date: day }, TODAY)).toBe(typed);
    const s = takeMeasured(typed, 'sleepHours', { date: day, sleepHours: 6.4, steps: 5000 }, TODAY);
    expect(dayOf(s, day)).toMatchObject({ sleepHours: 6.4, steps: 100, auto: { sleepHours: true } });
    expect(dayOf(applyHealth(s, [{ date: day, sleepHours: 6.6 }], TODAY), day).sleepHours).toBe(6.6);
  });
  it('survive logging water', () => {
    const s = setDay(applyHealth(base, [{ date: TODAY, steps: 2000 }], TODAY), TODAY, { waterMl: 250 }, TODAY);
    expect(dayOf(applyHealth(s, [{ date: TODAY, steps: 3000 }], TODAY), TODAY)).toMatchObject({ steps: 3000, waterMl: 250 });
  });
  it('change nothing when there is nothing new, no plan, or the day is outside the plan', () => {
    const s = applyHealth(base, [{ date: TODAY, steps: 2000 }], TODAY);
    expect(applyHealth(s, [{ date: TODAY, steps: 2000 }, { date: addDays(TODAY, -1), steps: 0 }], TODAY)).toBe(s);
    expect(applyHealth(base, [{ date: addDays(START, -1), steps: 4000 }, { date: addDays(TODAY, 1), steps: 4000 }], TODAY)).toBe(base);
    const empty = emptyState();
    expect(applyHealth(empty, [{ date: TODAY, steps: 2000 }], TODAY)).toBe(empty);
  });
});

describe('hours slept', () => {
  const night = (from: string, to: string) => ({ start: at(addDays(TODAY, -1), from), end: at(TODAY, to) });
  it('belong to the day of waking up', () => {
    expect([...sleepByDay([night('23:00', '06:30')])]).toEqual([[TODAY, 7.5]]);
    // A night reported in stages, the first of which ends before midnight.
    expect([...sleepByDay([{ start: at(addDays(TODAY, -1), '22:30'), end: at(addDays(TODAY, -1), '23:30') }, { start: at(addDays(TODAY, -1), '23:45'), end: at(TODAY, '05:45') }])]).toEqual([[TODAY, 7]]);
  });
  it('count once when two apps report the same night, and add up a second sleep', () => {
    expect(sleepByDay([night('23:00', '06:00'), night('23:30', '06:30')]).get(TODAY)).toBe(7.5);
    expect(sleepByDay([night('23:30', '05:30'), { start: at(TODAY, '14:00'), end: at(TODAY, '15:30') }]).get(TODAY)).toBe(7.5);
  });
  it('name the apps that recorded them', () => {
    const a = { ...night('23:00', '02:00'), app: 'Google Fit' };
    expect([...sleepAppsByDay([a, { ...night('02:10', '06:00'), start: at(TODAY, '02:10'), app: 'Google Fit' }, { ...a, app: 'boAt' }])]).toEqual([[TODAY, ['Google Fit', 'boAt']]]);
  });
  it('leave out scraps and broken spans', () => {
    expect(sleepByDay([{ start: at(TODAY, '13:00'), end: at(TODAY, '13:20') }, { start: at(TODAY, '08:00'), end: at(TODAY, '07:00') }]).size).toBe(0);
  });
});
