import { describe, expect, it } from 'vitest';
import { ARCHETYPES, TARGET_BODY_FAT_LIMITS, analyzeBody, bmi, bmiBodyFat, bodyFatBand, composition, ffmi, goalFromArchetype, healthyWeightRange, leanForFfmi, musclePotential, navyBodyFat, resolveGoal, validateProfile } from './body';
import { CALORIE_FLOOR, bmrKatch, bmrMifflin, estimateTdee, macrosFor, nutritionTargets, phaseCalories } from './energy';
import { makeProfile } from './testkit';
import type { Experience, Pace, PhaseType, Sex } from './types';

describe('body maths', () => {
  it('matches hand-computed values', () => {
    expect(bmi(80, 180)).toBeCloseTo(24.69, 2);
    expect(composition(80, 15)).toEqual({ weightKg: 80, bodyFatPct: 15, fatKg: 12, leanKg: 68 });
    expect(ffmi(68, 180)).toBeCloseTo(20.99, 2);
    expect(leanForFfmi(ffmi(61.3, 171), 171)).toBeCloseTo(61.3, 9);
    expect(bmrMifflin({ sex: 'male', age: 30, heightCm: 180, weightKg: 80 })).toBe(1780);
    expect(bmrMifflin({ sex: 'female', age: 30, heightCm: 165, weightKg: 60 })).toBeCloseTo(1320.25, 2);
    expect(bmrKatch(68)).toBeCloseTo(1838.8, 5);
    // 495 / (1.0324 − 0.19077·log10(47) + 0.15456·log10(178)) − 450
    expect(navyBodyFat({ sex: 'male', heightCm: 178, neckCm: 38, waistCm: 85 })).toBeCloseTo(16.4, 1);
    // 495 / (1.29579 − 0.35004·log10(74 + 98 − 33) + 0.221·log10(165)) − 450
    expect(navyBodyFat({ sex: 'female', heightCm: 165, neckCm: 33, waistCm: 74, hipsCm: 98 })).toBeCloseTo(27.9, 1);
    expect(bmiBodyFat('male', 30, 25)).toBeCloseTo(20.7, 5);
  });
  it('rejects unusable tape numbers', () => {
    expect(navyBodyFat({ sex: 'male', heightCm: 178, neckCm: 40, waistCm: 40 })).toBeNull();
    expect(navyBodyFat({ sex: 'female', heightCm: 165, neckCm: 33, waistCm: 74 })).toBeNull();
  });
  it('bands body fat', () => {
    expect(bodyFatBand('male', 5)).toBe('essential');
    expect(bodyFatBand('male', 12)).toBe('athlete');
    expect(bodyFatBand('male', 16)).toBe('fit');
    expect(bodyFatBand('female', 28)).toBe('average');
    expect(bodyFatBand('female', 35)).toBe('high');
  });
  it('estimates muscle potential that falls with experience and age', () => {
    const p = (experience: Experience, age = 28) => musclePotential({ sex: 'male', age, heightCm: 178, leanKg: 62, experience });
    expect(p('beginner').remainingKg).toBeGreaterThan(p('intermediate').remainingKg);
    expect(p('intermediate').remainingKg).toBeGreaterThan(p('advanced').remainingKg);
    expect(p('beginner', 55).remainingKg).toBeLessThan(p('beginner').remainingKg);
    expect(musclePotential({ sex: 'male', age: 28, heightCm: 178, leanKg: 90, experience: 'beginner' }).remainingKg).toBe(0);
    expect(p('beginner').monthlyRateKg).toBeGreaterThan(0.5);
    expect(p('beginner').monthlyRateKg).toBeLessThan(1.2);
  });
  it('has six sane archetypes per sex', () => {
    for (const sex of ['male', 'female'] as Sex[]) {
      expect(ARCHETYPES[sex].map((a) => a.id)).toEqual(['toned', 'lean', 'athletic', 'muscular', 'shredded', 'powerful']);
      for (const a of ARCHETYPES[sex]) {
        expect(a.bodyFatPct).toBeGreaterThanOrEqual(TARGET_BODY_FAT_LIMITS[sex].min);
        expect(a.bodyFatPct).toBeLessThanOrEqual(TARGET_BODY_FAT_LIMITS[sex].max);
      }
    }
  });
});

describe('goal resolution', () => {
  const profile = makeProfile({ weightKg: 92, bodyFatPct: 28 });
  it('leaves a sensible goal untouched', () => {
    const t = resolveGoal(profile, goalFromArchetype(profile, 'lean'));
    expect(t.adjusted).toBe(false);
    expect(t.target.weightKg).toBeCloseTo(t.target.leanKg / (1 - t.target.bodyFatPct / 100), 6);
    expect(t.fatChangeKg).toBeLessThan(0);
  });
  it('clamps impossible muscle, unsafe leanness and underweight outcomes', () => {
    const big = resolveGoal(profile, { ...goalFromArchetype(profile, 'lean'), targetLeanGainKg: 40 });
    expect(big.adjusted).toBe(true);
    expect(big.leanChangeKg).toBeLessThan(15);
    const lean = resolveGoal(profile, { ...goalFromArchetype(profile, 'lean'), targetBodyFatPct: 4 });
    expect(lean.target.bodyFatPct).toBe(8);
    expect(lean.notes.length).toBeGreaterThan(0);
    const slight = makeProfile({ sex: 'female', heightCm: 172, weightKg: 52, bodyFatPct: 24 });
    const under = resolveGoal(slight, { archetype: 'custom', targetBodyFatPct: 17, targetLeanGainKg: 0, focus: [], emphasis: 'aesthetic', pace: 'steady' });
    expect(bmi(under.target.weightKg, 172)).toBeGreaterThanOrEqual(18.49);
    expect(under.adjusted).toBe(true);
    const already = resolveGoal(makeProfile({ bodyFatPct: 10, weightKg: 72 }), { archetype: 'custom', targetBodyFatPct: 15, targetLeanGainKg: 0, focus: [], emphasis: 'aesthetic', pace: 'steady' });
    expect(already.target.bodyFatPct).toBe(10);
  });
  it('validates profiles', () => {
    expect(validateProfile(profile).filter((i) => i.severity === 'blocker')).toEqual([]);
    expect(validateProfile(makeProfile({ age: 16 })).some((i) => i.field === 'age' && i.severity === 'blocker')).toBe(true);
    expect(validateProfile(makeProfile({ weekdays: [0, 0, 2] })).some((i) => i.field === 'weekdays')).toBe(true);
    expect(validateProfile(makeProfile({ age: 70 })).some((i) => i.severity === 'caution')).toBe(true);
    expect(validateProfile(makeProfile({ limitations: ['knee'] })).some((i) => i.field === 'limitations')).toBe(true);
    const range = healthyWeightRange(178);
    expect(range.minKg).toBeCloseTo(58.6, 1);
    expect(range.maxKg).toBeCloseTo(78.9, 1);
    expect(analyzeBody(profile).band).toBe('high');
  });
});

describe('energy and macros across a grid', () => {
  it('never breaks a safety rule', () => {
    const phases: PhaseType[] = ['cut', 'build', 'recomp', 'maintain'];
    const paces: Pace[] = ['relaxed', 'steady', 'aggressive'];
    const exps: Experience[] = ['beginner', 'intermediate', 'advanced'];
    let n = 0;
    for (const sex of ['male', 'female'] as Sex[])
      for (const age of [20, 35, 50, 70])
        for (const weightKg of [50, 65, 80, 100, 130])
          for (const bodyFatPct of [10, 18, 26, 34, 45])
            for (const phase of phases)
              for (const pace of paces)
                for (const experience of exps) {
                  const profile = makeProfile({ sex, age, weightKg, bodyFatPct, experience, heightCm: sex === 'male' ? 178 : 165 });
                  const body = composition(weightKg, bodyFatPct);
                  const tdee = estimateTdee(profile, body);
                  const d = phaseCalories({ phase, tdee, body, sex, experience, pace, targetBodyFatPct: 15 });
                  n++;
                  expect(Number.isFinite(d.kcal) && d.kcal > 0).toBe(true);
                  if (phase === 'cut' || phase === 'recomp') {
                    expect(d.kcal).toBeGreaterThanOrEqual(Math.min(CALORIE_FLOOR[sex], Math.round(tdee / 10) * 10));
                    expect(d.weeklyRatePct).toBeGreaterThanOrEqual(-1.05);
                  }
                  if (phase === 'cut' && !d.floorApplied) expect(d.deltaKcal).toBeLessThanOrEqual(5);
                  if (phase === 'build') expect(d.deltaKcal).toBeGreaterThanOrEqual(145);
                  const m = macrosFor({ phase, kcal: d.kcal, body });
                  expect(Math.abs(4 * m.proteinG + 4 * m.carbsG + 9 * m.fatG - d.kcal)).toBeLessThanOrEqual(30);
                  expect(m.carbsG).toBeGreaterThanOrEqual(0);
                  expect((m.fatG * 9) / d.kcal).toBeGreaterThanOrEqual(0.18);
                  expect(m.proteinG / weightKg).toBeLessThanOrEqual(3.2);
                }
    expect(n).toBeGreaterThan(5000);
  });
  it('builds complete targets', () => {
    const profile = makeProfile();
    const t = nutritionTargets(profile, composition(82, 22), 'cut', 'steady');
    expect(t.bmr).toBeLessThan(t.tdee);
    expect(t.deltaKcal).toBeLessThan(-250);
    expect(t.proteinG).toBeGreaterThanOrEqual(150);
    expect(t.waterMl).toBe(2900);
    expect(t.fiberG).toBeGreaterThanOrEqual(25);
  });
});
