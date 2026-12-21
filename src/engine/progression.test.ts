import { describe, expect, it } from 'vitest';
import { goalFromArchetype } from './body';
import { initialChainLevels } from './chains';
import { getExercise } from './exercises';
import { buildProgram } from './program';
import { chainUpdates, detectRecords, epley, exerciseHistory, prescribeSession, prescribeSlot, startingLoadKg, workoutVolumeKg, type PrescribeContext } from './progression';
import { makeProfile } from './testkit';
import type { ExerciseSlot, SetLog, WorkoutLog } from './types';

const gym = makeProfile({ equipment: ['barbell', 'rack', 'bench', 'dumbbells', 'pullupBar', 'cable', 'machines'], daysPerWeek: 4, sessionMinutes: 60 });
const slot = (exerciseId: string, over: Partial<ExerciseSlot> = {}): ExerciseSlot => ({ id: 's:0', exerciseId, pattern: getExercise(exerciseId).pattern, role: 'main', sets: 3, reps: [8, 12], rir: 2, restSec: 120, ...over });
const sets = (n: number, reps: number, weightKg?: number): SetLog[] => Array.from({ length: n }, () => ({ reps, weightKg, done: true }));
const workout = (date: string, exerciseId: string, s: SetLog[], slotId = 's:0'): WorkoutLog => ({ id: date, date, sessionId: 'x', name: 'X', startedAt: 0, finishedAt: 1, exercises: [{ exerciseId, slotId, sets: s }] });
const ctx = (over: Partial<PrescribeContext> = {}): PrescribeContext => ({ profile: gym, bodyWeightKg: 82, workouts: [], chainLevels: initialChainLevels(gym), swaps: {}, units: 'metric', deload: false, ...over });

describe('loads', () => {
  it('estimates one-rep maxes', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 10)).toBeCloseTo(133.3, 1);
    expect(epley(0, 10)).toBe(0);
  });
  it('scales starting loads by sex, experience and body fat', () => {
    const bench = getExercise('barbell-bench-press');
    const beginner = startingLoadKg(bench, gym, 'metric')!;
    expect(beginner).toBeGreaterThanOrEqual(20);
    expect(beginner % 2.5).toBe(0);
    expect(startingLoadKg(bench, { ...gym, experience: 'advanced' }, 'metric')!).toBeGreaterThan(beginner);
    expect(startingLoadKg(bench, { ...gym, sex: 'female' }, 'metric')!).toBeLessThanOrEqual(beginner);
    expect(startingLoadKg(bench, { ...gym, weightKg: 130, bodyFatPct: 45 }, 'metric')!).toBeLessThan(startingLoadKg(bench, { ...gym, weightKg: 130, bodyFatPct: 15 }, 'metric')!);
    expect(startingLoadKg(getExercise('push-up'), gym, 'metric')).toBeUndefined();
    const lb = startingLoadKg(getExercise('dumbbell-curl'), gym, 'imperial')!;
    expect(Math.abs(lb / 0.45359237 / 5 - Math.round(lb / 0.45359237 / 5))).toBeLessThan(1e-6);
  });
});

describe('double progression with weights', () => {
  const s = slot('barbell-bench-press');
  it('calibrates the first time', () => {
    const p = prescribeSlot(s, ctx());
    expect(p.basis).toBe('calibrate');
    expect(p.sets).toHaveLength(3);
    expect(p.sets[0]?.weightKg).toBeGreaterThanOrEqual(20);
    expect(p.message).toMatch(/First time/);
  });
  it('adds a rep, then load, and backs off when it is too heavy', () => {
    const build = prescribeSlot(s, ctx({ workouts: [workout('2026-01-05', s.exerciseId, [{ reps: 10, weightKg: 60, done: true }, { reps: 9, weightKg: 60, done: true }, { reps: 8, weightKg: 60, done: true }])] }));
    expect(build.basis).toBe('build');
    expect(build.sets[0]).toEqual({ reps: 10, weightKg: 60 });
    expect(build.warmupSets.map((x) => x.weightKg)).toEqual([30, 45]);
    const up = prescribeSlot(s, ctx({ workouts: [workout('2026-01-05', s.exerciseId, sets(3, 12, 60))] }));
    expect(up.basis).toBe('progress');
    expect(up.sets[0]).toEqual({ reps: 8, weightKg: 62.5 });
    expect(up.last?.date).toBe('2026-01-05');
    const down = prescribeSlot(s, ctx({ workouts: [workout('2026-01-05', s.exerciseId, sets(3, 5, 60))] }));
    expect(down.basis).toBe('regress');
    expect(down.sets[0]?.weightKg).toBe(55);
  });
  it('keeps small lifts to small jumps', () => {
    const curl = slot('dumbbell-curl', { role: 'accessory', reps: [10, 15] });
    const up = prescribeSlot(curl, ctx({ workouts: [workout('2026-01-05', 'dumbbell-curl', sets(3, 15, 8))] }));
    expect(up.sets[0]?.weightKg).toBe(10);
    expect(up.warmupSets).toEqual([]);
  });
  it('deloads lighter and shorter', () => {
    const d = prescribeSlot(slot('barbell-bench-press', { sets: 4 }), ctx({ deload: true, workouts: [workout('2026-01-05', s.exerciseId, sets(4, 10, 60))] }));
    expect(d.basis).toBe('deload');
    expect(d.sets).toHaveLength(3);
    expect(d.sets[0]?.weightKg).toBe(55);
  });
});

describe('bodyweight progressions', () => {
  const home = makeProfile({ equipment: [], baseline: { pushups: 8 } });
  const levels = initialChainLevels(home);
  const s = slot('push-up', { reps: [9, 15] });
  it('graduates up a chain and reports the new move', () => {
    expect(levels.pushup).toBe(4);
    const done = [{ exerciseId: 'push-up', slotId: 's:0', sets: sets(3, 15) }];
    const up = chainUpdates(done, null, levels, home);
    expect(up.pushup).toBe(5);
    const p = prescribeSlot(s, ctx({ profile: home, chainLevels: { ...levels, ...up }, workouts: [workout('2026-01-05', 'push-up', sets(3, 15))] }));
    expect(['diamond-push-up', 'decline-push-up']).toContain(p.exerciseId);
    expect(p.basis).toBe('progress');
    expect(p.message).toMatch(/New step unlocked/);
    expect(chainUpdates([{ exerciseId: 'push-up', sets: sets(3, 12) }], null, levels, home)).toEqual({});
    expect(chainUpdates([{ exerciseId: 'push-up', sets: sets(3, 2) }], null, levels, home).pushup).toBe(3);
  });
  it('builds reps and holds', () => {
    const p = prescribeSlot(s, ctx({ profile: home, chainLevels: levels, workouts: [workout('2026-01-05', 'push-up', sets(3, 10))] }));
    expect(p.basis).toBe('build');
    expect(p.sets[0]).toEqual({ reps: 11 });
    const plank = prescribeSlot(slot('plank', { role: 'core', reps: [30, 60] }), ctx({ profile: home, chainLevels: { ...levels, plank: 2 }, workouts: [workout('2026-01-05', 'plank', [{ seconds: 40, done: true }, { seconds: 35, done: true }])] }));
    expect(plank.sets[0]).toEqual({ seconds: 45 });
  });
  it('honours swaps and never doubles a move within a session', () => {
    const p = prescribeSlot(s, ctx({ profile: home, chainLevels: levels, swaps: { 's:0': 'bench-dip' } }));
    expect(p.exerciseId).toBe('bench-dip');
    const program = buildProgram(home, goalFromArchetype(home, 'athletic'), 'recomp');
    for (const session of program.sessions) {
      const ids = prescribeSession(session, ctx({ profile: home, chainLevels: { ...levels, pushup: 6, squat: 4, 'single-leg': 5 } })).map((x) => x.exerciseId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('records and stats', () => {
  it('finds records but not on a first session', () => {
    const history = [workout('2026-01-05', 'barbell-bench-press', sets(3, 8, 60))];
    expect(detectRecords([{ exerciseId: 'barbell-bench-press', sets: sets(3, 8, 60) }], [], '2026-01-07')).toEqual([]);
    expect(detectRecords([{ exerciseId: 'barbell-bench-press', sets: sets(3, 8, 62.5) }], history, '2026-01-07')).toEqual([{ exerciseId: 'barbell-bench-press', kind: 'weight', value: 62.5, previous: 60, date: '2026-01-07' }]);
    expect(detectRecords([{ exerciseId: 'barbell-bench-press', sets: sets(3, 10, 60) }], history, '2026-01-07')[0]?.kind).toBe('e1rm');
    expect(detectRecords([{ exerciseId: 'push-up', sets: sets(2, 14) }], [workout('2026-01-05', 'push-up', sets(2, 12))], '2026-01-07')[0]).toMatchObject({ kind: 'reps', value: 14, previous: 12 });
    expect(detectRecords([{ exerciseId: 'barbell-bench-press', sets: sets(3, 8, 60) }], history, '2026-01-07')).toEqual([]);
  });
  it('summarises volume and history', () => {
    const w1 = workout('2026-01-05', 'barbell-bench-press', sets(3, 10, 60));
    expect(workoutVolumeKg(w1, 80)).toBe(1800);
    expect(workoutVolumeKg(workout('2026-01-05', 'push-up', sets(2, 10)), 80)).toBeGreaterThan(800);
    const h = exerciseHistory([w1, workout('2026-01-08', 'barbell-bench-press', sets(3, 8, 65))], 'barbell-bench-press');
    expect(h.map((x) => x.weightKg)).toEqual([60, 65]);
    expect(h[0]?.e1rm).toBe(80);
  });
});
