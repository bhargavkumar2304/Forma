/**
 * Writes src/data/foods.txt, the large search list, from open data. Not part of the normal build: run it
 * only to refresh the list.
 *
 *   node scripts/build-food-data.mjs <fndds folder> <sr legacy folder> <products.jsonl>
 *
 * The two folders are the unzipped CSV downloads from https://fdc.nal.usda.gov/download-datasets (public
 * domain). products.jsonl holds one Open Food Facts product per line, the CSV export filtered to
 * countries_tags en:india (Open Database License, see src/data/README.md).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALLERGEN_LETTER, allergensInText, dietsInText } from '../src/engine/foodtext.ts';

const [fndds, sr, products] = process.argv.slice(2);
if (!products) throw new Error('Usage: build-food-data.mjs <fndds folder> <sr folder> <products.jsonl>');

function csv(file) {
  const text = readFileSync(file, 'utf8');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n') row.push(cell.replace(/\r$/, '')), rows.push(row), (row = []), (cell = '');
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const n1 = (v) => String(Math.round(Number(v || 0) * 10) / 10);
const tidy = (s) => s.replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const dietCode = (text, allergens) => {
  const d = dietsInText(text, allergens);
  if (!d.includes('pescatarian')) return 'm';
  if (!d.includes('vegetarian')) return 'f';
  if (!d.includes('eggFree')) return 'e';
  const letter = d.includes('vegan') ? 'v' : 'd';
  return d.includes('jain') ? letter.toUpperCase() : letter;
};
const letters = (allergens) => allergens.map((a) => ALLERGEN_LETTER[a]).join('');
const line = (f) => [f.id, tidy(f.name), tidy(f.brand ?? ''), Math.round(f.kcal), n1(f.p), n1(f.c), n1(f.f), n1(f.fib), tidy(f.label ?? ''), Math.round(f.grams || 100), letters(f.allergens), dietCode(f.dietText, f.allergens), ...(f.also?.length ? [f.also.join(' ')] : [])].join('|');

const FIELD = { 208: 'kcal', 1008: 'kcal', 203: 'p', 1003: 'p', 205: 'c', 1005: 'c', 204: 'f', 1004: 'f', 291: 'fib', 1079: 'fib' };
function nutrients(folder) {
  const out = new Map();
  for (const r of csv(join(folder, 'food_nutrient.csv'))) {
    const key = FIELD[r.nutrient_id];
    if (!key) continue;
    if (!out.has(r.fdc_id)) out.set(r.fdc_id, {});
    out.get(r.fdc_id)[key] ??= Number(r.amount);
  }
  return out;
}
function portions(folder, label) {
  const out = new Map();
  for (const r of csv(join(folder, 'food_portion.csv')).sort((a, b) => a.seq_num - b.seq_num)) {
    const grams = Number(r.gram_weight);
    const text = tidy(label(r));
    if (grams < 1 || !text || /not specified|cubic inch/i.test(text)) continue;
    const old = out.get(r.fdc_id);
    if (grams > 700) continue;
    // "1 fl oz" and "1 oz" say little about a portion: keep them only when there is nothing else.
    if (!old || (/\boz\b|\blb\b/i.test(old.label) && !/\boz\b|\blb\b/i.test(text))) out.set(r.fdc_id, { label: text, grams });
  }
  return out;
}
const SKIP = /infant formula|babyfood|baby food|^baby toddler|^milk, human|as ingredient in|industrial/i;
const seen = new Set();
const fresh = (name) => {
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return seen.has(key) ? false : (seen.add(key), true);
};

// ── dishes as eaten (FNDDS), with allergens read from their ingredients
const dishes = [];
{
  const parts = new Map();
  for (const r of csv(join(fndds, 'input_food.csv'))) parts.set(r.fdc_id, `${parts.get(r.fdc_id) ?? ''}; ${r.sr_description}`);
  const values = nutrients(fndds);
  const serving = portions(fndds, (r) => r.portion_description);
  // What the survey assumes when someone gives no amount: a better "one serving" than a cup or a bite.
  const all = csv(join(fndds, 'food_portion.csv'));
  const usual = new Map(all.filter((r) => /not specified/i.test(r.portion_description)).map((r) => [r.fdc_id, Number(r.gram_weight)]));
  for (const r of all) if (Number(r.gram_weight) === usual.get(r.fdc_id) && !/not specified|cubic inch/i.test(r.portion_description)) serving.set(r.fdc_id, { label: r.portion_description, grams: Number(r.gram_weight) }), usual.delete(r.fdc_id);
  for (const [id, grams] of usual) if (grams >= 5 && grams <= 700) serving.set(id, { label: '1 usual portion', grams });
  for (const r of csv(join(fndds, 'food.csv')).sort((a, b) => a.description.length - b.description.length)) {
    const v = values.get(r.fdc_id);
    const name = r.description.replace(/,? NS as to [^,]+/g, '').replace(/,? NFS\b/g, '');
    if (!v || v.kcal === undefined || SKIP.test(name) || !fresh(name)) continue;
    // "Butter, stick" in the ingredients of dal is real; "may contain" text is not there.
    const allergens = allergensInText(`${name}; ${parts.get(r.fdc_id) ?? ''}`);
    dishes.push({ id: `u${r.fdc_id}`, name, ...v, ...serving.get(r.fdc_id), allergens, dietText: `${name}; ${parts.get(r.fdc_id) ?? ''}` });
  }
}

// ── basic foods and US brands (SR Legacy)
const basics = [];
{
  const values = nutrients(sr);
  const serving = portions(sr, (r) => (r.modifier ? `${Number(r.amount)} ${r.modifier.replace(/^serving /, 'serving, ')}` : ''));
  for (const r of csv(join(sr, 'food.csv'))) {
    const v = values.get(r.fdc_id);
    if (!v || v.kcal === undefined || SKIP.test(r.description) || r.food_category_id === '3' || !fresh(r.description)) continue;
    basics.push({ id: `s${r.fdc_id}`, name: r.description, ...v, ...serving.get(r.fdc_id), allergens: allergensInText(r.description), dietText: r.description });
  }
}

// ── packaged products sold in India (Open Food Facts)
const TAG = { milk: 'milk', eggs: 'egg', peanuts: 'peanut', nuts: 'treeNut', gluten: 'gluten', wheat: 'gluten', soybeans: 'soy', fish: 'fish', crustaceans: 'shellfish', molluscs: 'shellfish', 'sesame-seeds': 'sesame', mustard: 'mustard', lupin: 'legume' };
/** "MAGGI NOODLES 70GM PC" → "Maggi Noodles". */
const nice = (raw) => {
  let s = tidy(raw).replace(/[\s,(-]*(\d+\s*[x*]\s*)?\d+([.,]\d+)?\s*(g|gm|gms|grm|gram|grams|kg|ml|l|ltr|litre)\b\.?\s*(pc|pack|pouch|packet|bottle|jar|tin)?\s*\)?$/i, '').replace(/\s*\d+\/-$/, '').trim();
  if (s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const packaged = [];
/** Name and brand → the product kept for it, so that other pack sizes can lend it their barcodes. */
const kept = new Map();
let aliases = 0;
let rejected = 0;
const drop = () => void rejected++;
for (const text of readFileSync(products, 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(text);
  const [kcal, p, c, f, fib] = ['energy-kcal_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g', 'fiber_100g'].map((k) => (r[k] === undefined ? undefined : Number(r[k])));
  const name = nice(r.product_name ?? '');
  // Typed in by volunteers from the packet: keep only entries whose numbers agree with each other.
  if (![kcal, p, c, f].every(Number.isFinite) || Math.min(kcal, p, c, f) < 0 || kcal > 902 || p + c + f > 104) { drop(); continue; }
  const sum = p * 4 + c * 4 + f * 9;
  if (Math.abs(sum - kcal) > Math.max(25, kcal * 0.22) || (kcal === 0 && sum > 0)) { drop(); continue; }
  if (name.length < 3 || name.length > 90 || !/[a-z]{3}/i.test(name) || /[^\u0000-\u024f\u2010-\u2027]/.test(name)) { drop(); continue; }
  // A slip in the label: pure fats have about 900 kcal.
  if (/\b(ghee|oil)$/i.test(name) && kcal < 700) { drop(); continue; }
  let brand = nice((r.brands ?? '').split(',')[0]);
  if (name.toLowerCase().includes(brand.toLowerCase()) || !/[a-z]/i.test(brand)) brand = '';
  const key = `${name} ${brand}`.toLowerCase();
  if (!fresh(`${name} ${brand}`)) {
    // The same product in another size has another barcode, but only if the label agrees.
    const same = kept.get(key);
    if (same && Math.abs(same.kcal - kcal) <= Math.max(10, kcal * 0.08) && Math.abs(same.p - p) <= 2 && Math.abs(same.c - c) <= 4 && Math.abs(same.f - f) <= 3) same.also.push(r.code), aliases++;
    else drop();
    continue;
  }
  const tags = `${r.allergens ?? ''},${r.traces_tags ?? r.traces ?? ''}`.split(',').flatMap((t) => TAG[t.replace(/^\s*en:/, '').trim()] ?? []);
  const all = `${name}; ${brand}; ${(r.categories_en ?? '').replace(/,/g, '; ')}; ${r.ingredients_text ?? ''}`;
  const serving = Number(r.serving_quantity);
  const product = { id: `p${r.code}`, also: [], name, brand, kcal, p, c, f, fib: Number.isFinite(fib) && fib >= 0 && fib <= 100 ? fib : 0, label: serving >= 1 && serving <= 700 ? '1 serving' : '', grams: serving >= 1 && serving <= 700 ? serving : 100, allergens: [...new Set([...tags, ...allergensInText(all)])], dietText: all };
  kept.set(key, product);
  packaged.push(product);
}

const out = ['# id|name|brand|kcal|protein|carbs|fat|fibre|serving|grams|allergens|diet|other barcodes. Per 100 g. Written by scripts/build-food-data.mjs; sources and licences in README.md.', ...[...dishes, ...packaged, ...basics].map(line)].join('\n');
writeFileSync(new URL('../src/data/foods.txt', import.meta.url), `${out}\n`);
console.log({ dishes: dishes.length, basics: basics.length, packaged: packaged.length, aliases, rejected, KB: Math.round(out.length / 1024) });
