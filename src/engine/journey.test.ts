import { describe, expect, it } from 'vitest';
import { emptyState, finishWorkout, logBody, replan, runCheckIn, settle, startWorkout, swapExercise, updateSet } from './actions';
import { checkInDue, evaluateCheckIn, weightTrend } from './adapt';
import { goalFromArchetype } from './body';
import { addDays } from './dates';
import { ACHIEVEMENTS, attributes, levelFor, scoreDay, totalXp, weekStreak, weeklyQuests, workoutXp, xpToNext } from './gamify';
import { createPlan, currentPhase, isDeloadWeek, weekSchedule } from './plan';
import { REFERENCES, findReference } from './science';
import { simulate } from './simulate';
import { makeProfile } from './testkit';
import type { AppState, BodyLog } from './types';

const START = '2026-01-05'; // a Monday

describe('plan', () => {
  const profile = makeProfile({ weightKg: 90, bodyFatPct: 27 });
  const plan = createPlan({ profile, goal: goalFromArchetype(profile, 'lean'), today: START, now: 1 });
  it('assembles every part and explains itself', () => {
    expect(plan.roadmap.phases[0]?.type).toBe('cut');
    expect(plan.nutrition).toEqual(plan.roadmap.phases[0]?.nutrition);
    expect(plan.program.sessions).toHaveLength(3);
    expect(plan.explanations.map((e) => e.id)).toEqual(['goal', 'calories', 'protein', 'phases', 'training', 'progression', 'deload', 'movement', 'sleep']);
    for (const e of plan.explanations) {
      expect(e.body.length).toBeGreaterThan(60);
      expect(e.body).not.toMatch(/undefined|NaN/);
      for (const r of e.refs ?? []) expect(findReference(r), r).toBeDefined();
    }
    expect(new Set(REFERENCES.map((r) => r.id)).size).toBe(REFERENCES.length);
  });
  it('schedules sessions as a queue and deloads on schedule', () => {
    const week = weekSchedule({ plan, workouts: [], rotationIndex: 0 }, START);
    expect(week.map((d) => d.kind)).toEqual(['train', 'rest', 'train', 'rest', 'train', 'rest', 'rest']);
    expect(week.filter((d) => d.session).map((d) => d.session?.id)).toEqual(['full-a', 'full-b', 'full-c']);
    const late = weekSchedule({ plan, workouts: [], rotationIndex: 0 }, addDays(START, 3));
    expect(late.map((d) => d.kind)).toEqual(['missed', 'rest', 'missed', 'rest', 'train', 'rest', 'rest']);
    expect(late[4]?.session?.id).toBe('full-a');
    const n = plan.program.deloadEveryWeeks;
    expect(isDeloadWeek(plan, START)).toBe(false);
    expect(isDeloadWeek(plan, addDays(START, (n - 1) * 7))).toBe(true);
    expect(isDeloadWeek(plan, addDays(START, n * 7))).toBe(false);
  });
});

describe('check-ins', () => {
  const profile = makeProfile({ weightKg: 90, bodyFatPct: 27 });
  const base = (): AppState => {
    const plan = createPlan({ profile, goal: goalFromArchetype(profile, 'lean'), today: START, now: 1 });
    return { ...emptyState(), onboarded: true, profile, goal: plan.goal, plan };
  };
  const weighIns = (perWeekKg: number, days = 15): BodyLog[] => Array.from({ length: days }, (_, i) => ({ date: addDays(START, i), weightKg: 90 + (perWeekKg * i) / 7 }));
  it('waits for data, then judges the trend', () => {
    const s = base();
    expect(evaluateCheckIn({ plan: s.plan!, body: [{ date: START, weightKg: 90 }], days: {}, today: addDays(START, 7) }).verdict).toBe('needData');
    const today = addDays(START, 14);
    expect(checkInDue(s.plan!, [], today)).toBe(true);
    const planned = (s.plan!.nutrition.deltaKcal * 7) / 7700;
    expect(evaluateCheckIn({ plan: s.plan!, body: weighIns(planned), days: {}, today }).verdict).toBe('onTrack');
    const slow = evaluateCheckIn({ plan: s.plan!, body: weighIns(-0.05), days: {}, today });
    expect(slow.verdict).toBe('tooSlow');
    expect(slow.kcalAfter).toBeLessThan(slow.kcalBefore);
    expect(slow.kcalBefore - slow.kcalAfter).toBeLessThanOrEqual(150);
    const fast = evaluateCheckIn({ plan: s.plan!, body: weighIns(-1.6), days: {}, today });
    expect(fast.verdict).toBe('tooFast');
    expect(fast.kcalAfter).toBeGreaterThan(fast.kcalBefore);
    const applied = runCheckIn({ ...s, body: weighIns(-0.05) }, today);
    expect(applied.state.plan!.nutrition.kcal).toBe(slow.kcalAfter);
    const m = applied.state.plan!.nutrition;
    expect(Math.abs(4 * m.proteinG + 4 * m.carbsG + 9 * m.fatG - m.kcal)).toBeLessThanOrEqual(30);
    expect(applied.state.checkIns).toHaveLength(1);
  });
  it('moves to the next phase when the target is reached', () => {
    const s = base();
    const end = currentPhase(s.plan!).end.weightKg;
    const today = addDays(START, 70);
    const body: BodyLog[] = Array.from({ length: 15 }, (_, i) => ({ date: addDays(today, i - 14), weightKg: end - 0.3 }));
    const out = runCheckIn({ ...s, body }, today);
    expect(out.checkIn?.verdict).toBe('phaseComplete');
    expect(out.state.plan!.phaseIndex).toBe(1);
    expect(out.state.plan!.phaseStartedOn).toBe(today);
    expect(out.state.plan!.nutrition.kcal).toBeGreaterThan(s.plan!.nutrition.kcal);
  });
  it('smooths the scale', () => {
    const t = weightTrend([{ date: START, weightKg: 80 }, { date: addDays(START, 1), weightKg: 82 }, { date: addDays(START, 2), weightKg: 80 }]);
    expect(t[1]!.trendKg).toBeGreaterThan(80);
    expect(t[1]!.trendKg).toBeLessThan(80.5);
  });
});

describe('levels', () => {
  it('counts XP into levels and ranks', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, title: 'Blank', progress: 0 });
    expect(levelFor(xpToNext(1)).level).toBe(2);
    expect(levelFor(xpToNext(1) + xpToNext(2) + 10)).toMatchObject({ level: 3, title: 'Sketch', xpIntoLevel: 10 });
    expect(workoutXp({ exercises: [{ exerciseId: 'push-up', sets: [{ reps: 10, done: true }, { reps: 9, done: true }, { reps: 3, done: false }] }] })).toBe(48);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(40);
  });
});

describe('a simulated twelve weeks', () => {
  const cases: Array<[string, ReturnType<typeof makeProfile>, 'lean' | 'muscular' | 'toned']> = [
    ['home cut', makeProfile({ weightKg: 90, bodyFatPct: 27, baseline: { pushups: 12, squats: 25, plankSec: 45 } }), 'lean'],
    ['gym build', makeProfile({ age: 24, weightKg: 66, bodyFatPct: 12, heightCm: 180, daysPerWeek: 4, sessionMinutes: 60, equipment: ['barbell', 'rack', 'bench', 'dumbbells', 'pullupBar', 'cable', 'machines'] }), 'muscular'],
    ['dumbbell tone', makeProfile({ sex: 'female', age: 34, heightCm: 165, weightKg: 70, bodyFatPct: 32, equipment: ['dumbbells', 'bench'], diet: 'vegetarian', mealsPerDay: 4 }), 'toned'],
  ];
  for (const [name, profile, archetype] of cases) {
    it(`${name}: stays coherent and rewards the work`, () => {
      const end = addDays(START, 83);
      const s = simulate({ profile, goal: goalFromArchetype(profile, archetype), start: START, days: 84 });
      const planned = profile.daysPerWeek * 12;
      expect(s.workouts.length).toBeGreaterThan(planned * 0.7);
      expect(s.workouts.length).toBeLessThanOrEqual(planned);
      expect(s.activeWorkout).toBeNull();
      expect(s.rotationIndex).toBe(s.workouts.length);
      expect(s.checkIns.length).toBeGreaterThanOrEqual(10);
      expect(s.checkIns.some((c) => c.verdict !== 'needData')).toBe(true);
      expect(s.game.xp).toBe(totalXp(s));
      expect(settle(s, end).state.game.xp).toBe(s.game.xp);
      const level = levelFor(s.game.xp);
      expect(level.level).toBeGreaterThanOrEqual(8);
      expect(level.level).toBeLessThanOrEqual(30);
      expect(Object.keys(s.game.achievements).length).toBeGreaterThanOrEqual(8);
      expect(s.workouts.some((w) => (w.records?.length ?? 0) > 0)).toBe(true);
      expect(s.workouts.some((w) => w.deload)).toBe(true);
      expect(weekStreak(s.workouts, profile.daysPerWeek, end).best).toBeGreaterThanOrEqual(3);
      const attr = attributes(s, end);
      for (const v of Object.values(attr)) expect(v >= 0 && v <= 100).toBe(true);
      expect(attr.consistency).toBeGreaterThan(60);
      expect(attr.nutrition).toBeGreaterThan(30);
      expect(weeklyQuests(s, end)).toHaveLength(3);
      // Calories never dip under the floor, whatever the check-ins decided.
      expect(s.plan!.nutrition.kcal).toBeGreaterThanOrEqual(profile.sex === 'male' ? 1500 : 1200);
      const scored = Object.values(s.days).map((d) => scoreDay(d, s.plan));
      expect(scored.filter((d) => d.protein).length).toBeGreaterThan(30);
      expect(JSON.stringify(s)).not.toMatch(/NaN|Infinity/);
      // Progressive overload actually happened somewhere.
      const first = s.workouts[0]!;
      const sameSession = [...s.workouts].reverse().find((w) => w.sessionId === first.sessionId && !w.deload)!;
      const load = (w: typeof first): number => w.exercises.reduce((n, e) => n + e.sets.reduce((m, x) => m + (x.weightKg ?? 1) * (x.reps ?? (x.seconds ?? 0) / 5), 0), 0);
      const progressed = load(sameSession) > load(first) || sameSession.exercises.some((e, i) => e.exerciseId !== first.exercises[i]?.exerciseId);
      expect(progressed).toBe(true);
      if (process.env.FORMA_PRINT) {
        const w = weightTrend(s.body);
        console.log(`\n# ${name}: ${s.workouts.length} workouts, L${level.level} ${level.title} (${s.game.xp} xp), ${Object.keys(s.game.achievements).length} achievements, weight ${w[0]?.trendKg.toFixed(1)} → ${w[w.length - 1]?.trendKg.toFixed(1)}, kcal ${s.plan!.roadmap.phases[0]!.nutrition.kcal} → ${s.plan!.nutrition.kcal}, phase ${s.plan!.phaseIndex}, verdicts ${s.checkIns.map((c) => c.verdict.slice(0, 4)).join(' ')}\n  attrs ${JSON.stringify(attr)}\n  first: ${first.exercises.map((e) => `${e.exerciseId} ${e.sets.map((x) => `${x.reps ?? `${x.seconds}s`}${x.weightKg ? `@${x.weightKg}` : ''}`).join('/')}`).join(' | ')}\n  last:  ${sameSession.exercises.map((e) => `${e.exerciseId} ${e.sets.map((x) => `${x.reps ?? `${x.seconds}s`}${x.weightKg ? `@${x.weightKg}` : ''}`).join('/')}`).join(' | ')}`);
      }
    });
  }

  it('supports swaps, partial sessions and re-planning', () => {
    const profile = makeProfile({ equipment: ['dumbbells'] });
    let s = simulate({ profile, goal: goalFromArchetype(profile, 'athletic'), start: START, days: 10 });
    const day = addDays(START, 11);
    s = startWorkout(s, day, 5);
    const before = s.activeWorkout!.items[0]!.prescription;
    s = swapExercise(s, 0, 'air-squat', day);
    expect(s.activeWorkout!.items[0]!.prescription.exerciseId).toBe('air-squat');
    expect(s.activeWorkout!.items[0]!.sets).toHaveLength(before.sets.length);
    expect(s.swaps[before.slotId!]).toBe('air-squat');
    const empty = finishWorkout(s, 10);
    expect(empty.workout).toBeNull();
    expect(empty.state.workouts.length).toBe(s.workouts.length);
    s = updateSet(s, 0, 0, { reps: 12, done: true });
    const done = finishWorkout(s, 99);
    expect(done.workout?.exercises).toHaveLength(1);
    expect(done.state.game.xp).toBeGreaterThan(done.xpBefore);
    const again = startWorkout(done.state, addDays(day, 2), 200);
    expect(again.activeWorkout!.items.some((i) => i.prescription.exerciseId === 'air-squat')).toBe(false);
    const weighed = logBody(done.state, { date: day, weightKg: 80 }, day);
    const re = replan(weighed, { ...profile, daysPerWeek: 4, weekdays: [0, 1, 3, 4], weightKg: 80 }, goalFromArchetype(profile, 'muscular'), day, 300);
    expect(re.plan!.program.sessions).toHaveLength(4);
    expect(re.workouts.length).toBe(done.state.workouts.length);
    expect(re.game.xp).toBe(weighed.game.xp);
    expect(totalXp(re)).toBe(re.game.xp);
  });
});
