/** Packets the food list does not know: typed in once from the label, then found again by their barcode. */
import { barcodeKey } from './catalog';
import { allergensInText, dietsInText } from './foodtext';
import type { AppState, Food, Macros, MyProduct } from './types';
import { round } from './units';

/** Energy that no food can exceed: pure fat. */
const MAX_KCAL = 900;

/** What is impossible about a label's numbers per 100 g (`error`), or only looks odd (`hint`). */
export function checkLabel(m: Macros): { error?: string; hint?: string } {
  if (m.proteinG + m.carbsG + m.fatG > 101) return { error: 'Protein, carbs and fat add up to more than 100 g. Use the “per 100 g” column of the label.' };
  const sum = m.proteinG * 4 + m.carbsG * 4 + m.fatG * 9;
  if (sum > 60 && Math.abs(m.kcal / 4.184 - sum) < sum * 0.12) return { error: 'This looks like kJ. Look for the number marked kcal.' };
  if (m.kcal > MAX_KCAL) return { error: `No food has more than ${MAX_KCAL} kcal per 100 g. Look for the number marked kcal, per 100 g.` };
  // Fibre, sweeteners and alcohol explain small gaps.
  if (sum > 0 && Math.abs(sum - m.kcal) > Math.max(50, m.kcal * 0.3)) return { hint: `Protein, carbs and fat give about ${round(sum)} kcal. Compare the numbers with the label once more.` };
  return {};
}

/** The food for a typed-in packet. Its allergens can only be guessed from its name. */
export function productFood(key: string, p: MyProduct): Food {
  const allergens = allergensInText(p.name);
  return { id: `m${key}`, name: p.name, group: 'mixed', kcal: p.kcal, proteinG: p.proteinG, carbsG: p.carbsG, fatG: p.fatG, fiberG: 0, serving: { label: `${p.servingG} g`, grams: p.servingG }, diets: dietsInText(p.name, allergens), allergens, meals: [], unchecked: true };
}

export function findProduct(state: AppState, code: string): Food | undefined {
  const key = barcodeKey(code);
  const found = Object.hasOwn(state.products, key) ? state.products[key] : undefined;
  return found && productFood(key, found);
}

export const productFoods = (state: AppState): Food[] => Object.entries(state.products).map(([key, p]) => productFood(key, p));

/** Saves or corrects a packet. */
export function saveProduct(state: AppState, code: string, product: MyProduct): AppState {
  const key = barcodeKey(code);
  const name = product.name.trim();
  if (!key || !name) return state;
  return { ...state, products: { ...state.products, [key]: { ...product, name } } };
}
