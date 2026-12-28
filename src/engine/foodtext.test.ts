import { describe, expect, it } from 'vitest';
import { ALLERGENS } from './allergens';
import { ALLERGEN_LETTER, allergensInText, dietsInText } from './foodtext';
import type { Allergen } from './types';

describe('allergens and diets read from words', () => {
  it('has a letter for every allergen', () => {
    expect(Object.keys(ALLERGEN_LETTER).sort()).toEqual(ALLERGENS.map((a) => a.id).sort());
  });
  it('sees what is there', () => {
    const cases: Array<[string, Allergen[]]> = [
      ['Chocolate chip cookies', ['gluten', 'milk', 'egg']], ['Kaju barfi', ['treeNut', 'milk']], ['Prawn curry', ['shellfish']], ['Masala dosa', ['legume']], ['Peanut butter sandwich', ['peanut', 'gluten']],
      ['Soy milk', ['soy', 'legume']], ['Teriyaki noodles', ['soy', 'gluten']], ['Til ladoo', ['sesame']], ['Fish fingers, breaded', ['fish', 'gluten']], ['Coconut chutney', ['coconut']], ['Honey mustard dressing', ['mustard']], ['Wheat Flakes; WHEAT, sugar', ['gluten']], ['Eggs, scrambled', ['egg']],
    ];
    for (const [text, want] of cases) expect(allergensInText(text), text).toEqual(expect.arrayContaining(want));
  });
  it('is not fooled by look-alikes', () => {
    expect(allergensInText('Eggplant, cooked')).toEqual([]);
    expect(allergensInText('Coconut milk')).not.toContain('milk');
    expect(allergensInText('Peanut butter')).not.toContain('milk');
    expect(allergensInText('Butternut squash')).toEqual([]);
    expect(allergensInText('Rice noodles')).toEqual([]);
    expect(dietsInText('Meatless meatballs', [])).toContain('vegetarian');
    expect(dietsInText('Kidney beans', ['legume'])).toContain('vegan');
    expect(dietsInText('Mutton curry', [])).toEqual(['omnivore']);
  });
});
