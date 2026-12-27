import { describe, expect, it } from 'vitest';
import { ALLERGENS, DIET_INFO, taggedFoodIds } from './allergens';
import { FOODS, findFood, fitsRules, searchFoods } from './foods';
import { MEAL_TEMPLATES, buildMealPlan, mealSlots, swapMeal } from './meals';
import { createRng } from './rng';
import type { Allergen, Cuisine, DietStyle, FoodRules, Macros, MealPlan } from './types';

const DIETS = Object.keys(DIET_INFO) as DietStyle[];
const IDS = ALLERGENS.map((a) => a.id);
const TARGETS: Macros[] = [
  { kcal: 1500, proteinG: 110, carbsG: 160, fatG: 47 },
  { kcal: 2100, proteinG: 95, carbsG: 300, fatG: 58 },
  { kcal: 2600, proteinG: 150, carbsG: 320, fatG: 80 },
];

const forbidden = (plan: MealPlan, rules: FoodRules): string[] => plan.meals.flatMap((m) => m.items.filter((i) => !fitsRules(findFood(i.foodId)!, rules)).map((i) => `${m.title}: ${i.foodId}`));

describe('allergen tags', () => {
  it('only name real foods', () => {
    for (const id of taggedFoodIds()) expect(findFood(id), id).toBeDefined();
  });
  it('are never missing where the name gives it away', () => {
    const must: Array<[RegExp, Allergen, RegExp?]> = [
      [/milk|curd|paneer|cheese|yogurt|ghee|butter\b|lassi|raita|kheer|whey|casein|\blatte|chai|skyr|kadhi|buttermilk/i, 'milk', /soy|oat milk|almond|peanut|coconut/i],
      [/\begg\b|omelette/i, 'egg'],
      [/peanut|mixed nuts/i, 'peanut'],
      [/almond|cashew|walnut|mixed nuts/i, 'treeNut'],
      [/wheat|bread|naan|pasta|pizza|bagel|couscous|burger|sandwich|puri\b|samosa|\bpav\b|upma|thepla|(^|aloo |paneer )paratha|muesli|granola|oats|bran|jamun|noodles/i, 'gluten', /rice noodles/i],
      [/soy|tofu|tempeh|edamame/i, 'soy'],
      [/\bdal\b|lentil|chickpea|chana|beans|besan|moong|rajma|gram flour|sambar|idli|dosa|vada|hummus|falafel|\bpeas?\b|matar/i, 'legume'],
      [/salmon|tuna|cod\b|tilapia|mackerel|sardine|fish/i, 'fish'],
      [/shrimp|prawn/i, 'shellfish'],
      [/sesame|tahini|hummus/i, 'sesame'],
      [/mustard/i, 'mustard'],
      [/coconut/i, 'coconut'],
    ];
    for (const f of FOODS) for (const [name, allergen, except] of must) if (name.test(f.name) && !except?.test(f.name)) expect(f.allergens, `${f.name} → ${allergen}`).toContain(allergen);
  });
  it('agree with the diets', () => {
    // Factory foods that are often made with milk or beside it.
    const traces = ['muesli', 'granola', 'granola-bar', 'dark-chocolate'];
    for (const f of FOODS) {
      if (f.diets.includes('vegan') && !traces.includes(f.id)) expect(f.allergens.filter((a) => ['milk', 'egg', 'fish', 'shellfish'].includes(a)), f.id).toEqual([]);
      if (f.diets.includes('jain')) expect(f.diets, f.id).toContain('eggFree');
      if (f.diets.includes('eggFree')) expect(f.diets, f.id).toContain('vegetarian');
    }
    for (const id of ['egg', 'omelette', 'egg-bhurji', 'noodles-egg', 'fried-rice']) expect(findFood(id)!.diets, id).not.toContain('eggFree');
    for (const id of ['onion', 'potato-boiled', 'carrot', 'aloo-gobi', 'egg', 'mushrooms']) expect(findFood(id)!.diets, id).not.toContain('jain');
    for (const id of ['paneer', 'curd', 'roti', 'dal', 'poha']) expect(findFood(id)!.diets, id).toContain('jain');
  });
});

describe('meal plans under food rules', () => {
  const run = (rules: FoodRules, seeds: number[], out: { bad: string[]; off: number; n: number; short: string[] }): void => {
    for (const target of TARGETS)
      for (const n of [3, 4, 5] as const)
        for (const seed of seeds) {
          let plan = buildMealPlan(target, rules, n, seed);
          out.n++;
          const name = `${rules.diet}/${rules.cuisine}/${rules.allergies.join('+')} ${target.kcal}x${n}`;
          if (plan.meals.length !== n || plan.meals.some((m, i) => m.slot !== mealSlots(n)[i])) out.bad.push(`${name}: meals missing`);
          out.bad.push(...forbidden(plan, rules).map((x) => `${name}: ${x}`));
          if (Math.abs(plan.totals.kcal - target.kcal) > target.kcal * 0.08 || plan.totals.proteinG < target.proteinG * 0.88) {
            out.off++;
            out.short.push(`${name}: ${plan.totals.kcal} kcal ${plan.totals.proteinG}/${target.proteinG} g | ${plan.meals.map((m) => m.title).join('; ')}`);
          }
          plan = swapMeal(plan, seed % n, rules, seed);
          out.bad.push(...forbidden(plan, rules).map((x) => `${name} swap: ${x}`));
        }
  };
  const fresh = () => ({ bad: [] as string[], off: 0, n: 0, short: [] as string[] });

  it('every diet and cuisine, no allergies: safe and on target', () => {
    const out = fresh();
    for (const diet of DIETS) for (const cuisine of ['any', 'indian'] as Cuisine[]) run({ diet, cuisine, allergies: [], avoidFoods: [] }, [1, 2, 3], out);
    expect(out.bad).toEqual([]);
    expect(out.short).toEqual([]);
  }, 60_000);

  it('Indian menus are Indian', () => {
    const indian = new Set(MEAL_TEMPLATES.filter((t) => t.indian).map((t) => t.title));
    for (const diet of DIETS)
      for (const seed of [1, 2, 3, 4]) for (const m of buildMealPlan(TARGETS[1]!, { diet, cuisine: 'indian', allergies: [], avoidFoods: [] }, 5, seed).meals) expect(indian.has(m.title), `${diet}: ${m.title}`).toBe(true);
  });

  it('one allergy with any diet: safe, and nearly always on target', () => {
    const out = fresh();
    for (const diet of DIETS) for (const cuisine of ['any', 'indian'] as Cuisine[]) for (const a of IDS) run({ diet, cuisine, allergies: [a], avoidFoods: [] }, [5], out);
    if (process.env.FORMA_PRINT) console.log(`one allergy: ${out.off} of ${out.n} off target\n${out.short.slice(0, 25).join('\n')}`);
    expect(out.bad).toEqual([]);
    expect(out.off / out.n).toBeLessThan(0.05);
  }, 60_000);

  it('any combination of allergies and avoided foods stays safe', () => {
    const rng = createRng(42);
    const out = fresh();
    for (let i = 0; i < 160; i++) {
      const allergies = IDS.filter(() => rng.next() < 0.3);
      const avoidFoods = FOODS.filter(() => rng.next() < 0.08).map((f) => f.id);
      run({ diet: DIETS[i % DIETS.length]!, cuisine: i % 2 ? 'indian' : 'any', allergies, avoidFoods }, [i], out);
    }
    if (process.env.FORMA_PRINT) console.log(`random rules: ${out.off} of ${out.n} off target\n${out.short.slice(0, 12).join('\n')}`);
    expect(out.bad).toEqual([]);
  }, 60_000);

  it('a dish keeps the food it is named after, in Hindi too', () => {
    const rules: FoodRules = { diet: 'vegetarian', cuisine: 'indian', allergies: ['legume'], avoidFoods: ['spinach', 'okra'] };
    for (let seed = 1; seed <= 40; seed++) for (const m of buildMealPlan(TARGETS[1]!, rules, 5, seed).meals) expect(m.title).not.toMatch(/matar|palak|saag|bhindi/i);
  });

  it('does not crash when nothing is allowed', () => {
    const plan = buildMealPlan(TARGETS[0]!, { diet: 'vegan', cuisine: 'any', allergies: [], avoidFoods: FOODS.map((f) => f.id) }, 3, 1);
    expect(plan.meals).toEqual([]);
  });
});

describe('Indian names in search', () => {
  it.each([['aloo', 'potato-boiled'], ['bhindi', 'okra'], ['chole', 'chana-masala'], ['chaas', 'buttermilk'], ['anda', 'egg'], ['chawal', 'basmati-rice'], ['palak', 'spinach']])('%s finds %s', (word, id) => {
    expect(searchFoods(word).map((f) => f.id)).toContain(id);
  });
});
