import { describe, expect, it } from 'vitest';
import { ALLERGENS, DIET_INFO } from './allergens';
import { addDays } from './dates';
import { findFood, fitsRules } from './foods';
import { eatNow } from './meals';
import { deleteMeal, findSaved, itemTotals, lastEaten, saveMeal, scaleItems, toItems } from './mymeals';
import { createRng } from './rng';
import { goalFromArchetype } from './body';
import { simulate } from './simulate';
import type { AppState, DietStyle, FoodEntry, FoodRules, MealSlot, Profile } from './types';

const PROFILE: Profile = { name: 'T', sex: 'male', age: 25, heightCm: 170, weightKg: 60, bodyFatPct: 15, bodyFatSource: 'visual', experience: 'beginner', activity: 'light', daysPerWeek: 3, weekdays: [0, 2, 4], sessionMinutes: 45, equipment: [], limitations: [], diet: 'omnivore', mealsPerDay: 4, baseline: {} };
const START = '2026-11-02';
const TODAY = '2026-11-23'; // a Monday
const base = simulate({ profile: PROFILE, goal: goalFromArchetype(PROFILE, 'athletic'), start: START, days: 21, seed: 3 });
const entry = (id: string, meal: MealSlot, foodId = 'poha'): FoodEntry => ({ id, time: 0, meal, name: foodId, kcal: 200, proteinG: 5, carbsG: 30, fatG: 6, foodId, grams: 150 });

describe('my meals', () => {
  it('save, recognise, scale and delete', () => {
    const items = toItems([entry('a', 'breakfast'), entry('b', 'breakfast', 'chai')]);
    expect(items[0]).not.toHaveProperty('id');
    const state = saveMeal(base, { id: 'm1', name: '  Usual ', items });
    expect(state.savedMeals[0]!.name).toBe('Usual');
    expect(findSaved(state.savedMeals, [...items].reverse())?.id).toBe('m1');
    expect(findSaved(state.savedMeals, items.slice(0, 1))).toBeUndefined();
    expect(itemTotals(scaleItems(items, 0.5))).toMatchObject({ kcal: 200, proteinG: 5 });
    expect(saveMeal(base, { id: 'x', name: ' ', items })).toBe(base);
    expect(deleteMeal(state, 'm1').savedMeals).toEqual([]);
  });
  it('find the last day or meal, looking back a week at most', () => {
    const state: AppState = { ...base, days: { [addDays(TODAY, -3)]: { date: addDays(TODAY, -3), foods: [entry('a', 'dinner')], waterMl: 0, steps: null, sleepHours: null } } };
    expect(lastEaten(state, TODAY)?.date).toBe(addDays(TODAY, -3));
    expect(lastEaten(state, TODAY, 'breakfast')).toBeNull();
    expect(lastEaten(state, addDays(TODAY, 6))).toBeNull();
  });
});

describe('what to eat now', () => {
  const targets = { kcal: 2600, proteinG: 120, carbsG: 350, fatG: 80 };
  const zero = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  const plain: FoodRules = { diet: 'vegetarian', cuisine: 'indian', allergies: [], avoidFoods: [] };
  const ask = (over: Partial<Parameters<typeof eatNow>[0]> = {}) => eatNow({ targets, eaten: zero, logged: [], mealsPerDay: 4, hour: 13, food: plain, seed: 1, ...over });

  it('names the meal by the clock, and offers a snack when it is already logged', () => {
    expect([8, 13, 17, 20, 1].map((hour) => ask({ hour }).slot)).toEqual(['breakfast', 'lunch', 'snack', 'dinner', 'snack']);
    expect(ask({ logged: ['lunch'] }).slot).toBe('snack');
  });
  it('stops at the target and says when skipped meals leave too much', () => {
    expect(ask({ eaten: { ...targets, kcal: 2550 } })).toMatchObject({ done: true, ideas: [] });
    expect(ask({ eaten: { ...targets, kcal: 3000 } }).left.kcal).toBe(0);
    const late = ask({ hour: 20, eaten: { kcal: 400, proteinG: 15, carbsG: 60, fatG: 10 }, logged: ['breakfast'] });
    expect(late.aim.kcal).toBeLessThan(targets.kcal * 0.5);
    expect(late.spareKcal).toBeGreaterThan(500);
  });
  it('treats the hours after midnight as the start of a new day', () => {
    const night = ask({ hour: 1 });
    expect(night.spareKcal).toBe(0);
    expect(night.aim.kcal).toBeLessThan(targets.kcal * 0.25);
  });
  it('gives different dishes close to the aim, all day long', () => {
    let off = 0;
    let n = 0;
    for (const cuisine of ['any', 'indian'] as const)
      for (const hour of [8, 13, 17, 20])
        for (let seed = 0; seed < 12; seed++) {
          const r = ask({ hour, seed, food: { ...plain, cuisine }, eaten: hour > 12 ? { kcal: 700, proteinG: 30, carbsG: 95, fatG: 22 } : zero, logged: hour > 8 ? ['breakfast'] : [] });
          expect(r.ideas).toHaveLength(3);
          expect(new Set(r.ideas.map((i) => i.title)).size).toBe(3);
          for (const i of r.ideas) {
            n++;
            if (Math.abs(i.totals.kcal - r.aim.kcal) > r.aim.kcal * 0.25) off++;
          }
        }
    expect(off / n).toBeLessThan(0.05);
  });
  it('never suggests a food that is not allowed', () => {
    let shown = 0;
    const rng = createRng(99);
    const diets = Object.keys(DIET_INFO) as DietStyle[];
    for (let t = 0; t < 400; t++) {
      const food: FoodRules = { diet: diets[Math.floor(rng.next() * diets.length)]!, cuisine: rng.next() < 0.5 ? 'indian' : 'any', allergies: ALLERGENS.filter(() => rng.next() < 0.2).map((a) => a.id), avoidFoods: ['banana', 'roti', 'paneer', 'egg'].filter(() => rng.next() < 0.3) };
      const k = rng.next();
      const r = ask({ food, seed: t, hour: Math.floor(rng.next() * 24), eaten: { kcal: 2600 * k, proteinG: 120 * k, carbsG: 350 * k, fatG: 80 * k } });
      shown += r.ideas.length;
      for (const i of r.ideas) for (const item of i.items) expect(fitsRules(findFood(item.foodId)!, food), `${JSON.stringify(food)} ${i.title}: ${item.foodId}`).toBe(true);
    }
    expect(shown).toBeGreaterThan(900);
  });
});
