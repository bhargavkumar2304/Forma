import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avoidedFood, buildCatalog, findBarcode, foodFromEntry, foodOf, isBarcode, itemsFit, searchCatalog, soundKey } from './catalog';
import { FOODS } from './foods';
import { ALLERGEN_LETTER } from './foodtext';
import type { Allergen, FoodRules, MealItem } from './types';

const read = (name: string): string => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
const catalog = buildCatalog(read('indian.txt'), read('foods.txt'));
const names = (q: string, n = 5): string[] => searchCatalog(catalog, q, n).map((f) => f.name);
const ids = (q: string, n = 5): string[] => searchCatalog(catalog, q, n).map((f) => f.id);

describe('the large food list', () => {
  it('is large, and every line makes sense', () => {
    expect(catalog.entries.length).toBeGreaterThan(20000);
    expect(catalog.byId.size).toBe(catalog.entries.length);
    const bad: string[] = [];
    for (const { food: f } of catalog.entries) {
      const numbers = [f.kcal, f.proteinG, f.carbsG, f.fatG, f.fiberG, f.serving.grams];
      const sound = numbers.every((n) => Number.isFinite(n) && n >= 0) && f.kcal <= 905 && f.proteinG + f.carbsG + f.fatG <= 106 && f.serving.grams >= 1 && f.serving.grams <= 700 && f.name.length > 1 && f.diets.includes('omnivore');
      if (!sound) bad.push(`${f.id} ${f.name} ${numbers}`);
    }
    expect(bad).toEqual([]);
  });
  it('names each Indian dish once, with four numbers and a serving', () => {
    const lines = read('indian.txt').split('\n').filter((l) => l && !l.startsWith('#'));
    expect(lines.length).toBeGreaterThan(300);
    for (const l of lines) expect(l, l).toMatch(/^[^|~]+( ~ [^|~]+)?\|[\d.]+ [\d.]+ [\d.]+ [\d.]+\|[^|]+\|\d+\|[a-z]*$/);
    const letters = new Set(Object.values(ALLERGEN_LETTER));
    for (const l of lines) for (const c of l.split('|')[4]!) expect(letters.has(c), l).toBe(true);
  });
  it('flags plain cases across the whole list', () => {
    const must: Array<[RegExp, Allergen]> = [[/\bpeanuts?\b/i, 'peanut'], [/\b(almonds?|cashews?|walnuts?)\b(?! (extract|flavou?r))/i, 'treeNut'], [/\b(shrimp|prawns?|crab)\b(?!apple| ?apple)/i, 'shellfish'], [/\b(salmon|tuna|sardines?)\b/i, 'fish'], [/\bpaneer\b|\bcheddar\b/i, 'milk'], [/\bsoybeans?\b|\btofu\b/i, 'soy'], [/\blentils?\b|\bchickpeas?\b/i, 'legume']];
    const free = /free|without|imitation|meatless|vegetarian|flavou?r/i;
    const missed = catalog.entries.flatMap(({ food }) => must.filter(([re, a]) => re.test(food.name) && !free.test(food.name) && !food.allergens.includes(a)).map(([, a]) => `${food.name} → ${a}`));
    expect(missed).toEqual([]);
  });
});

describe('searching it', () => {
  it('puts the usual meaning first', () => {
    for (const [q, id] of [['rice', 'white-rice'], ['egg', 'egg'], ['dahi', 'curd'], ['paneer', 'paneer'], ['idly', 'idli'], ['banana', 'banana'], ['chicken biryani', 'chicken-biryani'], ['poha', 'poha']] as const) expect(ids(q)[0], q).toBe(id);
  });
  it('finds Hindi names, joined words and misspellings', () => {
    for (const [q, name] of [['karela', /karela|bitter/i], ['gulabjamun', /gulab jamun/i], ['panner', /paneer/i], ['chiken curry', /chicken curry/i], ['parle g', /parle/i], ['amul butter', /amul butter/i], ['chicken biriyani', /chicken biryani/i], ['brocoli', /broccoli/i], ['dosai', /dosa/i], ['besan cheela', /besan chilla/i], ['bhindi', /bhindi|okra/i], ['strawberies', /strawberr/i], ['aaloo gobi', /aloo gobi/i]] as const) expect(names(q)[0], q).toMatch(name);
  });
  it('finds every food by its own name', () => {
    const step = Math.ceil(catalog.entries.length / 400);
    for (let i = 0; i < catalog.entries.length; i += step) {
      const { food } = catalog.entries[i]!;
      if (food.name.split(/[^a-z0-9%]+/i).filter(Boolean).length <= 8) expect(names(food.name, 10), food.name).toContain(food.name);
    }
  });
  it('gives nothing for nonsense or an empty box, and respects the limit', () => {
    expect(names('qqxzzvk')).toEqual([]);
    expect(names('  ')).toEqual([]);
    expect(names('chicken', 7)).toHaveLength(7);
    expect(names('constructor')).not.toContain(undefined);
  });
  it('works before the data has loaded', () => {
    const small = buildCatalog();
    expect(small.entries).toHaveLength(FOODS.length);
    expect(searchCatalog(small, 'paneer')[0]!.id).toBe('paneer');
  });
  it('spells alike what sounds alike', () => {
    expect(soundKey('paneer')).toBe(soundKey('panir'));
    expect(soundKey('puri')).toBe(soundKey('poori'));
    expect(soundKey('bhindi')).toBe(soundKey('bindi'));
  });
});

describe('barcodes', () => {
  it('find the product, with or without zeros in front', () => {
    expect(findBarcode(catalog, '8901058850680')?.name).toMatch(/Maggi/);
    expect(findBarcode(catalog, '08901058850680')).toBe(findBarcode(catalog, '8901058850680'));
    expect(findBarcode(catalog, '4006381333931')).toBeUndefined();
  });
  it('of another pack size find the same product', () => {
    expect(findBarcode(catalog, '8901058004144')).toBe(findBarcode(catalog, '8901058850680'));
    expect(catalog.byCode.size).toBeGreaterThan(10_000);
  });
  it('are told apart from other numbers', () => {
    for (const good of ['8901058850680', '54491496', '036000291452', '08901058850680']) expect(isBarcode(good), good).toBe(true);
    for (const bad of ['8901058850681', '890105885068', '12345', '', '0000000000000', 'maggi']) expect(isBarcode(bad), bad).toBe(false);
  });
});

describe('logged foods from the large list', () => {
  const rules: FoodRules = { diet: 'vegetarian', cuisine: 'any', allergies: [], avoidFoods: [] };
  const item: MealItem = { foodId: 'p1', name: 'Bourbon', grams: 50, kcal: 240, proteinG: 3, carbsG: 35, fatG: 10, allergens: ['milk', 'gluten'] };
  it('come back per 100 g with their allergens', () => {
    expect(foodFromEntry(item)).toMatchObject({ kcal: 480, carbsG: 70, allergens: ['milk', 'gluten'], serving: { grams: 50 } });
    expect(foodFromEntry({ ...item, foodId: undefined })).toBeUndefined();
  });
  it('are never suggested to someone with an allergy', () => {
    expect(itemsFit([item], rules)).toBe(true);
    expect(itemsFit([item], { ...rules, allergies: ['milk'] })).toBe(false);
    expect(itemsFit([item], { ...rules, allergies: ['peanut'] })).toBe(false);
    expect(itemsFit([{ ...item, name: 'Chicken roll', allergens: [] }], rules)).toBe(false);
  });
  it('are matched with the leave-out list by name', () => {
    expect(avoidedFood(foodOf({ ...item, name: 'Baingan chips' }), { ...rules, avoidFoods: ['eggplant'] })?.id).toBe('eggplant');
    expect(avoidedFood(foodOf(item), { ...rules, avoidFoods: ['eggplant'] })).toBeUndefined();
  });
});
