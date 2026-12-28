/** Meals people eat again: saved ones, and copies of an earlier day. */
import { addDays } from './dates';
import { findFood, fitsRules } from './foods';
import type { AppState, FoodEntry, FoodRules, IsoDate, Macros, MealItem, MealSlot, SavedMeal } from './types';
import { round } from './units';

/** Log entries without what ties them to one day. */
export const toItems = (entries: readonly FoodEntry[]): MealItem[] => entries.map(({ id: _id, time: _time, meal: _meal, ...item }) => item);

export function itemTotals(items: readonly Macros[]): Macros {
  const sum = (key: keyof Macros): number => items.reduce((n, i) => n + i[key], 0);
  return { kcal: Math.round(sum('kcal')), proteinG: round(sum('proteinG'), 1), carbsG: round(sum('carbsG'), 1), fatG: round(sum('fatG'), 1) };
}

/** Half a portion, or two. */
export const scaleItems = (items: readonly MealItem[], k: number): MealItem[] =>
  items.map((i) => ({ ...i, kcal: Math.round(i.kcal * k), proteinG: round(i.proteinG * k, 1), carbsG: round(i.carbsG * k, 1), fatG: round(i.fatG * k, 1), ...(i.grams === undefined ? {} : { grams: Math.round(i.grams * k) }) }));

const signature = (items: readonly MealItem[]): string =>
  items
    .map((i) => `${i.foodId ?? i.name}:${i.grams ?? i.kcal}`)
    .sort()
    .join('|');

/** The saved meal with exactly these foods and amounts. */
export const findSaved = (saved: readonly SavedMeal[], items: readonly MealItem[]): SavedMeal | undefined => saved.find((m) => signature(m.items) === signature(items));

/** Whether every listed food suits the diet, allergies and leave-out list. Typed-in entries cannot be checked. */
export const itemsFit = (items: readonly MealItem[], rules: FoodRules): boolean =>
  items.every((i) => {
    const food = i.foodId ? findFood(i.foodId) : undefined;
    return !food || fitsRules(food, rules);
  });

/** How far back "same as last time" looks. */
export const REPEAT_DAYS = 7;

/** The most recent earlier day with food in it (in one meal, when a slot is given). */
export function lastEaten(state: AppState, before: IsoDate, slot?: MealSlot): { date: IsoDate; entries: FoodEntry[] } | null {
  for (let back = 1; back <= REPEAT_DAYS; back++) {
    const date = addDays(before, -back);
    const entries = (state.days[date]?.foods ?? []).filter((f) => slot === undefined || f.meal === slot);
    if (entries.length > 0) return { date, entries };
  }
  return null;
}

export function saveMeal(state: AppState, meal: SavedMeal): AppState {
  if (meal.items.length === 0 || !meal.name.trim()) return state;
  return { ...state, savedMeals: [{ ...meal, name: meal.name.trim() }, ...state.savedMeals] };
}

export const deleteMeal = (state: AppState, id: string): AppState => ({ ...state, savedMeals: state.savedMeals.filter((m) => m.id !== id) });
