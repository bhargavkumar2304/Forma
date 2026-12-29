import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight, Info, Lightbulb, PenLine, Plus, RefreshCw, ScanBarcode, Shuffle, SlidersHorizontal, TriangleAlert, X } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import * as engine from '@/engine';
import type { AppState, Catalog, DayLog, Food, FoodEntry, IsoDate, MealItem, MealPlan, MealSlot, Plan, SavedMeal } from '@/engine';
import { useCatalog } from '@/state/catalog';
import { useData, useToday, useUnits } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { Bar, Button, Dim, Empty, Field, IconButton, LinkButton, Note, NumberInput, Panel, Ring, Screen, Segmented, Sheet, Stepper, TextInput, cx, kit } from '../kit/kit';
import { navigate, useRoute } from '../router';
import { foodRemark, foodWarning } from './Diet';
import { PacketForm, Scanner } from './Scan';
import { EatNowSheet, ItemList, RepeatDay, RepeatMeal, SLOT_NAME, SaveMealSheet, SavedMealRow, SavedMealView, logItems, plannedItems } from './MyMeals';
import s from './Fuel.module.css';

type Tab = 'log' | 'plan';
interface Shuffles {
  count: number;
  swaps: number;
  /** A plan with swapped meals, valid while its key matches the generated one. */
  swapped: { key: string; plan: MealPlan } | null;
}

const STARTERS = ['chicken-breast', 'egg', 'greek-yogurt-0', 'tofu-firm', 'lentils-cooked', 'white-rice', 'oats', 'bread-wholemeal', 'potato-boiled', 'banana', 'apple', 'broccoli', 'milk-semi', 'soy-milk', 'whey', 'plant-protein', 'olive-oil', 'almonds'];

const INDIAN_STARTERS = ['roti', 'white-rice', 'dal', 'curd', 'paneer', 'egg', 'chicken-curry-rice', 'dal-rice', 'rajma-chawal', 'chana-masala', 'idli', 'dosa', 'poha', 'paratha', 'khichdi', 'mixed-veg-sabzi', 'chai', 'buttermilk', 'banana', 'peanuts', 'ghee'];

const num = (n: number): string => Math.round(n).toLocaleString('en-US');
const macroLine = (m: { proteinG: number; carbsG: number; fatG: number }): string => `Protein ${Math.round(m.proteinG)} · Carbs ${Math.round(m.carbsG)} · Fat ${Math.round(m.fatG)} g`;
const slotsFor = (plan: Plan): MealSlot[] => [...new Set(engine.mealSlots(plan.profile.mealsPerDay))];

export function Fuel() {
  const data = useData();
  const today = useToday();
  const [picked, setPicked] = useState<IsoDate | null>(null);
  const [tab, setTab] = useState<Tab>('log');
  const [adding, setAdding] = useState<MealSlot | null>(null);
  const [why, setWhy] = useState(false);
  const [shuffles, setShuffles] = useState<Shuffles>({ count: 0, swaps: 0, swapped: null });
  // Sheets need a stable onClose, or they take focus back from the input on every render.
  const closeAdd = useCallback(() => setAdding(null), []);
  const closeWhy = useCallback(() => setWhy(false), []);
  // A meal reminder opens #/fuel/now, so the address decides whether the ideas are showing.
  const ideas = useRoute().args[0] === 'now';
  const closeIdeas = useCallback(() => navigate('fuel', { replace: true }), []);
  useEffect(() => {
    if (ideas) setPicked(null);
  }, [ideas]);

  // Starts loading here, so the list is there by the time someone types.
  const { catalog, ready } = useCatalog();

  const { plan } = data;
  if (!plan) return null;
  const date = picked !== null && picked < today ? picked : today;
  const day = engine.dayOf(data, date);
  const slots = slotsFor(plan);
  const nextSlot = slots.find((slot) => !day.foods.some((f) => f.meal === slot)) ?? slots[slots.length - 1] ?? 'snack';
  const go = (step: number): void => {
    const next = engine.addDays(date, step);
    setPicked(next >= today ? null : next);
  };

  return (
    <Screen testId="screen-fuel" eyebrow="Eat for your goal" title="Food" right={<LinkButton to="diet" size="sm" icon={SlidersHorizontal}>Diet</LinkButton>}>
      {plan.profile.allergies === undefined && (
        <Panel tone="volt" testId="allergy-prompt">
          <div className={kit.stack}>
            <h2 className="t-h3">Do you have any food allergies?</h2>
            <p className="t-small">Tell FORMA what you cannot eat, and choose Indian meal ideas if you like. It takes a few taps and keeps your plan.</p>
            <LinkButton to="diet" variant="primary" block>
              Set diet and allergies
            </LinkButton>
          </div>
        </Panel>
      )}
      <div className={s.days}>
        <IconButton icon={ChevronLeft} label="Previous day" lined onClick={() => go(-1)} data-testid="day-prev" />
        <div className={s.dayName} aria-live="polite">
          <span className="t-h3">{date === today ? 'Today' : date === engine.addDays(today, -1) ? 'Yesterday' : engine.formatDay(date)}</span>
          <span className="t-label">{engine.formatDayLong(date)}</span>
        </div>
        <IconButton icon={ChevronRight} label="Next day" lined disabled={date === today} onClick={() => go(1)} data-testid="day-next" />
      </div>

      <Targets plan={plan} day={day} onWhy={() => setWhy(true)} />

      <div data-testid="fuel-tabs">
        <Segmented<Tab>
          label="Food view"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'log', label: 'Log' },
            { value: 'plan', label: 'Meal plan' },
          ]}
        />
      </div>

      {tab === 'log' ? <LogView data={data} plan={plan} day={day} today={today} onAdd={(slot) => setAdding(slot ?? nextSlot)} /> : <MealPlanView plan={plan} date={date} isToday={date === today} shuffles={shuffles} setShuffles={setShuffles} />}

      <Water plan={plan} day={day} />

      {ideas && <EatNowSheet data={data} plan={plan} today={today} onClose={closeIdeas} />}
      {adding !== null && <AddFoodSheet catalog={catalog} ready={ready} data={data} plan={plan} date={date} meal={adding} onClose={closeAdd} />}

      <Sheet open={why} onClose={closeWhy} eyebrow="Your targets" title="Why these numbers" testId="sheet-why">
        {plan.explanations
          .filter((e) => e.id === 'calories' || e.id === 'protein')
          .map((e) => (
            <div key={e.id} className={cx(kit.stack, kit.stackTight)}>
              <h3 className="t-h3">{e.title}</h3>
              <p className="t-body">{e.body}</p>
            </div>
          ))}
        {plan.nutrition.notes.map((n) => (
          <Note key={n} icon={Info}>
            {n}
          </Note>
        ))}
      </Sheet>
    </Screen>
  );
}

// ───────────────────────────────────────────────────────────── targets

function Targets({ plan, day, onWhy }: { plan: Plan; day: DayLog; onWhy: () => void }) {
  const eaten = engine.dayTotals(day);
  const kcal = day.targets?.kcal ?? plan.nutrition.kcal;
  const protein = day.targets?.proteinG ?? plan.nutrition.proteinG;
  const left = kcal - eaten.kcal;
  const macros = [
    ['Protein', eaten.proteinG, protein, 'var(--macro-protein)'],
    ['Carbs', eaten.carbsG, plan.nutrition.carbsG, 'var(--macro-carbs)'],
    ['Fat', eaten.fatG, plan.nutrition.fatG, 'var(--macro-fat)'],
  ] as const;
  return (
    <Panel ticks label="Daily targets" testId="fuel-targets">
      <div className={kit.stack}>
        <div className={s.targets}>
          <Ring value={eaten.kcal / kcal} size={128} stroke={10} color={left < 0 ? 'var(--warn)' : undefined} label={`${num(eaten.kcal)} of ${num(kcal)} kilocalories eaten, ${left < 0 ? `over by ${num(-left)}` : `${num(left)} left`}`}>
            <div>
              {left < 0 && <div className="t-label">over by</div>}
              <div className={cx('t-num', s.ringNum)}>{num(Math.abs(left))}</div>
              <div className="t-label">{left < 0 ? 'kcal' : 'kcal left'}</div>
            </div>
          </Ring>
          <div className={s.macros}>
            {macros.map(([name, have, want, color]) => (
              <div key={name} className={s.macro}>
                <div className={s.macroHead}>
                  <span className="t-label">{name}</span>
                  <span className={s.mono}>
                    {Math.round(have)} / {want} g
                  </span>
                </div>
                <Bar value={want > 0 ? have / want : 0} color={color} height={5} />
              </div>
            ))}
          </div>
        </div>
        <Dim label="Eaten" value={`${num(eaten.kcal)} / ${num(kcal)} kcal`} />
        <div className={cx(kit.row, kit.rowBetween)}>
          <span className={cx('t-label', s.fibre)}>Fibre target {plan.nutrition.fiberG} g</span>
          <Button variant="quiet" onClick={onWhy} className={s.why} data-testid="fuel-why">
            Why these numbers
          </Button>
        </div>
      </div>
    </Panel>
  );
}

// ───────────────────────────────────────────────────────────── log

function LogView({ data, plan, day, today, onAdd }: { data: AppState; plan: Plan; day: DayLog; today: IsoDate; onAdd: (slot?: MealSlot) => void }) {
  const [saving, setSaving] = useState<MealSlot | null>(null);
  const closeSaving = useCallback(() => setSaving(null), []);
  const planned = slotsFor(plan);
  const slots = [...planned, ...[...new Set(day.foods.map((f) => f.meal))].filter((m) => !planned.includes(m))];
  return (
    <>
      <Button variant="primary" size="lg" block icon={Plus} onClick={() => onAdd()} data-testid="add-food">
        Add food
      </Button>
      {day.date === today && (
        <Button block icon={Lightbulb} onClick={() => navigate('fuel/now', { replace: true })} data-testid="eat-now">
          What should I eat now?
        </Button>
      )}
      {day.foods.length === 0 && (
        <Panel tone="flat">
          <Empty title="Nothing logged yet">Add what you ate, or log a meal from the meal plan. Rough portions are fine: every number here is an estimate.</Empty>
          <RepeatDay data={data} date={day.date} today={today} />
        </Panel>
      )}
      {slots.map((slot) => {
        const entries = day.foods.filter((f) => f.meal === slot);
        return (
          <Panel key={slot} label={SLOT_NAME[slot]} className={s.group}>
            <div className={s.groupHead}>
              <h2 className="t-label">{SLOT_NAME[slot]}</h2>
              <span className={s.mono}>{entries.length > 0 ? `${num(entries.reduce((n, f) => n + f.kcal, 0))} kcal` : '–'}</span>
              <Button variant="quiet" icon={Plus} onClick={() => onAdd(slot)} aria-label={`Add to ${SLOT_NAME[slot].toLowerCase()}`} data-testid={`add-${slot}`}>
                Add
              </Button>
            </div>
            {entries.map((f) => (
              <div key={f.id} className={s.entry}>
                <div className={s.entryBody}>
                  <span className={s.name}>{f.name}</span>
                  <span className={s.sub}>
                    {f.grams !== undefined && `${num(f.grams)} g · `}
                    {macroLine(f)}
                  </span>
                </div>
                <span className={s.kcal}>{num(f.kcal)}</span>
                <IconButton icon={X} size={16} label={`Remove ${f.name}`} onClick={() => actions.removeFood(day.date, f.id)} />
              </div>
            ))}
            {entries.length === 0 && <RepeatMeal data={data} date={day.date} today={today} slot={slot} />}
            {entries.length > 0 && !engine.findSaved(data.savedMeals, engine.toItems(entries)) && (
              <Button variant="quiet" size="sm" icon={Bookmark} onClick={() => setSaving(slot)} className={s.saveMeal} data-testid={`save-meal-${slot}`}>
                Save as my meal
              </Button>
            )}
          </Panel>
        );
      })}
      {saving !== null && <SaveMealSheet items={engine.toItems(day.foods.filter((f) => f.meal === saving))} slot={saving} onClose={closeSaving} />}
    </>
  );
}

// ───────────────────────────────────────────────────────────── add food

function recentFoods(data: AppState, today: IsoDate): Food[] {
  const from = engine.addDays(today, -13);
  const entries = Object.values(data.days)
    .filter((d) => d.date >= from && d.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((d) => [...d.foods].reverse());
  const seen = new Set<string>();
  return entries.flatMap((f) => (f.foodId && !seen.has(f.foodId) && seen.add(f.foodId) ? (engine.foodFromEntry(f) ?? []) : [])).slice(0, 8);
}

/** Search results shown at a time. */
const PAGE = 25;

interface Custom {
  name: string;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}

function AddFoodSheet({ catalog, ready, data, plan, date, meal: initialMeal, onClose }: { catalog: Catalog; ready: boolean; data: AppState; plan: Plan; date: IsoDate; meal: MealSlot; onClose: () => void }) {
  const today = useToday();
  const [query, setQuery] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [custom, setCustom] = useState<Custom | null>(null);
  const [saved, setSaved] = useState<SavedMeal | null>(null);
  const [scanning, setScanning] = useState(false);
  /** The barcode in hand, and whether its label is being typed in. */
  const [packet, setPacket] = useState<{ code: string; editing: boolean } | null>(null);
  const [grams, setGrams] = useState(100);
  const [meal, setMeal] = useState<MealSlot>(initialMeal);
  const rules = engine.foodRules(plan.profile);
  const [shown, setShown] = useState(PAGE);
  const asked = useDeferredValue(query);

  const planned = slotsFor(plan);
  const options = (planned.includes(initialMeal) ? planned : [...planned, initialMeal]).map((slot) => ({ value: slot, label: SLOT_NAME[slot] }));
  const recent = useMemo(() => recentFoods(data, today), [data, today]);
  const starters = (rules.cuisine === 'indian' ? INDIAN_STARTERS : STARTERS).flatMap((id) => engine.findFood(id) ?? []).filter((f) => engine.fitsRules(f, rules) && !recent.includes(f));
  // One more than is shown, to know whether there is more.
  const results = useMemo(() => engine.searchCatalog(catalog, asked, shown + 1), [catalog, asked, shown]);

  const save = (entry: Omit<FoodEntry, 'id' | 'time' | 'meal'>): void => {
    actions.addFood(date, { meal, ...entry });
    toast(`Added to ${SLOT_NAME[meal].toLowerCase()}`);
    onClose();
  };
  const logSaved = (items: MealItem[]): void => {
    logItems(date, meal, items);
    toast(`Added to ${SLOT_NAME[meal].toLowerCase()}`);
    onClose();
  };
  const q = query.trim().toLowerCase();
  const myMeals = data.savedMeals.filter((m) => m.name.toLowerCase().includes(q));
  const mine = q ? engine.productFoods(data).filter((f) => q.split(/\s+/).every((w) => f.name.toLowerCase().includes(w))) : [];
  const byCode = (code: string): Food | undefined => engine.findProduct(data, code) ?? engine.findBarcode(catalog, code);
  const typedCode = q.replace(/[\s-]/g, '');
  const coded = engine.isBarcode(typedCode) ? byCode(typedCode) : undefined;
  const toSearch = (): void => {
    setScanning(false);
    setPacket(null);
    setSaved(null);
    setFood(null);
    setCustom(null);
  };
  const pick = (f: Food): void => {
    setFood(f);
    setGrams(f.serving.grams);
  };
  const scanned = (code: string): void => {
    const f = byCode(code);
    setScanning(false);
    setPacket({ code, editing: !f });
    if (f) pick(f);
  };
  const row = (f: Food) => (
    <button key={f.id} type="button" className={kit.listRow} onClick={() => pick(f)} data-testid={`food-result-${f.id}`}>
      <span className={s.entryBody}>
        <span className={s.name}>{f.name}</span>
        <span className={s.sub}>
          {f.serving.label} · {Math.round(engine.macrosForGrams(f, f.serving.grams).proteinG)} g protein
        </span>
        {foodWarning(f, rules) && (
          <span className={s.warn}>
            <TriangleAlert size={13} aria-hidden /> {foodWarning(f, rules)}
          </span>
        )}
        {foodRemark(f, rules) && <span className={s.remark}>{foodRemark(f, rules)}</span>}
      </span>
      <span className={s.kcal}>{num(engine.macrosForGrams(f, f.serving.grams).kcal)} kcal</span>
    </button>
  );
  const back = (
    <Button variant="quiet" icon={ArrowLeft} onClick={toSearch} className={s.back}>
      Back to search
    </Button>
  );
  const mealPicker = <Segmented<MealSlot> label="Meal" value={meal} onChange={setMeal} options={options} />;
  const live = food ? engine.macrosForGrams(food, grams) : null;

  return (
    <Sheet open onClose={onClose} eyebrow={date === today ? 'Today' : engine.formatDayLong(date)} title={packet?.editing ? (food ? 'Correct this packet' : 'New packet') : scanning ? 'Scan a barcode' : food ? food.name : saved ? saved.name : custom ? 'Custom entry' : 'Add food'} testId="sheet-add-food">
      {packet?.editing ? (
        <>
          {back}
          <PacketForm
            known={food ? { name: food.name, kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG, servingG: food.serving.grams } : null}
            onSave={(product) => {
              actions.saveProduct(packet.code, product);
              setPacket({ ...packet, editing: false });
              pick(engine.productFood(engine.barcodeKey(packet.code), product));
            }}
          />
        </>
      ) : scanning ? (
        <>
          {back}
          <Scanner onCode={scanned} />
        </>
      ) : food && live ? (
        <>
          {back}
          {foodWarning(food, rules) && (
            <Note tone="danger" icon={TriangleAlert}>
              {foodWarning(food, rules)}. Check the label or ask before you eat it.
            </Note>
          )}
          {foodRemark(food, rules) && <Note icon={Info}>{foodRemark(food, rules)}.</Note>}
          <Stepper label="grams" value={grams} onChange={setGrams} step={10} min={1} max={2000} unit="g" testId="food-grams" />
          <div className={kit.grid3}>
            {(
              [
                ['½×', 0.5],
                ['1×', 1],
                ['2×', 2],
              ] as const
            ).map(([label, k]) => (
              <Button key={label} onClick={() => setGrams(Math.round(food.serving.grams * k))} aria-label={`${label} serving, ${Math.round(food.serving.grams * k)} grams`} aria-pressed={grams === Math.round(food.serving.grams * k)} className={s.portion}>
                {label}
              </Button>
            ))}
          </div>
          <p className="t-small">One serving: {food.serving.label}. Values are typical estimates{food.unchecked ? ' from a large public food list' : ''}.</p>
          <div className={s.readout} aria-live="polite">
            {(
              [
                ['kcal', live.kcal, undefined],
                ['Protein g', live.proteinG, 'var(--macro-protein)'],
                ['Carbs g', live.carbsG, 'var(--macro-carbs)'],
                ['Fat g', live.fatG, 'var(--macro-fat)'],
              ] as const
            ).map(([label, value, color]) => (
              <div key={label} className={s.cell} style={{ borderTopColor: color }}>
                <span className="t-label">{label}</span>
                <span className={cx('t-num', s.cellNum)}>{num(value)}</span>
              </div>
            ))}
          </div>
          {mealPicker}
          <Button variant="primary" size="lg" block onClick={() => save({ name: food.name, ...live, foodId: food.id, grams, ...(food.unchecked ? { allergens: food.allergens } : {}) })} data-testid="save-food">
            Add to log
          </Button>
          {packet && (
            <Button block variant="quiet" icon={PenLine} onClick={() => setPacket({ ...packet, editing: true })} data-testid="correct-packet">
              The label says something else
            </Button>
          )}
        </>
      ) : saved ? (
        <>
          {back}
          <SavedMealView meal={saved} rules={rules} onLog={logSaved} onDeleted={toSearch}>
            {mealPicker}
          </SavedMealView>
        </>
      ) : custom ? (
        <>
          {back}
          <Field label="Name">
            <TextInput value={custom.name} onChange={(name) => setCustom({ ...custom, name })} placeholder="e.g. Lunch at the café" testId="custom-name" />
          </Field>
          <div className={kit.grid2}>
            {(
              [
                ['kcal', 'Calories', 'kcal'],
                ['proteinG', 'Protein', 'g'],
                ['carbsG', 'Carbs', 'g'],
                ['fatG', 'Fat', 'g'],
              ] as const
            ).map(([key, label, unit]) => (
              <Field key={key} label={label}>
                <NumberInput value={custom[key]} onChange={(v) => setCustom({ ...custom, [key]: v })} unit={unit} min={0} max={key === 'kcal' ? 10000 : 1000} testId={`custom-${key}`} />
              </Field>
            ))}
          </div>
          {mealPicker}
          <Button
            variant="primary"
            size="lg"
            block
            disabled={!custom.name.trim() || custom.kcal === null}
            onClick={() => save({ name: custom.name.trim(), kcal: custom.kcal ?? 0, proteinG: custom.proteinG ?? 0, carbsG: custom.carbsG ?? 0, fatG: custom.fatG ?? 0 })}
            data-testid="save-custom"
          >
            Add to log
          </Button>
          <p className="t-small">Name and calories are needed. Anything left blank counts as zero.</p>
        </>
      ) : (
        <>
          <TextInput
            value={query}
            onChange={(next) => {
              setQuery(next);
              setShown(PAGE);
            }}
            placeholder={ready ? `Search ${(Math.floor(catalog.entries.length / 1000) * 1000).toLocaleString('en-US')}+ foods` : 'Search foods'}
            label="Search foods"
            testId="food-search"
          />
          <Button block icon={ScanBarcode} onClick={() => setScanning(true)} disabled={!ready} data-testid="scan-barcode">
            Scan a barcode
          </Button>
          <Button block icon={PenLine} onClick={() => setCustom({ name: query.trim(), kcal: null, proteinG: null, carbsG: null, fatG: null })} data-testid="custom-entry">
            Custom entry
          </Button>
          {myMeals.length > 0 && (
            <div data-testid="my-meals">
              <h3 className="t-label">My meals</h3>
              {myMeals.map((m) => (
                <SavedMealRow key={m.id} meal={m} rules={rules} onOpen={() => setSaved(m)} onLog={() => logSaved(m.items)} />
              ))}
            </div>
          )}
          {query.trim() ? (
            results.length + mine.length > 0 || coded ? (
              <div>
                {coded && row(coded)}
                {mine.filter((f) => f.id !== coded?.id).map(row)}
                {results.slice(0, shown).map(row)}
                {results.length > shown && (
                  <Button block onClick={() => setShown(shown + PAGE)} data-testid="more-results">
                    Show more
                  </Button>
                )}
              </div>
            ) : myMeals.length > 0 ? null : (
              <Empty title={ready ? 'No match' : 'Loading the food list'}>{ready ? 'Try a shorter word, or tap “Custom entry” and copy the numbers from the packet.' : 'One moment.'}</Empty>
            )
          ) : (
            <>
              {recent.length > 0 && (
                <div>
                  <h3 className="t-label">Recent</h3>
                  {recent.map(row)}
                </div>
              )}
              <div>
                <h3 className="t-label">Common foods</h3>
                {starters.map(row)}
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

// ───────────────────────────────────────────────────────────── meal plan

function MealPlanView({ plan, date, isToday, shuffles, setShuffles }: { plan: Plan; date: IsoDate; isToday: boolean; shuffles: Shuffles; setShuffles: (next: Shuffles) => void }) {
  const { mealsPerDay } = plan.profile;
  const rules = useMemo(() => engine.foodRules(plan.profile), [plan.profile]);
  const rulesKey = JSON.stringify(rules);
  const seed = engine.mixSeed(date, shuffles.count);
  const generated = useMemo(() => engine.buildMealPlan(plan.nutrition, rules, mealsPerDay, seed), [plan.nutrition, rules, mealsPerDay, seed]);
  const key = `${seed}|${rulesKey}|${mealsPerDay}|${plan.nutrition.kcal}|${plan.nutrition.proteinG}`;
  const menu = shuffles.swapped?.key === key ? shuffles.swapped.plan : generated;

  const short = menu.totals.proteinG < menu.targets.proteinG * 0.88 || menu.totals.kcal < menu.targets.kcal * 0.9;

  const swap = (index: number): void => {
    const swaps = shuffles.swaps + 1;
    const next = engine.swapMeal(menu, index, rules, engine.mixSeed(seed, index, swaps));
    if (next === menu) toast('No other dish fits your food choices');
    setShuffles({ ...shuffles, swaps, swapped: { key, plan: next } });
  };
  const eaten = useData().days[date]?.foods ?? [];
  /** Already in the log: every item of the meal, same portion, same slot. Stops a second tap from doubling it. */
  const isLogged = (meal: MealPlan['meals'][number]): boolean => meal.items.every((i) => eaten.some((f) => f.meal === meal.slot && f.foodId === i.foodId && f.grams === i.grams));
  const log = (meal: MealPlan['meals'][number]): void => {
    if (isLogged(meal)) return;
    logItems(date, meal.slot, plannedItems(meal));
    toast(`${SLOT_NAME[meal.slot]} logged${isToday ? '' : ` for ${engine.formatDay(date)}`}`);
  };

  return (
    <div className={s.plan} data-testid="meal-plan">
      <Panel tone="raised" label="Example day totals">
        <div className={kit.stack}>
          <div className={cx(kit.row, kit.rowBetween)}>
            <h2 className="t-label">Example day</h2>
            <Button icon={RefreshCw} onClick={() => setShuffles({ ...shuffles, count: shuffles.count + 1, swapped: null })} data-testid="new-plan">
              New plan
            </Button>
          </div>
          <Dim label="Calories" value={`${num(menu.totals.kcal)} / ${num(menu.targets.kcal)} kcal`} />
          <Dim label="Protein" value={`${num(menu.totals.proteinG)} / ${num(menu.targets.proteinG)} g`} />
          <Dim label="Meals" value={`${rules.cuisine === 'indian' ? 'Indian' : 'Mixed'} · ${engine.DIET_INFO[rules.diet].label}`} />
          {rules.allergies.length > 0 && (
            <Note tone="warn" icon={TriangleAlert}>
              Left out: {rules.allergies.map((a) => engine.allergenLabel(a).toLowerCase()).join(', ')}. Check labels on packets, masalas and sauces too.
            </Note>
          )}
          {rules.diet === 'jain' && <p className="t-small">Cook dal, sabzi and poha without onion, garlic or potato.</p>}
          {short && <Note>With so much left out, this day falls short of your target. Try “New plan”, or ask a dietitian for safe protein sources.</Note>}
          <p className="t-small">Portions are estimates from typical food values. Use them as a guide, not a prescription.</p>
        </div>
      </Panel>
      {menu.meals.map((meal, index) => (
        <Panel key={`${index}-${meal.title}`} label={`${SLOT_NAME[meal.slot]}: ${meal.title}`}>
          <div className={kit.stack}>
            <div className={cx(kit.stack, kit.stackTight)}>
              <p className="t-label">{SLOT_NAME[meal.slot]}</p>
              <h3 className="t-h3">{meal.title}</h3>
            </div>
            <ItemList items={plannedItems(meal)} />
            <p className="t-small">
              <strong className={kit.hi}>{num(meal.totals.kcal)} kcal</strong> · {macroLine(meal.totals)}
            </p>
            <div className={s.mealActions}>
              <Button variant="quiet" icon={Shuffle} onClick={() => swap(index)} aria-label={`Swap ${meal.title} for another dish`} data-testid={`swap-meal-${index}`}>
                Swap
              </Button>
              <Button onClick={() => log(meal)} disabled={isLogged(meal)} data-testid={`log-meal-${index}`}>
                {isLogged(meal) ? 'Logged' : 'Log this meal'}
              </Button>
            </div>
          </div>
        </Panel>
      ))}
    </div>
  );
}

// ───────────────────────────────────────────────────────────── water

function Water({ plan, day }: { plan: Plan; day: DayLog }) {
  const units = useUnits();
  const target = day.targets?.waterMl ?? plan.habits.waterMl;
  const glass = units === 'imperial' ? engine.flOzToMl(8) : 250;
  return (
    <Panel label="Water" testId="fuel-water">
      <div className={kit.stack}>
        <div className={cx(kit.row, kit.rowBetween)}>
          <h2 className="t-label">Water</h2>
          <span className={s.mono}>
            {engine.formatVolume(day.waterMl, units)} / {engine.formatVolume(target, units)}
          </span>
        </div>
        <Bar value={day.waterMl / target} color="var(--cyan)" />
        <div className={kit.grid2}>
          <Button icon={Plus} onClick={() => actions.setDay(day.date, { waterMl: day.waterMl + glass })} data-testid="fuel-water-glass">
            Glass
          </Button>
          <Button variant="quiet" disabled={day.waterMl <= 0} onClick={() => actions.setDay(day.date, { waterMl: Math.max(0, day.waterMl - glass) })} aria-label="Undo one glass">
            Undo
          </Button>
        </div>
      </div>
    </Panel>
  );
}
