/**
 * The large food list behind the search box: Indian dishes, USDA foods and packaged products. It is
 * only ever searched and logged. The meal planner uses the hand-checked `FOODS` alone.
 */
import { FOODS, findFood, fitsRules, knownNames, namesFood } from './foods';
import { allergensInText, dietsInText, fromLetters } from './foodtext';
import type { Allergen, Food, FoodEntry, FoodRules, MealItem } from './types';
import { round } from './units';

interface Entry {
  food: Food;
  words: string[];
  /** The name, lower case, and what it is called before a comma or in brackets. */
  name: string;
  heads: string[];
  /** Raw meat cuts and dry mixes are rarely what was eaten. */
  unlikely: boolean;
  /** Added to the match score: hand-checked foods first, then dishes, then the long tables. */
  rank: number;
}
export interface Catalog {
  entries: Entry[];
  /** Word → the entries (by position) that hold it. */
  index: ReadonlyMap<string, number[]>;
  byId: ReadonlyMap<string, Food>;
  /** Barcode (see `barcodeKey`) → packaged product. */
  byCode: ReadonlyMap<string, Food>;
  /** Every word in the list by its sound-alike spelling. */
  spellings: Map<string, Set<string>>;
}

/** Lower case without accents or apostrophes. Runs on every food at start, so plain ASCII takes the short way. */
const plain = (text: string): string => {
  const low = text.toLowerCase();
  if (/^[ -&(-~]*$/.test(low)) return low;
  return low.normalize('NFD').replace(/[\u0300-\u036f’']/g, '');
};
const split = (text: string): string[] => text.match(/[a-z0-9%]+/g) ?? [];
const wordsOf = (text: string): string[] => split(plain(text));

/** Spelling with the usual Hindi-in-English variations removed: paneer, panir and panner become one. */
export const soundKey = (word: string): string =>
  word
    .replace(/ck/g, 'k')
    .replace(/ee|ii|ea/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/([tdbkgs])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/(.)[ae]$/, '$1');

/** Edits (one letter added, dropped, changed or two swapped) between two words, or `max + 1` when more. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2]! + 1);
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length]!;
}

/** What people type → how the tables call it. Several names are separated by commas. */
const ALSO: Record<string, string> = {
  aata: 'wheat flour', atta: 'wheat flour whole', maida: 'wheat flour white, all-purpose flour', suji: 'semolina', sooji: 'semolina', rava: 'semolina', besan: 'chickpea flour', chawal: 'rice', bhaat: 'rice', dahi: 'curd, yogurt', doodh: 'milk', makhan: 'butter', malai: 'cream',
  aloo: 'potato', alu: 'potato', batata: 'potato', pyaz: 'onion', pyaaz: 'onion', kanda: 'onion', lahsun: 'garlic', lehsun: 'garlic', adrak: 'ginger', tamatar: 'tomato', palak: 'spinach', gobi: 'cauliflower', gobhi: 'cauliflower', matar: 'peas', bhindi: 'okra', baingan: 'eggplant', brinjal: 'eggplant', aubergine: 'eggplant', capsicum: 'bell pepper, peppers sweet',
  gajar: 'carrot', mooli: 'radish', kheera: 'cucumber', kaddu: 'pumpkin', lauki: 'bottle gourd, gourd calabash', dudhi: 'bottle gourd, gourd calabash', karela: 'balsam-pear, bitter gourd, bitter melon', turai: 'ridge gourd, gourd dishcloth', methi: 'fenugreek', dhania: 'coriander, cilantro', pudina: 'mint', mirchi: 'chili, chilli', shakarkandi: 'sweet potato', arbi: 'taro', kathal: 'jackfruit', chukandar: 'beet', sahjan: 'drumstick', moringa: 'drumstick', nariyal: 'coconut', nimbu: 'lemon, lime',
  kela: 'banana', seb: 'apple', aam: 'mango', santra: 'orange', angoor: 'grapes', amrud: 'guava', papita: 'papaya', tarbooj: 'watermelon', kharbuja: 'melon cantaloupe', anaar: 'pomegranate', chikoo: 'sapodilla', sapota: 'sapodilla', sitaphal: 'sugar-apples, custard-apple', litchi: 'litchis, lychee', lychee: 'litchis', jamun: 'java-plum', ber: 'jujube', anjeer: 'figs', khajur: 'dates', kishmish: 'raisins', imli: 'tamarinds', amla: 'gooseberries', nashpati: 'pear', aadu: 'peach', ananas: 'pineapple',
  badam: 'almond', kaju: 'cashew', akhrot: 'walnut', pista: 'pistachio', moongfali: 'peanut', til: 'sesame', alsi: 'flaxseed', chia: 'chia', sabudana: 'tapioca, sago', makhana: 'lotus seeds',
  murgh: 'chicken', murg: 'chicken', gosht: 'mutton, lamb', mutton: 'goat, lamb', keema: 'mince, ground lamb', machli: 'fish', machhli: 'fish', jhinga: 'shrimp', prawn: 'shrimp', prawns: 'shrimp', anda: 'egg', ande: 'egg',
  jeera: 'cumin', haldi: 'turmeric', elaichi: 'cardamom', laung: 'cloves', dalchini: 'cinnamon', kesar: 'saffron', rai: 'mustard seed', saunf: 'fennel seed', ajwain: 'carom', namak: 'salt', chini: 'sugar', shakkar: 'sugar', cheeni: 'sugar', gud: 'jaggery', gur: 'jaggery', shahad: 'honey', tel: 'oil', pani: 'water', chai: 'tea', nashta: 'breakfast',
  bajra: 'millet', jowar: 'sorghum', ragi: 'finger millet', makka: 'corn', makai: 'corn', bhutta: 'corn', gehu: 'wheat', jau: 'barley', rajma: 'kidney beans', chole: 'chickpeas', chana: 'chickpeas', moong: 'mung beans', masoor: 'lentils', urad: 'mungo beans', toor: 'pigeon peas', arhar: 'pigeon peas', lobia: 'cowpeas', soya: 'soy',
  panner: 'paneer', paner: 'paneer', dosai: 'dosa', dose: 'dosa', idly: 'idli', vadai: 'vada', wada: 'vada', chapathi: 'chapati', chappathi: 'chapati', poori: 'puri', roti: 'chapati, chappatti', chapati: 'roti', biriyani: 'biryani', ladoo: 'laddu', laddu: 'ladoo', laddoo: 'ladoo', sabji: 'sabzi', bhaji: 'sabzi', maggi: 'noodles', biscuit: 'cookies', biscuits: 'cookies', chips: 'potato chips', softdrink: 'soft drink, cola', mince: 'ground', chilli: 'chili', yoghurt: 'yogurt', omelette: 'omelet', fries: 'french fries', icecream: 'ice cream', prata: 'paratha', burger: 'hamburger', rusk: 'toast', cornflakes: 'corn flakes', sweetcorn: 'sweet corn', paratha: 'paratha', capcicum: 'bell pepper',
};

/** What a bare word usually means at the table. */
const USUAL: Record<string, string> = { rice: 'white-rice', chawal: 'white-rice', egg: 'egg', anda: 'egg', dahi: 'curd', curd: 'curd', yogurt: 'curd', chicken: 'chicken-breast', tea: 'chai', bread: 'bread-white', milk: 'milk-whole', doodh: 'milk-whole', protein: 'whey', dal: 'dal', chapati: 'roti', chapathi: 'roti', idly: 'idli', sabzi: 'mixed-veg-sabzi', oil: 'cooking-oil', tofu: 'tofu-firm', 'soya chunks': 'soy-chunks', 'soy chunks': 'soy-chunks', 'brown bread': 'bread-wholemeal' };

function entry(food: Food, names: string, rank: number): Entry {
  const name = plain(food.name);
  return { food, words: [...new Set(names === food.name ? split(name) : wordsOf(names))], name, heads: [name.split(/[,(]/)[0]!.trim(), ...[...name.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]!)], unlikely: /\b(raw|dry mix|unprepared|imported|separable|for use|from pre-cooked)\b/.test(name), rank };
}

const slug = (name: string): string => plain(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function parseIndian(lines: readonly string[]): Entry[] {
  return lines.flatMap((line) => {
    if (!line || line.startsWith('#')) return [];
    const [names = '', values = '', label = '', grams = '', letters = ''] = line.split('|');
    const [name = '', other = ''] = names.split(' ~ ');
    const [proteinG = 0, carbsG = 0, fatG = 0, fiberG = 0] = values.split(' ').map(Number);
    const allergens = [...new Set<Allergen>([...fromLetters(letters), ...allergensInText(name)])];
    const food: Food = { id: `in-${slug(name)}`, name, group: 'mixed', kcal: round(proteinG * 4 + carbsG * 4 + fatG * 9), proteinG, carbsG, fatG, fiberG, serving: { label: `${label} (${grams} g)`, grams: Number(grams) }, diets: dietsInText(`${name} ${other}`, allergens), allergens, meals: [], unchecked: true };
    return [entry(food, `${name} ${other}`, 2)];
  });
}

/** A barcode as it is compared: some lists and scanners add zeros in front, others drop them. */
export const barcodeKey = (code: string): string => code.replace(/\D/g, '').replace(/^0+/, '');

/** Whether these digits can be a product barcode: a possible length, and a last digit that fits the others. */
export function isBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return false;
  return [...code.padStart(14, '0')].reduce((n, d, i) => n + Number(d) * (i % 2 === 0 ? 3 : 1), 0) % 10 === 0;
}

export const findBarcode = (catalog: Catalog, code: string): Food | undefined => catalog.byCode.get(barcodeKey(code));

/** One line per food: id|name|brand|kcal|protein|carbs|fat|fibre|serving|grams|allergen letters|diet letter|other barcodes. Written by scripts/build-food-data.mjs. */
const RANK: Record<string, number> = { u: 8, p: 10, s: 16 };
function parseTable(lines: readonly string[], codes: Map<string, Food>): Entry[] {
  return lines.flatMap((line) => {
    if (!line || line.startsWith('#')) return [];
    const [id = '', name = '', brand = '', kcal, proteinG, carbsG, fatG, fiberG, label = '', grams, letters = '', diet = '', also = ''] = line.split('|');
    const allergens = fromLetters(letters);
    const g = Number(grams) || 100;
    const shown = brand ? `${name} (${brand})` : name;
    const food: Food = { id, name: shown, group: 'mixed', kcal: Number(kcal), proteinG: Number(proteinG), carbsG: Number(carbsG), fatG: Number(fatG), fiberG: Number(fiberG), serving: { label: label ? `${label} (${g} g)` : `${g} g`, grams: g }, diets: DIET_CODES[diet] ?? DIET_CODES['m']!, allergens, meals: [], unchecked: true };
    if (id[0] === 'p') for (const code of [id.slice(1), ...also.split(' ')]) if (code) codes.set(barcodeKey(code), food);
    return [entry(food, shown, RANK[id[0] ?? ''] ?? 16)];
  });
}
const DIET_CODES: Record<string, Food['diets']> = {
  m: ['omnivore'],
  f: ['omnivore', 'pescatarian'],
  e: ['omnivore', 'pescatarian', 'vegetarian'],
  d: ['omnivore', 'pescatarian', 'vegetarian', 'eggFree'],
  D: ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'jain'],
  v: ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'vegan'],
  V: ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'vegan', 'jain'],
};

/** Lines read between two pauses: a few milliseconds of work on a phone. */
const SLICE = 400;

/** Builds the searchable list a slice at a time, so that a screen can stay responsive meanwhile. */
export function* catalogSteps(indian = '', table = ''): Generator<void, Catalog> {
  const entries: Entry[] = [];
  const index = new Map<string, number[]>();
  const spellings = new Map<string, Set<string>>();
  const byId = new Map<string, Food>();
  const byCode = new Map<string, Food>();
  const taken = new Set<string>();
  const add = (e: Entry): void => {
    // The first of several foods with one name wins: hand-checked before written before table.
    if (taken.has(e.name)) return;
    taken.add(e.name);
    const n = entries.push(e) - 1;
    byId.set(e.food.id, e.food);
    for (const w of e.words) {
      const list = index.get(w);
      if (list) {
        list.push(n);
        continue;
      }
      index.set(w, [n]);
      const key = soundKey(w);
      const same = spellings.get(key);
      if (same) same.add(w);
      else spellings.set(key, new Set([w]));
    }
  };
  for (const f of FOODS) add(entry(f, `${f.name} ${knownNames(f)}`, 0));
  for (const [text, parse] of [[indian, parseIndian], [table, (part: readonly string[]) => parseTable(part, byCode)]] as const) {
    const lines = text.split('\n');
    for (let from = 0; from < lines.length; from += SLICE) {
      yield;
      parse(lines.slice(from, from + SLICE)).forEach(add);
    }
  }
  return { entries, index, byId, byCode, spellings };
}

/** The same in one go. Without the data files it holds the hand-checked foods only. */
export function buildCatalog(indian = '', table = ''): Catalog {
  const steps = catalogSteps(indian, table);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Words in the list that a misspelt word probably means. */
const soundAlikes = (catalog: Catalog, word: string): string[] => [...(catalog.spellings.get(soundKey(word)) ?? [])];
function closeWords(catalog: Catalog, word: string): string[] {
  const key = soundKey(word);
  const exact = soundAlikes(catalog, word);
  if (exact.length > 0) return exact;
  if (key.length < 4) return [];
  const max = key.length >= 8 ? 2 : 1;
  const found: string[] = [];
  for (const [other, words] of catalog.spellings) if (other[0] === key[0] && other.length >= 3 && distance(key, other, max) <= max) found.push(...words);
  return found;
}

type Fits = Map<number, number>;
const put = (fits: Fits, n: number, level: number): void => {
  const old = fits.get(n);
  if (old === undefined || level < old) fits.set(n, level);
};

/** Entries that hold a typed word: 0 as a whole word, 1 at the start of a word, 2 inside a word. */
function holding(catalog: Catalog, token: string): Fits {
  const fits: Fits = new Map();
  for (const [word, list] of catalog.index) {
    const level = word === token || word === `${token}s` || `${word}s` === token ? 0 : word.startsWith(token) ? 1 : token.length >= 4 && word.includes(token) ? 2 : 9;
    if (level < 9) for (const n of list) put(fits, n, level);
  }
  return fits;
}

/** "gulabjamun" → gulab, jamun. */
function splitWord(catalog: Catalog, token: string): string[][] {
  const out: string[][] = [];
  if (token.length >= 7) for (let i = 3; i <= token.length - 3; i++) if (catalog.index.has(token.slice(0, i)) && catalog.index.has(token.slice(i))) out.push([token.slice(0, i), token.slice(i)]);
  return out;
}

/** Entries matching any of several phrases. The first is what was typed; the others count a little less. */
function matching(phrases: string[][], find: (word: string) => Fits): Fits {
  const out: Fits = new Map();
  phrases.forEach((phrase, p) => {
    const [first, ...rest] = phrase.map(find);
    for (const [n, level] of first ?? []) {
      let worst = level;
      for (const other of rest) worst = Math.max(worst, other.get(n) ?? 9);
      if (worst < 9) put(out, n, worst + (p > 0 ? 0.4 : 0));
    }
  });
  return out;
}

const alsoCalled = (word: string): string[][] => (Object.hasOwn(ALSO, word) ? ALSO[word]!.split(',').map(wordsOf) : []);

/** Every typed word must match, as typed, by another name for it, or (when little is found) by a likely spelling. */
export function searchCatalog(catalog: Catalog, query: string, limit = 25): Food[] {
  const tokens = wordsOf(query).slice(0, 8);
  if (tokens.length === 0 || limit <= 0) return [];
  const q = plain(query).trim().replace(/\s+/g, ' ');
  // "panner" on its own means paneer, whatever a packet is called.
  const meant = new Set(tokens.length === 1 ? [...alsoCalled(q).map((w) => w.join(' ')), ...soundAlikes(catalog, q)] : []);
  const cache = new Map<string, Fits>();
  const find = (word: string): Fits => cache.get(word) ?? (cache.set(word, holding(catalog, word)), cache.get(word)!);
  const hits = new Map<number, number>();
  const run = (options: string[][][], penalty: number): void => {
    const [first, ...rest] = options.map((phrases) => matching(phrases, find)).sort((a, b) => a.size - b.size);
    for (const [n, level] of first ?? []) {
      if (hits.has(n)) continue;
      let sum = level;
      for (const other of rest) sum += other.get(n) ?? 99;
      if (sum >= 99) continue;
      const e = catalog.entries[n]!;
      let score = penalty + e.rank + Math.min(e.name.length, 90) / 6 + sum * 12;
      if (USUAL[q] === e.food.id) score -= 60;
      else if (e.name === q || (e.rank === 0 && e.heads.includes(q))) score -= 40;
      else if (e.heads.includes(q)) score -= 25;
      else if (e.rank === 0 && e.heads.some((h) => meant.has(h))) score -= 40;
      else if (e.name.startsWith(q)) score -= 18;
      else if (e.words[0] === tokens[0]) score -= 8;
      if (e.unlikely) score += 8;
      hits.set(n, score);
    }
  };
  const named = tokens.map((t) => [[t], ...alsoCalled(t)]);
  run(named, 0);
  // Packets are typed in by volunteers, spelling mistakes included: do not let them hide the real dish.
  if (![...hits.keys()].some((n) => catalog.entries[n]!.rank <= 2)) run(tokens.map((t, i) => [...named[i]!, ...soundAlikes(catalog, t).flatMap((w) => [[w], ...alsoCalled(w)])]), 12);
  if (hits.size < 5) run(tokens.map((t, i) => [...named[i]!, ...splitWord(catalog, t), ...closeWords(catalog, t).slice(0, 12).flatMap((w) => [[w], ...alsoCalled(w)])]), 60);
  return [...hits]
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([n]) => catalog.entries[n]!.food);
}

/** A logged food as a food again, for "Recent". Works before the large list has loaded. */
export function foodFromEntry(e: Pick<FoodEntry, 'foodId' | 'grams' | 'name' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'allergens'>): Food | undefined {
  if (!e.foodId) return undefined;
  const known = findFood(e.foodId);
  if (known || !e.grams) return known;
  const per = (n: number): number => round((n / e.grams!) * 100, 1);
  const allergens = e.allergens ?? allergensInText(e.name);
  return { id: e.foodId, name: e.name, group: 'mixed', kcal: round(per(e.kcal)), proteinG: per(e.proteinG), carbsG: per(e.carbsG), fatG: per(e.fatG), fiberG: 0, serving: { label: `${e.grams} g`, grams: e.grams }, diets: dietsInText(e.name, allergens), allergens, meals: [], unchecked: true };
}

/** What is known about a logged item, typed-in entries included. */
export function foodOf(item: MealItem): Food {
  const known = foodFromEntry(item);
  if (known) return known;
  const allergens = item.allergens ?? allergensInText(item.name);
  return { id: item.foodId ?? '', name: item.name, group: 'mixed', kcal: item.kcal, proteinG: item.proteinG, carbsG: item.carbsG, fatG: item.fatG, fiberG: 0, serving: { label: '1 portion', grams: 100 }, diets: dietsInText(item.name, allergens), allergens, meals: [], unchecked: true };
}

/** A food on the leave-out list that this one is, or that its name mentions. */
export function avoidedFood(food: Food, rules: FoodRules): Food | undefined {
  return rules.avoidFoods.flatMap((id) => findFood(id) ?? []).find((f) => f.id === food.id || (food.unchecked && namesFood(food.name, f)));
}

/** Whether a saved meal can be suggested. Foods nobody checked are never suggested to someone with an allergy. */
export const itemsFit = (items: readonly MealItem[], rules: FoodRules): boolean =>
  items.every((i) => {
    const food = foodOf(i);
    return fitsRules(food, rules) && !avoidedFood(food, rules) && !(food.unchecked && rules.allergies.length > 0);
  });
