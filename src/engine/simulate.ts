/**
 * Plays a person through weeks of their plan: workouts, weigh-ins, food, steps, sleep and weekly
 * check-ins. Used for the demo data and for end-to-end tests of the engine.
 */
import { addFoods, completeOnboarding, emptyState, finishWorkout, logBody, runCheckIn, setDay, startWorkout, updateSet } from './actions';
import { checkInDue } from './adapt';
import { addDays, dayNumber, weekdayOf } from './dates';
import { findFood, foodRules } from './foods';
import { buildMealPlan } from './meals';
import { createRng, mixSeed } from './rng';
import type { AppState, FoodEntry, Goal, IsoDate, Profile } from './types';
import { round } from './units';

export interface SimulateOptions {
  profile: Profile;
  goal: Goal;
  /** First day of the plan. */
  start: IsoDate;
  days: number;
  /** Share of planned sessions that get done, 0–1. */
  adherence?: number;
  /** How closely the body follows the projection: 1 = exactly, 0.7 = 30 % slower. */
  response?: number;
  seed?: number;
}

const DAY_MS = 86_400_000;
const at = (date: IsoDate, hour: number, minute = 0): number => dayNumber(date) * DAY_MS + hour * 3_600_000 + minute * 60_000;

export function simulate(options: SimulateOptions): AppState {
  const { profile, goal, start, days } = options;
  const adherence = options.adherence ?? 0.9;
  const response = options.response ?? 0.85;
  const seed = options.seed ?? 7;
  const rng = createRng(mixSeed(seed, 'simulate'));
  let state = completeOnboarding(emptyState(), profile, goal, start, at(start, 7));

  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const plan = state.plan;
    if (!plan) break;

    // Weigh-in most mornings, wobbling around a slightly-slower-than-projected line.
    if (i === 0 || rng.next() < 0.8) {
      const week = i / 7;
      const a = plan.roadmap.weekly[Math.min(Math.floor(week), plan.roadmap.weekly.length - 1)];
      const b = plan.roadmap.weekly[Math.min(Math.floor(week) + 1, plan.roadmap.weekly.length - 1)];
      const projected = a && b ? a.weightKg + (b.weightKg - a.weightKg) * (week - Math.floor(week)) : profile.weightKg;
      const actual = profile.weightKg + (projected - profile.weightKg) * response + (i === 0 ? 0 : (rng.next() - 0.5) * 0.9);
      state = logBody(state, { date, weightKg: round(actual, 1) }, date);
    }

    if (i > 0 && state.plan && checkInDue(state.plan, state.checkIns, date)) state = runCheckIn(state, date).state;

    // Training.
    if (profile.weekdays.includes(weekdayOf(date)) && rng.next() < adherence) {
      const started = at(date, 18, rng.int(40));
      state = startWorkout(state, date, started);
      const active = state.activeWorkout;
      if (active) {
        active.items.forEach((item, ii) => {
          const [lo, hi] = item.prescription.repRange;
          item.sets.forEach((target, si) => {
            // A believable lifter: usually hits the target, sometimes a rep over, fades on later sets.
            const goalAmount = target.seconds ?? target.reps ?? lo;
            const drift = rng.next() < 0.45 ? 1 : rng.next() < 0.2 ? -1 : 0;
            const fade = si >= 2 && rng.next() < 0.4 ? 1 : 0;
            const value = Math.max(1, Math.min(hi, goalAmount + (target.seconds !== undefined ? drift * 5 : drift) - fade));
            state = updateSet(state, ii, si, { ...(target.seconds !== undefined ? { seconds: value } : { reps: value }), rir: 1 + rng.int(3), done: true });
          });
        });
        state = finishWorkout(state, started + (40 + rng.int(25)) * 60_000, { effort: (2 + rng.int(3)) as 2 | 3 | 4 }).state;
      }
    }

    // Food: most days follow the plan closely, some days nothing is logged.
    const current = state.plan;
    if (current && rng.next() < 0.88) {
      const meals = buildMealPlan(current.nutrition, foodRules(profile), profile.mealsPerDay, mixSeed(seed, date));
      const scale = 0.92 + rng.next() * 0.14;
      const entries: FoodEntry[] = [];
      meals.meals.forEach((meal, mi) => {
        meal.items.forEach((food, fi) => {
          const grams = Math.round((food.grams * scale) / 5) * 5;
          const k = food.grams > 0 ? grams / food.grams : 1;
          entries.push({ id: `${date}-${mi}-${fi}`, time: at(date, 8 + mi * 4), meal: meal.slot, name: findFood(food.foodId)?.name ?? food.foodId, kcal: Math.round(food.kcal * k), proteinG: round(food.proteinG * k, 1), carbsG: round(food.carbsG * k, 1), fatG: round(food.fatG * k, 1), foodId: food.foodId, grams });
        });
      });
      state = addFoods(state, date, entries, date);
    }
    if (current) {
      state = setDay(state, date, { steps: Math.round((current.habits.stepsPerDay * (0.75 + rng.next() * 0.5)) / 100) * 100, sleepHours: round(6.4 + rng.next() * 2.2, 1), waterMl: Math.round((current.habits.waterMl * (0.7 + rng.next() * 0.45)) / 250) * 250 }, date);
    }
  }
  return state;
}
