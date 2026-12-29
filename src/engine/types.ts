/**
 * FORMA domain contract.
 *
 * Rules that hold everywhere in the engine and the store:
 *  - Everything here is plain JSON-serialisable data: no classes, no Date objects, no Map/Set.
 *  - Units are ALWAYS metric internally: kg, cm, ml, kcal, seconds. Imperial is display-only (see units.ts).
 *  - Calendar days are local-time ISO strings 'YYYY-MM-DD' (IsoDate). Instants are epoch milliseconds.
 *  - Engine functions are pure: same input, same output. No Date.now(), no Math.random() inside the
 *    engine — "today" and seeds are always passed in.
 */

// ───────────────────────────────────────────────────────────── primitives

export type IsoDate = string;

/** Which set of physiological equations to use (BMR, body-fat norms, muscle potential). */
export type Sex = 'male' | 'female';
export type UnitSystem = 'metric' | 'imperial';

/** Consistent, structured resistance training history. */
export type Experience = 'beginner' | 'intermediate' | 'advanced';

/** Daily life OUTSIDE planned training (job, walking, chores). */
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';

/** How hard the user wants to push the rate of change. */
export type Pace = 'relaxed' | 'steady' | 'aggressive';

/** `vegetarian` includes eggs and dairy; `eggFree` is vegetarian without eggs; `jain` also leaves out onion, garlic and root vegetables. */
export type DietStyle = 'omnivore' | 'pescatarian' | 'vegetarian' | 'eggFree' | 'jain' | 'vegan';
export type Cuisine = 'any' | 'indian';
export type Allergen = 'milk' | 'egg' | 'peanut' | 'treeNut' | 'gluten' | 'soy' | 'legume' | 'fish' | 'shellfish' | 'sesame' | 'mustard' | 'coconut';

/** Everything that decides whether a food may appear in the meal ideas. */
export interface FoodRules {
  diet: DietStyle;
  cuisine: Cuisine;
  allergies: Allergen[];
  /** Ids of single foods to leave out. */
  avoidFoods: string[];
}

/** 0 = Monday … 6 = Sunday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Real training equipment the user owns or can access. An exercise lists ALL items it needs.
 * A floor, a wall, a sturdy chair, a towel and a backpack are assumed for everyone and are NOT
 * equipment — exercises that use them describe it in `Exercise.gear`.
 */
export type EquipmentId =
  | 'bands'
  | 'pullupBar'
  | 'dipStation'
  | 'rings'
  | 'dumbbells'
  | 'kettlebell'
  | 'bench'
  | 'barbell'
  | 'rack'
  | 'cable'
  | 'machines';

/** A joint or region the user wants the plan to go easy on. */
export type Limitation = 'shoulder' | 'elbow' | 'wrist' | 'lowerBack' | 'hip' | 'knee' | 'ankle' | 'neck';

export type Muscle =
  | 'chest'
  | 'frontDelts'
  | 'sideDelts'
  | 'rearDelts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'lats'
  | 'upperBack'
  | 'traps'
  | 'lowerBack'
  | 'abs'
  | 'obliques'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'adductors'
  | 'calves';

/** Coarse body areas a user can ask the plan to prioritise. */
export type FocusArea = 'chest' | 'back' | 'shoulders' | 'arms' | 'core' | 'glutes' | 'legs';

// ───────────────────────────────────────────────────────────── exercises

export type Pattern =
  // compound upper
  | 'hPush' // horizontal push: push-ups, bench press, dips
  | 'vPush' // vertical push: overhead press, pike / handstand push-ups
  | 'hPull' // horizontal pull: rows
  | 'vPull' // vertical pull: pull-ups, pulldowns
  // compound lower
  | 'squat' // bilateral knee-dominant
  | 'lunge' // single-leg knee-dominant: lunges, split squats, step-ups, pistols
  | 'hinge' // hip-dominant: deadlifts, RDLs, good mornings, swings
  | 'bridge' // hip extension: glute bridges, hip thrusts
  // isolation lower
  | 'kneeFlex' // hamstring curls, nordics
  | 'kneeExt' // leg extensions, sissy squats
  | 'calf'
  | 'hipAbd' // abduction / adduction work
  // isolation upper
  | 'fly' // chest flyes
  | 'lateralRaise'
  | 'rearDelt' // reverse flyes, face pulls, pull-aparts
  | 'curl'
  | 'triceps'
  | 'shrug'
  | 'grip' // hangs, carries, wrist work
  // trunk
  | 'coreFlex' // crunches, leg raises
  | 'coreStab' // anti-extension: planks, hollow holds, rollouts
  | 'coreRot' // rotation, anti-rotation and lateral: side planks, twists, pallof press
  | 'backExt' // supermans, back extensions
  // other
  | 'cardio' // conditioning moves and steady cardio
  | 'mobility'; // warm-up drills and stretches

export type ExerciseKind = 'compound' | 'isolation' | 'core' | 'cardio' | 'mobility';

/** How a set of the exercise is quantified and progressed. */
export type LoadType =
  | 'external' // weight on a bar / dumbbell / stack: progress by adding load
  | 'bodyweight' // fixed load: progress by reps, then a harder variation (see chain)
  | 'weightedBodyweight' // bodyweight plus optional added load (weighted pull-up, dip)
  | 'assisted'; // band or machine assisted: progress by reducing assistance

/** Position of an exercise in a progression chain, e.g. wall → incline → knee → full push-up. */
export interface ChainRef {
  /** Chain id, e.g. 'pushup', 'pullup', 'row', 'squat-sl'. */
  id: string;
  /** 1 = easiest. Two exercises may share a step (lateral variants). */
  step: number;
}

export interface Exercise {
  /** Unique kebab-case id, e.g. 'incline-dumbbell-press'. Never change once shipped (logs refer to it). */
  id: string;
  name: string;
  /** Other names people search for. */
  aliases?: string[];
  pattern: Pattern;
  kind: ExerciseKind;
  /** Muscles that count a full set toward weekly volume (1–3). */
  primary: Muscle[];
  /** Muscles that count half a set. */
  secondary: Muscle[];
  /** ALL of these are required. Empty = no equipment at all. */
  equipment: EquipmentId[];
  /** Household items it needs, in plain words: 'sturdy chair', 'towel + door', 'loaded backpack'. */
  gear?: string;
  /** True for improvised-load moves (backpack rows, towel curls): only chosen when nothing better fits. */
  improvised?: boolean;
  measure: 'reps' | 'seconds';
  /** Reps / seconds are counted per side. */
  unilateral?: boolean;
  load: LoadType;
  /** True when the logged weight is per hand and two implements are used (dumbbell press, farmer carry). */
  perHand?: boolean;
  /**
   * For `load: 'external'`: a conservative starting weight for a MALE BEGINNER doing ~10 reps,
   * as a fraction of body weight (per hand when `perHand`). The engine scales it for sex and
   * experience and rounds to what the equipment allows.
   */
  startLoad?: number;
  /** For bodyweight moves: rough fraction of body weight actually moved (push-up ≈ 0.64, pull-up ≈ 0.95). */
  bwFactor?: number;
  /**
   * Strength / skill prerequisite:
   * 1 = none (machines, supported or assisted moves, the gentlest bodyweight variations);
   * 2 = basic coordination (free-weight basics including the main barbell lifts, push-ups, lunges);
   * 3 = a solid base (dips, pull-ups, Bulgarian split squats, front squats, hanging leg raises);
   * 4 = advanced (archer push-ups, pistols, Nordic curls, toes-to-bar);
   * 5 = elite strength or skill (one-arm push-ups, handstand push-ups, dragon flags).
   */
  level: 1 | 2 | 3 | 4 | 5;
  /** A first-choice movement for its pattern with this equipment: preferred for the main slots of a session. */
  staple?: boolean;
  chain?: ChainRef;
  /** Joints this move loads heavily: avoided when the user lists that limitation. */
  stress?: Limitation[];
  /** Default rep (or seconds) range when the generic one for the goal does not suit this move. */
  range?: [number, number];
  /** For cardio: metabolic equivalent, to estimate energy cost. */
  met?: number;
  /** 2–4 short coaching cues, imperative voice. */
  cues: string[];
  /** 2–3 common mistakes, each phrased as "mistake: fix". */
  mistakes: string[];
}

/** Baseline self-tests used to place a user on bodyweight progression chains. */
export type BaselineTest = 'pushups' | 'pullups' | 'squats' | 'plankSec';

export interface ChainMeta {
  id: string;
  name: string;
  pattern: Pattern;
  /** Which baseline test places a new user on this chain, if any. */
  test?: BaselineTest;
  /**
   * Ascending thresholds on that test: a user whose result is >= thresholds[i] starts at step i + 2;
   * below thresholds[0] they start at step 1. Without a test the engine places by experience.
   */
  thresholds?: number[];
  /**
   * Default reps (or seconds) that, hit on every set, unlock the next step.
   * An exercise's own `range` upper bound takes precedence over this.
   */
  graduateAt: number;
}

// ───────────────────────────────────────────────────────────── the person and the goal

export interface Baseline {
  /** Max strict push-ups in one set. */
  pushups?: number;
  /** Max strict pull-ups in one set. */
  pullups?: number;
  /** Max bodyweight squats in one set. */
  squats?: number;
  /** Longest front plank, seconds. */
  plankSec?: number;
}

export interface Profile {
  name: string;
  sex: Sex;
  age: number;
  heightCm: number;
  /** Body weight when the profile was created or last re-planned. */
  weightKg: number;
  bodyFatPct: number;
  /** How bodyFatPct was obtained: picked from pictures, tape-measure formula, BMI estimate, or a real measurement. */
  bodyFatSource: 'visual' | 'navy' | 'bmi' | 'measured';
  experience: Experience;
  activity: ActivityLevel;
  /** Resistance sessions per week. */
  daysPerWeek: 2 | 3 | 4 | 5 | 6;
  /** Preferred training weekdays; length === daysPerWeek. */
  weekdays: Weekday[];
  /** Time available per session, minutes. */
  sessionMinutes: number;
  equipment: EquipmentId[];
  limitations: Limitation[];
  diet: DietStyle;
  mealsPerDay: 3 | 4 | 5;
  baseline: Baseline;
  /** Which dishes the meal ideas use. Missing in older saves: any. */
  cuisine?: Cuisine;
  /** Missing means never asked, which is not the same as none. */
  allergies?: Allergen[];
  avoidFoods?: string[];
  /** Set only when a running plan is rebuilt: the lean mass the original plan counted on being possible. */
  leanCeilingKg?: number;
}

export type ArchetypeId = 'toned' | 'lean' | 'athletic' | 'muscular' | 'shredded' | 'powerful' | 'custom';

/** A preset look the user can start from. */
export interface Archetype {
  id: ArchetypeId;
  name: string;
  tagline: string;
  /** Target body-fat percentage. */
  bodyFatPct: number;
  /** Target normalised fat-free mass index. */
  ffmi: number;
  emphasis: TrainingEmphasis;
  /** Suggested priority areas. */
  focus: FocusArea[];
}

export type TrainingEmphasis = 'aesthetic' | 'strength' | 'athletic';

/** "The body I want." */
export interface Goal {
  archetype: ArchetypeId;
  targetBodyFatPct: number;
  /** Lean mass to add on top of today's lean mass, kg (>= 0). */
  targetLeanGainKg: number;
  /** Up to three areas to prioritise. */
  focus: FocusArea[];
  emphasis: TrainingEmphasis;
  pace: Pace;
}

export interface BodyState {
  weightKg: number;
  bodyFatPct: number;
  leanKg: number;
  fatKg: number;
}

export type BodyFatBand = 'essential' | 'athlete' | 'fit' | 'average' | 'high';

export interface BodyAnalysis extends BodyState {
  bmi: number;
  /** Fat-free mass index normalised to 1.80 m. */
  ffmi: number;
  band: BodyFatBand;
  /** Estimated lean mass still available to gain naturally, and how fast. */
  potential: MusclePotential;
}

export interface MusclePotential {
  /** Estimated natural ceiling for lean mass at this height, kg. */
  ceilingLeanKg: number;
  /** ceilingLeanKg − current lean mass, never negative. */
  remainingKg: number;
  /** Realistic lean gain per month right now, in a small surplus with good training, kg. */
  monthlyRateKg: number;
}

/** A Goal resolved against a Profile: concrete numbers, after safety clamps. */
export interface GoalTarget {
  start: BodyState;
  target: BodyState;
  fatChangeKg: number;
  leanChangeKg: number;
  weightChangeKg: number;
  startFfmi: number;
  targetFfmi: number;
  /** True when the request was clamped (too lean, beyond natural potential, underweight…). */
  adjusted: boolean;
  /** Plain-language notes about clamps and realism, shown to the user. */
  notes: string[];
}

// ───────────────────────────────────────────────────────────── roadmap (phases over time)

export type PhaseType = 'cut' | 'build' | 'recomp' | 'maintain';

export interface Macros {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface NutritionTargets extends Macros {
  fiberG: number;
  waterMl: number;
  /** Estimated resting energy use, kcal/day. */
  bmr: number;
  /** Estimated total daily energy use including training, kcal/day. */
  tdee: number;
  /** kcal − tdee: negative in a deficit. */
  deltaKcal: number;
  /** True when the safety floor raised the calorie target. */
  floorApplied: boolean;
  notes: string[];
}

export interface Phase {
  id: string;
  type: PhaseType;
  /** Short name: 'Cut', 'Lean build', 'Recomp', 'Diet break', 'Maintain'. */
  title: string;
  /** Week offset from the plan start (0-based). */
  startWeek: number;
  weeks: number;
  /** Projected body at the start and end of the phase. */
  start: BodyState;
  end: BodyState;
  /** Daily targets at the start of the phase. */
  nutrition: NutritionTargets;
  /** Planned body-weight change per week as % of body weight (negative = loss). */
  weeklyRatePct: number;
  /** Why this phase, in one or two sentences. */
  rationale: string;
  /** Plain-language exit condition: 'until body fat reaches 12 %'. */
  exit: string;
}

export interface ProjectionPoint extends BodyState {
  /** Week offset from the plan start; 0 = starting state. */
  week: number;
  phaseId: string;
}

export interface Milestone {
  week: number;
  title: string;
  detail: string;
}

export interface Roadmap {
  phases: Phase[];
  /** One point per week, starting with week 0. */
  weekly: ProjectionPoint[];
  totalWeeks: number;
  /** False when the goal lies beyond the planning horizon; the roadmap then covers the first leg. */
  reachesGoal: boolean;
  milestones: Milestone[];
  warnings: string[];
}

// ───────────────────────────────────────────────────────────── training program

export type SessionKind = 'fullBody' | 'upper' | 'lower' | 'push' | 'pull' | 'legs';
export type SlotRole = 'main' | 'secondary' | 'accessory' | 'core' | 'conditioning';

export interface ExerciseSlot {
  /** Stable within a program: `${sessionId}:${index}`. User swaps are keyed by it. */
  id: string;
  exerciseId: string;
  pattern: Pattern;
  role: SlotRole;
  sets: number;
  /** Rep range — or seconds range when the exercise is measured in seconds. */
  reps: [number, number];
  /** Target reps in reserve at the end of each set (0 = to failure). */
  rir: number;
  restSec: number;
  /** Slots sharing a tag ('A', 'B') are alternated as a superset. */
  superset?: string;
  note?: string;
}

export interface WarmupStep {
  name: string;
  detail: string;
  seconds?: number;
}

export interface SessionTemplate {
  /** e.g. 'upper-a'. */
  id: string;
  /** e.g. 'Upper A'. */
  name: string;
  kind: SessionKind;
  /** e.g. 'Chest · Back · Shoulders'. */
  focus: string;
  warmup: WarmupStep[];
  slots: ExerciseSlot[];
  finisher?: { name: string; detail: string; minutes: number };
  /** Estimated total duration including warm-up. */
  estMinutes: number;
}

export interface CardioPrescription {
  stepsPerDay: number;
  sessionsPerWeek: number;
  minutesPerSession: number;
  type: 'none' | 'liss' | 'intervals' | 'mixed';
  description: string;
}

export interface Program {
  /** e.g. 'upper-lower-4'. */
  split: string;
  /** e.g. 'Upper / Lower'. */
  splitName: string;
  daysPerWeek: number;
  /** Session ids in the order they are performed; repeats forever. */
  rotation: string[];
  sessions: SessionTemplate[];
  /** Weekly sets per muscle (primary = 1, secondary = 0.5). */
  weeklySets: Record<Muscle, number>;
  cardio: CardioPrescription;
  /** Every Nth week is a lighter deload week. */
  deloadEveryWeeks: number;
  /** Plain-language reasons for the choices made. */
  rationale: string[];
  /** The phase the volume and cardio were tuned for. */
  phaseType: PhaseType;
  seed: number;
}

// ───────────────────────────────────────────────────────────── the plan

export interface Habits {
  stepsPerDay: number;
  sleepHours: number;
  waterMl: number;
}

export interface Explanation {
  id: string;
  title: string;
  body: string;
  /** Ids into the references list (science.ts). */
  refs?: string[];
}

export interface Plan {
  id: string;
  createdAt: number;
  /** First day of week 0. */
  startDate: IsoDate;
  /** Snapshots the plan was built from. */
  profile: Profile;
  goal: Goal;
  analysis: BodyAnalysis;
  target: GoalTarget;
  roadmap: Roadmap;
  /** Index into roadmap.phases of the phase the user is in now. */
  phaseIndex: number;
  /** The day the current phase actually began. */
  phaseStartedOn: IsoDate;
  /** Daily targets right now (re-computed at check-ins). */
  nutrition: NutritionTargets;
  program: Program;
  habits: Habits;
  explanations: Explanation[];
}

// ───────────────────────────────────────────────────────────── logging

export interface SetLog {
  /** External load in kg (per hand when the exercise is `perHand`); added load for weighted bodyweight. */
  weightKg?: number;
  reps?: number;
  seconds?: number;
  /** Reps in reserve the user reported. */
  rir?: number;
  done: boolean;
  warmup?: boolean;
}

export interface ExerciseLog {
  exerciseId: string;
  /** The program slot this came from, if any. */
  slotId?: string;
  sets: SetLog[];
  note?: string;
}

export type RecordKind = 'weight' | 'reps' | 'e1rm' | 'volume' | 'hold';

export interface PersonalRecord {
  exerciseId: string;
  kind: RecordKind;
  value: number;
  previous?: number;
  date: IsoDate;
}

export interface WorkoutLog {
  id: string;
  date: IsoDate;
  /** Program session it followed; null for a free session. */
  sessionId: string | null;
  name: string;
  startedAt: number;
  finishedAt: number;
  exercises: ExerciseLog[];
  /** How hard it felt overall, 1 (easy) – 5 (brutal). */
  effort?: 1 | 2 | 3 | 4 | 5;
  note?: string;
  deload?: boolean;
  /** Filled in when the session is finished. */
  xp?: number;
  records?: PersonalRecord[];
}

export interface BodyLog {
  date: IsoDate;
  weightKg?: number;
  bodyFatPct?: number;
  neckCm?: number;
  chestCm?: number;
  waistCm?: number;
  hipsCm?: number;
  armCm?: number;
  thighCm?: number;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface FoodEntry {
  id: string;
  time: number;
  meal: MealSlot;
  name: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Set when it came from the built-in food list. */
  foodId?: string;
  grams?: number;
  /** Kept with foods from the large list, which is not loaded everywhere. */
  allergens?: Allergen[];
}

/** A food as logged, without the day and meal it was logged in. */
export type MealItem = Omit<FoodEntry, 'id' | 'time' | 'meal'>;

/** A meal the person eats often, to log again in one tap. */
export interface SavedMeal {
  id: string;
  name: string;
  items: MealItem[];
}

/** A packet typed in from its label. Numbers are per 100 g. */
export interface MyProduct extends Macros {
  name: string;
  servingG: number;
}

/** The daily targets in force on a given day, kept with the day so that later plan changes never re-score the past. */
export interface DayTargets {
  kcal: number;
  proteinG: number;
  stepsPerDay: number;
  waterMl: number;
}

export interface DayLog {
  date: IsoDate;
  foods: FoodEntry[];
  waterMl: number;
  steps: number | null;
  sleepHours: number | null;
  /** Which of these came from the phone's health data. A number typed in by hand is never replaced. */
  auto?: { steps?: boolean; sleepHours?: boolean };
  /** Stamped the first time anything is logged for the day. */
  targets?: DayTargets;
}

// ───────────────────────────────────────────────────────────── food and meal plans

export type FoodGroup = 'protein' | 'carb' | 'fat' | 'vegetable' | 'fruit' | 'dairy' | 'mixed' | 'drink';

export interface Food {
  id: string;
  name: string;
  group: FoodGroup;
  /** Per 100 g (or 100 ml). */
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** A typical serving. */
  serving: { label: string; grams: number };
  /** Diet styles it fits. */
  diets: DietStyle[];
  /** What it contains, or often contains when bought or cooked the usual way. */
  allergens: Allergen[];
  /** Meals it suits. */
  meals: MealSlot[];
  /** From the large list: diets and allergens were read from its name and ingredients, not checked by hand. */
  unchecked?: true;
}

export interface PlannedFood {
  foodId: string;
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface PlannedMeal {
  slot: MealSlot;
  title: string;
  items: PlannedFood[];
  totals: Macros;
}

export interface MealPlan {
  meals: PlannedMeal[];
  totals: Macros;
  targets: Macros;
}

// ───────────────────────────────────────────────────────────── workout in progress

/** What the engine asks for on one exercise today. */
export interface SetTarget {
  weightKg?: number;
  reps?: number;
  seconds?: number;
}

export type PrescriptionBasis =
  | 'calibrate' // first time: find a working weight
  | 'progress' // last session earned an increase (more load, or a harder variation)
  | 'build' // same load, aim for more reps
  | 'repeat' // same as last time
  | 'regress' // performance dropped: back off
  | 'deload'; // planned light week

export interface SlotPrescription {
  slotId: string | null;
  /** May differ from the program slot when a chain step changed or the user swapped the move. */
  exerciseId: string;
  role: SlotRole;
  sets: SetTarget[];
  warmupSets: SetTarget[];
  repRange: [number, number];
  rir: number;
  restSec: number;
  superset?: string;
  basis: PrescriptionBasis;
  /** One line telling the user what to do and why: "Last time 3×10 @ 20 kg — go 22.5 kg, aim for 8+". */
  message: string;
  /** The most recent logged work sets for this exercise, if any. */
  last?: { date: IsoDate; sets: SetLog[] };
}

export interface ActiveItem {
  prescription: SlotPrescription;
  sets: SetLog[];
  note?: string;
}

export interface ActiveWorkout {
  id: string;
  date: IsoDate;
  sessionId: string | null;
  name: string;
  startedAt: number;
  deload: boolean;
  items: ActiveItem[];
  /** Index of the exercise on screen. */
  cursor: number;
  /** Epoch ms when the running rest timer ends, or null. */
  restEndsAt: number | null;
}

// ───────────────────────────────────────────────────────────── adaptation (weekly check-ins)

export type CheckInVerdict =
  | 'needData' // not enough weigh-ins yet
  | 'onTrack'
  | 'tooSlow'
  | 'tooFast'
  | 'phaseComplete'; // exit condition of the current phase met

export interface CheckIn {
  date: IsoDate;
  verdict: CheckInVerdict;
  /** Smoothed body weight at the check-in, kg. */
  trendKg: number | null;
  /** Observed change per week over the window, as % of body weight. */
  ratePctPerWeek: number | null;
  /** Planned change per week for the phase, as % of body weight. */
  plannedRatePct: number;
  kcalBefore: number;
  kcalAfter: number;
  /** Maintenance calories inferred from logged intake and the weight trend, if enough data. */
  observedTdee: number | null;
  headline: string;
  detail: string;
}

// ───────────────────────────────────────────────────────────── motivation layer

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';
export type AchievementCategory = 'consistency' | 'strength' | 'body' | 'nutrition' | 'milestone';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  tier: AchievementTier;
  category: AchievementCategory;
  /** Icon key from the UI icon set. */
  icon: string;
  xp: number;
}

export interface LevelInfo {
  level: number;
  /** Rank name for this level band. */
  title: string;
  totalXp: number;
  xpIntoLevel: number;
  xpForLevel: number;
  /** 0–1 progress through the current level. */
  progress: number;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  xp: number;
  done: boolean;
}

/** Six scores, each 0–100, derived from real logged data. */
export interface Attributes {
  strength: number;
  muscle: number;
  conditioning: number;
  consistency: number;
  nutrition: number;
  recovery: number;
}

export interface GameState {
  xp: number;
  /** achievement id → day unlocked. */
  achievements: Record<string, IsoDate>;
  /** ISO Monday of each week whose quest rewards were already paid → quest ids paid. */
  questsPaid: Record<IsoDate, string[]>;
}

// ───────────────────────────────────────────────────────────── settings and root state

export type ReminderKind = 'weighIn' | 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'workout';

export interface ReminderSettings {
  /** Time is HH:MM on the phone's clock. */
  times: Record<ReminderKind, { on: boolean; time: string }>;
  /** Weigh-in every day instead of three days a week. */
  weighInDaily: boolean;
}

export interface Settings {
  units: UnitSystem;
  sound: boolean;
  haptics: boolean;
  /** Start the rest timer automatically when a set is logged. */
  autoRest: boolean;
  /** Keep the screen awake during a workout (where the browser allows it). */
  keepAwake: boolean;
  reducedMotion: boolean;
  /** `system` follows the phone or computer. */
  theme: 'system' | 'light' | 'dark';
  textSize: 'standard' | 'large';
  /** The getting-started card on Today was closed. */
  guideClosed: boolean;
  /** Fill in steps and sleep from the phone's health data. */
  phoneHealth: boolean;
  /** Phone notifications, all off until switched on. */
  reminders: ReminderSettings;
}

export interface AppState {
  schemaVersion: number;
  onboarded: boolean;
  profile: Profile | null;
  goal: Goal | null;
  plan: Plan | null;
  /** Finished sessions, oldest first. */
  workouts: WorkoutLog[];
  /** Weigh-ins and measurements, oldest first, at most one per day. */
  body: BodyLog[];
  /** Food, water, steps and sleep by day. */
  days: Record<IsoDate, DayLog>;
  savedMeals: SavedMeal[];
  /** Packets the food list does not know, by barcode without zeros in front. */
  products: Record<string, MyProduct>;
  activeWorkout: ActiveWorkout | null;
  /** Index into plan.program.rotation of the next session to do. */
  rotationIndex: number;
  /** Current working step per progression chain id. */
  chainLevels: Record<string, number>;
  /** slot id → exercise id the user swapped in. */
  swaps: Record<string, string>;
  checkIns: CheckIn[];
  game: GameState;
  settings: Settings;
}

export const SCHEMA_VERSION = 1;
