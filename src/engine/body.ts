import type { Archetype, ArchetypeId, BodyAnalysis, BodyFatBand, BodyState, Experience, Goal, GoalTarget, MusclePotential, Pace, Profile, Sex } from './types';
import { clamp, round } from './units';

/** Lower bound of each body-fat band (American Council on Exercise chart). Below `athlete` is 'essential'. */
export const BODY_FAT_BANDS: Record<Sex, { athlete: number; fit: number; average: number; high: number }> = {
  male: { athlete: 6, fit: 14, average: 18, high: 25 },
  female: { athlete: 14, fit: 21, average: 25, high: 32 },
};

/**
 * What FORMA will plan toward. Below `min` is a short-lived peak condition with real health costs, so
 * requests are clamped; below `cautionBelow` the plan goes ahead with a warning.
 */
export const TARGET_BODY_FAT_LIMITS: Record<Sex, { min: number; cautionBelow: number; max: number }> = {
  male: { min: 8, cautionBelow: 10, max: 30 },
  female: { min: 16, cautionBelow: 18, max: 40 },
};

/** Normalised FFMI treated as the natural ceiling. Male: Kouri et al. 1995. Female: proportional estimate. */
export const FFMI_CEILING: Record<Sex, number> = { male: 25, female: 21.5 };

/** The gap to a personal lean-mass ceiling halves every 12 months of good training. Per month. */
export const POTENTIAL_K = Math.LN2 / 12;
/** Lean gain per month at the start of training, as a share of lean mass (McDonald / Aragon style models). */
const BEGINNER_MONTHLY_RATE: Record<Sex, number> = { male: 0.015, female: 0.011 };
const EXPERIENCE_RATE_FACTOR: Record<Experience, number> = { beginner: 1, intermediate: 0.5, advanced: 0.22 };
/** A plan never promises more than this share of the remaining potential (about three dedicated years). */
export const MAX_POTENTIAL_SHARE = 0.8;
export const HEALTHY_BMI_MIN = 18.5;
const HEALTHY_BMI_MAX = 24.9;

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function composition(weightKg: number, bodyFatPct: number): BodyState {
  const fatKg = (weightKg * bodyFatPct) / 100;
  return { weightKg, bodyFatPct, fatKg, leanKg: weightKg - fatKg };
}

/** Body state from its two masses. */
export function fromMasses(leanKg: number, fatKg: number): BodyState {
  const weightKg = leanKg + fatKg;
  return { weightKg, leanKg, fatKg, bodyFatPct: weightKg > 0 ? (fatKg / weightKg) * 100 : 0 };
}

/** Fat-free mass index normalised to 1.80 m: lean / h² + 6.1 × (1.8 − h). */
export function ffmi(leanKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return leanKg / (m * m) + 6.1 * (1.8 - m);
}

/** Exact inverse of ffmi(): the lean mass that gives a normalised FFMI at this height. */
export function leanForFfmi(ffmiValue: number, heightCm: number): number {
  const m = heightCm / 100;
  return (ffmiValue - 6.1 * (1.8 - m)) * m * m;
}

/**
 * US Navy circumference method (Hodgdon & Beckett 1984), all in centimetres.
 * Returns null when the tape numbers cannot be right (waist not larger than neck, missing hips for women).
 */
export function navyBodyFat(input: { sex: Sex; heightCm: number; neckCm: number; waistCm: number; hipsCm?: number }): number | null {
  const { sex, heightCm, neckCm, waistCm, hipsCm } = input;
  if (!(heightCm > 0 && neckCm > 0 && waistCm > 0)) return null;
  let value: number;
  if (sex === 'male') {
    const girth = waistCm - neckCm;
    if (girth <= 0) return null;
    value = 495 / (1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    if (hipsCm === undefined || !(hipsCm > 0)) return null;
    const girth = waistCm + hipsCm - neckCm;
    if (girth <= 0) return null;
    value = 495 / (1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(heightCm)) - 450;
  }
  return Number.isFinite(value) ? clamp(value, 3, 60) : null;
}

/** Deurenberg 1991: a rough first guess from BMI, age and sex. */
export function bmiBodyFat(sex: Sex, age: number, bmiValue: number): number {
  return clamp(1.2 * bmiValue + 0.23 * age - 10.8 * (sex === 'male' ? 1 : 0) - 5.4, 5, 55);
}

export function bodyFatBand(sex: Sex, bodyFatPct: number): BodyFatBand {
  const b = BODY_FAT_BANDS[sex];
  if (bodyFatPct < b.athlete) return 'essential';
  if (bodyFatPct < b.fit) return 'athlete';
  if (bodyFatPct < b.average) return 'fit';
  if (bodyFatPct < b.high) return 'average';
  return 'high';
}

export const BAND_LABEL: Record<BodyFatBand, string> = {
  essential: 'Essential fat',
  athlete: 'Athlete',
  fit: 'Fit',
  average: 'Average',
  high: 'High',
};

function ageFactor(age: number): number {
  if (age <= 30) return 1;
  if (age <= 40) return 0.92;
  if (age <= 50) return 0.82;
  if (age <= 60) return 0.72;
  return 0.62;
}

/**
 * How much lean mass is realistically still available, and how fast it comes right now.
 * A population-level estimate: individuals vary a lot, which is why FORMA re-plans from real data.
 */
export function musclePotential(input: { sex: Sex; age: number; heightCm: number; leanKg: number; experience: Experience }): MusclePotential {
  const rate = input.leanKg * BEGINNER_MONTHLY_RATE[input.sex] * EXPERIENCE_RATE_FACTOR[input.experience] * ageFactor(input.age);
  const absoluteCeiling = leanForFfmi(FFMI_CEILING[input.sex], input.heightCm);
  const remainingKg = Math.max(0, Math.min(rate / POTENTIAL_K, absoluteCeiling - input.leanKg));
  return { ceilingLeanKg: input.leanKg + remainingKg, remainingKg, monthlyRateKg: remainingKg * POTENTIAL_K };
}

/** The potential from a profile. A plan rebuilt midway keeps its first ceiling: starting the beginner curve again would promise too much. */
function potentialOf(profile: Profile, leanKg: number): ReturnType<typeof musclePotential> {
  const p = musclePotential({ sex: profile.sex, age: profile.age, heightCm: profile.heightCm, leanKg, experience: profile.experience });
  if (profile.leanCeilingKg === undefined || profile.leanCeilingKg >= p.ceilingLeanKg) return p;
  const remainingKg = Math.max(0, profile.leanCeilingKg - leanKg);
  return { ceilingLeanKg: leanKg + remainingKg, remainingKg, monthlyRateKg: remainingKg * POTENTIAL_K };
}

export function analyzeBody(profile: Profile): BodyAnalysis {
  const state = composition(profile.weightKg, profile.bodyFatPct);
  return {
    ...state,
    bmi: bmi(profile.weightKg, profile.heightCm),
    ffmi: ffmi(state.leanKg, profile.heightCm),
    band: bodyFatBand(profile.sex, profile.bodyFatPct),
    potential: potentialOf(profile, state.leanKg),
  };
}

export const ARCHETYPES: Record<Sex, Archetype[]> = {
  male: [
    { id: 'toned', name: 'Slim & toned', tagline: 'Light, tight and easy to maintain', bodyFatPct: 15, ffmi: 20, emphasis: 'aesthetic', focus: ['core', 'shoulders'] },
    { id: 'lean', name: 'Lean & defined', tagline: 'Visible abs, athletic lines', bodyFatPct: 12, ffmi: 21, emphasis: 'aesthetic', focus: ['core', 'chest'] },
    { id: 'athletic', name: 'Athletic', tagline: 'Looks strong, moves well', bodyFatPct: 12, ffmi: 22.5, emphasis: 'athletic', focus: ['shoulders', 'legs'] },
    { id: 'muscular', name: 'Muscular', tagline: 'Big frame, clear shape', bodyFatPct: 14, ffmi: 24, emphasis: 'aesthetic', focus: ['chest', 'back', 'arms'] },
    { id: 'shredded', name: 'Shredded', tagline: 'Very low body fat, sharp detail', bodyFatPct: 9, ffmi: 22, emphasis: 'aesthetic', focus: ['core', 'shoulders'] },
    { id: 'powerful', name: 'Powerful', tagline: 'Maximum size and strength', bodyFatPct: 17, ffmi: 24.5, emphasis: 'strength', focus: ['back', 'legs'] },
  ],
  female: [
    { id: 'toned', name: 'Slim & toned', tagline: 'Light, tight and easy to maintain', bodyFatPct: 24, ffmi: 16.5, emphasis: 'aesthetic', focus: ['glutes', 'core'] },
    { id: 'lean', name: 'Lean & defined', tagline: 'Flat stomach, athletic lines', bodyFatPct: 21, ffmi: 17, emphasis: 'aesthetic', focus: ['core', 'glutes'] },
    { id: 'athletic', name: 'Athletic', tagline: 'Looks strong, moves well', bodyFatPct: 20, ffmi: 18, emphasis: 'athletic', focus: ['glutes', 'shoulders'] },
    { id: 'muscular', name: 'Muscular', tagline: 'Strong curves, clear shape', bodyFatPct: 21, ffmi: 19.5, emphasis: 'aesthetic', focus: ['glutes', 'back', 'shoulders'] },
    { id: 'shredded', name: 'Shredded', tagline: 'Very low body fat, sharp detail', bodyFatPct: 17, ffmi: 17.5, emphasis: 'aesthetic', focus: ['core', 'shoulders'] },
    { id: 'powerful', name: 'Powerful', tagline: 'Maximum size and strength', bodyFatPct: 25, ffmi: 19.5, emphasis: 'strength', focus: ['legs', 'back'] },
  ],
};

export function findArchetype(sex: Sex, id: ArchetypeId): Archetype | undefined {
  return ARCHETYPES[sex].find((a) => a.id === id);
}

/** Turns a preset look into a concrete goal for this person. */
export function goalFromArchetype(profile: Profile, archetypeId: Exclude<ArchetypeId, 'custom'>, pace: Pace = 'steady'): Goal {
  const preset = findArchetype(profile.sex, archetypeId);
  if (!preset) throw new Error(`Unknown archetype '${archetypeId}'`);
  const analysis = analyzeBody(profile);
  const wanted = leanForFfmi(preset.ffmi, profile.heightCm) - analysis.leanKg;
  return {
    archetype: archetypeId,
    targetBodyFatPct: preset.bodyFatPct,
    targetLeanGainKg: round(clamp(wanted, 0, MAX_POTENTIAL_SHARE * analysis.potential.remainingKg), 1),
    focus: preset.focus,
    emphasis: preset.emphasis,
    pace,
  };
}

/**
 * The safety gate between what a user asks for and what FORMA will plan: clamps impossible muscle
 * targets, unsafe leanness and underweight outcomes, and explains each change in plain words.
 */
export function resolveGoal(profile: Profile, goal: Goal): GoalTarget {
  const start = composition(profile.weightKg, profile.bodyFatPct);
  const potential = potentialOf(profile, start.leanKg);
  const limits = TARGET_BODY_FAT_LIMITS[profile.sex];
  const notes: string[] = [];
  let adjusted = false;

  const maxGain = MAX_POTENTIAL_SHARE * potential.remainingKg;
  const leanGain = clamp(goal.targetLeanGainKg, 0, maxGain);
  if (goal.targetLeanGainKg > maxGain + 0.05) {
    adjusted = true;
    notes.push(`Muscle target set to +${round(leanGain, 1)} kg: about what three dedicated years can build naturally from here. FORMA re-plans as you go.`);
  }

  let targetBf = clamp(goal.targetBodyFatPct, limits.min, limits.max);
  if (targetBf !== goal.targetBodyFatPct) {
    adjusted = true;
    notes.push(
      goal.targetBodyFatPct < limits.min
        ? `Body-fat target raised to ${limits.min} %. Going lower is a short-lived peak condition with real health costs, not a way to live.`
        : `Body-fat target lowered to ${limits.max} %, the highest FORMA plans toward.`,
    );
  } else if (targetBf < limits.cautionBelow) {
    notes.push(`${targetBf} % is very lean. It is reachable, but hard to hold for long: expect hunger, lower energy and slower strength progress near the end.`);
  }

  if (targetBf > start.bodyFatPct && leanGain < 0.5) {
    adjusted = true;
    targetBf = start.bodyFatPct;
    notes.push('You are already leaner than this target, so the plan keeps you where you are.');
  }

  const targetLean = start.leanKg + leanGain;
  let targetWeight = targetLean / (1 - targetBf / 100);
  const minWeight = HEALTHY_BMI_MIN * (profile.heightCm / 100) ** 2;
  if (targetWeight < minWeight) {
    adjusted = true;
    targetWeight = minWeight;
    targetBf = (1 - targetLean / targetWeight) * 100;
    notes.push(`Target weight lifted to ${round(targetWeight, 1)} kg so that you stay in a healthy weight range for your height.`);
  }

  const target = composition(targetWeight, targetBf);
  return {
    start,
    target,
    fatChangeKg: target.fatKg - start.fatKg,
    leanChangeKg: target.leanKg - start.leanKg,
    weightChangeKg: target.weightKg - start.weightKg,
    startFfmi: ffmi(start.leanKg, profile.heightCm),
    targetFfmi: ffmi(target.leanKg, profile.heightCm),
    adjusted,
    notes,
  };
}

/** Weight range for BMI 18.5–24.9 at this height. */
export function healthyWeightRange(heightCm: number): { minKg: number; maxKg: number } {
  const m2 = (heightCm / 100) ** 2;
  return { minKg: HEALTHY_BMI_MIN * m2, maxKg: HEALTHY_BMI_MAX * m2 };
}

export interface ProfileIssue {
  field: keyof Profile | 'general';
  severity: 'blocker' | 'caution';
  message: string;
}

/** Blockers stop a plan being built; cautions are shown and the plan adapts. */
export function validateProfile(profile: Profile): ProfileIssue[] {
  const issues: ProfileIssue[] = [];
  const block = (field: ProfileIssue['field'], message: string): void => {
    issues.push({ field, severity: 'blocker', message });
  };
  const caution = (field: ProfileIssue['field'], message: string): void => {
    issues.push({ field, severity: 'caution', message });
  };

  if (!(profile.age >= 18)) block('age', "FORMA's calorie and body-fat targets are built for adults. Under 18, train for fun and performance, eat well, and talk to a coach or doctor about body-composition goals.");
  else if (profile.age > 90) block('age', 'Please enter an age of 90 or under.');
  if (!(profile.heightCm >= 120 && profile.heightCm <= 230)) block('heightCm', 'Height should be between 120 and 230 cm.');
  if (!(profile.weightKg >= 35 && profile.weightKg <= 300)) block('weightKg', 'Weight should be between 35 and 300 kg.');
  if (!(profile.bodyFatPct >= 3 && profile.bodyFatPct <= 65)) block('bodyFatPct', 'Body fat should be between 3 and 65 %.');
  if (profile.weekdays.length !== profile.daysPerWeek || new Set(profile.weekdays).size !== profile.weekdays.length) block('weekdays', `Pick exactly ${profile.daysPerWeek} different training days.`);
  if (!(profile.sessionMinutes >= 15 && profile.sessionMinutes <= 180)) block('sessionMinutes', 'Session length should be between 15 and 180 minutes.');

  if (profile.age >= 65 && profile.age <= 90) caution('age', 'Get medical clearance before starting, and progress steadily: strength training is one of the best things you can do at any age.');
  const b = bmi(profile.weightKg, profile.heightCm);
  if (Number.isFinite(b)) {
    if (b < HEALTHY_BMI_MIN) caution('weightKg', 'You are below a healthy weight for your height, so the plan starts by building and never cuts while you are under a healthy weight.');
    if (b >= 40) caution('weightKg', 'Please see a doctor before starting. The plan begins gently, with walking and joint-friendly sessions.');
  }
  if (profile.limitations.length > 0) caution('limitations', 'The plan steers around moves that load the joints you flagged. Pain is a reason to see a physiotherapist, not to push through.');
  return issues;
}
