import type { ActivityLevel, BodyState, Experience, Macros, NutritionTargets, Pace, PhaseType, Profile, Sex } from './types';
import { clamp, roundTo } from './units';

/** Rule of thumb. Hall 2008 shows the true figure drifts as weight changes, which is why FORMA re-plans from real weigh-ins. */
export const KCAL_PER_KG_FAT = 7700;
/** Energy stored in a kilogram of lean tissue (mostly water and protein). */
export const KCAL_PER_KG_LEAN = 1800;
/** Lowest daily intake FORMA will ever prescribe without medical supervision. */
export const CALORIE_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 };
/** Life OUTSIDE training. Lower than the classic multipliers because training energy is added separately. */
export const LIFESTYLE_FACTOR: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.3, moderate: 1.4, active: 1.55, veryActive: 1.7 };

/** Net energy cost above rest, in MET-equivalents: lifting (rests included) and steady cardio. */
const LIFTING_NET_MET = 3;
const CARDIO_NET_MET = 4;

/** Planned loss per week as % of body weight (Helms 2014 and Garthe 2011: 0.5–1 % preserves the most muscle). */
const CUT_RATE: Record<Pace, number> = { relaxed: 0.4, steady: 0.6, aggressive: 0.85 };
/** Lean dieters lose muscle more easily: cap the rate once body fat is below these levels. */
const LEAN_CAP_BODY_FAT: Record<Sex, number> = { male: 14, female: 22 };
const LEAN_CAP_RATE = 0.5;
/** With a lot of fat to lose, a faster pace is safe. */
const HIGH_BODY_FAT: Record<Sex, number> = { male: 25, female: 35 };
const HIGH_BODY_FAT_AGGRESSIVE_RATE = 1;
/** Largest deficit as a share of maintenance. */
const MAX_DEFICIT_SHARE: Record<Pace, number> = { relaxed: 0.18, steady: 0.23, aggressive: 0.28 };
/** Alpert 2005: body fat can release roughly this much energy per kg per day. */
const FAT_TRANSFER_KCAL_PER_KG = 69;
/**
 * Surplus as a share of maintenance (Iraki 2019: larger for novices, small for advanced lifters).
 * The fast pace eats no more than the steady one: muscle growth is the limit, so extra food only adds fat to lose later.
 */
const BUILD_SURPLUS: Record<Experience, Record<Pace, number>> = {
  beginner: { relaxed: 0.07, steady: 0.1, aggressive: 0.1 },
  intermediate: { relaxed: 0.05, steady: 0.07, aggressive: 0.07 },
  advanced: { relaxed: 0.03, steady: 0.04, aggressive: 0.04 },
};
const SURPLUS_MIN = 150;
const SURPLUS_MAX = 500;
/** About a third of a surplus is burned off as extra movement and digestion. */
export const SURPLUS_STORED_SHARE = 0.65;
/** Approximate energy per kg of the mixed tissue gained in a lean build. */
const KCAL_PER_KG_GAIN = 5000;
const RECOMP_DEFICIT_SHARE = 0.07;
const RECOMP_BODY_FAT_MARGIN = 2;

/** Protein per kg of LEAN mass (Helms 2014: 2.3–3.1 when dieting; Morton 2018: ~1.6–2.2 per kg body weight otherwise). */
const PROTEIN_PER_KG_LEAN: Record<PhaseType, number> = { cut: 2.6, recomp: 2.4, build: 2.2, maintain: 2.2 };
const MAX_PROTEIN_SHARE = 0.4;
const FAT_SHARE: Record<PhaseType, number> = { cut: 0.22, recomp: 0.25, build: 0.25, maintain: 0.25 };
const FAT_PER_KG_LEAN: Record<PhaseType, number> = { cut: 0.8, recomp: 0.9, build: 0.9, maintain: 0.9 };
const MIN_FAT_SHARE = 0.2;
const MAX_FAT_SHARE = 0.4;
const MIN_CARBS_G = 50;

/** Mifflin-St Jeor resting energy, kcal/day. */
export function bmrMifflin(input: { sex: Sex; age: number; heightCm: number; weightKg: number }): number {
  return 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + (input.sex === 'male' ? 5 : -161);
}

/** Katch-McArdle resting energy from lean mass, kcal/day. */
export function bmrKatch(leanKg: number): number {
  return 370 + 21.6 * leanKg;
}

/** Mean of the two equations: Mifflin overshoots at high body fat, Katch needs a good body-fat number. */
export function estimateBmr(input: { sex: Sex; age: number; heightCm: number; weightKg: number; bodyFatPct: number }): number {
  return (bmrMifflin(input) + bmrKatch(input.weightKg * (1 - input.bodyFatPct / 100))) / 2;
}

/** Net training energy averaged over the week, kcal/day. */
export function trainingKcalPerDay(input: { weightKg: number; daysPerWeek: number; sessionMinutes: number; cardioMinutesPerWeek?: number }): number {
  const liftingHours = (input.daysPerWeek * input.sessionMinutes) / 60;
  const cardioHours = (input.cardioMinutesPerWeek ?? 0) / 60;
  return ((LIFTING_NET_MET * liftingHours + CARDIO_NET_MET * cardioHours) * input.weightKg) / 7;
}

/** Estimated maintenance calories: resting energy × lifestyle + training. */
export function estimateTdee(profile: Pick<Profile, 'sex' | 'age' | 'heightCm' | 'activity' | 'daysPerWeek' | 'sessionMinutes'>, body: BodyState, cardioMinutesPerWeek = 0): number {
  const bmr = estimateBmr({ sex: profile.sex, age: profile.age, heightCm: profile.heightCm, weightKg: body.weightKg, bodyFatPct: body.bodyFatPct });
  return bmr * LIFESTYLE_FACTOR[profile.activity] + trainingKcalPerDay({ weightKg: body.weightKg, daysPerWeek: profile.daysPerWeek, sessionMinutes: profile.sessionMinutes, cardioMinutesPerWeek });
}

export interface CalorieDecision {
  kcal: number;
  /** kcal − tdee. */
  deltaKcal: number;
  /** Expected body-weight change per week, % of body weight (negative = loss). */
  weeklyRatePct: number;
  floorApplied: boolean;
  notes: string[];
}

function fromDeficit(tdee: number, deficit: number, body: BodyState, sex: Sex): CalorieDecision {
  const floor = CALORIE_FLOOR[sex];
  const raw = tdee - deficit;
  const floorApplied = deficit > 0 && raw < floor;
  // The floor always wins over the wish for a bigger deficit.
  const finalKcal = floorApplied ? floor : roundTo(raw, 10);
  const delta = finalKcal - tdee;
  const notes = floorApplied ? [`Calories are held at ${floor} kcal, the lowest FORMA will go. To move faster, add walking rather than eating less.`] : [];
  return { kcal: finalKcal, deltaKcal: delta, weeklyRatePct: ((delta * 7) / KCAL_PER_KG_FAT / body.weightKg) * 100, floorApplied, notes };
}

/** Daily calories for a phase, with every safety cap applied. */
export function phaseCalories(args: { phase: PhaseType; tdee: number; body: BodyState; sex: Sex; experience: Experience; pace: Pace; targetBodyFatPct?: number }): CalorieDecision {
  const { phase, tdee, body, sex, experience, pace } = args;
  if (phase === 'cut') {
    let rate = CUT_RATE[pace];
    if (pace === 'aggressive' && body.bodyFatPct >= HIGH_BODY_FAT[sex]) rate = HIGH_BODY_FAT_AGGRESSIVE_RATE;
    if (body.bodyFatPct < LEAN_CAP_BODY_FAT[sex]) rate = Math.min(rate, LEAN_CAP_RATE);
    const wanted = ((rate / 100) * body.weightKg * KCAL_PER_KG_FAT) / 7;
    const deficit = Math.min(wanted, MAX_DEFICIT_SHARE[pace] * tdee, FAT_TRANSFER_KCAL_PER_KG * body.fatKg);
    return fromDeficit(tdee, Math.max(0, deficit), body, sex);
  }
  if (phase === 'build') {
    const surplus = clamp(BUILD_SURPLUS[experience][pace] * tdee, SURPLUS_MIN, SURPLUS_MAX);
    const kcal = roundTo(tdee + surplus, 10);
    const delta = kcal - tdee;
    // An approximation for display; the roadmap computes the real lean/fat partition week by week.
    const weeklyGainKg = (delta * 7 * SURPLUS_STORED_SHARE) / KCAL_PER_KG_GAIN;
    return { kcal, deltaKcal: delta, weeklyRatePct: (weeklyGainKg / body.weightKg) * 100, floorApplied: false, notes: [] };
  }
  if (phase === 'recomp' && args.targetBodyFatPct !== undefined && body.bodyFatPct > args.targetBodyFatPct + RECOMP_BODY_FAT_MARGIN) {
    return fromDeficit(tdee, RECOMP_DEFICIT_SHARE * tdee, body, sex);
  }
  const kcal = Math.max(roundTo(tdee, 10), 0);
  return { kcal, deltaKcal: kcal - tdee, weeklyRatePct: 0, floorApplied: false, notes: [] };
}

/** Splits calories into protein, fat and carbohydrate. Grams are rounded to 5. */
export function macrosFor(args: { phase: PhaseType; kcal: number; body: BodyState }): Macros {
  const { phase, kcal, body } = args;
  const proteinG = roundTo(Math.min(PROTEIN_PER_KG_LEAN[phase] * body.leanKg, (MAX_PROTEIN_SHARE * kcal) / 4), 5);
  let fatG = roundTo(clamp(Math.max((FAT_SHARE[phase] * kcal) / 9, FAT_PER_KG_LEAN[phase] * body.leanKg), (MIN_FAT_SHARE * kcal) / 9, (MAX_FAT_SHARE * kcal) / 9), 5);
  let carbs = (kcal - 4 * proteinG - 9 * fatG) / 4;
  if (carbs < MIN_CARBS_G) {
    // Very low calories: give carbohydrate room by taking fat down toward its minimum.
    const minFat = roundTo((MIN_FAT_SHARE * kcal) / 9, 5);
    fatG = Math.max(minFat, roundTo((kcal - 4 * proteinG - 4 * MIN_CARBS_G) / 9, 5));
    carbs = (kcal - 4 * proteinG - 9 * fatG) / 4;
  }
  return { kcal, proteinG, fatG, carbsG: Math.max(0, roundTo(carbs, 5)) };
}

/** 35 ml per kg, between 2 and 4.5 litres. */
export function waterTargetMl(weightKg: number): number {
  return roundTo(clamp(35 * weightKg, 2000, 4500), 100);
}

/** 14 g per 1000 kcal, at least 25 g. */
export function fiberTargetG(kcal: number): number {
  return Math.max(25, Math.round((14 * kcal) / 1000));
}

/** Everything a person needs to eat by, for one phase and one body state. */
export function nutritionTargets(profile: Profile, body: BodyState, phase: PhaseType, pace: Pace, targetBodyFatPct?: number, cardioMinutesPerWeek = 0): NutritionTargets {
  const bmr = estimateBmr({ sex: profile.sex, age: profile.age, heightCm: profile.heightCm, weightKg: body.weightKg, bodyFatPct: body.bodyFatPct });
  const tdee = estimateTdee(profile, body, cardioMinutesPerWeek);
  const decision = phaseCalories({ phase, tdee, body, sex: profile.sex, experience: profile.experience, pace, targetBodyFatPct });
  const macros = macrosFor({ phase, kcal: decision.kcal, body });
  return {
    ...macros,
    fiberG: fiberTargetG(decision.kcal),
    waterMl: waterTargetMl(body.weightKg),
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    deltaKcal: Math.round(decision.deltaKcal),
    floorApplied: decision.floorApplied,
    notes: decision.notes,
  };
}
