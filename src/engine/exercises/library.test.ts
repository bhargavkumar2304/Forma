import { describe, expect, it } from 'vitest';
import type { EquipmentId, Exercise, Limitation, Pattern } from '../types';
import { CHAINS, EXERCISES, chainExercises, hasEquipmentFor, stressesLimitation } from './index';
import { PATTERNS, validateExercises } from './validate';

/** The equipment situations the planner must always be able to serve. */
export const SITUATIONS: Record<string, EquipmentId[]> = {
  nothing: [],
  minimal: ['bands', 'pullupBar'],
  dumbbells: ['dumbbells'],
  dumbbellsBench: ['dumbbells', 'bench'],
  kettlebell: ['kettlebell'],
  homeGym: ['barbell', 'rack', 'bench', 'dumbbells', 'pullupBar'],
  fullGym: ['barbell', 'rack', 'bench', 'dumbbells', 'kettlebell', 'cable', 'machines', 'pullupBar', 'dipStation', 'bands'],
};

const available = (eq: EquipmentId[], pattern: Pattern): Exercise[] => EXERCISES.filter((e) => e.pattern === pattern && hasEquipmentFor(e, eq));

describe('exercise library', () => {
  it('passes every structural rule', () => {
    expect(validateExercises(EXERCISES, CHAINS)).toEqual([]);
  });

  it('is large and covers every pattern', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(220);
    for (const p of PATTERNS) expect(EXERCISES.some((e) => e.pattern === p), p).toBe(true);
  });

  it('offers every training pattern in every equipment situation, with a beginner option', () => {
    const always: Pattern[] = ['hPush', 'vPush', 'hPull', 'vPull', 'squat', 'lunge', 'hinge', 'bridge', 'kneeFlex', 'calf', 'lateralRaise', 'triceps', 'curl', 'rearDelt', 'coreStab', 'coreFlex', 'coreRot', 'backExt', 'cardio', 'mobility'];
    for (const [name, eq] of Object.entries(SITUATIONS)) {
      for (const p of always) {
        const list = available(eq, p);
        expect(list.length, `${name}/${p}`).toBeGreaterThan(0);
        expect(list.some((e) => e.level <= 2), `${name}/${p} beginner option`).toBe(true);
      }
    }
  });

  it('always has an alternative that spares a sore joint on the big patterns', () => {
    const checks: Array<[Pattern[], Limitation]> = [
      [['hPush'], 'wrist'],
      [['hPush', 'fly'], 'shoulder'],
      [['hinge', 'bridge'], 'knee'],
      [['squat', 'lunge', 'bridge'], 'lowerBack'],
      [['hPull'], 'lowerBack'],
      [['coreStab'], 'lowerBack'],
      [['coreFlex'], 'neck'],
      [['cardio'], 'knee'],
    ];
    for (const [name, eq] of Object.entries(SITUATIONS)) {
      for (const [patterns, joint] of checks) {
        const ok = patterns.some((p) => available(eq, p).some((e) => !stressesLimitation(e, [joint])));
        expect(ok, `${name}: ${patterns.join('/')} without ${joint}`).toBe(true);
      }
    }
  });

  it('keeps chains ordered and usable with no equipment where promised', () => {
    for (const id of ['pushup', 'row', 'squat', 'single-leg', 'bridge', 'plank', 'leg-raise']) {
      const steps = chainExercises(id);
      expect(steps.length, id).toBeGreaterThanOrEqual(3);
      const first = steps[0];
      expect(first?.chain?.step).toBe(1);
    }
    // The reference app had no pulling at all: FORMA must offer rows with nothing but a towel and a table.
    expect(chainExercises('row').filter((e) => e.equipment.length === 0).length).toBeGreaterThanOrEqual(2);
  });
});
