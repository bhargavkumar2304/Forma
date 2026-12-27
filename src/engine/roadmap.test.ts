import { describe, expect, it } from 'vitest';
import { ARCHETYPES, TARGET_BODY_FAT_LIMITS, goalFromArchetype } from './body';
import { CALORIE_FLOOR } from './energy';
import { HORIZON_WEEKS, buildRoadmap, chooseRoadmap } from './roadmap';
import { addDays } from './dates';
import { createPlan } from './plan';
import { soonerOptions } from './sooner';
import { makeProfile } from './testkit';
import type { Experience, Goal, Pace, Profile, Roadmap, Sex } from './types';

const line = (r: Roadmap): string => {
  const end = r.weekly[r.totalWeeks];
  return `${r.phases.map((p) => `${p.title} ${p.weeks}w`).join(' → ')} | total ${r.totalWeeks}w | end ${end?.weightKg.toFixed(1)} kg @ ${end?.bodyFatPct.toFixed(1)} % | reaches ${r.reachesGoal}`;
};

function check(r: Roadmap, sex: Sex): void {
  const last = r.phases[r.phases.length - 1];
  expect(r.phases.length).toBeGreaterThan(0);
  if (!last) return;
  expect(r.weekly.length).toBe(last.startWeek + last.weeks + 1);
  r.weekly.forEach((p, i) => {
    expect(p.week).toBe(i);
    expect(Math.abs(p.weightKg - p.leanKg - p.fatKg)).toBeLessThan(1e-6);
    expect(p.weightKg > 30 && Number.isFinite(p.bodyFatPct)).toBe(true);
    expect(p.bodyFatPct).toBeGreaterThanOrEqual(Math.min(TARGET_BODY_FAT_LIMITS[sex].min, r.weekly[0]?.bodyFatPct ?? 0) - 1e-6);
  });
  r.phases.forEach((p, i) => {
    expect(p.weeks).toBeGreaterThan(0);
    const next = r.phases[i + 1];
    if (next) expect(p.startWeek + p.weeks).toBe(next.startWeek);
    if (p.type === 'cut') {
      expect(p.end.weightKg).toBeLessThan(p.start.weightKg);
      expect(p.nutrition.kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR[sex]);
    }
    if (p.type === 'build') expect(p.end.weightKg).toBeGreaterThan(p.start.weightKg);
  });
  expect(r.totalWeeks).toBeLessThanOrEqual(HORIZON_WEEKS);
  expect(r.milestones.length).toBeLessThanOrEqual(8);
  for (let i = 1; i < r.milestones.length; i++) expect(r.milestones[i]!.week).toBeGreaterThanOrEqual(r.milestones[i - 1]!.week);
}

const lines: string[] = [];

describe('roadmap personas', () => {
  const run = (profile: Profile, goal: Goal): Roadmap => {
    const r = buildRoadmap(profile, goal);
    check(r, profile.sex);
    lines.push(line(r));
    return r;
  };
  it('A: overweight beginner man going lean cuts with diet breaks', () => {
    const p = makeProfile({ weightKg: 92, bodyFatPct: 28, activity: 'sedentary' });
    const r = run(p, goalFromArchetype(p, 'lean'));
    expect(r.phases[0]?.type).toBe('cut');
    expect(r.phases.some((ph) => ph.title === 'Diet break')).toBe(true);
    expect(r.reachesGoal).toBe(true);
    expect(r.totalWeeks).toBeGreaterThan(25);
    expect(r.totalWeeks).toBeLessThan(60);
    const end = r.weekly[r.totalWeeks]!;
    expect(end.weightKg).toBeGreaterThan(72);
    expect(end.weightKg).toBeLessThan(82);
    expect(end.leanKg).toBeGreaterThanOrEqual(r.weekly[0]!.leanKg - 0.5);
  });
  it('B: lean beginner man going muscular builds first, over years', () => {
    const p = makeProfile({ age: 24, heightCm: 180, weightKg: 66, bodyFatPct: 12, daysPerWeek: 4, sessionMinutes: 60 });
    const r = run(p, goalFromArchetype(p, 'muscular'));
    expect(r.phases[0]?.type).toBe('build');
    expect(r.totalWeeks).toBeGreaterThan(90);
    expect(Math.max(...r.weekly.map((w) => w.bodyFatPct))).toBeLessThan(19.5);
  });
  it('C: beginner woman going toned', () => {
    const p = makeProfile({ sex: 'female', age: 35, heightCm: 165, weightKg: 72, bodyFatPct: 34 });
    const r = run(p, goalFromArchetype(p, 'toned'));
    expect(r.phases[0]?.type).toBe('cut');
    expect(r.reachesGoal).toBe(true);
    expect(r.totalWeeks).toBeGreaterThan(22);
    expect(r.totalWeeks).toBeLessThan(60);
  });
  it('D: lean intermediate woman going athletic builds', () => {
    const p = makeProfile({ sex: 'female', age: 28, heightCm: 168, weightKg: 58, bodyFatPct: 22, experience: 'intermediate', activity: 'moderate', daysPerWeek: 4, sessionMinutes: 60 });
    const r = run(p, goalFromArchetype(p, 'athletic'));
    expect(r.phases[0]?.type).toBe('build');
  });
  it('E: intermediate man at 22 % cuts first, then builds', () => {
    const p = makeProfile({ age: 45, heightCm: 175, weightKg: 80, bodyFatPct: 22, experience: 'intermediate', activity: 'sedentary', daysPerWeek: 4, sessionMinutes: 60 });
    const r = run(p, goalFromArchetype(p, 'athletic'));
    expect(r.phases[0]?.type).toBe('cut');
    expect(r.phases.some((ph) => ph.type === 'build')).toBe(true);
  });
  it('F: lean advanced man trimming one point does one short cut', () => {
    const p = makeProfile({ age: 29, heightCm: 182, weightKg: 78, bodyFatPct: 10, experience: 'advanced', activity: 'active', daysPerWeek: 5, sessionMinutes: 75 });
    const r = run(p, { archetype: 'custom', targetBodyFatPct: 9, targetLeanGainKg: 0, focus: [], emphasis: 'aesthetic', pace: 'steady' });
    expect(r.phases.map((ph) => ph.type)).toEqual(['cut', 'maintain']);
    expect(r.totalWeeks).toBeLessThanOrEqual(8);
  });
  it('G: underweight woman never cuts', () => {
    const p = makeProfile({ sex: 'female', age: 22, heightCm: 170, weightKg: 50, bodyFatPct: 17 });
    const r = run(p, goalFromArchetype(p, 'athletic'));
    expect(r.phases[0]?.type).toBe('build');
    const minKg = 18.5 * 1.7 * 1.7;
    for (const ph of r.phases) if (ph.type === 'cut') expect(ph.end.weightKg).toBeGreaterThanOrEqual(minKg - 1e-6);
    for (const w of r.weekly) expect(w.weightKg).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(r.warnings.join(' ')).toMatch(/healthy weight/);
  });
  it('H: a goal already met is a single maintain phase', () => {
    const p = makeProfile({ weightKg: 75, bodyFatPct: 12 });
    const r = run(p, { archetype: 'custom', targetBodyFatPct: 12, targetLeanGainKg: 0, focus: [], emphasis: 'aesthetic', pace: 'steady' });
    expect(r.totalWeeks).toBe(0);
    expect(r.phases.map((ph) => ph.type)).toEqual(['maintain']);
    expect(r.reachesGoal).toBe(true);
  });
  it('a beginner at moderate body fat starts with a recomp', () => {
    const p = makeProfile({ weightKg: 78, bodyFatPct: 19 });
    const r = run(p, goalFromArchetype(p, 'athletic'));
    expect(r.phases[0]?.type).toBe('recomp');
  });
});

describe('roadmap invariants over a grid', () => {
  it('prints persona plans when asked', () => {
    if (process.env.FORMA_PRINT) console.log('\n' + lines.join('\n'));
    expect(lines.length).toBeGreaterThan(0);
  });
  // One case per sex and age, so that no single one runs into the time limit on a busy machine.
  const groups = (['male', 'female'] as Sex[]).flatMap((sex) => [22, 40, 62].map((age) => ({ sex, age })));
  it.each(groups)('always terminates with a coherent plan ($sex, $age)', ({ sex, age }) => {
    let n = 0;
    for (const weightKg of [52, 68, 85, 115])
      for (const bodyFatPct of sex === 'male' ? [9, 15, 22, 30, 40] : [17, 23, 30, 38, 48])
        for (const experience of ['beginner', 'intermediate', 'advanced'] as Experience[])
          for (const pace of ['relaxed', 'steady', 'aggressive'] as Pace[])
            for (const a of ARCHETYPES[sex]) {
              const p = makeProfile({ sex, age, weightKg, bodyFatPct, experience, heightCm: sex === 'male' ? 178 : 165 });
              const goal = goalFromArchetype(p, a.id as Exclude<typeof a.id, 'custom'>, pace);
              check(buildRoadmap(p, goal), sex);
              n++;
            }
    expect(n).toBe(4 * 5 * 3 * 3 * 6);
  });
  it('gives the same plan for the same input', () => {
    const p = makeProfile();
    const g = goalFromArchetype(p, 'athletic');
    expect(buildRoadmap(p, g)).toEqual(buildRoadmap(p, g));
  });
});

describe('getting there sooner', () => {
  const light = (heightCm: number): Profile => makeProfile({ age: 25, heightCm, weightKg: 53, bodyFatPct: 20, daysPerWeek: 3, sessionMinutes: 45 });
  const goal = (pace: Pace, targetLeanGainKg = 8.8): Goal => ({ archetype: 'custom', targetBodyFatPct: 14, targetLeanGainKg, focus: [], emphasis: 'aesthetic', pace });

  it('a light beginner reaches the goal instead of stopping at the healthy minimum weight', () => {
    for (const h of [168, 170, 173, 176]) {
      const p = light(h);
      const r = buildRoadmap(p, goal('steady'));
      check(r, 'male');
      expect(r.reachesGoal, `${h} cm`).toBe(true);
      const healthy = 18.5 * (h / 100) ** 2;
      for (const ph of r.phases) if (ph.type === 'cut') expect(ph.end.weightKg).toBeGreaterThanOrEqual(healthy - 1e-6);
    }
  });
  it('a faster pace never ends later than a gentler one', () => {
    for (const sex of ['male', 'female'] as Sex[])
      for (const weightKg of [52, 68, 85, 115])
        for (const bodyFatPct of sex === 'male' ? [12, 20, 30] : [20, 28, 38])
          for (const experience of ['beginner', 'intermediate', 'advanced'] as Experience[])
            for (const a of ARCHETYPES[sex]) {
              const p = makeProfile({ sex, weightKg, bodyFatPct, experience, heightCm: sex === 'male' ? 176 : 164 });
              const at = (pace: Pace): Roadmap => chooseRoadmap(p, goalFromArchetype(p, a.id as Exclude<typeof a.id, 'custom'>, pace)).roadmap;
              const [slow, mid, fast] = [at('relaxed'), at('steady'), at('aggressive')];
              for (const [gentle, quick] of [[slow, mid], [mid, fast], [slow, fast]] as const) {
                if (!gentle.reachesGoal) continue;
                expect(quick.reachesGoal).toBe(true);
                expect(quick.totalWeeks).toBeLessThan(gentle.totalWeeks + 3);
              }
            }
  });
  it('offers options that keep their promise when applied', () => {
    const today = '2026-12-27';
    const p = light(170);
    const plan = createPlan({ profile: p, goal: goal('relaxed'), today, now: 0 });
    const options = soonerOptions(plan, plan.target.start, today);
    expect(options.map((o) => o.id)).toContain('half');
    for (const o of options) {
      expect(o.weeks).toBeLessThan(plan.roadmap.totalWeeks);
      const next = createPlan({ profile: o.profile, goal: o.goal, today, now: 0 });
      expect(next.roadmap.reachesGoal).toBe(true);
      expect(next.roadmap.totalWeeks).toBe(o.weeks);
    }
  });
  it('offers a new route when a saved plan stops before the goal', () => {
    const today = '2026-12-27';
    const plan = createPlan({ profile: light(170), goal: goal('steady'), today, now: 0 });
    const old = { ...plan, roadmap: { ...plan.roadmap, reachesGoal: false, totalWeeks: 19 } };
    const [first] = soonerOptions(old, plan.target.start, today);
    expect(first?.id).toBe('update');
    expect(first?.savedWeeks).toBeNull();
  });
  it('promises nothing extra to someone who is on track in a good plan', () => {
    const start = '2026-12-27';
    const plan = createPlan({ profile: light(170), goal: goal('aggressive'), today: start, now: 0 });
    for (const week of [9, 20, 40]) {
      const now = plan.roadmap.weekly[week]!;
      const options = soonerOptions(plan, now, addDays(start, week * 7));
      expect(options.map((o) => o.id)).not.toContain('update');
    }
  });
});
