/** Eating the same again: saved meals, repeats of an earlier day, and ideas for right now. */
import { Bookmark, ChevronRight, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import * as engine from '@/engine';
import type { AppState, FoodRules, IsoDate, MealItem, MealSlot, Plan, PlannedMeal, SavedMeal } from '@/engine';
import { actions, toast } from '@/state/store';
import { Button, Dim, Empty, Field, Note, Panel, Sheet, TextInput, cx, kit } from '../kit/kit';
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

// ───────────────────────────────────────────────────────────── right now

export function EatNowSheet({ data, plan, today, onClose }: { data: AppState; plan: Plan; today: IsoDate; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [hour] = useState(() => new Date().getHours());
  const day = engine.dayOf(data, today);
  const rules = useMemo(() => engine.foodRules(plan.profile), [plan.profile]);
  const now = useMemo(() => {
    const targets = { ...plan.nutrition, kcal: day.targets?.kcal ?? plan.nutrition.kcal, proteinG: day.targets?.proteinG ?? plan.nutrition.proteinG };
    return engine.eatNow({ targets, eaten: engine.dayTotals(day), logged: day.foods.map((f) => f.meal), mealsPerDay: plan.profile.mealsPerDay, hour, food: rules, seed: engine.mixSeed(today, round) });
  }, [day, plan, hour, rules, today, round]);
  const mine = now.done
    ? []
    : data.savedMeals.filter((meal) => {
        const { kcal } = engine.itemTotals(meal.items);
        return kcal >= now.aim.kcal * 0.6 && kcal <= Math.min(now.aim.kcal * 1.3, now.left.kcal * 1.1) && engine.itemsFit(meal.items, rules);
      }).slice(0, 2);
  const slotName = SLOT_NAME[now.slot].toLowerCase();
  const log = useCallback(
    (items: MealItem[]): void => {
      logItems(today, now.slot, items);
      toast(`Added to ${slotName}`);
      onClose();
    },
    [today, now.slot, slotName, onClose],
  );
  const card = (key: string, title: string, items: MealItem[], label: string) => {
    const totals = engine.itemTotals(items);
    return (
      <Panel key={key} label={title} testId="eat-now-idea">
        <div className={kit.stack}>
          <div className={cx(kit.stack, kit.stackTight)}>
            <p className="t-label">{label}</p>
            <h3 className="t-h3">{title}</h3>
          </div>
          <ItemList items={items} />
          <p className="t-small">
            <strong className={kit.hi}>{num(totals.kcal)} kcal</strong> · {num(totals.proteinG)} g protein
          </p>
          <Button block onClick={() => log(items)} data-testid="log-idea">
            I ate this, log it
          </Button>
        </div>
      </Panel>
    );
  };

  return (
    <Sheet open onClose={onClose} eyebrow="Right now" title="What should I eat?" testId="sheet-eat-now">
      {now.done ? (
        <Empty title="You have reached today’s calories">Still hungry? Eat something light, such as fruit or vegetables. One day a little over changes nothing.</Empty>
      ) : (
        <>
          <p className="t-body" data-testid="eat-now-left">
            You have <strong className={kit.hi}>{num(now.left.kcal)} kcal</strong> and <strong className={kit.hi}>{num(now.left.proteinG)} g protein</strong> left today. A good {slotName} now is about <strong className={kit.hi}>{num(engine.roundTo(now.aim.kcal, 10))} kcal</strong>.
          </p>
          {now.spareKcal >= 150 && <Note>That still leaves about {num(engine.roundTo(now.spareKcal, 10))} kcal. If you have room, add another snack or a glass of something filling later.</Note>}
          {rules.allergies.length > 0 && <p className="t-small">Without {rules.allergies.map((a) => engine.allergenLabel(a).toLowerCase()).join(', ')}. Check labels too.</p>}
          {mine.map((meal) => card(meal.id, meal.name, meal.items, 'From my meals'))}
          {now.ideas.map((idea, i) => card(`${round}-${i}`, idea.title, plannedItems(idea), `${SLOT_NAME[now.slot]} idea`))}
          {now.ideas.length === 0 && <Empty title="No dish fits">Your food choices leave out too much for a suggestion. You can change them under Diet.</Empty>}
          {now.ideas.length > 0 && (
            <Button block icon={RefreshCw} onClick={() => setRound(round + 1)} data-testid="more-ideas">
              Show other ideas
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}
