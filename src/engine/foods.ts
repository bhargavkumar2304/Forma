/**
 * Built-in food list. Values are per 100 g (or 100 ml) AS EATEN, rounded from standard reference
 * tables (USDA FoodData Central style). Carbohydrate includes fibre. Composite dishes and branded
 * styles (bars, pizza, curries) vary a lot between kitchens: treat them as typical estimates.
 */
import { allergensOf, isJain } from './allergens';
import type { DietStyle, Food, FoodGroup, FoodRules, MealSlot, Profile } from './types';
import { round } from './units';

/** Which diets a food fits: plant → all; dairy → not vegan; egg → also not egg-free; fish; meat → omnivore only. Jain is narrowed further by `isJain`. */
export type FoodSource = 'plant' | 'dairy' | 'egg' | 'fish' | 'meat';
type Source = FoodSource;

const DIETS: Record<Source, readonly DietStyle[]> = {
  plant: ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'jain', 'vegan'],
  dairy: ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'jain'],
  egg: ['omnivore', 'pescatarian', 'vegetarian'],
  fish: ['omnivore', 'pescatarian'],
  meat: ['omnivore'],
};

const SLOT_CODES: Record<string, MealSlot> = { B: 'breakfast', L: 'lunch', D: 'dinner', S: 'snack' };

/** id, name, kcal, protein, carbs, fat, fibre, source, meals, serving label, serving grams. */
type Row = [string, string, number, number, number, number, number, Source, string, string, number];

const PROTEIN: Row[] = [
  ['chicken-breast', 'Chicken breast, cooked', 165, 31, 0, 3.6, 0, 'meat', 'LDS', '1 breast (150 g)', 150],
  ['chicken-thigh', 'Chicken thigh, skinless, cooked', 179, 24.8, 0, 8.2, 0, 'meat', 'LD', '2 thighs (130 g)', 130],
  ['turkey-breast', 'Turkey breast, roasted', 147, 30, 0, 2.1, 0, 'meat', 'LDS', '1 portion (120 g)', 120],
  ['turkey-mince', 'Turkey mince, cooked', 203, 27.4, 0, 10.4, 0, 'meat', 'LD', '1 portion (125 g)', 125],
  ['deli-turkey', 'Turkey slices, deli', 104, 17, 4, 2, 0, 'meat', 'BLS', '4 slices (80 g)', 80],
  ['lean-beef-mince', 'Lean beef mince 5% fat, cooked', 164, 26, 0, 6, 0, 'meat', 'LD', '1 portion (125 g)', 125],
  ['beef-mince-15', 'Beef mince 15% fat, cooked', 250, 25.9, 0, 15.4, 0, 'meat', 'LD', '1 portion (125 g)', 125],
  ['sirloin-steak', 'Sirloin steak, lean, cooked', 183, 30, 0, 6.5, 0, 'meat', 'LD', '1 steak (170 g)', 170],
  ['pork-loin', 'Pork loin, roasted', 192, 28.6, 0, 7.8, 0, 'meat', 'LD', '1 portion (130 g)', 130],
  ['lamb-leg', 'Lamb leg, lean, roasted', 191, 28.3, 0, 7.7, 0, 'meat', 'LD', '1 portion (120 g)', 120],
  ['ham-lean', 'Ham, lean, sliced', 115, 18, 2, 4, 0, 'meat', 'BLS', '3 slices (75 g)', 75],
  ['egg', 'Egg, whole, boiled', 143, 12.6, 0.7, 9.5, 0, 'egg', 'BLDS', '1 large egg (50 g)', 50],
  ['egg-whites', 'Egg whites, cooked', 52, 11, 0.7, 0.2, 0, 'egg', 'BLDS', '3 whites (100 g)', 100],
  ['salmon', 'Salmon fillet, cooked', 206, 22, 0, 12.4, 0, 'fish', 'BLD', '1 fillet (130 g)', 130],
  ['smoked-salmon', 'Smoked salmon', 117, 18.3, 0, 4.3, 0, 'fish', 'BLS', '3 slices (60 g)', 60],
  ['tuna-water', 'Tuna, canned in water, drained', 116, 25.5, 0, 0.8, 0, 'fish', 'LDS', '1 can (110 g)', 110],
  ['cod', 'White fish (cod), cooked', 105, 23, 0, 0.9, 0, 'fish', 'LD', '1 fillet (150 g)', 150],
  ['tilapia', 'Tilapia, cooked', 128, 26, 0, 2.7, 0, 'fish', 'LD', '1 fillet (120 g)', 120],
  ['mackerel', 'Mackerel, cooked', 262, 23.9, 0, 17.8, 0, 'fish', 'LD', '1 fillet (100 g)', 100],
  ['shrimp', 'Shrimp (prawns), cooked', 99, 24, 0.2, 0.3, 0, 'fish', 'LDS', '1 portion (120 g)', 120],
  ['sardines', 'Sardines, canned in oil, drained', 208, 24.6, 0, 11.5, 0, 'fish', 'BLS', '1 can (90 g)', 90],
  ['tofu-firm', 'Firm tofu', 144, 17.3, 2.8, 8.7, 2.3, 'plant', 'BLDS', '1/2 block (150 g)', 150],
  ['tofu-baked', 'Extra-firm tofu, baked', 172, 19, 4, 10, 2, 'plant', 'LDS', '1 portion (120 g)', 120],
  ['tempeh', 'Tempeh', 192, 20.3, 7.6, 10.8, 5, 'plant', 'BLD', '1 portion (100 g)', 100],
  ['seitan', 'Seitan (wheat gluten), cooked', 141, 25, 8, 1.5, 1, 'plant', 'LD', '1 portion (100 g)', 100],
  ['edamame', 'Edamame, shelled, cooked', 121, 11.9, 8.9, 5.2, 5.2, 'plant', 'LDS', '1 cup (150 g)', 150],
  ['lentils-cooked', 'Lentils, cooked', 116, 9, 20.1, 0.4, 7.9, 'plant', 'LD', '1 cup (200 g)', 200],
  ['chickpeas-cooked', 'Chickpeas, cooked', 164, 8.9, 27.4, 2.6, 7.6, 'plant', 'LDS', '1 cup (165 g)', 165],
  ['black-beans', 'Black beans, cooked', 132, 8.9, 23.7, 0.5, 8.7, 'plant', 'BLD', '1 cup (170 g)', 170],
  ['kidney-beans', 'Kidney beans, cooked', 127, 8.7, 22.8, 0.5, 6.4, 'plant', 'LD', '1 cup (175 g)', 175],
  ['white-beans', 'White beans, cooked', 139, 9.7, 25, 0.4, 6.3, 'plant', 'LD', '1 cup (180 g)', 180],
  ['soy-chunks', 'Soy chunks, dry', 345, 52, 33, 0.5, 13, 'plant', 'LD', '1 portion (40 g dry)', 40],
  ['whey', 'Whey protein powder', 400, 80, 8, 6, 0, 'dairy', 'BS', '1 scoop (30 g)', 30],
  ['casein', 'Casein protein powder', 370, 78, 9, 2, 0, 'dairy', 'BS', '1 scoop (30 g)', 30],
  ['plant-protein', 'Plant protein powder (pea and rice)', 390, 77, 8, 6, 3, 'plant', 'BS', '1 scoop (30 g)', 30],
  ['paneer', 'Paneer', 296, 19, 4.5, 22, 0, 'dairy', 'BLDS', '1 portion (100 g)', 100],
  ['paneer-low-fat', 'Paneer, low fat', 190, 25, 6, 7, 0, 'dairy', 'BLDS', '1 portion (100 g)', 100],
  ['hung-curd', 'Hung curd, low fat', 62, 9.5, 4.5, 0.5, 0, 'dairy', 'BLDS', '1 katori (150 g)', 150],
  ['roasted-chana', 'Roasted chana', 369, 22, 58, 5.5, 16, 'plant', 'S', '1 handful (30 g)', 30],
  ['sprouts', 'Sprouts (moong), steamed', 48, 3.8, 8, 0.3, 2, 'plant', 'BLDS', '1 katori (100 g)', 100],
  ['moong-dal', 'Moong dal, plain cooked', 105, 7, 18.3, 0.4, 5, 'plant', 'LD', '1 katori (150 g)', 150],
  ['sattu', 'Sattu (roasted gram flour)', 395, 22, 62, 6.5, 14, 'plant', 'BS', '3 tbsp (40 g)', 40],
  ['besan', 'Besan (gram flour)', 387, 22.4, 57.8, 6.7, 10.8, 'plant', 'BLD', '1/2 katori (50 g)', 50],
  ['egg-bhurji', 'Egg bhurji', 165, 11, 3, 12, 0.5, 'egg', 'BLD', '2-egg bhurji (130 g)', 130],
  ['paneer-bhurji', 'Paneer bhurji', 210, 12, 6, 15.5, 1, 'dairy', 'BLD', '1 katori (150 g)', 150],
  ['chicken-tikka', 'Chicken tikka', 150, 25, 3, 4.5, 0.5, 'meat', 'LDS', '6 pieces (150 g)', 150],
  ['tandoori-chicken', 'Tandoori chicken', 165, 24, 3, 6.5, 0.5, 'meat', 'LD', '1 leg piece (150 g)', 150],
  ['cottage-cheese', 'Cottage cheese, low fat', 84, 11, 4.3, 2.3, 0, 'dairy', 'BLS', '1 cup (220 g)', 220],
  ['greek-yogurt-0', 'Greek yogurt, 0% fat', 59, 10.2, 3.6, 0.4, 0, 'dairy', 'BS', '1 pot (170 g)', 170],
  ['greek-yogurt-full', 'Greek yogurt, full fat', 97, 9, 4, 5, 0, 'dairy', 'BS', '1 pot (170 g)', 170],
  ['skyr', 'Skyr, plain', 63, 11, 4, 0.2, 0, 'dairy', 'BS', '1 pot (150 g)', 150],
  ['soy-yogurt-protein', 'Soy yogurt, high protein, plain', 70, 9, 3, 2.5, 1, 'plant', 'BS', '1 pot (150 g)', 150],
];

const DAIRY: Row[] = [
  ['milk-skim', 'Milk, skimmed', 34, 3.4, 5, 0.1, 0, 'dairy', 'BS', '1 glass (250 ml)', 250],
  ['milk-semi', 'Milk, semi-skimmed', 50, 3.4, 4.9, 1.9, 0, 'dairy', 'BS', '1 glass (250 ml)', 250],
  ['milk-whole', 'Milk, whole', 61, 3.2, 4.8, 3.3, 0, 'dairy', 'BS', '1 glass (250 ml)', 250],
  ['soy-milk', 'Soy milk, unsweetened', 40, 3.5, 1.6, 2, 0.5, 'plant', 'BS', '1 glass (250 ml)', 250],
  ['oat-milk', 'Oat milk', 47, 1, 6.7, 1.5, 0.8, 'plant', 'BS', '1 glass (250 ml)', 250],
  ['almond-milk', 'Almond milk, unsweetened', 15, 0.5, 0.6, 1.2, 0.3, 'plant', 'BS', '1 glass (250 ml)', 250],
  ['cheddar', 'Cheddar cheese', 403, 24.9, 1.3, 33.1, 0, 'dairy', 'BLS', '1 slice (30 g)', 30],
  ['mozzarella', 'Mozzarella', 300, 22.2, 2.2, 22.4, 0, 'dairy', 'BLD', '1/4 cup (30 g)', 30],
  ['feta', 'Feta cheese', 264, 14.2, 4.1, 21.3, 0, 'dairy', 'BLDS', '1 portion (40 g)', 40],
  ['parmesan', 'Parmesan', 420, 38, 4, 29, 0, 'dairy', 'LD', '2 tbsp (10 g)', 10],
  ['curd', 'Curd (dahi), whole milk', 61, 3.5, 4.7, 3.3, 0, 'dairy', 'BLDS', '1 bowl (150 g)', 150],
  ['raita', 'Raita', 56, 2.8, 5, 2.7, 0.5, 'dairy', 'LD', '1 katori (150 g)', 150],
  ['yogurt-low-fat', 'Yogurt, plain, low fat', 63, 5.3, 7, 1.6, 0, 'dairy', 'BS', '1 pot (150 g)', 150],
  ['cream-cheese-light', 'Cream cheese, light', 200, 8, 7, 15, 0, 'dairy', 'BS', '2 tbsp (30 g)', 30],
];

const CARB: Row[] = [
  ['oats', 'Rolled oats, dry', 379, 13.2, 67.7, 6.5, 10.1, 'plant', 'BS', '1/2 cup (40 g dry)', 40],
  ['white-rice', 'White rice, cooked', 130, 2.7, 28.2, 0.3, 0.4, 'plant', 'LD', '1 cup (160 g)', 160],
  ['brown-rice', 'Brown rice, cooked', 123, 2.7, 25.6, 1, 1.6, 'plant', 'LD', '1 cup (195 g)', 195],
  ['basmati-rice', 'Basmati rice, cooked', 121, 3.5, 25.2, 0.4, 0.4, 'plant', 'LD', '1 cup (160 g)', 160],
  ['pasta', 'Pasta, cooked', 158, 5.8, 30.9, 0.9, 1.8, 'plant', 'LD', '1 plate (180 g)', 180],
  ['pasta-wholewheat', 'Wholewheat pasta, cooked', 149, 6, 30, 1.7, 3.9, 'plant', 'LD', '1 plate (180 g)', 180],
  ['bread-wholemeal', 'Wholemeal bread', 252, 12.4, 43, 3.5, 6, 'plant', 'BLS', '1 slice (40 g)', 40],
  ['bread-white', 'White bread', 266, 8.9, 49, 3.3, 2.7, 'plant', 'BLS', '1 slice (35 g)', 35],
  ['bread-sourdough', 'Sourdough bread', 272, 10.8, 51.9, 2.4, 2.2, 'plant', 'BLS', '1 slice (50 g)', 50],
  ['bagel', 'Bagel, plain', 257, 10, 50.9, 1.6, 2.2, 'plant', 'BS', '1 bagel (100 g)', 100],
  ['tortilla-wrap', 'Flour tortilla wrap', 306, 8.2, 50, 8, 3.5, 'plant', 'BLD', '1 wrap (60 g)', 60],
  ['pita', 'Pita bread, wholemeal', 262, 9.8, 55, 1.7, 6, 'plant', 'BLS', '1 pita (60 g)', 60],
  ['potato-boiled', 'Potato, boiled', 87, 1.9, 20.1, 0.1, 1.8, 'plant', 'LD', '2 medium (300 g)', 300],
  ['sweet-potato', 'Sweet potato, baked', 90, 2, 20.7, 0.2, 3.3, 'plant', 'BLD', '1 medium (150 g)', 150],
  ['quinoa', 'Quinoa, cooked', 120, 4.4, 21.3, 1.9, 2.8, 'plant', 'BLD', '1 cup (185 g)', 185],
  ['couscous', 'Couscous, cooked', 112, 3.8, 23.2, 0.2, 1.4, 'plant', 'LD', '1 cup (160 g)', 160],
  ['noodles-egg', 'Egg noodles, cooked', 138, 4.5, 25.2, 2.1, 1.2, 'egg', 'LD', '1 bowl (160 g)', 160],
  ['rice-noodles', 'Rice noodles, cooked', 108, 1.8, 24, 0.2, 1, 'plant', 'LD', '1 bowl (175 g)', 175],
  ['bran-flakes', 'Bran flakes', 356, 10, 80, 2, 18, 'plant', 'BS', '1 bowl (40 g)', 40],
  ['muesli', 'Muesli, no added sugar', 366, 10, 66, 6, 7.5, 'plant', 'BS', '1 bowl (50 g)', 50],
  ['granola', 'Granola', 471, 10, 64, 20, 6, 'plant', 'BS', '1/2 cup (50 g)', 50],
  ['cornflakes', 'Cornflakes', 378, 7, 84, 0.9, 3, 'plant', 'BS', '1 bowl (30 g)', 30],
  ['rice-cakes', 'Rice cakes', 387, 8.2, 81.5, 2.8, 4.2, 'plant', 'BS', '1 cake (9 g)', 9],
  ['roti', 'Roti (chapati), wholewheat', 264, 9, 49, 3.7, 5, 'plant', 'BLD', '1 roti (40 g)', 40],
  ['naan', 'Naan', 310, 9, 50, 8, 2, 'dairy', 'LD', '1 naan (90 g)', 90],
  ['paratha', 'Paratha, plain', 326, 7, 45, 13, 5, 'dairy', 'BLD', '1 paratha (80 g)', 80],
  ['poha', 'Poha (flattened rice), cooked', 160, 3, 28, 4, 1.5, 'plant', 'BS', '1 plate (200 g)', 200],
  ['upma', 'Upma', 150, 3.5, 22, 5.5, 2, 'plant', 'BS', '1 bowl (200 g)', 200],
  ['idli', 'Idli', 135, 4.5, 28, 0.4, 1.5, 'plant', 'BS', '1 idli (40 g)', 40],
  ['dosa', 'Dosa, plain', 184, 4.5, 30, 5, 1.5, 'plant', 'BLD', '1 dosa (80 g)', 80],
  ['jowar-roti', 'Jowar roti (bhakri)', 240, 7, 50, 1.8, 6, 'plant', 'BLD', '1 roti (50 g)', 50],
  ['bajra-roti', 'Bajra roti', 255, 7.5, 48, 4, 6, 'plant', 'BLD', '1 roti (50 g)', 50],
  ['ragi-roti', 'Ragi roti', 235, 5.5, 50, 1.8, 7, 'plant', 'BLD', '1 roti (50 g)', 50],
  ['missi-roti', 'Missi roti', 285, 11, 46, 6.5, 7, 'plant', 'BLD', '1 roti (50 g)', 50],
  ['puri', 'Puri', 370, 6.5, 45, 18, 4, 'plant', 'BLD', '1 puri (25 g)', 25],
  ['aloo-paratha', 'Aloo paratha', 275, 6, 38, 11, 4, 'dairy', 'BLD', '1 paratha (120 g)', 120],
  ['paneer-paratha', 'Paneer paratha', 290, 10, 35, 12, 4, 'dairy', 'BLD', '1 paratha (120 g)', 120],
  ['thepla', 'Methi thepla', 310, 8, 45, 11, 6, 'dairy', 'BLDS', '1 thepla (40 g)', 40],
  ['besan-chilla', 'Besan chilla', 190, 9, 22, 7, 4, 'plant', 'BS', '1 chilla (60 g)', 60],
  ['moong-chilla', 'Moong dal chilla', 165, 10, 22, 4, 4, 'plant', 'BS', '1 chilla (60 g)', 60],
  ['masala-dosa', 'Masala dosa', 175, 4, 26, 6, 2, 'plant', 'BLD', '1 dosa (180 g)', 180],
  ['uttapam', 'Uttapam, onion', 170, 4.5, 28, 4.3, 2, 'plant', 'BLD', '1 uttapam (120 g)', 120],
  ['dhokla', 'Dhokla', 160, 7, 24, 4, 2.5, 'plant', 'BS', '3 pieces (100 g)', 100],
  ['dalia', 'Dalia (broken wheat), cooked', 85, 3, 17.5, 0.4, 3, 'plant', 'BLD', '1 bowl (200 g)', 200],
  ['jeera-rice', 'Jeera rice', 150, 3, 27, 3.3, 0.6, 'plant', 'LD', '1 plate (200 g)', 200],
  ['makhana', 'Makhana (fox nuts), roasted', 380, 9.5, 73, 5.5, 8, 'plant', 'S', '1 bowl (25 g)', 25],
  ['murmura', 'Murmura (puffed rice)', 380, 7.5, 87, 0.6, 2, 'plant', 'BS', '1 bowl (20 g)', 20],
  ['jaggery', 'Jaggery (gur)', 383, 0.4, 95, 0.1, 0, 'plant', 'BS', '1 small piece (10 g)', 10],
  ['corn-tortilla', 'Corn tortillas', 218, 5.7, 44.6, 2.9, 6.3, 'plant', 'BLD', '1 tortilla (30 g)', 30],
];

const FAT: Row[] = [
  ['olive-oil', 'Olive oil', 884, 0, 0, 100, 0, 'plant', 'BLD', '1 tbsp (14 g)', 14],
  ['butter', 'Butter', 717, 0.9, 0.1, 81, 0, 'dairy', 'BLD', '1 pat (10 g)', 10],
  ['ghee', 'Ghee', 896, 0.3, 0, 99.5, 0, 'dairy', 'BLD', '1 tsp (5 g)', 5],
  ['cooking-oil', 'Cooking oil (sunflower or similar)', 884, 0, 0, 100, 0, 'plant', 'BLD', '1 tsp (5 g)', 5],
  ['mustard-oil', 'Mustard oil', 884, 0, 0, 100, 0, 'plant', 'LD', '1 tsp (5 g)', 5],
  ['peanut-butter', 'Peanut butter', 588, 25, 20, 50, 6, 'plant', 'BS', '1 tbsp (16 g)', 16],
  ['almond-butter', 'Almond butter', 614, 21, 18.8, 55.5, 10.3, 'plant', 'BS', '1 tbsp (16 g)', 16],
  ['almonds', 'Almonds', 579, 21.2, 21.6, 49.9, 12.5, 'plant', 'BS', '1 handful (30 g)', 30],
  ['walnuts', 'Walnuts', 654, 15.2, 13.7, 65.2, 6.7, 'plant', 'BS', '1 handful (30 g)', 30],
  ['cashews', 'Cashews', 553, 18.2, 30.2, 43.9, 3.3, 'plant', 'BLDS', '1 handful (30 g)', 30],
  ['peanuts', 'Peanuts, roasted', 599, 28, 15.3, 52.5, 9, 'plant', 'BLDS', '1 handful (30 g)', 30],
  ['mixed-nuts', 'Mixed nuts', 607, 20, 21, 54, 7, 'plant', 'S', '1 handful (30 g)', 30],
  ['chia-seeds', 'Chia seeds', 486, 16.5, 42.1, 30.7, 34.4, 'plant', 'BS', '1 tbsp (12 g)', 12],
  ['flaxseed', 'Flaxseed, ground', 534, 18.3, 28.9, 42.2, 27.3, 'plant', 'BS', '1 tbsp (10 g)', 10],
  ['pumpkin-seeds', 'Pumpkin seeds', 559, 30.2, 10.7, 49, 6, 'plant', 'BLDS', '1 handful (30 g)', 30],
  ['avocado', 'Avocado', 160, 2, 8.5, 14.7, 6.7, 'plant', 'BLDS', '1/2 avocado (70 g)', 70],
  ['tahini', 'Tahini', 595, 17, 21.2, 53.8, 9.3, 'plant', 'LDS', '1 tbsp (15 g)', 15],
  ['dark-chocolate', 'Dark chocolate 70-85%', 598, 7.8, 45.9, 42.6, 10.9, 'plant', 'S', '3 squares (30 g)', 30],
  ['hummus', 'Hummus', 166, 7.9, 14.3, 9.6, 6, 'plant', 'BLDS', '2 tbsp (30 g)', 30],
  ['sesame-oil', 'Sesame oil', 884, 0, 0, 100, 0, 'plant', 'LD', '1 tsp (5 g)', 5],
  ['coconut-chutney', 'Coconut chutney', 190, 3, 9, 16, 4, 'plant', 'BS', '2 tbsp (40 g)', 40],
  ['pesto', 'Basil pesto', 450, 5, 6, 45, 2, 'dairy', 'LD', '1 tbsp (15 g)', 15],
];

const VEGETABLE: Row[] = [
  ['broccoli', 'Broccoli, cooked', 35, 2.4, 7.2, 0.4, 3.3, 'plant', 'LD', '1 cup (150 g)', 150],
  ['spinach', 'Spinach, cooked', 23, 3, 3.8, 0.3, 2.4, 'plant', 'BLD', '1/2 cup (90 g)', 90],
  ['tomato', 'Tomato, raw', 18, 0.9, 3.9, 0.2, 1.2, 'plant', 'BLDS', '1 medium (120 g)', 120],
  ['cucumber', 'Cucumber, raw', 15, 0.7, 3.6, 0.1, 0.5, 'plant', 'BLDS', '1/2 cucumber (150 g)', 150],
  ['carrot', 'Carrot, raw', 41, 0.9, 9.6, 0.2, 2.8, 'plant', 'LDS', '1 medium (60 g)', 60],
  ['bell-pepper', 'Bell pepper, raw', 31, 1, 6, 0.3, 2.1, 'plant', 'BLDS', '1 pepper (120 g)', 120],
  ['onion', 'Onion, raw', 40, 1.1, 9.3, 0.1, 1.7, 'plant', 'BLD', '1/2 onion (60 g)', 60],
  ['mushrooms', 'Mushrooms, cooked', 28, 2.2, 5.3, 0.5, 2.2, 'plant', 'BLD', '1 cup (150 g)', 150],
  ['green-beans', 'Green beans, cooked', 35, 1.9, 7.9, 0.3, 3.2, 'plant', 'LD', '1 cup (125 g)', 125],
  ['cauliflower', 'Cauliflower, cooked', 23, 1.8, 4.1, 0.5, 2.3, 'plant', 'LD', '1 cup (125 g)', 125],
  ['zucchini', 'Zucchini (courgette), cooked', 17, 1.2, 3.1, 0.3, 1, 'plant', 'LD', '1 cup (180 g)', 180],
  ['lettuce', 'Lettuce', 17, 1.2, 3.3, 0.3, 2.1, 'plant', 'LD', '2 cups (90 g)', 90],
  ['mixed-salad', 'Mixed salad leaves', 20, 1.5, 3.5, 0.3, 2, 'plant', 'LD', '1 bowl (80 g)', 80],
  ['kale', 'Kale, raw', 35, 2.9, 4.4, 1.5, 4.1, 'plant', 'BLD', '2 cups (60 g)', 60],
  ['cabbage', 'Cabbage, cooked', 23, 1.3, 5.5, 0.1, 1.9, 'plant', 'LD', '1 cup (150 g)', 150],
  ['peas', 'Green peas, cooked', 84, 5.4, 15.6, 0.2, 5.5, 'plant', 'BLD', '1/2 cup (80 g)', 80],
  ['sweetcorn', 'Sweetcorn, cooked', 96, 3.4, 21, 1.5, 2.4, 'plant', 'LD', '1/2 cup (80 g)', 80],
  ['asparagus', 'Asparagus, cooked', 22, 2.4, 4.1, 0.2, 2, 'plant', 'LD', '6 spears (90 g)', 90],
  ['okra', 'Okra, cooked', 22, 1.9, 4.5, 0.2, 2.5, 'plant', 'LD', '1 cup (160 g)', 160],
  ['eggplant', 'Eggplant (aubergine), cooked', 35, 0.8, 8.7, 0.2, 2.5, 'plant', 'LD', '1 cup (100 g)', 100],
];

const FRUIT: Row[] = [
  ['banana', 'Banana', 89, 1.1, 22.8, 0.3, 2.6, 'plant', 'BS', '1 medium (120 g)', 120],
  ['apple', 'Apple', 52, 0.3, 13.8, 0.2, 2.4, 'plant', 'BS', '1 medium (180 g)', 180],
  ['orange', 'Orange', 47, 0.9, 11.8, 0.1, 2.4, 'plant', 'BS', '1 medium (130 g)', 130],
  ['blueberries', 'Blueberries', 57, 0.7, 14.5, 0.3, 2.4, 'plant', 'BS', '1 cup (150 g)', 150],
  ['strawberries', 'Strawberries', 32, 0.7, 7.7, 0.3, 2, 'plant', 'BS', '1 cup (150 g)', 150],
  ['raspberries', 'Raspberries', 52, 1.2, 11.9, 0.7, 6.5, 'plant', 'BS', '1 cup (120 g)', 120],
  ['mixed-berries', 'Mixed berries, frozen', 48, 0.9, 11.5, 0.4, 3.5, 'plant', 'BS', '1 cup (140 g)', 140],
  ['grapes', 'Grapes', 69, 0.7, 18.1, 0.2, 0.9, 'plant', 'S', '1 cup (150 g)', 150],
  ['mango', 'Mango', 60, 0.8, 15, 0.4, 1.6, 'plant', 'BS', '1 cup (165 g)', 165],
  ['pineapple', 'Pineapple', 50, 0.5, 13.1, 0.1, 1.4, 'plant', 'BS', '1 cup (165 g)', 165],
  ['kiwi', 'Kiwi fruit', 61, 1.1, 14.7, 0.5, 3, 'plant', 'BS', '1 kiwi (75 g)', 75],
  ['watermelon', 'Watermelon', 30, 0.6, 7.6, 0.2, 0.4, 'plant', 'S', '2 cups (300 g)', 300],
  ['pear', 'Pear', 57, 0.4, 15.2, 0.1, 3.1, 'plant', 'S', '1 medium (170 g)', 170],
  ['papaya', 'Papaya', 43, 0.5, 10.8, 0.3, 1.7, 'plant', 'BS', '1 cup (145 g)', 145],
  ['guava', 'Guava', 68, 2.6, 14.3, 1, 5.4, 'plant', 'BS', '1 medium (120 g)', 120],
  ['pomegranate', 'Pomegranate', 83, 1.7, 18.7, 1.2, 4, 'plant', 'BS', '1/2 cup (90 g)', 90],
  ['dates', 'Dates, dried', 282, 2.5, 75, 0.4, 8, 'plant', 'BS', '3 dates (25 g)', 25],
  ['raisins', 'Raisins', 299, 3.1, 79, 0.5, 3.7, 'plant', 'BS', '1 small box (40 g)', 40],
];

const MIXED: Row[] = [
  ['pizza-margherita', 'Pizza margherita', 250, 11, 31, 9, 2.3, 'dairy', 'LD', '2 slices (200 g)', 200],
  ['beef-burger', 'Beef burger with bun', 250, 14, 24, 11, 1.5, 'meat', 'LD', '1 burger (220 g)', 220],
  ['salmon-sushi', 'Salmon sushi', 150, 6, 27, 2, 1, 'fish', 'LD', '8 pieces (220 g)', 220],
  ['chicken-curry-rice', 'Chicken curry with rice', 145, 8, 17, 5, 1.2, 'meat', 'LD', '1 plate (400 g)', 400],
  ['dal-rice', 'Dal with rice', 120, 4, 20, 2.5, 2, 'plant', 'LD', '1 plate (400 g)', 400],
  ['dal', 'Dal (lentil curry)', 105, 6, 14, 3, 4, 'plant', 'LD', '1 bowl (200 g)', 200],
  ['sambar', 'Sambar', 60, 3, 9, 1.5, 2.5, 'plant', 'BLD', '1 bowl (200 g)', 200],
  ['burrito-bowl', 'Chicken burrito bowl', 140, 9, 16, 4.5, 2.5, 'meat', 'LD', '1 bowl (450 g)', 450],
  ['protein-bar', 'Protein bar', 370, 33, 37, 11, 8, 'dairy', 'S', '1 bar (60 g)', 60],
  ['granola-bar', 'Granola bar', 450, 8, 65, 18, 5, 'plant', 'S', '1 bar (40 g)', 40],
  ['chicken-sandwich', 'Chicken sandwich', 210, 14, 23, 7, 2, 'meat', 'LS', '1 sandwich (200 g)', 200],
  ['fried-rice', 'Vegetable egg fried rice', 165, 5, 25, 5, 1.2, 'egg', 'LD', '1 plate (300 g)', 300],
  ['pasta-bolognese', 'Pasta bolognese', 150, 8, 17, 5.5, 1.6, 'meat', 'LD', '1 plate (400 g)', 400],
  ['omelette', 'Omelette, plain', 170, 11, 0.8, 13, 0, 'egg', 'BLD', '2-egg omelette (120 g)', 120],
  ['baked-beans', 'Baked beans in tomato sauce', 94, 5, 17, 0.5, 4, 'plant', 'BLD', '1/2 can (200 g)', 200],
  ['falafel', 'Falafel', 333, 13.3, 31.8, 17.8, 5, 'plant', 'LDS', '4 pieces (70 g)', 70],
  ['tofu-stir-fry', 'Tofu vegetable stir-fry', 100, 7, 6, 5.5, 2, 'plant', 'LD', '1 plate (350 g)', 350],
  ['rajma-chawal', 'Rajma chawal', 130, 4.5, 21, 3, 3, 'plant', 'LD', '1 plate (400 g)', 400],
  ['chana-masala', 'Chana masala', 140, 6, 18, 5, 5, 'plant', 'BLD', '1 bowl (200 g)', 200],
  ['khichdi', 'Moong dal khichdi', 115, 4, 19, 2.3, 1.8, 'plant', 'LD', '1 bowl (250 g)', 250],
  ['curd-rice', 'Curd rice', 110, 3, 17, 3.2, 0.5, 'dairy', 'LD', '1 bowl (250 g)', 250],
  ['lemon-rice', 'Lemon rice', 160, 3, 27, 4.5, 1, 'plant', 'BLD', '1 plate (200 g)', 200],
  ['veg-pulao', 'Vegetable pulao', 135, 3, 23, 3.5, 1.5, 'plant', 'LD', '1 plate (250 g)', 250],
  ['veg-biryani', 'Vegetable biryani', 145, 3.5, 22, 4.8, 1.8, 'dairy', 'LD', '1 plate (300 g)', 300],
  ['chicken-biryani', 'Chicken biryani', 165, 9, 18, 6.2, 0.8, 'meat', 'LD', '1 plate (350 g)', 350],
  ['kadhi', 'Kadhi', 75, 3, 7, 4, 0.8, 'dairy', 'LD', '1 katori (200 g)', 200],
  ['palak-paneer', 'Palak paneer', 150, 7.5, 5, 11, 2, 'dairy', 'LD', '1 katori (200 g)', 200],
  ['matar-paneer', 'Matar paneer', 150, 7, 8, 10, 2.2, 'dairy', 'LD', '1 katori (200 g)', 200],
  ['paneer-butter-masala', 'Paneer butter masala', 215, 8, 7, 17, 1.2, 'dairy', 'LD', '1 katori (200 g)', 200],
  ['soya-chunk-curry', 'Soya chunk curry', 120, 11, 8, 5, 3, 'plant', 'LD', '1 katori (200 g)', 200],
  ['aloo-gobi', 'Aloo gobi', 90, 2.2, 11, 4, 2.4, 'plant', 'LD', '1 katori (150 g)', 150],
  ['bhindi-masala', 'Bhindi masala', 90, 2, 8, 5.5, 3, 'plant', 'LD', '1 katori (150 g)', 150],
  ['mixed-veg-sabzi', 'Mixed vegetable sabzi', 80, 2.2, 8.5, 4, 2.8, 'plant', 'LD', '1 katori (150 g)', 150],
  ['baingan-bharta', 'Baingan bharta', 80, 1.8, 8, 4.5, 3, 'plant', 'LD', '1 katori (150 g)', 150],
  ['lauki-sabzi', 'Lauki sabzi (bottle gourd)', 55, 1, 6, 3, 1.5, 'plant', 'LD', '1 katori (150 g)', 150],
  ['butter-chicken', 'Butter chicken', 165, 11, 6, 11, 1, 'meat', 'LD', '1 katori (200 g)', 200],
  ['mutton-curry', 'Mutton curry', 160, 14, 4, 10, 0.8, 'meat', 'LD', '1 katori (200 g)', 200],
  ['fish-curry', 'Fish curry', 120, 13, 4, 6, 0.8, 'fish', 'LD', '1 katori (200 g)', 200],
  ['pav-bhaji', 'Pav bhaji', 150, 4, 22, 5, 2.5, 'dairy', 'LDS', '1 plate, 2 pav (350 g)', 350],
  ['samosa', 'Samosa', 300, 5, 33, 16.5, 3, 'plant', 'S', '1 samosa (80 g)', 80],
  ['medu-vada', 'Medu vada', 290, 9, 30, 15, 4, 'plant', 'BS', '1 vada (50 g)', 50],
  ['vada-pav', 'Vada pav', 280, 7, 38, 11, 3, 'plant', 'S', '1 vada pav (150 g)', 150],
  ['pani-puri', 'Pani puri (golgappa)', 180, 4, 28, 6, 2.5, 'plant', 'S', '6 pieces (150 g)', 150],
  ['bhel-puri', 'Bhel puri', 190, 5, 30, 5.5, 3, 'plant', 'S', '1 plate (150 g)', 150],
  ['peanut-chikki', 'Peanut chikki', 510, 14, 55, 27, 5, 'plant', 'S', '1 piece (25 g)', 25],
  ['gulab-jamun', 'Gulab jamun', 325, 5, 50, 12, 0.5, 'dairy', 'S', '1 piece (50 g)', 50],
  ['kheer', 'Rice kheer', 140, 3.5, 21, 4.5, 0.2, 'dairy', 'S', '1 katori (150 g)', 150],
  ['chicken-caesar-salad', 'Chicken caesar salad', 150, 12, 5, 9, 1.2, 'meat', 'LD', '1 bowl (300 g)', 300],
];

const DRINK: Row[] = [
  ['orange-juice', 'Orange juice', 45, 0.7, 10.4, 0.2, 0.2, 'plant', 'BS', '1 glass (250 ml)', 250],
  ['apple-juice', 'Apple juice', 46, 0.1, 11.3, 0.1, 0.2, 'plant', 'BS', '1 glass (250 ml)', 250],
  ['cola', 'Cola, regular', 42, 0, 10.6, 0, 0, 'plant', 'LDS', '1 can (330 ml)', 330],
  ['cola-zero', 'Cola, zero sugar', 0, 0, 0, 0, 0, 'plant', 'LDS', '1 can (330 ml)', 330],
  ['latte', 'Latte, whole milk', 55, 2.9, 4.4, 2.9, 0, 'dairy', 'BS', '1 medium (350 ml)', 350],
  ['chai', 'Chai with milk and sugar', 45, 1.2, 7, 1.3, 0, 'dairy', 'BS', '1 cup (150 ml)', 150],
  ['buttermilk', 'Buttermilk (chaas)', 20, 1.2, 1.8, 0.7, 0, 'dairy', 'LDS', '1 glass (250 ml)', 250],
  ['lassi-sweet', 'Lassi, sweet', 78, 2.6, 12, 2.2, 0, 'dairy', 'LDS', '1 glass (250 ml)', 250],
  ['lassi-salted', 'Lassi, salted', 42, 2.4, 3.6, 2, 0, 'dairy', 'LDS', '1 glass (250 ml)', 250],
  ['coffee-black', 'Black coffee', 1, 0.1, 0, 0, 0, 'plant', 'BS', '1 mug (250 ml)', 250],
];

const GROUPS: Array<[FoodGroup, Row[]]> = [
  ['protein', PROTEIN],
  ['dairy', DAIRY],
  ['carb', CARB],
  ['fat', FAT],
  ['vegetable', VEGETABLE],
  ['fruit', FRUIT],
  ['mixed', MIXED],
  ['drink', DRINK],
];

function toFood(group: FoodGroup, row: Row): Food {
  const [id, name, kcal, proteinG, carbsG, fatG, fiberG, source, slots, label, grams] = row;
  return {
    id,
    name,
    group,
    kcal,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    serving: { label, grams },
    diets: DIETS[source].filter((d) => d !== 'jain' || isJain(id)),
    allergens: allergensOf(id, source),
    meals: [...slots].map((c) => SLOT_CODES[c] as MealSlot),
  };
}

export const FOODS: readonly Food[] = GROUPS.flatMap(([group, rows]) => rows.map((row) => toFood(group, row)));

const BY_ID: ReadonlyMap<string, Food> = new Map(FOODS.map((f) => [f.id, f]));

export function findFood(id: string): Food | undefined {
  return BY_ID.get(id);
}

/** The food part of a profile, with the defaults for saves made before these questions existed. */
export const foodRules = (p: Pick<Profile, 'diet' | 'cuisine' | 'allergies' | 'avoidFoods'>): FoodRules => ({ diet: p.diet, cuisine: p.cuisine ?? 'any', allergies: p.allergies ?? [], avoidFoods: p.avoidFoods ?? [] });

/** True when the diet allows it and it holds nothing the person must avoid. */
export const fitsRules = (food: Food, rules: FoodRules): boolean => food.diets.includes(rules.diet) && !food.allergens.some((a) => rules.allergies.includes(a)) && !rules.avoidFoods.includes(food.id);

/** Other names people type, mostly Hindi. */
const ALIASES: Record<string, string> = {
  curd: 'dahi yogurt', 'hung-curd': 'chakka dahi yogurt', egg: 'anda', 'egg-whites': 'anda', omelette: 'anda', okra: 'bhindi lady finger', eggplant: 'baingan brinjal', spinach: 'palak', peas: 'matar',
  cauliflower: 'gobi phool', cabbage: 'patta gobi', 'potato-boiled': 'aloo', 'sweet-potato': 'shakarkandi', onion: 'pyaz', tomato: 'tamatar', cucumber: 'kheera', carrot: 'gajar', 'bell-pepper': 'capsicum shimla mirch',
  mushrooms: 'khumb', 'white-rice': 'chawal', 'basmati-rice': 'chawal', 'dal-rice': 'dal chawal', 'jeera-rice': 'chawal', 'chicken-curry-rice': 'chawal', 'kidney-beans': 'rajma', 'chickpeas-cooked': 'chole kabuli chana', 'chana-masala': 'chole',
  'lentils-cooked': 'masoor dal', 'soy-chunks': 'soya nutri nuggets meal maker', 'soya-chunk-curry': 'soy nutri meal maker', peanuts: 'moongfali groundnut', almonds: 'badam', cashews: 'kaju', walnuts: 'akhrot', dates: 'khajur', raisins: 'kishmish',
  'milk-whole': 'doodh', 'milk-semi': 'doodh toned', 'milk-skim': 'doodh', chai: 'tea', shrimp: 'jhinga', 'mutton-curry': 'gosht goat', khichdi: 'khichri', 'pani-puri': 'puchka gol gappa', 'medu-vada': 'wada', 'besan-chilla': 'cheela', 'moong-chilla': 'cheela',
  makhana: 'lotus seeds phool', mango: 'aam', banana: 'kela', apple: 'seb', guava: 'amrud', pomegranate: 'anaar', papaya: 'papita', watermelon: 'tarbooj', orange: 'santra', grapes: 'angoor', dalia: 'daliya', roti: 'phulka', 'plant-protein': 'pea', oats: 'oatmeal',
};

/** The food's name plus the other names people use for it, lower case. */
export const knownNames = (food: Food): string => `${food.name} ${ALIASES[food.id] ?? ''}`.toLowerCase();

/** Whether a dish is named after this food, in English or Hindi: matar paneer needs its peas. */
export function namesFood(title: string, food: Food): boolean {
  const words = knownNames(food)
    .replace(/\b(cooked|raw|green|baked|boiled|frozen|mixed|white|brown|black|whole|lean|low|fat|firm|plain|canned|dried|dry|roasted|fresh|water|oil|drained|sliced|style|with|and|sweet)\b/g, '')
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2);
  const inTitle = title.toLowerCase();
  return words.some((w) => inTitle.includes(w.replace(/s$/, '')));
}

/** Every query word must appear in the name or in another common name for it. Exact matches first, then prefix matches, then the rest. */
export function searchFoods(query: string, diet?: DietStyle, limit = 20): Food[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const pool = diet ? FOODS.filter((f) => f.diets.includes(diet)) : FOODS;
  if (q === '') return pool.slice(0, Math.max(0, limit));
  const words = q.split(' ');
  const rank = (name: string): number => (name === q ? 0 : name.startsWith(q) ? 1 : 2);
  return pool
    .map((food) => ({ food, name: food.name.toLowerCase() }))
    .filter(({ food }) => words.every((w) => knownNames(food).includes(w)))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .slice(0, Math.max(0, limit))
    .map(({ food }) => food);
}

/** Energy and macros for a weighed amount: kcal to whole numbers, grams to 0.1. */
export function macrosForGrams(food: Food, grams: number): { kcal: number; proteinG: number; carbsG: number; fatG: number } {
  const k = Math.max(0, grams) / 100;
  return {
    kcal: round(food.kcal * k),
    proteinG: round(food.proteinG * k, 1),
    carbsG: round(food.carbsG * k, 1),
    fatG: round(food.fatG * k, 1),
  };
}
