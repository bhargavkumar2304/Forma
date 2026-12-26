import { nextChainStep, resolveChainStep } from './chains';
import { findExercise, getChain, getExercise, hasEquipmentFor } from './exercises';
import type { Exercise, ExerciseLog, ExerciseSlot, IsoDate, Pattern, PersonalRecord, Profile, Program, SessionTemplate, SetLog, SetTarget, SlotPrescription, UnitSystem, WorkoutLog } from './types';
import { formatWeight, loadStepKg, round, snapLoadKg } from './units';

// ───────────────────────────────────────────────────────────── loads

export type Implement = 'barbell' | 'dumbbell' | 'machine' | 'kettlebell';

/** What the weight is counted on, or null when the move has no number to log (bands, backpack, bodyweight). */
export function implementOf(ex: Exercise): Implement | null {
  if (ex.load === 'weightedBodyweight') return 'dumbbell';
  if (ex.load !== 'external' || ex.improvised) return null;
  if (ex.equipment.includes('barbell')) return 'barbell';
  if (ex.equipment.includes('dumbbells')) return 'dumbbell';
  if (ex.equipment.includes('kettlebell')) return 'kettlebell';
  if (ex.equipment.includes('machines') || ex.equipment.includes('cable')) return 'machine';
  return null;
}

/** True when sets of this exercise are logged with a weight. */
export const usesWeight = (ex: Exercise): boolean => implementOf(ex) !== null;

const LOWER_PATTERNS: Pattern[] = ['squat', 'lunge', 'hinge', 'bridge', 'kneeFlex', 'kneeExt', 'calf', 'hipAbd'];
const EMPTY_BAR_KG = 20;

/** Epley estimate of a one-rep max. Only meaningful up to about 12 reps. */
export function epley(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

/**
 * A conservative first working weight. The library gives a male-beginner figure as a share of body
 * weight; this scales it for sex, experience and age, and uses lean mass so that body fat is not
 * mistaken for strength.
 */
export function startingLoadKg(ex: Exercise, profile: Pick<Profile, 'sex' | 'experience' | 'age' | 'weightKg' | 'bodyFatPct'>, units: UnitSystem): number | undefined {
  const implement = implementOf(ex);
  if (!implement || ex.load !== 'external' || ex.startLoad === undefined) return undefined;
  const reference = Math.min(profile.weightKg, (profile.weightKg * (1 - profile.bodyFatPct / 100)) / 0.82);
  let kg = ex.startLoad * reference;
  if (profile.sex === 'female') kg *= LOWER_PATTERNS.includes(ex.pattern) ? 0.7 : 0.55;
  kg *= profile.experience === 'advanced' ? 2 : profile.experience === 'intermediate' ? 1.5 : 1;
  if (profile.age >= 55) kg *= 0.85;
  const step = loadStepKg(implement, units);
  const snapped = snapLoadKg(kg, step);
  return implement === 'barbell' ? Math.max(snapLoadKg(EMPTY_BAR_KG, step), snapped) : snapped;
}

// ───────────────────────────────────────────────────────────── history

const workSets = (log: ExerciseLog): SetLog[] => log.sets.filter((s) => s.done && !s.warmup);
const amount = (s: SetLog, ex: Exercise): number => (ex.measure === 'seconds' ? (s.seconds ?? 0) : (s.reps ?? 0));

/** The most recent session in which this exercise was actually done. */
export function lastPerformance(workouts: readonly WorkoutLog[], exerciseId: string, skipDeload = true): { date: IsoDate; sets: SetLog[] } | undefined {
  for (let i = workouts.length - 1; i >= 0; i--) {
    const w = workouts[i];
    if (!w || (skipDeload && w.deload)) continue;
    for (const e of w.exercises) {
      if (e.exerciseId !== exerciseId) continue;
      const sets = workSets(e);
      if (sets.length > 0) return { date: w.date, sets };
    }
  }
  return skipDeload ? lastPerformance(workouts, exerciseId, false) : undefined;
}

/** The weight most sets were done at (the heaviest on a tie). */
function workingWeight(sets: SetLog[]): number {
  const counts = new Map<number, number>();
  for (const s of sets) counts.set(s.weightKg ?? 0, (counts.get(s.weightKg ?? 0) ?? 0) + 1);
  let best = 0;
  let bestCount = 0;
  for (const [weight, count] of counts) {
    if (count > bestCount || (count === bestCount && weight > best)) {
      best = weight;
      bestCount = count;
    }
  }
  return best;
}

// ───────────────────────────────────────────────────────────── prescriptions

export interface PrescribeContext {
  profile: Profile;
  /** Latest body weight, kg. */
  bodyWeightKg: number;
  workouts: readonly WorkoutLog[];
  chainLevels: Record<string, number>;
  swaps: Record<string, string>;
  units: UnitSystem;
  deload: boolean;
}

/**
 * Which exercise a slot means today: the user's swap if they made one, otherwise the program's pick
 * moved to the user's current step when it sits on a progression chain.
 */
export function resolveSlotExercise(slot: ExerciseSlot, ctx: Pick<PrescribeContext, 'profile' | 'chainLevels' | 'swaps'>, taken: ReadonlySet<string> = new Set()): Exercise {
  const swapped = ctx.swaps[slot.id] ? findExercise(ctx.swaps[slot.id] ?? '') : undefined;
  if (swapped && hasEquipmentFor(swapped, ctx.profile.equipment)) return swapped;
  const planned = getExercise(slot.exerciseId);
  if (!planned.chain) return planned;
  const level = ctx.chainLevels[planned.chain.id] ?? planned.chain.step;
  if (level === planned.chain.step) return planned;
  const resolved = resolveChainStep(planned.chain.id, level, ctx.profile.equipment, ctx.profile.limitations);
  if (!resolved || resolved.step === planned.chain.step) return planned;
  // Two slots on one chain should not collapse onto the same move.
  const free = resolved.exercises.filter((e) => !taken.has(e.id));
  const pool = free.length > 0 ? free : taken.has(planned.id) ? resolved.exercises : [planned];
  return pool.find((e) => e.staple) ?? pool[0] ?? planned;
}

const fmtSets = (sets: SetLog[], ex: Exercise, units: UnitSystem): string => {
  const values = sets.map((s) => amount(s, ex));
  const same = values.every((v) => v === values[0]);
  const body = same ? `${sets.length}×${values[0]}` : values.join(', ');
  const weight = workingWeight(sets);
  return `${body}${ex.measure === 'seconds' ? ' s' : ''}${weight > 0 ? ` at ${formatWeight(weight, units)}` : ''}`;
};

/** What to do on one exercise today, and why. */
export function prescribeSlot(slot: ExerciseSlot, ctx: PrescribeContext, taken: ReadonlySet<string> = new Set()): SlotPrescription {
  const ex = resolveSlotExercise(slot, ctx, taken);
  const planned = getExercise(slot.exerciseId);
  const moved = ex.id !== planned.id;
  // A different move keeps the slot's intent but uses its own sensible range.
  const range: [number, number] = !moved ? slot.reps : ex.range ? [Math.max(ex.range[0], Math.round(ex.range[1] * 0.6)), ex.range[1]] : slot.reps;
  const [lo, hi] = ex.load === 'external' && moved && ex.measure === 'reps' && planned.load === 'external' ? slot.reps : range;
  const unit = ex.measure === 'seconds' ? 'seconds' : 'reps';
  const implement = implementOf(ex);
  const step = implement ? loadStepKg(implement, ctx.units) : 0;
  const last = lastPerformance(ctx.workouts, ex.id);
  const w = (kg: number): string => formatWeight(kg, ctx.units);

  let sets = slot.sets;
  let weight: number | undefined;
  let target = lo;
  let basis: SlotPrescription['basis'];
  let message: string;

  if (!last) {
    const onChainMove = moved && ex.chain !== undefined && planned.chain?.id === ex.chain.id && !ctx.swaps[slot.id];
    if (implement && ex.load === 'external') {
      weight = startingLoadKg(ex, { ...ctx.profile, weightKg: ctx.bodyWeightKg }, ctx.units);
      basis = 'calibrate';
      target = Math.round((lo + hi) / 2);
      message = `First time: start around ${weight !== undefined ? w(weight) : 'a light weight'}${ex.perHand ? ' per hand' : ''}. It should feel like you could do ${hi + 2}. Adjust and log what you used.`;
    } else if (onChainMove && ex.chain && planned.chain && ex.chain.step > planned.chain.step) {
      basis = 'progress';
      message = `New step unlocked: ${ex.name}. Aim for ${lo}+ clean ${unit} per set.`;
    } else if (onChainMove) {
      basis = 'regress';
      message = `Stepping back to ${ex.name} to build clean ${unit}, then straight back up.`;
    } else {
      basis = 'calibrate';
      message = ex.measure === 'seconds' ? `First time: hold with good form, stopping when it breaks. Aim for ${lo}–${hi} s.` : `First time: do clean reps and stop about ${slot.rir || 2} short of failure. Aim for ${lo}–${hi}.`;
    }
  } else {
    const values = last.sets.map((s) => amount(s, ex));
    const best = Math.max(...values);
    const worst = Math.min(...values);
    const lastWeight = workingWeight(last.sets);
    const summary = fmtSets(last.sets, ex, ctx.units);
    const toppedOut = worst >= hi && last.sets.length >= Math.min(2, slot.sets);
    const easy = last.sets.every((s) => (s.rir ?? 0) >= 4) && worst >= hi - 1;
    const struggling = values.filter((v) => v < lo - 1).length * 2 > values.length;

    if (implement && (ex.load === 'external' || lastWeight > 0)) {
      if (lastWeight <= 0) {
        weight = startingLoadKg(ex, { ...ctx.profile, weightKg: ctx.bodyWeightKg }, ctx.units);
        basis = 'calibrate';
        target = Math.round((lo + hi) / 2);
        message = `No weight logged last time. Start around ${weight !== undefined ? w(weight) : 'a light weight'} and log what you use.`;
      } else if (toppedOut || easy) {
        // Small lifts cannot take the same absolute jump as big ones: never more than about 10 %.
        const jump = Math.max(step, snapLoadKg(Math.min(lastWeight * 0.05, step * 2), step));
        weight = snapLoadKg(lastWeight + (jump > lastWeight * 0.12 ? step : jump), step);
        basis = 'progress';
        target = lo;
        message = `Last time ${summary}: top of the range. Go up to ${w(weight)} and aim for ${lo}+.`;
      } else if (struggling) {
        weight = Math.max(step, snapLoadKg(lastWeight * 0.9, step));
        if (weight >= lastWeight) weight = Math.max(step, snapLoadKg(lastWeight - step, step));
        basis = 'regress';
        target = Math.round((lo + hi) / 2);
        message = `Last time ${summary} was below the ${lo}–${hi} range. Drop to ${w(weight)} and own the reps.`;
      } else {
        weight = lastWeight;
        basis = 'build';
        target = Math.min(hi, Math.max(lo, best + (worst === best ? 1 : 0)));
        message = `Last time ${summary}. Same ${w(weight)}: add a rep where you can until every set hits ${hi}.`;
      }
    } else if (toppedOut) {
      const next = ex.chain ? nextChainStep(ex.chain.id, ex.chain.step, ctx.profile.equipment, ctx.profile.limitations) : null;
      basis = 'build';
      target = hi;
      if (ex.load === 'weightedBodyweight' && !next) {
        weight = snapLoadKg(2.5, loadStepKg('dumbbell', ctx.units));
        basis = 'progress';
        target = lo;
        message = `Last time ${summary}: you own this. Add ${w(weight)} (belt, vest or backpack) and aim for ${lo}+.`;
      } else if (ex.equipment.length === 1 && ex.equipment[0] === 'bands') message = `Last time ${summary}: top of the range. Use a stronger band, or slow each rep down.`;
      else if (ex.improvised) message = `Last time ${summary}: top of the range. Add weight to the bag, or slow each rep down.`;
      else if (ex.load === 'assisted') message = `Last time ${summary}: top of the range. Use less assistance today.`;
      else message = `Last time ${summary}: top of the range. Slow the lowering to 3 seconds, or add a pause, to keep it hard.`;
    } else if (struggling && ex.chain && ex.chain.step > 1) {
      basis = 'repeat';
      target = lo;
      message = `Last time ${summary}. Quality first: stop each set when form slips, and build to ${lo}.`;
    } else {
      basis = 'build';
      if (unit === 'seconds') {
        target = Math.min(hi, Math.max(lo, best + 5));
        message = `Last time ${summary}. Add about 5 seconds, working toward ${hi} s on every set.`;
      } else {
        target = Math.min(hi, Math.max(lo, best + (worst === best ? 1 : 0)));
        message = `Last time ${summary}. Beat it by a rep somewhere, working toward ${hi} on every set.`;
      }
    }
  }

  if (ctx.deload) {
    sets = Math.max(2, Math.ceil(sets * 0.6));
    if (weight !== undefined && implement && ex.load === 'external') weight = Math.max(step, snapLoadKg(weight * 0.9, step));
    target = lo;
    basis = 'deload';
    message = `Easy week: fewer sets, ${weight !== undefined ? `lighter (${w(weight)})` : 'and stop well before it gets hard'}. It should feel easy. That is the point.`;
  }

  const one: SetTarget = ex.measure === 'seconds' ? { seconds: target } : { reps: target };
  if (weight !== undefined) one.weightKg = weight;
  const warmupSets: SetTarget[] = [];
  if (slot.role === 'main' && implement && ex.load === 'external' && weight !== undefined && weight >= step * 6 && !ctx.deload) {
    warmupSets.push({ weightKg: snapLoadKg(weight * 0.5, step), reps: 5 }, { weightKg: snapLoadKg(weight * 0.75, step), reps: 3 });
  }

  const out: SlotPrescription = { slotId: slot.id, exerciseId: ex.id, role: slot.role, sets: Array.from({ length: sets }, () => ({ ...one })), warmupSets, repRange: [lo, hi], rir: ctx.deload ? Math.max(3, slot.rir) : slot.rir, restSec: slot.restSec, basis, message };
  if (slot.superset) out.superset = slot.superset;
  if (last) out.last = last;
  return out;
}

export function prescribeSession(session: SessionTemplate, ctx: PrescribeContext): SlotPrescription[] {
  const taken = new Set<string>();
  return session.slots.map((slot) => {
    const p = prescribeSlot(slot, ctx, taken);
    taken.add(p.exerciseId);
    return p;
  });
}

/** A prescription for an exercise the user adds on the fly. */
export function prescribeExtra(exerciseId: string, ctx: PrescribeContext): SlotPrescription {
  const ex = getExercise(exerciseId);
  const range: [number, number] = ex.range ? [Math.max(ex.range[0], Math.round(ex.range[1] * 0.6)), ex.range[1]] : ex.measure === 'seconds' ? [20, 45] : [8, 12];
  const slot: ExerciseSlot = { id: `extra:${exerciseId}`, exerciseId, pattern: ex.pattern, role: 'accessory', sets: 3, reps: range, rir: 2, restSec: ex.kind === 'compound' ? 90 : 60 };
  return { ...prescribeSlot(slot, { ...ctx, swaps: {}, chainLevels: {} }), slotId: null };
}

// ───────────────────────────────────────────────────────────── after the session

/**
 * Chain steps earned (or lost) in a finished workout: every set at the top of the range unlocks the
 * next step; a session far below the range steps back one.
 */
export function chainUpdates(exercises: readonly ExerciseLog[], program: Program | null, chainLevels: Record<string, number>, profile: Pick<Profile, 'equipment' | 'limitations'>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const log of exercises) {
    const ex = findExercise(log.exerciseId);
    if (!ex?.chain) continue;
    const sets = workSets(log);
    if (sets.length < 2) continue;
    const chain = getChain(ex.chain.id);
    const current = chainLevels[ex.chain.id] ?? ex.chain.step;
    // Only the move at the user's working step can move the chain.
    if (ex.chain.step !== current && resolveChainStep(ex.chain.id, current, profile.equipment, profile.limitations)?.step !== ex.chain.step) continue;
    const slot = program?.sessions.flatMap((s) => s.slots).find((s) => s.id === log.slotId);
    const hi = slot && slot.exerciseId === ex.id ? slot.reps[1] : (ex.range?.[1] ?? chain?.graduateAt ?? 12);
    const lo = slot && slot.exerciseId === ex.id ? slot.reps[0] : Math.round(hi * 0.6);
    const values = sets.map((s) => amount(s, ex));
    const loaded = sets.some((s) => (s.weightKg ?? 0) > 0);
    if (Math.min(...values) >= hi && !loaded) {
      const next = nextChainStep(ex.chain.id, ex.chain.step, profile.equipment, profile.limitations);
      if (next) out[ex.chain.id] = next.step;
    } else if (Math.max(...values) < Math.max(1, Math.floor(lo / 2)) && ex.chain.step > 1) {
      const prev = resolveChainStep(ex.chain.id, ex.chain.step - 1, profile.equipment, profile.limitations);
      if (prev && prev.step < ex.chain.step) out[ex.chain.id] = prev.step;
    }
  }
  return out;
}

interface Bests {
  weight: number;
  e1rm: number;
  reps: number;
  hold: number;
}

function bestsOf(logs: readonly ExerciseLog[], ex: Exercise): Bests {
  const b: Bests = { weight: 0, e1rm: 0, reps: 0, hold: 0 };
  for (const log of logs) {
    for (const s of workSets(log)) {
      const kg = s.weightKg ?? 0;
      const reps = s.reps ?? 0;
      if (ex.measure === 'seconds') b.hold = Math.max(b.hold, s.seconds ?? 0);
      else if (kg > 0 && reps > 0) {
        b.weight = Math.max(b.weight, kg);
        if (reps <= 12) b.e1rm = Math.max(b.e1rm, epley(kg, reps));
      } else b.reps = Math.max(b.reps, reps);
    }
  }
  return b;
}

/** Personal records set in a session, at most one per exercise. A first-ever session sets no records. */
export function detectRecords(exercises: readonly ExerciseLog[], history: readonly WorkoutLog[], date: IsoDate): PersonalRecord[] {
  const out: PersonalRecord[] = [];
  const seen = new Set<string>();
  for (const log of exercises) {
    const ex = findExercise(log.exerciseId);
    if (!ex || seen.has(ex.id) || ex.kind === 'mobility' || ex.kind === 'cardio') continue;
    const past = history.flatMap((wk) => wk.exercises.filter((e) => e.exerciseId === ex.id));
    if (!past.some((p) => workSets(p).length > 0)) continue;
    seen.add(ex.id);
    const before = bestsOf(past, ex);
    const now = bestsOf(exercises.filter((e) => e.exerciseId === ex.id), ex);
    if (before.weight > 0 && now.weight > before.weight) out.push({ exerciseId: ex.id, kind: 'weight', value: now.weight, previous: before.weight, date });
    else if (before.e1rm > 0 && now.e1rm > before.e1rm * 1.005) out.push({ exerciseId: ex.id, kind: 'e1rm', value: round(now.e1rm, 1), previous: round(before.e1rm, 1), date });
    else if (before.hold > 0 && now.hold > before.hold) out.push({ exerciseId: ex.id, kind: 'hold', value: now.hold, previous: before.hold, date });
    else if (before.reps > 0 && now.reps > before.reps) out.push({ exerciseId: ex.id, kind: 'reps', value: now.reps, previous: before.reps, date });
  }
  return out;
}

/** Total load moved in a workout, kg (bodyweight moves count their share of body weight). */
export function workoutVolumeKg(workout: Pick<WorkoutLog, 'exercises'>, bodyWeightKg: number): number {
  let total = 0;
  for (const log of workout.exercises) {
    const ex = findExercise(log.exerciseId);
    if (!ex || ex.measure === 'seconds') continue;
    for (const s of workSets(log)) {
      const perRep = (s.weightKg ?? 0) * (ex.perHand ? 2 : 1) + (ex.load === 'external' ? 0 : (ex.bwFactor ?? 0.6) * bodyWeightKg);
      total += perRep * (s.reps ?? 0);
    }
  }
  return Math.round(total);
}

export const workSetCount = (workout: Pick<WorkoutLog, 'exercises'>): number => workout.exercises.reduce((n, e) => n + workSets(e).length, 0);

/** One point per session an exercise was done in: for the strength chart. */
export function exerciseHistory(workouts: readonly WorkoutLog[], exerciseId: string): Array<{ date: IsoDate; weightKg: number; reps: number; seconds: number; e1rm: number; sets: number }> {
  const ex = findExercise(exerciseId);
  if (!ex) return [];
  const out: Array<{ date: IsoDate; weightKg: number; reps: number; seconds: number; e1rm: number; sets: number }> = [];
  for (const wk of workouts) {
    const logs = wk.exercises.filter((e) => e.exerciseId === exerciseId);
    const sets = logs.flatMap(workSets);
    if (sets.length === 0) continue;
    const b = bestsOf(logs, ex);
    out.push({ date: wk.date, weightKg: b.weight, reps: Math.max(b.reps, ...sets.map((s) => s.reps ?? 0)), seconds: b.hold, e1rm: round(b.e1rm, 1), sets: sets.length });
  }
  return out;
}
