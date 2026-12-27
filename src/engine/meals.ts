/**
 * Example-day meal plan builder. Each dish is a template of real foods; portions are fitted to the
 * meal's share of the day with a small bounded least-squares solve, then rounded to kitchen amounts.
 */
import { findFood, fitsRules, knownNames } from './foods';
import { createRng, mixSeed } from './rng';
import type { Rng } from './rng';
import type { DietStyle, Food, FoodRules, Macros, MealPlan, MealSlot, PlannedFood, PlannedMeal } from './types';
import { clamp, round, roundTo } from './units';

// ───────────────────────────────────────────────────────────── portions

/** How many whole pieces a planned amount is ("3 × "), for foods served by the piece. */
export function piecesIn(foodId: string, grams: number): number | null {
  const unit = UNIT_GRAMS[foodId];
  const n = unit ? grams / unit : 0;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Largest amount of one food in one meal, grams (ml), by kind of food. */
export const PORTION_CAPS = {
  oil: 30,
  nutsSeeds: 60,
  nutButter: 50,
  chocolate: 40,
  cheese: 80,
  paneer: 250,
  spread: 100,
  powder: 60,
  soyChunks: 90,
  meatFish: 350,
  plantProtein: 350,
  eggs: 200,
  eggWhites: 300,
  cookedGrain: 450,
  potato: 500,
  dryCereal: 150,
  bread: 200,
  produce: 300,
  driedFruit: 80,
  dairy: 400,
  liquid: 500,
  dish: 500,
} as const;

type CapKind = keyof typeof PORTION_CAPS;

const CAP_IDS: Partial<Record<CapKind, string>> = {
  oil: 'olive-oil sesame-oil butter ghee pesto cooking-oil mustard-oil',
  nutsSeeds: 'almonds walnuts cashews peanuts mixed-nuts chia-seeds flaxseed pumpkin-seeds',
  nutButter: 'peanut-butter almond-butter tahini cream-cheese-light',
  chocolate: 'dark-chocolate',
  cheese: 'cheddar mozzarella feta parmesan',
  paneer: 'paneer paneer-low-fat',
  spread: 'hummus coconut-chutney avocado falafel',
  powder: 'whey casein plant-protein sattu',
  soyChunks: 'soy-chunks',
  eggs: 'egg',
  eggWhites: 'egg-whites',
  potato: 'potato-boiled sweet-potato',
  dryCereal: 'oats bran-flakes muesli granola cornflakes rice-cakes makhana murmura roasted-chana',
  bread: 'bread-wholemeal bread-white bread-sourdough bagel tortilla-wrap pita roti naan paratha corn-tortilla jowar-roti bajra-roti ragi-roti missi-roti thepla',
  cookedGrain: 'white-rice brown-rice basmati-rice pasta pasta-wholewheat quinoa couscous noodles-egg rice-noodles poha upma idli dosa jeera-rice dalia khichdi',
  driedFruit: 'dates raisins',
  plantProtein: 'tofu-firm tofu-baked tempeh seitan edamame lentils-cooked chickpeas-cooked black-beans kidney-beans white-beans',
};

const CAP_BY_ID = new Map<string, CapKind>(
  (Object.entries(CAP_IDS) as Array<[CapKind, string]>).flatMap(([kind, ids]) =>
    ids.split(' ').map((id): [string, CapKind] => [id, kind]),
  ),
);

/** The per-meal cap for a food, grams (ml). */
export function portionCap(foodId: string): number {
  const listed = CAP_BY_ID.get(foodId);
  if (listed) return PORTION_CAPS[listed];
  switch (findFood(foodId)?.group) {
    case 'protein':
      return foodId.includes('yogurt') || foodId === 'skyr' || foodId === 'hung-curd' || foodId === 'cottage-cheese' ? PORTION_CAPS.dairy : PORTION_CAPS.meatFish;
    case 'dairy':
    case 'drink':
      return PORTION_CAPS.liquid;
    case 'vegetable':
    case 'fruit':
      return PORTION_CAPS.produce;
    default:
      return PORTION_CAPS.dish;
  }
}

/** Countable foods are served in whole units (grams per unit); everything else in 5 g steps. */
const UNIT_GRAMS: Record<string, number> = {
  egg: 50,
  whey: 30,
  casein: 30,
  'plant-protein': 30,
  'bread-wholemeal': 40,
  'bread-white': 35,
  'bread-sourdough': 50,
  bagel: 100,
  'tortilla-wrap': 60,
  pita: 60,
  roti: 40,
  naan: 90,
  paratha: 80,
  idli: 40,
  dosa: 80,
  'jowar-roti': 50,
  'bajra-roti': 50,
  'ragi-roti': 50,
  'missi-roti': 50,
  thepla: 40,
  'besan-chilla': 60,
  'moong-chilla': 60,
  'paneer-paratha': 120,
  'corn-tortilla': 30,
  'rice-cakes': 9,
  'protein-bar': 60,
  'granola-bar': 40,
};

const stepFor = (foodId: string): number => UNIT_GRAMS[foodId] ?? 5;

// ───────────────────────────────────────────────────────────── templates

export interface MealTemplate {
  title: string;
  kind: 'breakfast' | 'main' | 'snack';
  /** Foods scaled to fit the meal's macros, with their usual portion. */
  flex: Array<{ foodId: string; grams: number }>;
  /** Vegetables, fruit and flavourings served in a set amount. */
  fixed: Array<{ foodId: string; grams: number }>;
  /** Diets every food in the dish fits. */
  diets: DietStyle[];
  indian: boolean;
}

const ALL_DIETS: DietStyle[] = ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'jain', 'vegan'];

function parseItems(text: string): Array<{ foodId: string; grams: number }> {
  return text
    .split(' ')
    .filter(Boolean)
    .map((part) => {
      const [foodId = '', grams = '0'] = part.split(':');
      return { foodId, grams: Number(grams) };
    });
}

function template(kind: MealTemplate['kind'], title: string, flex: string, fixed = '', indian = false): MealTemplate {
  const f = parseItems(flex);
  const x = parseItems(fixed);
  const diets = ALL_DIETS.filter((d) => [...f, ...x].every((i) => findFood(i.foodId)?.diets.includes(d)));
  return { kind, title, flex: f, fixed: x, diets, indian };
}

const b = (title: string, flex: string, fixed?: string) => template('breakfast', title, flex, fixed);
const m = (title: string, flex: string, fixed?: string) => template('main', title, flex, fixed);
const s = (title: string, flex: string, fixed?: string) => template('snack', title, flex, fixed);
const ib = (title: string, flex: string, fixed?: string) => template('breakfast', title, flex, fixed, true);
const im = (title: string, flex: string, fixed?: string) => template('main', title, flex, fixed, true);
const is = (title: string, flex: string, fixed?: string) => template('snack', title, flex, fixed, true);

export const MEAL_TEMPLATES: readonly MealTemplate[] = [
  // Breakfasts — plant
  b('Overnight oats with berries and almonds', 'soy-milk:250 oats:60 plant-protein:30 almonds:15', 'mixed-berries:100'),
  b('Tofu scramble on wholemeal toast', 'tofu-firm:180 bread-wholemeal:80 olive-oil:5', 'spinach:80 tomato:100'),
  b('Peanut butter and banana protein porridge', 'oats:60 plant-protein:30 peanut-butter:15', 'banana:100'),
  b('Soy yogurt bowl with muesli and chia', 'soy-yogurt-protein:300 muesli:60 chia-seeds:10', 'strawberries:100'),
  b('Berry protein smoothie with toast and almond butter', 'soy-milk:300 plant-protein:30 bread-wholemeal:80 almond-butter:15', 'mixed-berries:120'),
  b('Tempeh and avocado breakfast wrap', 'tempeh:100 tortilla-wrap:60 avocado:50', 'tomato:80 spinach:50'),
  ib('Tofu poha with peanuts', 'tofu-firm:150 poha:200 peanuts:10', 'onion:40 peas:50'),
  ib('Idli and sambar with a protein shake', 'idli:160 plant-protein:30 coconut-chutney:30', 'sambar:200'),
  b('Black bean and tofu breakfast tacos', 'tofu-firm:150 corn-tortilla:90 black-beans:80 avocado:40', 'tomato:80'),
  // Breakfasts — eggs and dairy
  b('Greek yogurt with granola and blueberries', 'greek-yogurt-0:250 granola:50 walnuts:10', 'blueberries:100'),
  b('Scrambled eggs on sourdough with tomato', 'egg:100 egg-whites:120 bread-sourdough:100 butter:5', 'tomato:120'),
  b('Skyr, oats and banana bowl', 'skyr:250 oats:50 almonds:15', 'banana:100'),
  b('Mushroom and spinach omelette with toast', 'egg:100 egg-whites:120 bread-wholemeal:80', 'mushrooms:80 spinach:60'),
  b('Cottage cheese pancakes with strawberries', 'cottage-cheese:180 oats:50 egg:50 butter:5', 'strawberries:120'),
  ib('Paneer bhurji with roti', 'paneer-low-fat:130 roti:120 cooking-oil:5', 'onion:40 tomato:80'),
  ib('Dosa with sambar, curd and a whey shake', 'dosa:160 curd:200 coconut-chutney:20 whey:30', 'sambar:200'),
  b('Whey porridge with apple and walnuts', 'oats:60 milk-semi:200 whey:30 walnuts:15', 'apple:120'),
  // Breakfasts — fish and meat
  b('Smoked salmon bagel with cream cheese', 'smoked-salmon:80 bagel:100 cream-cheese-light:30', 'cucumber:80'),
  b('Turkey, egg and cheese toast', 'deli-turkey:80 egg:100 bread-wholemeal:80 cheddar:15', 'tomato:80'),
  // Mains — plant
  m('Tofu, rice and broccoli bowl', 'tofu-baked:180 white-rice:220 sesame-oil:8', 'broccoli:150 carrot:60'),
  m('Seitan and vegetable noodle stir-fry', 'seitan:150 rice-noodles:220 sesame-oil:10', 'bell-pepper:100 green-beans:80'),
  m('Tempeh quinoa bowl with tahini', 'tempeh:130 quinoa:200 tahini:15', 'kale:60 carrot:60'),
  im('Soy chunk curry with basmati rice', 'soy-chunks:50 basmati-rice:220 cooking-oil:10', 'tomato:120 peas:60'),
  m('Lentil and seitan bolognese', 'seitan:100 lentils-cooked:120 pasta:200 olive-oil:10', 'tomato:150'),
  im('Chickpea and tofu curry with rice', 'tofu-firm:150 chickpeas-cooked:100 basmati-rice:200 cooking-oil:8', 'spinach:100'),
  m('Seitan fajita wraps with avocado', 'seitan:130 tortilla-wrap:120 avocado:60', 'bell-pepper:120 onion:50'),
  m('Black bean and seitan burrito bowl', 'seitan:100 black-beans:120 brown-rice:180 avocado:60', 'tomato:80'),
  im('Soy chunk pulao with cucumber salad', 'soy-chunks:50 basmati-rice:220 cashews:15', 'peas:60 cucumber:100'),
  m('Tofu and edamame noodle bowl', 'tofu-baked:120 edamame:80 rice-noodles:220 sesame-oil:8', 'cabbage:100'),
  im('Dal, soy chunk sabzi and roti', 'soy-chunks:40 dal:200 roti:120 cooking-oil:5', 'okra:100'),
  m('Tempeh, sweet potato and green bean tray bake', 'tempeh:150 sweet-potato:300 olive-oil:10', 'green-beans:150'),
  m('Lemon tofu couscous with roasted vegetables', 'tofu-baked:200 couscous:220 olive-oil:10', 'zucchini:120 bell-pepper:100'),
  // Mains — eggs and dairy
  im('Paneer tikka with roti and salad', 'paneer:120 roti:120 hung-curd:100', 'bell-pepper:80 cucumber:100'),
  im('Palak paneer with basmati rice', 'paneer:100 basmati-rice:220 curd:150', 'spinach:150 onion:40'),
  m('Egg fried rice with tofu and peas', 'egg:100 tofu-baked:100 white-rice:250 sesame-oil:8', 'peas:60'),
  m('Greek lentil and feta salad with pita', 'lentils-cooked:200 feta:50 pita:60 skyr:150', 'cucumber:120'),
  m('Cheesy bean and cottage cheese jacket potato', 'potato-boiled:350 cottage-cheese:220 baked-beans:150 cheddar:20', 'mixed-salad:60'),
  m('Caprese pasta with seitan and mozzarella', 'pasta-wholewheat:220 mozzarella:60 seitan:100 olive-oil:8', 'tomato:150'),
  // Mains — fish
  m('Salmon, potatoes and asparagus', 'salmon:140 potato-boiled:350 olive-oil:5', 'asparagus:120'),
  m('Tuna pasta with tomato and olive oil', 'tuna-water:120 pasta:250 olive-oil:12', 'tomato:120 spinach:60'),
  m('Garlic prawn rice with green beans', 'shrimp:170 basmati-rice:250 olive-oil:12', 'green-beans:120'),
  m('Baked cod with couscous and vegetables', 'cod:180 couscous:230 olive-oil:12', 'zucchini:120 tomato:100'),
  m('Fish tacos with avocado', 'tilapia:150 corn-tortilla:120 avocado:60', 'cabbage:100 tomato:80'),
  m('Teriyaki salmon rice bowl', 'salmon:130 white-rice:250 edamame:60', 'broccoli:120 carrot:50'),
  // Mains — meat
  m('Chicken, rice and broccoli bowl', 'chicken-breast:160 white-rice:250 olive-oil:10', 'broccoli:150'),
  m('Beef mince and tomato pasta', 'lean-beef-mince:140 pasta:250 olive-oil:8', 'tomato:150 onion:50'),
  m('Steak with sweet potato and green beans', 'sirloin-steak:170 sweet-potato:300 olive-oil:8', 'green-beans:150'),
  im('Chicken curry with basmati rice', 'chicken-thigh:150 basmati-rice:250 cooking-oil:8', 'onion:60 tomato:120'),
  m('Turkey and avocado wraps with salad', 'turkey-breast:130 tortilla-wrap:120 avocado:60', 'lettuce:60 tomato:80'),
  m('Pork loin, potatoes and cabbage', 'pork-loin:150 potato-boiled:350 butter:8', 'cabbage:150 carrot:60'),
  m('Chicken burrito bowl', 'chicken-breast:140 brown-rice:200 black-beans:100 avocado:50', 'tomato:80'),
  im('Chicken tikka with roti and raita', 'chicken-breast:150 roti:120 curd:120 ghee:5', 'cucumber:100'),
  m('Turkey mince noodle stir-fry', 'turkey-mince:140 noodles-egg:220 sesame-oil:5', 'bell-pepper:100 cabbage:80'),
  // Indian — breakfasts
  ib('Moong dal chilla with paneer filling', 'moong-chilla:180 paneer-low-fat:80 cooking-oil:3', 'tomato:60'),
  ib('Besan chilla with hung curd', 'besan-chilla:180 hung-curd:200', 'tomato:80'),
  ib('Poha with paneer cubes', 'poha:220 paneer-low-fat:100', 'peas:40'),
  ib('Upma with curd and a whey shake', 'upma:250 curd:150 whey:30'),
  ib('Dalia porridge with milk and almonds', 'dalia:250 milk-semi:250 whey:30 almonds:10', 'banana:80'),
  ib('Idli with sambar and hung curd', 'idli:160 hung-curd:200 coconut-chutney:20', 'sambar:200'),
  ib('Sattu-stuffed roti with hung curd', 'roti:120 sattu:40 hung-curd:200 ghee:5', 'cucumber:80'),
  ib('Methi thepla with hung curd', 'thepla:120 hung-curd:250', 'tomato:60'),
  ib('Paneer paratha with hung curd', 'paneer-paratha:120 hung-curd:250', 'cucumber:80'),
  ib('Tofu bhurji with roti', 'tofu-firm:180 roti:120 cooking-oil:5', 'tomato:80 bell-pepper:50'),
  ib('Moong dal chilla with a protein shake', 'moong-chilla:180 plant-protein:30 coconut-chutney:20', 'tomato:80'),
  ib('Besan chilla with tofu filling', 'besan-chilla:180 tofu-firm:120', 'spinach:60'),
  ib('Ragi roti with tofu and capsicum', 'ragi-roti:100 tofu-firm:180 cooking-oil:5', 'bell-pepper:100'),
  ib('Sattu and banana shake with peanuts', 'sattu:40 plant-protein:30 peanuts:15', 'banana:120'),
  ib('Egg bhurji with roti', 'egg-bhurji:130 egg-whites:100 roti:120', 'tomato:80'),
  ib('Masala omelette with roti', 'egg:100 egg-whites:120 roti:80 cooking-oil:5', 'tomato:80'),
  // Indian — mains
  im('Soya chunk curry with jeera rice', 'soy-chunks:50 jeera-rice:220 cooking-oil:5', 'tomato:120 spinach:80'),
  im('Rajma chawal with tofu tikka', 'rajma-chawal:300 tofu-baked:130', 'cucumber:100'),
  im('Chana masala with roti and tofu', 'chana-masala:200 roti:120 tofu-baked:100', 'cucumber:100'),
  im('Dal and tofu palak with bajra roti', 'dal:200 bajra-roti:100 tofu-firm:150 cooking-oil:5', 'spinach:100'),
  im('Moong khichdi with soya chunks', 'khichdi:300 soy-chunks:40 cooking-oil:5', 'tomato:80'),
  im('Bhindi, soya dal and jowar roti', 'soy-chunks:40 dal:150 jowar-roti:100 cooking-oil:5', 'okra:120'),
  im('Palak paneer with roti', 'paneer-low-fat:150 roti:120 ghee:5', 'spinach:150'),
  im('Paneer tikka with jeera rice and raita', 'paneer-low-fat:150 jeera-rice:200 raita:120', 'bell-pepper:100'),
  im('Matar paneer with roti', 'paneer-low-fat:140 roti:120 cooking-oil:6', 'peas:80 tomato:100'),
  im('Kadhi chawal with paneer tikka', 'kadhi:200 basmati-rice:180 paneer-low-fat:120', 'cucumber:100'),
  im('Dal, rice and paneer sabzi', 'dal:200 white-rice:200 paneer-low-fat:120 ghee:5', 'green-beans:80'),
  im('Khichdi with paneer and hung curd', 'khichdi:300 paneer-low-fat:100 hung-curd:120', 'cucumber:100'),
  im('Soya pulao with raita', 'soy-chunks:50 basmati-rice:200 raita:150 ghee:5', 'bell-pepper:60'),
  im('Rajma chawal with hung curd', 'rajma-chawal:350 hung-curd:200', 'cucumber:100'),
  im('Lauki, moong dal and roti with paneer', 'moong-dal:150 roti:80 paneer-low-fat:100 ghee:5', 'lauki-sabzi:150'),
  im('Egg curry with rice', 'egg:100 egg-whites:120 basmati-rice:220 cooking-oil:5', 'tomato:120'),
  im('Egg curry with roti', 'egg:100 egg-whites:120 roti:120 cooking-oil:5', 'tomato:100'),
  im('Fish curry with rice', 'tilapia:170 basmati-rice:240 cooking-oil:10', 'tomato:120 onion:40'),
  im('Tandoori fish with roti and raita', 'cod:180 roti:120 raita:120 cooking-oil:6', 'cucumber:80'),
  im('Masala prawns with jeera rice', 'shrimp:170 jeera-rice:230 cooking-oil:6', 'bell-pepper:100'),
  im('Chicken biryani with raita', 'chicken-biryani:300 chicken-breast:80 raita:120', 'cucumber:100'),
  im('Tandoori chicken with roti and salad', 'tandoori-chicken:180 roti:120 hung-curd:80', 'tomato:80'),
  im('Chicken curry with roti', 'chicken-breast:160 roti:120 cooking-oil:10', 'tomato:120'),
  im('Chicken saag with rice', 'chicken-breast:160 basmati-rice:220 ghee:8', 'spinach:120'),
  im('Dal, rice and chicken tikka', 'dal:200 white-rice:180 chicken-tikka:130', 'cucumber:100'),
  // Indian — snacks
  is('Roasted chana and chaas with a whey shake', 'roasted-chana:40 buttermilk:250 whey:30'),
  is('Whey lassi with banana', 'whey:30 curd:150', 'banana:100'),
  is('Hung curd with mango and almonds', 'hung-curd:250 almonds:10', 'mango:100'),
  is('Paneer cubes, makhana and cucumber', 'paneer-low-fat:80 makhana:25', 'cucumber:100'),
  is('Dhokla with hung curd', 'dhokla:120 hung-curd:200'),
  is('Makhana with a warm whey milk', 'makhana:25 milk-semi:250 whey:15'),
  is('Sattu and banana shake', 'sattu:30 plant-protein:30', 'banana:80'),
  is('Roasted chana, guava and a protein shake', 'roasted-chana:40 plant-protein:30', 'guava:120'),
  is('Makhana, apple and a protein shake', 'makhana:30 plant-protein:30', 'apple:120'),
  is('Murmura chaat with tofu and peanuts', 'murmura:25 tofu-baked:100 peanuts:10', 'tomato:60 cucumber:60'),
  is('Soya milk shake with dates', 'soy-milk:250 plant-protein:30', 'dates:25'),
  is('Sprouts chaat with peanuts and a protein shake', 'sprouts:150 peanuts:15 plant-protein:30', 'tomato:60'),
  is('Boiled eggs and roasted chana', 'egg:50 egg-whites:100 roasted-chana:30', 'cucumber:100'),
  is('Chicken tikka with cucumber and murmura', 'chicken-tikka:100 murmura:20', 'cucumber:100'),
  // Snacks — plant
  s('Protein shake and a banana', 'plant-protein:30 soy-milk:250', 'banana:120'),
  s('Soy yogurt with berries and pumpkin seeds', 'soy-yogurt-protein:250 pumpkin-seeds:15', 'mixed-berries:100'),
  s('Edamame and fruit', 'edamame:150', 'orange:130'),
  s('Hummus and tofu pita', 'pita:60 hummus:40 tofu-baked:100', 'carrot:80'),
  s('Rice cakes with peanut butter and a shake', 'rice-cakes:27 peanut-butter:15 plant-protein:30', 'strawberries:100'),
  s('Apple, almonds and a protein shake', 'plant-protein:30 almonds:15', 'apple:150'),
  s('Crispy baked tofu with cucumber and rice cakes', 'tofu-baked:120 rice-cakes:18', 'cucumber:100'),
  s('Chocolate protein oats pot', 'oats:30 plant-protein:30 soy-milk:200 dark-chocolate:10'),
  // Snacks — eggs and dairy
  s('Greek yogurt with mango and mixed nuts', 'greek-yogurt-0:250 mixed-nuts:15', 'mango:100'),
  s('Cottage cheese and pineapple', 'cottage-cheese:220 rice-cakes:18', 'pineapple:120'),
  s('Whey shake with a banana', 'whey:30 milk-semi:250', 'banana:120'),
  s('Boiled eggs on toast', 'egg:100 bread-wholemeal:40', 'tomato:80'),
  s('Skyr with granola and raspberries', 'skyr:200 granola:30', 'raspberries:80'),
  s('Protein bar and an apple', 'protein-bar:60', 'apple:150'),
  // Snacks — fish and meat
  s('Tuna on rice cakes', 'tuna-water:100 rice-cakes:27 cream-cheese-light:20', 'cucumber:80'),
  s('Turkey and hummus pita', 'deli-turkey:80 pita:60 hummus:30', 'bell-pepper:80'),
];

type Kind = MealTemplate['kind'];

// ───────────────────────────────────────────────────────────── allergies and diets

/** Swaps that do not change what the dish is called: fats, garnishes, the milk in a shake, the flour of a roti. */
const QUIET_SWAPS: ReadonlyArray<{ ids: string[]; named: RegExp | null }> = [
  { ids: ['cooking-oil', 'olive-oil', 'ghee', 'butter', 'sesame-oil'], named: null },
  { ids: ['roti', 'jowar-roti', 'bajra-roti', 'ragi-roti'], named: /jowar|bajra|ragi/i },
  { ids: ['almonds', 'walnuts', 'cashews', 'peanuts', 'pumpkin-seeds'], named: /almond|walnut|cashew|nut|seed/i },
  { ids: ['milk-semi', 'soy-milk', 'oat-milk', 'almond-milk'], named: /milk/i },
  { ids: ['plant-protein', 'whey'], named: /whey/i },
];
/** Whether a dish is named after this food, in English or Hindi: matar paneer needs its peas. */
const mentions = (title: string, food: Food): boolean => {
  const words = knownNames(food).replace(/\b(cooked|raw|green|baked|boiled|frozen|mixed)\b/g, '').split(/[^a-z]+/).filter((w) => w.length > 2);
  const inTitle = title.toLowerCase();
  return words.some((w) => inTitle.includes(w.replace(/s$/, '')));
};

/** The dish made safe for these rules, or null when what makes it that dish is not allowed. */
function adapt(t: MealTemplate, rules: FoodRules): MealTemplate | null {
  const ok = (id: string): boolean => fitsRules(mustFind(id), rules);
  const flex: MealTemplate['flex'] = [];
  for (const item of t.flex) {
    if (ok(item.foodId)) {
      flex.push(item);
      continue;
    }
    const swap = QUIET_SWAPS.find((q) => q.ids.includes(item.foodId) && !q.named?.test(t.title));
    const next = swap?.ids.find((id) => ok(id) && ![...t.flex, ...t.fixed, ...flex].some((i) => i.foodId === id));
    if (!next) return null;
    flex.push({ foodId: next, grams: item.grams });
  }
  const fixed = t.fixed.filter((i) => ok(i.foodId));
  if (t.fixed.some((i) => !ok(i.foodId) && mentions(t.title, mustFind(i.foodId)))) return null;
  return flex.length + fixed.length < 2 ? null : { ...t, flex, fixed };
}

/** Plain plates put together from whatever is allowed, for combinations of rules that leave too few recipes. */
const PLATES: Record<Kind, { protein: string; carb: string; fresh: string }> = {
  breakfast: {
    protein: 'paneer-low-fat:120 tofu-firm:170 egg:100 hung-curd:250 plant-protein:30 whey:30 moong-chilla:180 chicken-breast:100 pumpkin-seeds:30',
    carb: 'roti:80 jowar-roti:100 bajra-roti:100 oats:60 dalia:250 idli:160 murmura:40 white-rice:180 quinoa:180',
    fresh: 'banana:100 tomato:100 papaya:120 apple:120 spinach:80 mango:100',
  },
  main: {
    protein: 'paneer-low-fat:150 tofu-firm:180 soy-chunks:50 chicken-breast:160 tilapia:170 moong-dal:250 chickpeas-cooked:200 egg:150 seitan:140 hung-curd:300 quinoa:250 pumpkin-seeds:40',
    carb: 'basmati-rice:220 roti:120 jowar-roti:100 bajra-roti:100 potato-boiled:350 sweet-potato:300 brown-rice:220',
    fresh: 'spinach:120 okra:120 tomato:120 cabbage:120 cauliflower:120 bell-pepper:100 cucumber:120',
  },
  snack: {
    protein: 'hung-curd:200 plant-protein:30 whey:30 paneer-low-fat:80 tofu-baked:100 roasted-chana:40 egg-whites:120 pumpkin-seeds:25 chicken-breast:80',
    carb: 'makhana:25 murmura:25 rice-cakes:27 dates:30 oats:30',
    fresh: 'apple:150 banana:120 guava:120 orange:130 papaya:150 cucumber:120 pomegranate:90',
  },
};
/** Enough dishes for a day without repeats, plus a few to swap in. */
const MIN_CHOICE = 5;

function plates(kind: Kind, rules: FoodRules): MealTemplate[] {
  const pick = (text: string) => parseItems(text).filter((i) => fitsRules(mustFind(i.foodId), rules));
  const [protein, carb, fresh] = [pick(PLATES[kind].protein), pick(PLATES[kind].carb), pick(PLATES[kind].fresh)];
  const oil = kind === 'main' ? pick('cooking-oil:8 olive-oil:8 ghee:8 butter:8').slice(0, 1) : [];
  const short = (id: string): string => (mustFind(id).name.split(/[,(]/)[0] ?? id).trim();
  const out = new Map<string, MealTemplate>();
  for (let i = 0; i < Math.max(protein.length, carb.length, fresh.length); i++) {
    const parts = [protein[i % (protein.length || 1)], carb[i % (carb.length || 1)], fresh[i % (fresh.length || 1)]].filter((p) => p !== undefined);
    const names = parts.map((p, n) => (n === 0 ? short(p.foodId) : short(p.foodId).toLowerCase()));
    if (new Set(names).size < 2) continue;
    const title = names.length === 2 ? names.join(' with ') : `${names[0]} with ${names[1]} and ${names[2]}`;
    const side = fresh.length > 0 ? parts.slice(-1) : [];
    out.set(title, { kind, title, flex: [...parts.slice(0, parts.length - side.length), ...oil], fixed: side, diets: [rules.diet], indian: true });
  }
  return [...out.values()];
}

type Pools = Record<Kind, MealTemplate[]>;

/** Every dish the rules allow. Indian menus reach for other cuisines only when nothing else is left. */
function poolsFor(rules: FoodRules): Pools {
  const pool = (kind: Kind): MealTemplate[] => {
    const all = MEAL_TEMPLATES.filter((t) => t.kind === kind).flatMap((t) => adapt(t, rules) ?? []);
    let out = rules.cuisine === 'indian' ? all.filter((t) => t.indian) : all;
    if (out.length < MIN_CHOICE) out = [...out, ...plates(kind, rules)];
    if (out.length < MIN_CHOICE) out = [...out, ...all.filter((t) => !out.includes(t))];
    return out;
  };
  return { breakfast: pool('breakfast'), main: pool('main'), snack: pool('snack') };
}

const asRules = (r: DietStyle | FoodRules): FoodRules => (typeof r === 'string' ? { diet: r, cuisine: 'any', allergies: [], avoidFoods: [] } : r);

/** Optional extras added only when a dish alone cannot carry the meal's share. */
const INDIAN_SIDES: Record<Kind, string[]> = {
  breakfast: ['banana', 'roti', 'jowar-roti', 'hung-curd', 'whey', 'plant-protein', 'almonds', 'milk-semi', 'pumpkin-seeds'],
  main: ['roti', 'jowar-roti', 'basmati-rice', 'hung-curd', 'buttermilk', 'banana', 'mango', 'ghee', 'cooking-oil', 'soy-yogurt-protein'],
  snack: ['banana', 'dates', 'makhana', 'roasted-chana', 'almonds', 'peanuts', 'whey', 'plant-protein', 'pumpkin-seeds'],
};
const SIDES: Record<Kind, string[]> = {
  breakfast: ['orange-juice', 'banana', 'bread-wholemeal', 'oats', 'plant-protein', 'whey', 'almonds'],
  main: ['bread-sourdough', 'orange-juice', 'banana', 'mango', 'soy-yogurt-protein', 'greek-yogurt-0', 'olive-oil'],
  snack: ['dates', 'banana', 'orange-juice', 'granola', 'mixed-nuts', 'plant-protein', 'whey'],
};

// ───────────────────────────────────────────────────────────── fitting

interface Variable {
  food: Food;
  min: number;
  max: number;
  /** Portion the solver is gently pulled towards. */
  usual: number;
  pull: number;
  grams: number;
}

/** Weights on squared gram errors, roughly in kcal units, protein counted most. */
const W = { protein: 64, carbs: 16, fat: 45 };

function solve(vars: Variable[], base: Macros, target: Macros, frozen: (v: Variable) => boolean): void {
  for (let pass = 0; pass < 60; pass++) {
    for (const v of vars) {
      if (frozen(v)) continue;
      let protein = target.proteinG - base.proteinG;
      let carbs = target.carbsG - base.carbsG;
      let fat = target.fatG - base.fatG;
      for (const o of vars) {
        if (o === v) continue;
        protein -= (o.food.proteinG * o.grams) / 100;
        carbs -= (o.food.carbsG * o.grams) / 100;
        fat -= (o.food.fatG * o.grams) / 100;
      }
      const ap = v.food.proteinG / 100;
      const ac = v.food.carbsG / 100;
      const af = v.food.fatG / 100;
      const num = W.protein * ap * protein + W.carbs * ac * carbs + W.fat * af * fat + v.pull * v.usual;
      const den = W.protein * ap * ap + W.carbs * ac * ac + W.fat * af * af + v.pull;
      v.grams = clamp(num / den, v.min, v.max);
    }
  }
}

function sumMacros(items: readonly Macros[]): Macros {
  const t = items.reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      proteinG: acc.proteinG + i.proteinG,
      carbsG: acc.carbsG + i.carbsG,
      fatG: acc.fatG + i.fatG,
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );
  return { kcal: round(t.kcal), proteinG: round(t.proteinG, 1), carbsG: round(t.carbsG, 1), fatG: round(t.fatG, 1) };
}

function planned(food: Food, grams: number): PlannedFood {
  const k = grams / 100;
  return {
    foodId: food.id,
    grams,
    kcal: round(food.kcal * k),
    proteinG: round(food.proteinG * k, 1),
    carbsG: round(food.carbsG * k, 1),
    fatG: round(food.fatG * k, 1),
  };
}

function mustFind(id: string): Food {
  const food = findFood(id);
  if (!food) throw new Error(`Unknown food in meal template: ${id}`);
  return food;
}

/** Portions one dish (plus up to `maxSides` sides) towards the target. */
function portion(tpl: MealTemplate, slot: MealSlot, target: Macros, rules: FoodRules): PlannedMeal {
  const fixed = tpl.fixed.map((i) => planned(mustFind(i.foodId), i.grams));
  const base = sumMacros(fixed);
  const vars: Variable[] = tpl.flex.map((i) => {
    const step = stepFor(i.foodId);
    const max = Math.floor(portionCap(i.foodId) / step) * step;
    // Milk in a bowl or shake keeps most of its usual pour, or the dish stops making sense.
    const share = i.foodId.includes('milk') ? 0.6 : 0.25;
    const min = Math.min(max, Math.max(step, roundTo(i.grams * share, step)));
    return { food: mustFind(i.foodId), min, max, usual: i.grams, pull: 120 / (i.grams * i.grams), grams: i.grams };
  });
  solve(vars, base, target, () => false);

  // Add sides one at a time, only while the dish is clearly short.
  const used = new Set([...tpl.flex, ...tpl.fixed].map((i) => i.foodId));
  const maxSides = Math.max(0, 5 - used.size);
  for (let n = 0; n < Math.min(3, maxSides); n++) {
    const now = sumMacros([base, ...vars.map((v) => planned(v.food, v.grams))]);
    const gap = {
      protein: Math.max(0, target.proteinG - now.proteinG),
      carbs: Math.max(0, target.carbsG - now.carbsG),
      fat: Math.max(0, target.fatG - now.fatG),
    };
    if (target.kcal - now.kcal < Math.max(80, target.kcal * 0.08) && gap.protein < 6) break;
    let best: Food | undefined;
    let bestScore = 0;
    for (const id of (rules.cuisine === 'indian' ? INDIAN_SIDES : SIDES)[tpl.kind]) {
      const food = mustFind(id);
      if (used.has(id) || !fitsRules(food, rules)) continue;
      // How much of the remaining gap one usual serving closes, penalising overshoot.
      const k = Math.min(food.serving.grams * 1.5, portionCap(id)) / 100;
      const score = (['protein', 'carbs', 'fat'] as const).reduce((acc, key) => {
        const amount = k * (key === 'protein' ? food.proteinG : key === 'carbs' ? food.carbsG : food.fatG);
        return acc + W[key] * (gap[key] ** 2 - (gap[key] - amount) ** 2);
      }, 0);
      if (score > bestScore) {
        best = food;
        bestScore = score;
      }
    }
    if (!best) break;
    used.add(best.id);
    const step = stepFor(best.id);
    const max = Math.floor(portionCap(best.id) / step) * step;
    vars.push({ food: best, min: 0, max, usual: 0, pull: 0.002, grams: 0 });
    solve(vars, base, target, () => false);
  }

  // Round countable foods first, then let the weighable ones absorb the difference.
  const countable = (v: Variable) => UNIT_GRAMS[v.food.id] !== undefined;
  for (const v of vars) if (countable(v)) v.grams = clamp(roundTo(v.grams, stepFor(v.food.id)), v.min, v.max);
  solve(vars, base, target, countable);
  for (const v of vars) if (!countable(v)) v.grams = clamp(roundTo(v.grams, 5), v.min, v.max);

  const items = [...vars.filter((v) => v.grams > 0).map((v) => planned(v.food, v.grams)), ...fixed];
  return { slot, title: tpl.title, items, totals: sumMacros(items) };
}

/** 0 is perfect; relative errors in energy, protein, carbs and fat. */
function misfit(got: Macros, want: Macros): number {
  const rel = (a: number, b_: number, floor: number) => Math.abs(a - b_) / Math.max(floor, b_);
  return (
    3 * rel(got.kcal, want.kcal, 200) +
    3 * rel(got.proteinG, want.proteinG, 15) +
    rel(got.carbsG, want.carbsG, 30) +
    rel(got.fatG, want.fatG, 15)
  );
}

/** Stricter than the promised tolerances, so later meals and swaps keep some slack. */
function dayOk(totals: Macros, targets: Macros): boolean {
  return (
    Math.abs(totals.kcal - targets.kcal) <= targets.kcal * 0.045 &&
    Math.abs(totals.proteinG - targets.proteinG) <= Math.min(targets.proteinG * 0.065, 10)
  );
}

// ───────────────────────────────────────────────────────────── the day

export function mealSlots(mealsPerDay: 3 | 4 | 5): MealSlot[] {
  if (mealsPerDay === 3) return ['breakfast', 'lunch', 'dinner'];
  if (mealsPerDay === 4) return ['breakfast', 'lunch', 'snack', 'dinner'];
  return ['breakfast', 'snack', 'lunch', 'snack', 'dinner'];
}

const kindOf = (slot: MealSlot): MealTemplate['kind'] => (slot === 'lunch' || slot === 'dinner' ? 'main' : slot);

const ENERGY_SHARE: Record<MealSlot, number> = { breakfast: 1, lunch: 1.2, dinner: 1.2, snack: 0.55 };
const PROTEIN_SHARE: Record<MealSlot, number> = { breakfast: 1, lunch: 1.15, dinner: 1.15, snack: 0.7 };

/** Flexible meals are fitted last so they can absorb what earlier ones missed. */
const FIT_ORDER: Record<MealSlot, number> = { snack: 0, breakfast: 1, lunch: 2, dinner: 3 };

/** Dishes with meat or fish first for those who eat them, by the four broad diets. */
const BROAD: DietStyle[] = ['omnivore', 'pescatarian', 'vegetarian', 'vegan'];
/** In a mixed menu, Indian dishes are one cuisine among several. */
const INDIAN_SHARE = 0.4;

/**
 * Shuffled candidates that favour what sets a diet apart: an omnivore should mostly see meat, fish,
 * egg and dairy dishes even though every plant dish also fits.
 */
function candidates(slot: MealSlot, pools: Pools, cuisine: FoodRules['cuisine'], avoid: ReadonlySet<string>, rng: Rng): MealTemplate[] {
  return pools[kindOf(slot)]
    .filter((t) => !avoid.has(t.title))
    .map((tpl) => {
      const weight = (5 - BROAD.filter((d) => tpl.diets.includes(d)).length) ** 1.5 * (cuisine === 'any' && tpl.indian ? INDIAN_SHARE : 1);
      return { tpl, key: rng.next() ** (1 / weight) };
    })
    .sort((x, y) => y.key - x.key)
    .map((c) => c.tpl);
}

function buildDay(targets: Macros, rules: FoodRules, pools: Pools, slots: MealSlot[], seed: number): MealPlan {
  const rng = createRng(seed);
  const order = slots.map((slot, i) => ({ slot, i })).sort((x, y) => FIT_ORDER[x.slot] - FIT_ORDER[y.slot] || x.i - y.i);
  const meals: PlannedMeal[] = [];
  const used = new Set<string>();
  const left = { ...targets };
  let energyLeft = slots.reduce((a, sl) => a + ENERGY_SHARE[sl], 0);
  let proteinLeft = slots.reduce((a, sl) => a + PROTEIN_SHARE[sl], 0);

  for (const { slot, i } of order) {
    const e = ENERGY_SHARE[slot] / energyLeft;
    const p = PROTEIN_SHARE[slot] / proteinLeft;
    const want: Macros = {
      kcal: Math.max(0, left.kcal * e),
      proteinG: Math.max(0, left.proteinG * p),
      carbsG: Math.max(0, left.carbsG * e),
      fatG: Math.max(0, left.fatG * e),
    };
    // First dish in shuffled order that fits well; otherwise the closest of those tried.
    let best: PlannedMeal | undefined;
    for (const tpl of candidates(slot, pools, rules.cuisine, used, rng).slice(0, 14)) {
      const meal = portion(tpl, slot, want, rules);
      if (!best || misfit(meal.totals, want) < misfit(best.totals, want)) best = meal;
      if (misfit(best.totals, want) < 0.75) break;
    }
    // Rules so strict that nothing is left: the meal is missing, and the screen says why.
    if (!best) continue;
    meals[i] = best;
    used.add(best.title);
    left.kcal -= best.totals.kcal;
    left.proteinG -= best.totals.proteinG;
    left.carbsG -= best.totals.carbsG;
    left.fatG -= best.totals.fatG;
    energyLeft -= ENERGY_SHARE[slot];
    proteinLeft -= PROTEIN_SHARE[slot];
  }
  const served = meals.filter(Boolean);
  return { meals: served, totals: dayTotals(served), targets: { ...targets } };
}

function dayTotals(meals: PlannedMeal[]): Macros {
  const t = sumMacros(meals.flatMap((meal) => meal.items));
  return { kcal: t.kcal, proteinG: round(t.proteinG), carbsG: round(t.carbsG), fatG: round(t.fatG) };
}

/** An example day that meets the targets. Same inputs and seed always give the same plan. */
export function buildMealPlan(targets: Macros, food: DietStyle | FoodRules, mealsPerDay: 3 | 4 | 5, seed: number): MealPlan {
  const rules = asRules(food);
  const pools = poolsFor(rules);
  const slots = mealSlots(mealsPerDay);
  let best = buildDay(targets, rules, pools, slots, mixSeed('meals', seed, 0));
  for (let attempt = 1; attempt < 12 && !dayOk(best.totals, targets); attempt++) {
    const next = buildDay(targets, rules, pools, slots, mixSeed('meals', seed, attempt));
    if (misfit(next.totals, targets) < misfit(best.totals, targets) || dayOk(next.totals, targets)) best = next;
  }
  return best;
}

/** Replaces one meal with a different dish covering the same share of the day. */
export function swapMeal(plan: MealPlan, mealIndex: number, food: DietStyle | FoodRules, seed: number): MealPlan {
  const rules = asRules(food);
  const old = plan.meals[mealIndex];
  if (!old) return plan;
  const others = sumMacros(plan.meals.filter((_, i) => i !== mealIndex).flatMap((meal) => meal.items));
  const want: Macros = {
    kcal: Math.max(0, plan.targets.kcal - others.kcal),
    proteinG: Math.max(0, plan.targets.proteinG - others.proteinG),
    carbsG: Math.max(0, plan.targets.carbsG - others.carbsG),
    fatG: Math.max(0, plan.targets.fatG - others.fatG),
  };
  const used = new Set(plan.meals.map((meal) => meal.title));
  const rng = createRng(mixSeed('swap', seed, mealIndex, old.title));
  let chosen: PlannedMeal | undefined;
  let chosenScore = Infinity;
  for (const tpl of candidates(old.slot, poolsFor(rules), rules.cuisine, used, rng)) {
    const meal = portion(tpl, old.slot, want, rules);
    const totals = dayTotals(plan.meals.map((current, i) => (i === mealIndex ? meal : current)));
    const ok = dayOk(totals, plan.targets);
    const score = misfit(meal.totals, want) + (ok ? 0 : 100);
    if (score < chosenScore) {
      chosen = meal;
      chosenScore = score;
    }
    if (ok && score < 0.9) break;
  }
  if (!chosen) return plan;
  const meals = plan.meals.map((current, i) => (i === mealIndex ? (chosen as PlannedMeal) : current));
  return { meals, totals: dayTotals(meals), targets: { ...plan.targets } };
}

// ───────────────────────────────────────────────────────────── right now

/** Below this, the day's calories count as reached. */
export const DAY_DONE_KCAL = 100;
/** A meal smaller than this is put together like a snack, whatever the time. */
const SMALL_MEAL_KCAL = 260;
/** After skipped meals, one plate still stays within this multiple of its usual share. */
const CATCH_UP = 1.5;

const slotAt = (hour: number): MealSlot => (hour < 4 ? 'snack' : hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 19 ? 'snack' : 'dinner');
const TIME_ORDER: Record<MealSlot, number> = { breakfast: 0, lunch: 1, snack: 2, dinner: 3 };

export interface EatNow {
  slot: MealSlot;
  /** What is left of the day's targets, never below zero. */
  left: Macros;
  /** A sensible size for this meal; the rest is for the meals after it. */
  aim: Macros;
  /** The day's calories are reached, so there are no ideas. */
  done: boolean;
  /** Calories that no meal still to come will cover, because earlier ones were skipped. */
  spareKcal: number;
  ideas: PlannedMeal[];
}

/** What to eat at this hour: a few dishes sized to what is left of today. */
export function eatNow(input: { targets: Macros; eaten: Macros; logged: readonly MealSlot[]; mealsPerDay: 3 | 4 | 5; hour: number; food: DietStyle | FoodRules; seed: number; count?: number }): EatNow {
  const { targets, eaten, logged, hour, count = 3 } = input;
  const rules = asRules(input.food);
  const now = slotAt(hour);
  const slot = logged.includes(now) ? 'snack' : now;
  const left: Macros = {
    kcal: Math.max(0, round(targets.kcal - eaten.kcal)),
    proteinG: Math.max(0, round(targets.proteinG - eaten.proteinG)),
    carbsG: Math.max(0, round(targets.carbsG - eaten.carbsG)),
    fatG: Math.max(0, round(targets.fatG - eaten.fatG)),
  };
  const none: Macros = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  if (left.kcal < DAY_DONE_KCAL) return { slot, left, aim: none, done: true, spareKcal: 0, ideas: [] };

  const planned = mealSlots(input.mealsPerDay);
  // After midnight the whole new day is still to come.
  const position = hour < 4 ? -1 : TIME_ORDER[now];
  const later = [...new Set(planned)].filter((s) => s !== slot && TIME_ORDER[s] > position && !logged.includes(s));
  const share = (of: Record<MealSlot, number>): number => of[slot] / (of[slot] + later.reduce((n, s) => n + of[s], 0));
  const usual = (targets.kcal * ENERGY_SHARE[slot]) / planned.reduce((n, s) => n + ENERGY_SHARE[s], 0);
  const wanted = left.kcal * share(ENERGY_SHARE);
  const kcal = Math.min(wanted, Math.max(usual * CATCH_UP, DAY_DONE_KCAL));
  const proteinG = Math.min(left.proteinG * share(PROTEIN_SHARE), (kcal * 0.4) / 4);
  // The rest is split the way the day still needs it, within what a normal dish can be.
  const rest = kcal - proteinG * 4;
  const energy = left.carbsG * 4 + left.fatG * 9;
  const fatShare = clamp(energy > 0 ? (left.fatG * 9) / energy : 0.3, 0.2, 0.5);
  const aim: Macros = { kcal: round(kcal), proteinG: round(proteinG), carbsG: round((rest * (1 - fatShare)) / 4), fatG: round((rest * fatShare) / 9) };

  const like: MealSlot = kcal < SMALL_MEAL_KCAL ? 'snack' : slot;
  const tried = candidates(like, poolsFor(rules), rules.cuisine, new Set(), createRng(mixSeed('now', input.seed, slot)))
    .slice(0, 24)
    .map((tpl) => portion(tpl, slot, aim, rules));
  const best = [...tried].sort((x, y) => misfit(x.totals, aim) - misfit(y.totals, aim));
  const ideas: PlannedMeal[] = [];
  // Good fits in shuffled order with different main foods, then whatever comes closest.
  for (const meal of tried) if (ideas.length < count && misfit(meal.totals, aim) < 1 && !ideas.some((i) => i.items[0]?.foodId === meal.items[0]?.foodId)) ideas.push(meal);
  for (const meal of best) if (ideas.length < count && !ideas.includes(meal)) ideas.push(meal);
  return { slot, left, aim, done: false, spareKcal: later.length === 0 ? round(Math.max(0, left.kcal - kcal)) : 0, ideas };
}
