import { describe, expect, it } from 'vitest';
import { findFood } from './foods';
import { MEAL_TEMPLATES, buildMealPlan, mealSlots, portionCap, swapMeal } from './meals';
import type { DietStyle, Macros, MealPlan } from './types';
import { clamp, roundTo } from './units';

const DIETS: DietStyle[] = ['omnivore', 'pescatarian', 'vegetarian', 'vegan'];
const COUNTS = [3, 4, 5] as const;
const SEEDS = [1, 2, 3, 4, 5];

const GRID: Macros[] = [];
for (let kcal = 1300; kcal <= 3800; kcal += 250) {
  const proteinG = roundTo(clamp((kcal * 0.3) / 4, 90, 220), 5);
  const fatG = roundTo((kcal * 0.28) / 9, 5);
  GRID.push({ kcal, proteinG, fatG, carbsG: Math.round((kcal - 4 * proteinG - 9 * fatG) / 4) });
}

/** Collects problems instead of asserting one by one, to keep the big grid fast. */
function problems(plan: MealPlan, diet: DietStyle): string[] {
  const out: string[] = [];
  const t = plan.targets;
  if (Math.abs(plan.totals.kcal - t.kcal) > t.kcal * 0.06) out.push(`kcal ${plan.totals.kcal}/${t.kcal}`);
  const dp = plan.totals.proteinG - t.proteinG;
  if (Math.abs(dp) > t.proteinG * 0.08 || dp < -12) out.push(`protein ${plan.totals.proteinG}/${t.proteinG}`);
  if (new Set(plan.meals.map((m) => m.title)).size !== plan.meals.length) out.push('repeated dish');
  let kcal = 0;
  for (const meal of plan.meals) {
    if (meal.items.length < 2 || meal.items.length > 5) out.push(`${meal.title}: ${meal.items.length} foods`);
    for (const item of meal.items) {
      kcal += item.kcal;
      if (!findFood(item.foodId)?.diets.includes(diet)) out.push(`${item.foodId} not ${diet}`);
      if (item.grams <= 0 || item.grams > portionCap(item.foodId)) out.push(`${item.foodId} ${item.grams} g`);
    }
  }
  if (kcal !== plan.totals.kcal) out.push('totals mismatch');
  return out;
}

describe('mealSlots', () => {
  it('lays out the day', () => {
    expect(mealSlots(3)).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(mealSlots(4)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
    expect(mealSlots(5)).toEqual(['breakfast', 'snack', 'lunch', 'snack', 'dinner']);
  });
});

describe('templates', () => {
  it('use only known foods that fit their diets, 2-5 per dish', () => {
    for (const t of MEAL_TEMPLATES) {
      const items = [...t.flex, ...t.fixed];
      expect(items.length, t.title).toBeGreaterThanOrEqual(2);
      expect(items.length, t.title).toBeLessThanOrEqual(5);
      expect(t.diets.length, t.title).toBeGreaterThan(0);
      for (const i of items) for (const d of t.diets) expect(findFood(i.foodId)?.diets, `${t.title}: ${i.foodId}`).toContain(d);
    }
    expect(new Set(MEAL_TEMPLATES.map((t) => t.title)).size).toBe(MEAL_TEMPLATES.length);
  });

  it('give every diet enough choice', () => {
    for (const d of DIETS) {
      const count = (k: string) => MEAL_TEMPLATES.filter((t) => t.kind === k && t.diets.includes(d)).length;
      expect(count('breakfast')).toBeGreaterThanOrEqual(6);
      expect(count('main')).toBeGreaterThanOrEqual(8);
      expect(count('snack')).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('buildMealPlan', () => {
  for (const diet of DIETS) {
    for (const n of COUNTS) {
      it(`hits targets: ${diet}, ${n} meals`, () => {
        const bad: string[] = [];
        for (const target of GRID) {
          for (const seed of SEEDS) {
            const plan = buildMealPlan(target, diet, n, seed);
            expect(plan.meals.map((m) => m.slot)).toEqual(mealSlots(n));
            expect(plan.targets).toEqual(target);
            bad.push(...problems(plan, diet).map((p) => `${target.kcal}#${seed}: ${p}`));
          }
        }
        expect(bad).toEqual([]);
      }, 60_000);
    }
  }

  it('is deterministic for a seed and varies across seeds', () => {
    const target = GRID[4] as Macros;
    expect(buildMealPlan(target, 'omnivore', 4, 7)).toEqual(buildMealPlan(target, 'omnivore', 4, 7));
    const titles = new Set(SEEDS.map((s) => buildMealPlan(target, 'omnivore', 4, s).meals.map((m) => m.title).join('|')));
    expect(titles.size).toBeGreaterThan(3);
  });
});

describe('swapMeal', () => {
  for (const diet of DIETS) {
    it(`changes exactly one meal and stays on target: ${diet}`, () => {
      const bad: string[] = [];
      for (const n of COUNTS) {
        for (const target of GRID) {
          let plan = buildMealPlan(target, diet, n, 11);
          // Swap every meal in turn, chaining, so drift would show up.
          for (let i = 0; i < n; i++) {
            const next = swapMeal(plan, i, diet, 100 + i);
            expect(next.meals[i]?.title).not.toBe(plan.meals[i]?.title);
            expect(next.meals[i]?.slot).toBe(plan.meals[i]?.slot);
            next.meals.forEach((m, j) => {
              if (j !== i) expect(m).toBe(plan.meals[j]);
            });
            plan = next;
            bad.push(...problems(plan, diet).map((p) => `${target.kcal}x${n}@${i}: ${p}`));
          }
        }
      }
      expect(bad).toEqual([]);
    }, 60_000);
  }

  it('ignores an out-of-range index', () => {
    const plan = buildMealPlan(GRID[2] as Macros, 'vegan', 3, 1);
    expect(swapMeal(plan, 9, 'vegan', 1)).toBe(plan);
  });
});
