/** Diet, cuisine and allergies: the questions used in setup, and the page that changes them later. */
import { Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as engine from '@/engine';
import type { Allergen, Cuisine, DietStyle } from '@/engine';
import { useData } from '@/state/selectors';
import { actions } from '@/state/store';
import { Choice, Chip, Note, Panel, Screen, Segmented, TextInput, kit } from '../kit/kit';

export interface FoodAnswers {
  diet: DietStyle;
  cuisine: Cuisine;
  /** Undefined until the question is answered: "no allergies" has to be a choice, not a default. */
  allergies: Allergen[] | undefined;
  avoidFoods: string[];
}
const DIET_ORDER: DietStyle[] = ['omnivore', 'pescatarian', 'vegetarian', 'eggFree', 'jain', 'vegan'];

export function FoodQuestions({ value, onChange }: { value: FoodAnswers; onChange: (patch: Partial<FoodAnswers>) => void }) {
  const { allergies, avoidFoods } = value;
  const [query, setQuery] = useState('');
  const found = query.trim() ? engine.searchFoods(query, undefined, 30).filter((f) => !avoidFoods.includes(f.id)).slice(0, 6) : [];
  const toggle = (id: Allergen): void => onChange({ allergies: engine.ALLERGENS.map((a) => a.id).filter((a) => (a === id) !== (allergies?.includes(a) ?? false)) });
  const chosen = engine.ALLERGENS.filter((a) => allergies?.includes(a.id));
  return (
    <>
      <div className={kit.stack} role="radiogroup" aria-label="Diet">
        {DIET_ORDER.map((id) => (
          <Choice key={id} active={value.diet === id} onClick={() => onChange({ diet: id })} title={engine.DIET_INFO[id].label} detail={engine.DIET_INFO[id].detail} />
        ))}
      </div>
      <div className={kit.stack} data-testid="cuisine">
        <h2 className="t-h3">Meal ideas</h2>
        <Segmented<Cuisine> label="Meal ideas" value={value.cuisine} onChange={(cuisine) => onChange({ cuisine })} options={[{ value: 'indian', label: 'Indian' }, { value: 'any', label: 'Mixed, worldwide' }]} />
      </div>
      <div className={kit.stack} data-testid="allergies">
        <h2 className="t-h3">Any food allergies?</h2>
        <p className="t-small">Meal ideas leave these out, and the food log warns you about them.</p>
        <div className={kit.chipRow}>
          <Chip active={allergies !== undefined && allergies.length === 0} onClick={() => onChange({ allergies: [] })}>
            No allergies
          </Chip>
          {engine.ALLERGENS.map((a) => (
            <Chip key={a.id} active={allergies?.includes(a.id) ?? false} onClick={() => toggle(a.id)}>
              {a.label}
            </Chip>
          ))}
        </div>
        {chosen.map((a) => (
          <p key={a.id} className="t-small">
            <strong className={kit.hi}>{a.label}:</strong> {a.detail}.
          </p>
        ))}
        {chosen.length > 0 && <Note tone="warn">This is a help, not a guarantee. Always read the label, and ask about ingredients and shared utensils when you eat out. If a reaction could be serious, follow your doctor’s advice first.</Note>}
      </div>
      <div className={kit.stack} data-testid="avoid-foods">
        <h2 className="t-h3">Any other food to leave out?</h2>
        <p className="t-small">Optional. For an allergy that is not listed above, or something you do not eat.</p>
        {avoidFoods.length > 0 && (
          <div className={kit.chipRow}>
            {avoidFoods.map((id) => (
              <Chip key={id} active icon={X} onClick={() => onChange({ avoidFoods: avoidFoods.filter((x) => x !== id) })}>
                {engine.findFood(id)?.name ?? id}
              </Chip>
            ))}
          </div>
        )}
        <TextInput value={query} onChange={setQuery} placeholder="Search, e.g. banana or baingan" label="Food to leave out" testId="avoid-search" />
        {found.length > 0 && (
          <div>
            {found.map((f) => (
              <button
                key={f.id}
                type="button"
                className={kit.listRow}
                style={{ width: '100%', textAlign: 'left' }}
                onClick={() => {
                  onChange({ avoidFoods: [...avoidFoods, f.id] });
                  setQuery('');
                }}
                data-testid={`avoid-${f.id}`}
              >
                <span className={kit.grow}>{f.name}</span>
                <Plus size={16} aria-hidden />
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function Diet() {
  const profile = useData().plan?.profile;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  if (!profile) return null;
  const { diet, cuisine, avoidFoods } = engine.foodRules(profile);
  return (
    <Screen testId="screen-diet" eyebrow="Food" title="Diet and allergies" onBack>
      <Panel>
        <p className="t-small">Changes are saved as you make them. Your calories, workouts and logs stay the same.</p>
      </Panel>
      <FoodQuestions value={{ diet, cuisine, allergies: profile.allergies, avoidFoods }} onChange={(patch) => actions.updateFoodRules(patch)} />
    </Screen>
  );
}

/** "Contains or may contain milk, peanut" for a food the person should not have, or null. */
export function foodWarning(food: engine.Food, rules: engine.FoodRules): string | null {
  const hits = food.allergens.filter((a) => rules.allergies.includes(a)).map((a) => engine.allergenLabel(a).toLowerCase());
  if (hits.length > 0) return `Contains or may contain ${hits.join(', ')}`;
  const avoided = engine.avoidedFood(food, rules);
  if (!avoided) return null;
  return avoided.id === food.id ? 'On your leave-out list' : `May contain ${(avoided.name.split(/[,(]/)[0] ?? avoided.name).trim().toLowerCase()}, which you leave out`;
}

/** Quieter remarks: a food outside the diet, or one whose allergens nobody has checked. */
export function foodRemark(food: engine.Food, rules: engine.FoodRules): string | null {
  if (!food.diets.includes(rules.diet)) return `Not in your diet: ${engine.DIET_INFO[rules.diet].label.toLowerCase()}`;
  return food.unchecked && rules.allergies.length > 0 && !foodWarning(food, rules) ? 'Not checked for your allergies' : null;
}
