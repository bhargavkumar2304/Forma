import { create } from 'zustand';
import * as engine from '@/engine';
import type { Achievement, AppState, BodyLog, CheckIn, DayLog, FoodEntry, Goal, IsoDate, MealItem, Profile, SetLog, Settings, WorkoutLog } from '@/engine';
import { clearValue, loadValue, saveValue } from './persist';

const KEY = 'state';

export interface Celebration {
  id: number;
  kind: 'achievement' | 'level' | 'quest' | 'chain';
  title: string;
  detail: string;
  xp?: number;
  icon?: string;
}

interface Store {
  data: AppState;
  /** False until the saved state has been read. */
  ready: boolean;
  /** True when nothing should be written to storage (demo and test sessions). */
  volatile: boolean;
  today: IsoDate;
  celebrations: Celebration[];
  toast: { id: number; text: string } | null;
}

export const useApp = create<Store>(() => ({ data: engine.emptyState(), ready: false, volatile: false, today: engine.todayIso(), celebrations: [], toast: null }));

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let serial = 1;

function scheduleSave(): void {
  if (useApp.getState().volatile) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}

export function flush(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const { volatile, ready, data } = useApp.getState();
  if (!volatile && ready) void saveValue(KEY, data);
}

/** Applies a pure state change, celebrates what it earned, and saves. */
export function apply(fn: (state: AppState, today: IsoDate) => AppState): void {
  const { data, today } = useApp.getState();
  const next = fn(data, today);
  if (next === data) return;
  const celebrations: Celebration[] = [];
  for (const id of Object.keys(next.game.achievements)) {
    if (data.game.achievements[id]) continue;
    const found: Achievement | undefined = engine.findAchievement(id);
    if (found) celebrations.push({ id: serial++, kind: 'achievement', title: found.title, detail: found.description, xp: found.xp, icon: found.icon });
  }
  const before = engine.levelFor(data.game.xp);
  const after = engine.levelFor(next.game.xp);
  if (after.level > before.level && data.onboarded) celebrations.push({ id: serial++, kind: 'level', title: `Level ${after.level}`, detail: after.title !== before.title ? `New rank: ${after.title}` : `${after.title} · keep going` });
  useApp.setState((s) => ({ data: next, celebrations: [...s.celebrations, ...celebrations] }));
  scheduleSave();
}

export const dismissCelebration = (id: number): void => useApp.setState((s) => ({ celebrations: s.celebrations.filter((c) => c.id !== id) }));

export function toast(text: string): void {
  const id = serial++;
  useApp.setState({ toast: { id, text } });
  setTimeout(() => {
    if (useApp.getState().toast?.id === id) useApp.setState({ toast: null });
  }, 2600);
}

/** Plans saved before the plain-language names still carry the old phase titles. */
const plainTitle = (title: string): string =>
  title
    .replace(/^Cut(?= \d|$)/, 'Lose fat')
    .replace(/^(Lean build|Build)(?= \d|$)/, 'Build muscle')
    .replace(/^Recomp(?= \d|$)/, 'Reshape');

function sanitize(raw: unknown): AppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<AppState>;
  if (typeof s.schemaVersion !== 'number' || s.schemaVersion > engine.SCHEMA_VERSION) return null;
  if (!Array.isArray(s.workouts) || !Array.isArray(s.body) || typeof s.days !== 'object' || s.days === null) return null;
  const base = engine.emptyState();
  if (s.plan) s.plan = { ...s.plan, roadmap: { ...s.plan.roadmap, phases: s.plan.roadmap.phases.map((p) => ({ ...p, title: plainTitle(p.title) })) } };
  const reminders = { ...base.settings.reminders, ...s.settings?.reminders, times: { ...base.settings.reminders.times, ...s.settings?.reminders?.times } };
  // Unknown or missing fields fall back to defaults, so older saves keep loading.
  return { ...base, ...s, schemaVersion: engine.SCHEMA_VERSION, game: { ...base.game, ...s.game }, savedMeals: Array.isArray(s.savedMeals) ? s.savedMeals : [], products: s.products && typeof s.products === 'object' ? s.products : {}, settings: { ...base.settings, ...s.settings, reminders } } as AppState;
}

/** Reads saved data (or a demo / fresh session when the URL asks for one). Call once at start-up. */
export async function hydrate(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const today = engine.todayIso();
  if (params.has('demo')) {
    useApp.setState({ data: demoState(today, params.get('demo') ?? ''), ready: true, volatile: true, today });
    return;
  }
  if (params.has('fresh')) {
    useApp.setState({ data: engine.emptyState(), ready: true, volatile: true, today });
    return;
  }
  const saved = sanitize(await loadValue<unknown>(KEY));
  useApp.setState({ data: saved ?? engine.emptyState(), ready: true, today });
}

/** Keeps "today" right when the app stays open past midnight or comes back from the background. */
export function refreshToday(): void {
  const today = engine.todayIso();
  if (today !== useApp.getState().today) useApp.setState({ today });
}

// ───────────────────────────────────────────────────────────── demo and backup

const DEMO_PROFILES: Record<string, () => { profile: Profile; archetype: 'lean' | 'muscular' | 'toned' | 'athletic' }> = {
  '': () => ({ profile: { name: 'Alex', sex: 'male', age: 31, heightCm: 178, weightKg: 88, bodyFatPct: 26, bodyFatSource: 'visual', experience: 'beginner', activity: 'light', daysPerWeek: 4, weekdays: [0, 1, 3, 4], sessionMinutes: 50, equipment: ['dumbbells', 'bench', 'pullupBar'], limitations: [], diet: 'omnivore', mealsPerDay: 4, allergies: [], baseline: { pushups: 12, pullups: 1, squats: 30, plankSec: 50 } }, archetype: 'lean' }),
  gym: () => ({ profile: { name: 'Sam', sex: 'male', age: 24, heightCm: 181, weightKg: 68, bodyFatPct: 12, bodyFatSource: 'navy', experience: 'intermediate', activity: 'moderate', daysPerWeek: 5, weekdays: [0, 1, 2, 4, 5], sessionMinutes: 60, equipment: ['barbell', 'rack', 'bench', 'dumbbells', 'pullupBar', 'dipStation', 'cable', 'machines'], limitations: [], diet: 'omnivore', mealsPerDay: 4, allergies: [], baseline: { pushups: 30, pullups: 8 } }, archetype: 'muscular' }),
  home: () => ({ profile: { name: 'Maya', sex: 'female', age: 34, heightCm: 165, weightKg: 71, bodyFatPct: 33, bodyFatSource: 'visual', experience: 'beginner', activity: 'light', daysPerWeek: 3, weekdays: [0, 2, 4], sessionMinutes: 35, equipment: [], limitations: ['knee'], diet: 'vegetarian', mealsPerDay: 3, allergies: [], baseline: { pushups: 3, squats: 20, plankSec: 30 } }, archetype: 'toned' }),
};

/** Nine weeks of believable history ending yesterday, so every screen has something to show. */
export function demoState(today: IsoDate, variant = ''): AppState {
  const pick = (DEMO_PROFILES[variant] ?? DEMO_PROFILES['']!)();
  const days = 62;
  const state = engine.simulate({ profile: pick.profile, goal: engine.goalFromArchetype(pick.profile, pick.archetype), start: engine.addDays(today, -days), days, seed: 11 });
  return state;
}

/** How the app looks belongs to the device: it outlives a reset or a demo. */
const look = (): Pick<Settings, 'theme' | 'textSize'> => {
  const { theme, textSize } = useApp.getState().data.settings;
  return { theme, textSize };
};

export function loadDemo(variant = ''): void {
  const today = useApp.getState().today;
  const demo = demoState(today, variant);
  useApp.setState({ data: { ...demo, settings: { ...demo.settings, ...look() } }, celebrations: [] });
  scheduleSave();
}

export function resetAll(): void {
  const empty = engine.emptyState();
  useApp.setState({ data: { ...empty, settings: { ...empty.settings, ...look() } }, celebrations: [] });
  // A demo or test session must never erase what is really saved on the device.
  if (!useApp.getState().volatile) void clearValue(KEY);
}

export function exportBackup(): string {
  return JSON.stringify({ app: 'forma', exportedAt: new Date().toISOString(), state: useApp.getState().data }, null, 2);
}

/** Replaces everything with a backup file's contents. Returns an error message, or null on success. */
export function importBackup(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { app?: string; state?: unknown };
    const state = sanitize(parsed.app === 'forma' ? parsed.state : parsed);
    if (!state) return 'This file is not a FORMA backup, or it comes from a newer version.';
    useApp.setState({ data: state, celebrations: [] });
    scheduleSave();
    return null;
  } catch {
    return 'This file could not be read as a backup.';
  }
}

// ───────────────────────────────────────────────────────────── actions

const uid = (): string => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export const actions = {
  completeOnboarding: (profile: Profile, goal: Goal, units: Settings['units']): void => apply((s, today) => engine.completeOnboarding(s, profile, goal, today, Date.now(), units)),
  replan: (profile: Profile, goal: Goal): void => apply((s, today) => engine.replan(s, profile, goal, today, Date.now())),
  startWorkout: (sessionId?: string): void => apply((s, today) => engine.startWorkout(s, today, Date.now(), sessionId)),
  updateSet: (item: number, set: number, patch: Partial<SetLog>): void => apply((s) => engine.updateSet(s, item, set, patch)),
  addSet: (item: number): void => apply((s) => engine.addSet(s, item)),
  removeSet: (item: number, set: number): void => apply((s) => engine.removeSet(s, item, set)),
  swapExercise: (item: number, exerciseId: string, remember = true): void => apply((s, today) => engine.swapExercise(s, item, exerciseId, today, remember)),
  addExercise: (exerciseId: string): void => apply((s, today) => engine.addExercise(s, exerciseId, today)),
  setCursor: (cursor: number): void => apply((s) => engine.setCursor(s, cursor)),
  setRest: (endsAt: number | null): void => apply((s) => engine.setRest(s, endsAt)),
  discardWorkout: (): void => apply((s) => engine.discardWorkout(s)),
  finishWorkout: (extra: { effort?: WorkoutLog['effort']; note?: string } = {}): engine.FinishResult => {
    const { data } = useApp.getState();
    const result = engine.finishWorkout(data, Date.now(), extra);
    apply(() => result.state);
    for (const [chainId, step] of Object.entries(result.chainChanges)) {
      const chain = engine.getChain(chainId);
      const before = data.chainLevels[chainId] ?? 1;
      const move = engine.chainExercises(chainId).find((e) => e.chain?.step === step);
      if (chain && move && step > before) useApp.setState((s) => ({ celebrations: [...s.celebrations, { id: serial++, kind: 'chain', title: 'New move unlocked', detail: `${move.name} replaces the easier step next time.`, icon: 'stairs' }] }));
    }
    return result;
  },
  deleteWorkout: (id: string): void => apply((s, today) => engine.deleteWorkout(s, id, today)),
  logBody: (entry: BodyLog): void => apply((s, today) => engine.logBody(s, entry, today)),
  deleteBody: (date: IsoDate): void => apply((s, today) => engine.deleteBody(s, date, today)),
  addFood: (date: IsoDate, entry: Omit<FoodEntry, 'id' | 'time'>): void => apply((s, today) => engine.addFood(s, date, { ...entry, id: uid(), time: Date.now() }, today)),
  addFoods: (date: IsoDate, entries: Array<Omit<FoodEntry, 'id' | 'time'>>): void => apply((s, today) => engine.addFoods(s, date, entries.map((e) => ({ ...e, id: uid(), time: Date.now() })), today)),
  removeFood: (date: IsoDate, id: string): void => apply((s, today) => engine.removeFood(s, date, id, today)),
  setDay: (date: IsoDate, patch: Partial<Pick<DayLog, 'waterMl' | 'steps' | 'sleepHours'>>): void => apply((s, today) => engine.setDay(s, date, patch, today)),
  applyHealth: (measured: engine.HealthDay[]): void => apply((s, today) => engine.applyHealth(s, measured, today)),
  takeMeasured: (field: 'steps' | 'sleepHours', measured: engine.HealthDay): void => apply((s, today) => engine.takeMeasured(s, field, measured, today)),
  runCheckIn: (): CheckIn | null => {
    const { data, today } = useApp.getState();
    const result = engine.runCheckIn(data, today);
    apply(() => result.state);
    return result.checkIn;
  },
  saveMeal: (name: string, items: MealItem[]): void => apply((s) => engine.saveMeal(s, { id: uid(), name, items })),
  deleteMeal: (id: string): void => apply((s) => engine.deleteMeal(s, id)),
  saveProduct: (code: string, product: engine.MyProduct): void => apply((s) => engine.saveProduct(s, code, product)),
  updateFoodRules: (patch: Parameters<typeof engine.updateFoodRules>[1]): void => apply((s) => engine.updateFoodRules(s, patch)),
  updateSettings: (patch: Partial<Settings>): void => apply((s) => engine.updateSettings(s, patch)),
};

// ───────────────────────────────────────────────────────────── test hook

declare global {
  interface Window {
    __forma?: { get: () => AppState; set: (state: AppState) => void; demo: (variant?: string) => void; reset: () => void; actions: typeof actions };
  }
}

if (typeof window !== 'undefined') {
  window.__forma = { get: () => useApp.getState().data, set: (state) => useApp.setState({ data: state }), demo: loadDemo, reset: resetAll, actions };
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    else refreshToday();
  });
  window.addEventListener('pagehide', flush);
}
