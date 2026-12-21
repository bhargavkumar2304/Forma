import { describe, expect, it } from 'vitest';
import { FOODS, findFood, macrosForGrams, searchFoods } from './foods';
import type { Food, FoodGroup } from './types';

const get = (id: string): Food => {
  const food = findFood(id);
  if (!food) throw new Error(id);
  return food;
};

describe('FOODS', () => {
  it('has 150-180 foods covering every group', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(150);
    expect(FOODS.length).toBeLessThanOrEqual(180);
    const groups: FoodGroup[] = ['protein', 'carb', 'fat', 'vegetable', 'fruit', 'dairy', 'mixed', 'drink'];
    for (const g of groups) expect(FOODS.some((f) => f.group === g)).toBe(true);
  });

  it('has unique kebab-case ids', () => {
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length);
    for (const f of FOODS) expect(f.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('passes the energy sanity rule for every food', () => {
    for (const f of FOODS) {
      const fromMacros = 4 * f.proteinG + 4 * f.carbsG + 9 * f.fatG;
      expect(Math.abs(fromMacros - f.kcal), f.id).toBeLessThanOrEqual(Math.max(25, 0.12 * f.kcal));
      expect(f.proteinG + f.carbsG + f.fatG, f.id).toBeLessThanOrEqual(100.5);
      expect(Math.min(f.kcal, f.proteinG, f.carbsG, f.fatG, f.fiberG), f.id).toBeGreaterThanOrEqual(0);
      expect(f.serving.grams).toBeGreaterThan(0);
      expect(f.meals.length).toBeGreaterThan(0);
    }
  });

  it('keeps animal products out of restricted diets', () => {
    for (const id of ['whey', 'egg', 'ghee', 'paneer', 'curd', 'omelette', 'naan']) {
      expect(get(id).diets, id).not.toContain('vegan');
    }
    expect(get('salmon').diets).toEqual(['omnivore', 'pescatarian']);
    expect(get('chicken-breast').diets).toEqual(['omnivore']);
    expect(get('paneer').diets).toContain('vegetarian');
  });
});

describe('searchFoods', () => {
  it('matches every word, case-insensitively', () => {
    expect(searchFoods('COOKED rice').map((f) => f.id)).toContain('basmati-rice');
    expect(searchFoods('cooked rice').every((f) => /rice/i.test(f.name) && /cooked/i.test(f.name))).toBe(true);
    expect(searchFoods('zzzz')).toEqual([]);
  });

  it('ranks exact then prefix matches first', () => {
    expect(searchFoods('paneer')[0]?.id).toBe('paneer');
    expect(searchFoods('banana')[0]?.id).toBe('banana');
    expect(searchFoods('rice')[0]?.name.toLowerCase().startsWith('rice')).toBe(true);
  });

  it('filters by diet and respects the limit', () => {
    expect(searchFoods('chicken', 'vegan').every((f) => f.diets.includes('vegan'))).toBe(true);
    expect(searchFoods('chicken', 'vegetarian').map((f) => f.id)).not.toContain('chicken-breast');
    expect(searchFoods('', 'vegan', 7)).toHaveLength(7);
    expect(searchFoods('')).toHaveLength(20);
  });
});

describe('macrosForGrams', () => {
  it('scales and rounds', () => {
    expect(macrosForGrams(get('chicken-breast'), 150)).toEqual({ kcal: 248, proteinG: 46.5, carbsG: 0, fatG: 5.4 });
  });
});
