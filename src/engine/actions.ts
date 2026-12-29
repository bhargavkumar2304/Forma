/**
 * Every change to the app's data, as pure functions from one state to the next.
 * The store calls these; tests and the demo simulator call them too.
 */
import { applyCheckIn, currentWeightKg, evaluateCheckIn } from './adapt';
import { initialChainLevels } from './chains';
import { startOfWeek } from './dates';
import { findExercise } from './exercises';
import { dayTargets, findAchievement, newAchievements, totalXp, unpaidQuests, workoutXp } from './gamify';
import { createPlan, isDeloadWeek, sessionAt } from './plan';
import { chainUpdates, detectRecords, prescribeExtra, prescribeSession, type PrescribeContext } from './progression';
import type { HealthDay } from './health';
import { SCHEMA_VERSION } from './types';
import type { Achievement, ActiveItem, ActiveWorkout, AppState, BodyLog, CheckIn, DayLog, FoodEntry, Goal, IsoDate, Profile, Quest, SetLog, Settings, SlotPrescription, WorkoutLog } from './types';

export const DEFAULT_SETTINGS: Settings = { units: 'metric', sound: true, haptics: true, autoRest: true, keepAwake: true, reducedMotion: false, theme: 'system', textSize: 'standard', guideClosed: false, phoneHealth: false, reminders: { times: { weighIn: { on: false, time: '07:30' }, breakfast: { on: false, time: '08:30' }, lunch: { on: false, time: '13:30' }, snack: { on: false, time: '17:00' }, dinner: { on: false, time: '20:30' }, workout: { on: false, time: '18:00' } }, weighInDaily: false } };

export function emptyState(): AppState {
  return { schemaVersion: SCHEMA_VERSION, onboarded: false, profile: null, goal: null, plan: null, workouts: [], body: [], days: {}, savedMeals: [], products: {}, activeWorkout: null, rotationIndex: 0, chainLevels: {}, swaps: {}, checkIns: [], game: { xp: 0, achievements: {}, questsPaid: {} }, settings: { ...DEFAULT_SETTINGS } };
}

export const emptyDay = (date: IsoDate): DayLog => ({ date, foods: [], waterMl: 0, steps: null, sleepHours: null });
export const dayOf = (state: AppState, date: IsoDate): DayLog => state.days[date] ?? emptyDay(date);

// ───────────────────────────────────────────────────────────── rewards

export interface Rewards {
  unlocked: Achievement[];
  quests: Quest[];
  xpGained: number;
  levelBefore: number;
}

/** Records newly earned achievements and quest rewards, and refreshes the XP total. Safe to call any time. */
export function settle(state: AppState, today: IsoDate): { state: AppState; unlocked: Achievement[]; quests: Quest[] } {
  let next = state;
  const unlocked: Achievement[] = [];
  // Unlocking can cascade (XP is not an input to any rule, so one pass is enough).
  const ids = newAchievements(next, today);
  if (ids.length > 0) {
    const achievements = { ...next.game.achievements };
    for (const id of ids) {
      achievements[id] = today;
      const found = findAchievement(id);
      if (found) unlocked.push(found);
    }
    next = { ...next, game: { ...next.game, achievements } };
  }
  const quests = unpaidQuests(next, today);
  if (quests.length > 0) {
    const monday = startOfWeek(today);
    next = { ...next, game: { ...next.game, questsPaid: { ...next.game.questsPaid, [monday]: [...(next.game.questsPaid[monday] ?? []), ...quests.map((q) => q.id)] } } };
  }
  const xp = totalXp(next);
  if (xp !== next.game.xp) next = { ...next, game: { ...next.game, xp } };
  return { state: next, unlocked, quests };
}

// ───────────────────────────────────────────────────────────── plan

/** First plan: stores the profile and goal, places the user on the progressions and logs the first weigh-in. */
export function completeOnboarding(state: AppState, profile: Profile, goal: Goal, today: IsoDate, now: number, units = state.settings.units): AppState {
  const chainLevels = initialChainLevels(profile);
  const plan = createPlan({ profile, goal, today, now, chainLevels, seed: (now % 100000) + 1 });
  const first: BodyLog = { date: today, weightKg: profile.weightKg, bodyFatPct: profile.bodyFatPct };
  return { ...state, onboarded: true, profile, goal, plan, chainLevels, rotationIndex: 0, swaps: {}, activeWorkout: null, body: upsertBody(state.body, first), settings: { ...state.settings, units } };
}

/** A new plan from an edited profile or goal. Logs, progress on the chains and rewards are kept. */
export function replan(state: AppState, profile: Profile, goal: Goal, today: IsoDate, now: number): AppState {
  const placed = initialChainLevels(profile);
  // Keep earned steps; only take the fresh placement where the user had none.
  const chainLevels: Record<string, number> = { ...placed, ...state.chainLevels };
  const plan = createPlan({ profile, goal, today, now, chainLevels, seed: (now % 100000) + 1 });
  return { ...state, onboarded: true, profile, goal, plan, chainLevels, rotationIndex: 0, swaps: {}, activeWorkout: null };
}

// ───────────────────────────────────────────────────────────── workouts

export function prescribeContext(state: AppState, today: IsoDate): PrescribeContext | null {
  if (!state.plan) return null;
  return { profile: state.plan.profile, bodyWeightKg: currentWeightKg(state.body, state.plan.profile.weightKg), workouts: state.workouts, chainLevels: state.chainLevels, swaps: state.swaps, units: state.settings.units, deload: isDeloadWeek(state.plan, today) };
}

const itemFrom = (prescription: SlotPrescription): ActiveItem => ({ prescription, sets: prescription.sets.map((t) => ({ ...t, done: false })) });

/** Opens the next session in the queue (or a named one) as a workout in progress. */
export function startWorkout(state: AppState, today: IsoDate, now: number, sessionId?: string): AppState {
  const ctx = prescribeContext(state, today);
  if (!state.plan || !ctx) return state;
  const session = sessionId ? (state.plan.program.sessions.find((s) => s.id === sessionId) ?? sessionAt(state.plan, state.rotationIndex)) : sessionAt(state.plan, state.rotationIndex);
  const active: ActiveWorkout = { id: `w-${now}`, date: today, sessionId: session.id, name: session.name, startedAt: now, deload: ctx.deload, items: prescribeSession(session, ctx).map(itemFrom), cursor: 0, restEndsAt: null };
  return { ...state, activeWorkout: active };
}

const mapItem = (state: AppState, index: number, fn: (item: ActiveItem) => ActiveItem): AppState => {
  const active = state.activeWorkout;
  if (!active || !active.items[index]) return state;
  return { ...state, activeWorkout: { ...active, items: active.items.map((item, i) => (i === index ? fn(item) : item)) } };
};

export function updateSet(state: AppState, item: number, set: number, patch: Partial<SetLog>): AppState {
  return mapItem(state, item, (it) => ({ ...it, sets: it.sets.map((s, i) => (i === set ? { ...s, ...patch } : s)) }));
}

export function addSet(state: AppState, item: number): AppState {
  return mapItem(state, item, (it) => {
    const last = it.sets[it.sets.length - 1];
    return { ...it, sets: [...it.sets, last ? { ...last, done: false } : { done: false }] };
  });
}

export function removeSet(state: AppState, item: number, set: number): AppState {
  return mapItem(state, item, (it) => (it.sets.length <= 1 ? it : { ...it, sets: it.sets.filter((_, i) => i !== set) }));
}

/** Replaces the move in a slot, for this workout and (when it is a program slot) for future ones. */
export function swapExercise(state: AppState, item: number, exerciseId: string, today: IsoDate, remember = true): AppState {
  const active = state.activeWorkout;
  const current = active?.items[item];
  if (!active || !current || !findExercise(exerciseId)) return state;
  const slotId = current.prescription.slotId;
  const swaps = remember && slotId ? { ...state.swaps, [slotId]: exerciseId } : state.swaps;
  const ctx = prescribeContext({ ...state, swaps }, today);
  if (!ctx) return state;
  const base = prescribeExtra(exerciseId, ctx);
  const prescription: SlotPrescription = { ...base, slotId, role: current.prescription.role, restSec: current.prescription.restSec, rir: current.prescription.rir, sets: Array.from({ length: current.prescription.sets.length }, () => ({ ...(base.sets[0] ?? {}) })) };
  if (current.prescription.superset) prescription.superset = current.prescription.superset;
  return mapItem({ ...state, swaps }, item, () => itemFrom(prescription));
}

export function addExercise(state: AppState, exerciseId: string, today: IsoDate): AppState {
  const active = state.activeWorkout;
  const ctx = prescribeContext(state, today);
  if (!active || !ctx || !findExercise(exerciseId)) return state;
  return { ...state, activeWorkout: { ...active, items: [...active.items, itemFrom(prescribeExtra(exerciseId, ctx))], cursor: active.items.length } };
}

export function setCursor(state: AppState, cursor: number): AppState {
  const active = state.activeWorkout;
  if (!active) return state;
  return { ...state, activeWorkout: { ...active, cursor: Math.max(0, Math.min(active.items.length - 1, cursor)) } };
}

export function setRest(state: AppState, restEndsAt: number | null): AppState {
  return state.activeWorkout ? { ...state, activeWorkout: { ...state.activeWorkout, restEndsAt } } : state;
}

export const discardWorkout = (state: AppState): AppState => ({ ...state, activeWorkout: null });

export interface FinishResult {
  state: AppState;
  workout: WorkoutLog | null;
  unlocked: Achievement[];
  quests: Quest[];
  /** Chain id → new step, for "new move unlocked" messages. */
  chainChanges: Record<string, number>;
  xpBefore: number;
}

/** Saves the workout in progress: records, XP, chain steps, the session queue and rewards. */
export function finishWorkout(state: AppState, now: number, extra: { effort?: WorkoutLog['effort']; note?: string } = {}): FinishResult {
  const active = state.activeWorkout;
  const xpBefore = state.game.xp;
  if (!active) return { state, workout: null, unlocked: [], quests: [], chainChanges: {}, xpBefore };
  const exercises = active.items
    .map((item) => ({ exerciseId: item.prescription.exerciseId, ...(item.prescription.slotId ? { slotId: item.prescription.slotId } : {}), sets: item.sets.filter((s) => s.done), ...(item.note ? { note: item.note } : {}) }))
    .filter((e) => e.sets.length > 0);
  if (exercises.length === 0) return { state: { ...state, activeWorkout: null }, workout: null, unlocked: [], quests: [], chainChanges: {}, xpBefore };

  const records = active.deload ? [] : detectRecords(exercises, state.workouts, active.date);
  const workout: WorkoutLog = { id: active.id, date: active.date, sessionId: active.sessionId, name: active.name, startedAt: active.startedAt, finishedAt: Math.max(now, active.startedAt), exercises, records };
  if (active.deload) workout.deload = true;
  if (extra.effort) workout.effort = extra.effort;
  if (extra.note) workout.note = extra.note;
  workout.xp = workoutXp(workout);

  const chainChanges = state.plan && !active.deload ? chainUpdates(exercises, state.plan.program, state.chainLevels, state.plan.profile) : {};
  const expected = state.plan ? sessionAt(state.plan, state.rotationIndex).id : null;
  let next: AppState = {
    ...state,
    activeWorkout: null,
    workouts: [...state.workouts, workout],
    chainLevels: { ...state.chainLevels, ...chainChanges },
    // The queue only moves when the session that was due is the one that got done.
    rotationIndex: active.sessionId !== null && active.sessionId === expected ? state.rotationIndex + 1 : state.rotationIndex,
  };
  const settled = settle(next, active.date);
  next = settled.state;
  return { state: next, workout, unlocked: settled.unlocked, quests: settled.quests, chainChanges, xpBefore };
}

export function deleteWorkout(state: AppState, id: string, today: IsoDate): AppState {
  return settle({ ...state, workouts: state.workouts.filter((w) => w.id !== id) }, today).state;
}

// ───────────────────────────────────────────────────────────── body and days

function upsertBody(body: readonly BodyLog[], entry: BodyLog): BodyLog[] {
  const existing = body.find((b) => b.date === entry.date);
  const merged = { ...existing, ...entry };
  return [...body.filter((b) => b.date !== entry.date), merged].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}

/** Adds or updates the weigh-in / measurements for a day (one entry per day). */
export function logBody(state: AppState, entry: BodyLog, today: IsoDate): AppState {
  return settle({ ...state, body: upsertBody(state.body, entry) }, today).state;
}

export function deleteBody(state: AppState, date: IsoDate, today: IsoDate): AppState {
  return settle({ ...state, body: state.body.filter((b) => b.date !== date) }, today).state;
}

const withDay = (state: AppState, date: IsoDate, fn: (day: DayLog) => DayLog): AppState => {
  const day = dayOf(state, date);
  // The targets of the day travel with it, so later plan changes never re-score the past.
  const stamped = day.targets || !state.plan ? day : { ...day, targets: dayTargets(state.plan) };
  return { ...state, days: { ...state.days, [date]: fn(stamped) } };
};

export function addFood(state: AppState, date: IsoDate, entry: FoodEntry, today: IsoDate): AppState {
  return settle(withDay(state, date, (d) => ({ ...d, foods: [...d.foods, entry] })), today).state;
}

export function addFoods(state: AppState, date: IsoDate, entries: FoodEntry[], today: IsoDate): AppState {
  return settle(withDay(state, date, (d) => ({ ...d, foods: [...d.foods, ...entries] })), today).state;
}

export function removeFood(state: AppState, date: IsoDate, id: string, today: IsoDate): AppState {
  return settle(withDay(state, date, (d) => ({ ...d, foods: d.foods.filter((f) => f.id !== id) })), today).state;
}

export function setDay(state: AppState, date: IsoDate, patch: Partial<Pick<DayLog, 'waterMl' | 'steps' | 'sleepHours'>>, today: IsoDate): AppState {
  return settle(withDay(state, date, (d) => ({ ...d, ...patch, ...byHand(d, patch), waterMl: Math.max(0, patch.waterMl ?? d.waterMl) })), today).state;
}

/** A typed number is the person's own from then on. An emptied one may be filled in by the phone again. */
function byHand(day: DayLog, patch: Partial<DayLog>): Pick<DayLog, 'auto'> {
  if (!day.auto) return {};
  return { auto: { steps: day.auto.steps && patch.steps === undefined, sleepHours: day.auto.sleepHours && patch.sleepHours === undefined } };
}

/** Fills in what the phone measured, except where the person typed a number. Returns the same state when nothing is new. */
export function applyHealth(state: AppState, measured: readonly HealthDay[], today: IsoDate): AppState {
  if (!state.plan) return state;
  let next = state;
  for (const m of measured) {
    if (m.date < state.plan.startDate || m.date > today) continue;
    const day = dayOf(next, m.date);
    const patch: Pick<Partial<DayLog>, 'steps' | 'sleepHours'> = {};
    if (m.steps && m.steps !== day.steps && (day.steps === null || day.auto?.steps)) patch.steps = m.steps;
    if (m.sleepHours && m.sleepHours !== day.sleepHours && (day.sleepHours === null || day.auto?.sleepHours)) patch.sleepHours = m.sleepHours;
    if (patch.steps === undefined && patch.sleepHours === undefined) continue;
    next = withDay(next, m.date, (d) => ({ ...d, ...patch, auto: { ...d.auto, ...(patch.steps === undefined ? {} : { steps: true }), ...(patch.sleepHours === undefined ? {} : { sleepHours: true }) } }));
  }
  return next === state ? state : settle(next, today).state;
}

/** Swaps a typed number for the one the phone measured. Does nothing when the phone has none. */
export function takeMeasured(state: AppState, field: 'steps' | 'sleepHours', measured: HealthDay, today: IsoDate): AppState {
  if (!measured[field]) return state;
  const cleared = withDay(state, measured.date, (d) => ({ ...d, [field]: null }));
  const next = applyHealth(cleared, [{ date: measured.date, [field]: measured[field] }], today);
  return next === cleared ? state : next;
}

// ───────────────────────────────────────────────────────────── check-ins

/** Runs the weekly review and applies its outcome to the plan. */
export function runCheckIn(state: AppState, today: IsoDate): { state: AppState; checkIn: CheckIn | null } {
  if (!state.plan) return { state, checkIn: null };
  const checkIn = evaluateCheckIn({ plan: state.plan, body: state.body, days: state.days, today });
  const plan = applyCheckIn(state.plan, checkIn, state.body, state.chainLevels);
  const phaseChanged = plan.phaseIndex !== state.plan.phaseIndex;
  const programChanged = plan.program !== state.plan.program;
  const next: AppState = { ...state, plan, checkIns: [...state.checkIns, checkIn], rotationIndex: programChanged ? 0 : state.rotationIndex, swaps: programChanged ? {} : state.swaps };
  return { state: phaseChanged || checkIn.verdict !== 'needData' ? settle(next, today).state : next, checkIn };
}

/** Diet, cuisine and allergies change the meal ideas only, so the plan itself is kept. */
export function updateFoodRules(state: AppState, patch: Partial<Pick<Profile, 'diet' | 'cuisine' | 'allergies' | 'avoidFoods'>>): AppState {
  if (!state.plan) return state;
  return { ...state, profile: { ...(state.profile ?? state.plan.profile), ...patch }, plan: { ...state.plan, profile: { ...state.plan.profile, ...patch } } };
}

export function updateSettings(state: AppState, patch: Partial<Settings>): AppState {
  return { ...state, settings: { ...state.settings, ...patch } };
}
