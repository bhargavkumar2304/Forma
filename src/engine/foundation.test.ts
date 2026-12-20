import { describe, expect, it } from 'vitest';
import { addDays, dayNumber, diffDays, eachDay, formatDay, formatDayLong, fromDayNumber, isIsoDate, startOfWeek, todayIso, weekdayOf, weeksBetween } from './dates';
import { FOCUS_AREAS, FOCUS_INFO, MUSCLE_INFO, MUSCLES, emptyMuscleRecord } from './muscles';
import { createRng, hashString, mixSeed } from './rng';
import { cmToFeetInches, feetInchesToCm, formatClock, formatDuration, formatHeight, formatWeight, kgToLb, lbToKg, loadStepKg, parseWeight, roundTo, snapLoadKg } from './units';

describe('dates', () => {
  it('round-trips day numbers', () => {
    for (const d of ['1970-01-01', '2000-02-29', '2026-12-26', '2027-01-01', '2028-02-29']) {
      expect(fromDayNumber(dayNumber(d))).toBe(d);
    }
  });
  it('knows weekdays with Monday = 0', () => {
    expect(weekdayOf('2026-12-26')).toBe(5); // Saturday
    expect(weekdayOf('2026-12-28')).toBe(0); // Monday
    expect(weekdayOf('1970-01-01')).toBe(3); // Thursday
    expect(weekdayOf('1969-12-28')).toBe(6); // Sunday, before the epoch
  });
  it('adds days across month, year and DST boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31');
    expect(diffDays('2026-03-01', '2026-11-30')).toBe(274);
  });
  it('finds week starts and week counts', () => {
    expect(startOfWeek('2026-12-26')).toBe('2026-12-21');
    expect(startOfWeek('2026-12-21')).toBe('2026-12-21');
    expect(weeksBetween('2026-12-21', '2026-12-27')).toBe(0);
    expect(weeksBetween('2026-12-21', '2026-12-28')).toBe(1);
    expect(weeksBetween('2026-12-21', '2026-12-20')).toBe(-1);
  });
  it('lists and validates days', () => {
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(eachDay('2027-01-02', '2026-12-30')).toEqual([]);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-2-3')).toBe(false);
    expect(isIsoDate('2026-02-03')).toBe(true);
    expect(todayIso(new Date(2026, 11, 26, 23, 59))).toBe('2026-12-26');
  });
  it('formats days', () => {
    expect(formatDay('2026-12-26')).toBe('26 Dec');
    expect(formatDay('2026-01-05', true)).toBe('5 Jan 2026');
    expect(formatDayLong('2026-12-26')).toBe('Sat 26 Dec');
  });
});

describe('muscles', () => {
  it('has metadata for every muscle and every muscle belongs to a focus area', () => {
    for (const m of MUSCLES) expect(MUSCLE_INFO[m].label.length).toBeGreaterThan(2);
    const covered = new Set(FOCUS_AREAS.flatMap((a) => FOCUS_INFO[a].muscles));
    for (const m of MUSCLES) expect(covered.has(m)).toBe(true);
    for (const a of FOCUS_AREAS) for (const m of FOCUS_INFO[a].muscles) expect(MUSCLE_INFO[m].area).toBe(a);
    expect(Object.values(emptyMuscleRecord()).every((v) => v === 0)).toBe(true);
    expect(Object.keys(emptyMuscleRecord())).toHaveLength(MUSCLES.length);
  });
});

describe('rng', () => {
  it('is deterministic and roughly uniform', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seq = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seq);
    const r = createRng(mixSeed(7, 'x'));
    let sum = 0;
    for (let i = 0; i < 20000; i++) sum += r.next();
    expect(sum / 20000).toBeGreaterThan(0.48);
    expect(sum / 20000).toBeLessThan(0.52);
    expect(hashString('forma')).toBe(hashString('forma'));
    expect(hashString('forma')).not.toBe(hashString('formb'));
  });
  it('shuffles without losing items and picks members', () => {
    const r = createRng(1);
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(r.shuffle(items).sort((x, y) => x - y)).toEqual(items);
    for (let i = 0; i < 50; i++) expect(items).toContain(r.pick(items));
    expect(() => r.pick([])).toThrow();
  });
});

describe('units', () => {
  it('converts weight and height both ways', () => {
    expect(kgToLb(100)).toBeCloseTo(220.462, 2);
    expect(lbToKg(kgToLb(73.2))).toBeCloseTo(73.2, 9);
    expect(cmToFeetInches(178)).toEqual({ feet: 5, inches: 10 });
    expect(cmToFeetInches(182.5)).toEqual({ feet: 6, inches: 0 });
    expect(feetInchesToCm(6, 0)).toBeCloseTo(182.88, 2);
    expect(parseWeight(180, 'imperial')).toBeCloseTo(81.647, 2);
  });
  it('formats for display', () => {
    expect(formatWeight(82.44, 'metric')).toBe('82.4 kg');
    expect(formatWeight(82.44, 'imperial')).toBe('181.7 lb');
    expect(formatHeight(178, 'imperial')).toBe('5′10″');
    expect(formatHeight(178.4, 'metric')).toBe('178 cm');
    expect(formatClock(125)).toBe('2:05');
    expect(formatClock(-3)).toBe('0:00');
    expect(formatDuration(42 * 60)).toBe('42 min');
    expect(formatDuration(65 * 60)).toBe('1 h 05 min');
  });
  it('snaps loads to real increments', () => {
    expect(roundTo(21.3, 2.5)).toBe(22.5);
    expect(snapLoadKg(21.3, loadStepKg('barbell', 'metric'))).toBe(22.5);
    expect(snapLoadKg(0.4, loadStepKg('dumbbell', 'metric'))).toBe(2);
    expect(kgToLb(snapLoadKg(30, loadStepKg('barbell', 'imperial')))).toBeCloseTo(65, 5);
  });
});
