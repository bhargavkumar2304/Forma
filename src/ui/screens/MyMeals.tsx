/** Eating the same again: saved meals and repeats of an earlier day. */
import { Bookmark, ChevronRight, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import * as engine from '@/engine';
import type { AppState, FoodRules, IsoDate, MealItem, MealSlot, PlannedMeal, SavedMeal } from '@/engine';
import { actions, toast } from '@/state/store';
import { Button, Dim, Field, Note, Sheet, TextInput, cx } from '../kit/kit';
import { foodWarning } from './Diet';
import s from './Fuel.module.css';

export const SLOT_NAME: Record<MealSlot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
const num = (n: number): string => Math.round(n).toLocaleString('en-US');
const names = (items: readonly MealItem[]): string => items.map((i) => (i.name.split(/[,(]/)[0] ?? i.name).trim()).join(', ');

export function logItems(date: IsoDate, meal: MealSlot, items: readonly MealItem[]): void {
  actions.addFoods(date, items.map((i) => ({ ...i, meal })));
}
export const plannedItems = (meal: PlannedMeal): MealItem[] => meal.items.map((i) => ({ ...i, name: engine.findFood(i.foodId)?.name ?? i.foodId }));

/** The first allergy or leave-out warning among a meal's foods. */
export function mealWarning(items: readonly MealItem[], rules: FoodRules): string | null {
  for (const i of items) {
    const food = i.foodId ? engine.findFood(i.foodId) : undefined;
    const warning = food && foodWarning(food, rules);
    if (warning) return `${food.name}: ${warning.charAt(0).toLowerCase()}${warning.slice(1)}`;
  }
  return null;
}

export function ItemList({ items }: { items: ReadonlyArray<{ name: string; grams?: number; foodId?: string; kcal: number }> }) {
  return (
    <ul className={s.items}>
      {items.map((i, n) => {
        const pieces = i.foodId && i.grams !== undefined ? engine.piecesIn(i.foodId, i.grams) : null;
        return (
          <li key={`${n}-${i.name}`} className={s.item}>
            <span className={s.itemName}>{i.name}</span>
            <span className={s.mono}>{i.grams === undefined ? '' : pieces !== null ? `${pieces} × ${num(i.grams / pieces)} g` : `${num(i.grams)} g`}</span>
            <span className={cx(s.mono, s.itemKcal)}>{num(i.kcal)} kcal</span>
          </li>
        );
      })}
    </ul>
  );
}

// ───────────────────────────────────────────────────────────── same as before

const dayWord = (date: IsoDate, viewed: IsoDate): string => (date === engine.addDays(viewed, -1) ? 'the day before' : engine.formatDay(date));

/** Copies the last day with food in it. Shown while the day is still empty. */
export function RepeatDay({ data, date, today }: { data: AppState; date: IsoDate; today: IsoDate }) {
  const last = engine.lastEaten(data, date);
  if (!last) return null;
  const when = date === today && last.date === engine.addDays(today, -1) ? 'yesterday' : dayWord(last.date, date);
  return (
    <Button
      block
      icon={RefreshCw}
      onClick={() => {
        actions.addFoods(date, last.entries.map(({ id: _id, time: _time, ...f }) => f));
        toast(`${last.entries.length} foods copied`);
      }}
      data-testid="repeat-day"
    >
      Copy all of {when} ({num(engine.itemTotals(last.entries).kcal)} kcal)
    </Button>
  );
}

/** One tap for "same breakfast as last time". */
export function RepeatMeal({ data, date, today, slot }: { data: AppState; date: IsoDate; today: IsoDate; slot: MealSlot }) {
  const profile = data.plan?.profile;
  const last = engine.lastEaten(data, date, slot);
  if (!last) return null;
  const items = engine.toItems(last.entries);
  const warning = profile ? mealWarning(items, engine.foodRules(profile)) : null;
  const when = date === today && last.date === engine.addDays(today, -1) ? 'yesterday' : dayWord(last.date, date);
  return (
    <button
      type="button"
      className={s.repeat}
      onClick={() => {
        logItems(date, slot, items);
        toast(`${SLOT_NAME[slot]} logged`);
      }}
      data-testid={`repeat-${slot}`}
    >
      <RefreshCw size={16} aria-hidden />
      <span className={s.entryBody}>
        <span className={s.name}>Same as {when}</span>
        <span className={s.clip}>{names(items)}</span>
        {warning && (
          <span className={s.warn}>
            <TriangleAlert size={13} aria-hidden /> {warning}
          </span>
        )}
      </span>
      <span className={s.kcal}>{num(engine.itemTotals(items).kcal)} kcal</span>
    </button>
  );
}

// ───────────────────────────────────────────────────────────── saved meals

export function SaveMealSheet({ items, slot, onClose }: { items: MealItem[]; slot: MealSlot; onClose: () => void }) {
  const [name, setName] = useState(`My ${SLOT_NAME[slot].toLowerCase()}`);
  return (
    <Sheet open onClose={onClose} eyebrow={SLOT_NAME[slot]} title="Save as my meal" testId="sheet-save-meal">
      <p className="t-small">You can then log all of it in one tap from “Add food”.</p>
      <Field label="Name">
        <TextInput value={name} onChange={setName} placeholder="e.g. Usual breakfast" label="Meal name" testId="meal-name" />
      </Field>
      <ItemList items={items} />
      <Button
        variant="primary"
        size="lg"
        block
        icon={Bookmark}
        disabled={!name.trim()}
        onClick={() => {
          actions.saveMeal(name, items);
          toast('Saved to My meals');
          onClose();
        }}
        data-testid="confirm-save-meal"
      >
        Save meal
      </Button>
    </Sheet>
  );
}

export function SavedMealRow({ meal, rules, onOpen, onLog }: { meal: SavedMeal; rules: FoodRules; onOpen: () => void; onLog: () => void }) {
  const warning = mealWarning(meal.items, rules);
  return (
    <div className={s.saved}>
      <button type="button" className={s.savedOpen} onClick={onOpen} aria-label={`Open ${meal.name}`} data-testid="open-saved">
        <span className={s.entryBody}>
          <span className={s.name}>
            {meal.name} <ChevronRight size={13} aria-hidden style={{ display: 'inline', verticalAlign: '-2px' }} />
          </span>
          <span className={s.clip}>
            {num(engine.itemTotals(meal.items).kcal)} kcal · {names(meal.items)}
          </span>
          {warning && (
            <span className={s.warn}>
              <TriangleAlert size={13} aria-hidden /> {warning}
            </span>
          )}
        </span>
      </button>
      <Button size="sm" icon={Plus} onClick={onLog} aria-label={`Log ${meal.name}`} data-testid="log-saved">
        Log
      </Button>
    </div>
  );
}

const PORTIONS = [
  ['½×', 0.5],
  ['1×', 1],
  ['1½×', 1.5],
  ['2×', 2],
] as const;

export function SavedMealView({ meal, rules, onLog, onDeleted, children }: { meal: SavedMeal; rules: FoodRules; onLog: (items: MealItem[]) => void; onDeleted: () => void; children: React.ReactNode }) {
  const [k, setK] = useState(1);
  const items = engine.scaleItems(meal.items, k);
  const totals = engine.itemTotals(items);
  const warning = mealWarning(meal.items, rules);
  return (
    <>
      {warning && (
        <Note tone="danger" icon={TriangleAlert}>
          {warning}. Check the label or ask before you eat it.
        </Note>
      )}
      <div className={s.portions}>
        {PORTIONS.map(([label, value]) => (
          <Button key={label} onClick={() => setK(value)} aria-pressed={k === value} className={s.portion} aria-label={`${label} portion`}>
            {label}
          </Button>
        ))}
      </div>
      <ItemList items={items} />
      <Dim label="Total" value={`${num(totals.kcal)} kcal · ${num(totals.proteinG)} g protein`} />
      {children}
      <Button variant="primary" size="lg" block onClick={() => onLog(items)} data-testid="save-food">
        Add to log
      </Button>
      <Button
        variant="quiet"
        block
        icon={Trash2}
        onClick={() => {
          actions.deleteMeal(meal.id);
          toast('Saved meal deleted');
          onDeleted();
        }}
        data-testid="delete-saved"
      >
        Delete this saved meal
      </Button>
    </>
  );
}
