import { describe, expect, it } from 'vitest';
import { emptyState } from './actions';
import { foodFromEntry } from './catalog';
import { checkLabel, findProduct, productFoods, saveProduct } from './products';

const BISCUIT = { name: ' Local milk biscuit ', kcal: 460, proteinG: 7, carbsG: 74, fatG: 15, servingG: 25 };

describe('packets typed in from the label', () => {
  it('are found again by barcode, zeros in front or not', () => {
    const s = saveProduct(emptyState(), '0036000291452', BISCUIT);
    expect(findProduct(s, '036000291452')).toMatchObject({ name: 'Local milk biscuit', kcal: 460, unchecked: true, serving: { grams: 25 } });
    expect(findProduct(s, '036000291452')!.allergens).toContain('milk');
    expect(findProduct(s, '4006381333931')).toBeUndefined();
    expect(productFoods(saveProduct(s, '36000291452', { ...BISCUIT, kcal: 470 })).map((f) => f.kcal)).toEqual([470]);
  });
  it('need a barcode and a name', () => {
    const empty = emptyState();
    expect(saveProduct(empty, 'x', BISCUIT)).toBe(empty);
    expect(saveProduct(empty, '036000291452', { ...BISCUIT, name: ' ' })).toBe(empty);
  });
  it('come back from the log', () => {
    const f = findProduct(saveProduct(emptyState(), '036000291452', BISCUIT), '036000291452')!;
    expect(foodFromEntry({ foodId: f.id, name: f.name, grams: 50, kcal: 230, proteinG: 3.5, carbsG: 37, fatG: 7.5 })).toMatchObject({ id: 'm36000291452', kcal: 460, fatG: 15 });
  });
  it('are checked for the usual slips', () => {
    expect(checkLabel(BISCUIT)).toEqual({});
    expect(checkLabel({ ...BISCUIT, carbsG: 90 }).error).toMatch(/100 g/);
    expect(checkLabel({ ...BISCUIT, kcal: 1925 }).error).toMatch(/kJ/);
    expect(checkLabel({ kcal: 950, proteinG: 0, carbsG: 0, fatG: 0 }).error).toMatch(/900/);
    expect(checkLabel({ ...BISCUIT, kcal: 115 }).hint).toMatch(/459 kcal/);
    expect(checkLabel({ kcal: 884, proteinG: 0, carbsG: 0, fatG: 100 })).toEqual({});
    expect(checkLabel({ kcal: 230, proteinG: 0, carbsG: 0, fatG: 0 })).toEqual({});
  });
});
