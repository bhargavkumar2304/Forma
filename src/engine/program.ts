import { MAX_LEVEL, initialChainLevels } from './chains';
import { EXERCISES, getChain, getExercise, hasEquipmentFor, stressesLimitation } from './exercises';
import { FOCUS_INFO, MUSCLE_INFO, emptyMuscleRecord } from './muscles';
import { createRng, mixSeed } from './rng';
import type { CardioPrescription, Exercise, ExerciseSlot, Experience, FocusArea, Goal, Muscle, Pattern, PhaseType, Profile, Program, SessionKind, SessionTemplate, SlotRole, TrainingEmphasis, WarmupStep } from './types';

// ───────────────────────────────────────────────────────────── blueprints

interface Want {
  /** Acceptable patterns, best first. */
  patterns: Pattern[];
  role: SlotRole;
  /** Lower = kept longer when time is short. Slots with p <= 3 form the backbone of a session. */
  p: number;
}

const w = (patterns: Pattern | Pattern[], role: SlotRole, p: number): Want => ({ patterns: Array.isArray(patterns) ? patterns : [patterns], role, p });

interface Blueprint {
  id: string;
  name: string;
  kind: SessionKind;
  wants: Want[];
}

const BLUEPRINTS: Record<string, Blueprint> = {
  'full-a': { id: 'full-a', name: 'Full Body A', kind: 'fullBody', wants: [w('squat', 'main', 1), w('hPush', 'main', 2), w(['hPull', 'vPull'], 'main', 3), w(['bridge', 'hinge'], 'secondary', 4), w('coreStab', 'core', 5), w('lateralRaise', 'accessory', 7), w('curl', 'accessory', 8), w('calf', 'accessory', 9)] },
  'full-b': { id: 'full-b', name: 'Full Body B', kind: 'fullBody', wants: [w(['hinge', 'bridge'], 'main', 1), w(['vPush', 'hPush'], 'main', 2), w(['vPull', 'hPull'], 'main', 3), w(['lunge', 'squat'], 'secondary', 4), w('coreFlex', 'core', 5), w('triceps', 'accessory', 7), w('rearDelt', 'accessory', 8), w(['kneeFlex', 'hipAbd'], 'accessory', 9)] },
  'full-c': { id: 'full-c', name: 'Full Body C', kind: 'fullBody', wants: [w(['lunge', 'squat'], 'main', 1), w('hPush', 'main', 2), w(['hPull', 'vPull'], 'main', 3), w(['bridge', 'hinge'], 'secondary', 4), w('coreRot', 'core', 5), w(['vPush', 'lateralRaise'], 'accessory', 6), w('curl', 'accessory', 8), w('calf', 'accessory', 9)] },
  'upper-a': { id: 'upper-a', name: 'Upper A', kind: 'upper', wants: [w('hPush', 'main', 1), w('hPull', 'main', 2), w('vPush', 'secondary', 3), w('vPull', 'secondary', 4), w('lateralRaise', 'accessory', 6), w('curl', 'accessory', 7), w('triceps', 'accessory', 8), w('coreStab', 'core', 9)] },
  'upper-b': { id: 'upper-b', name: 'Upper B', kind: 'upper', wants: [w(['vPull', 'hPull'], 'main', 1), w(['vPush', 'hPush'], 'main', 2), w('hPush', 'secondary', 3), w('hPull', 'secondary', 4), w('rearDelt', 'accessory', 6), w('triceps', 'accessory', 7), w('curl', 'accessory', 8), w('coreFlex', 'core', 9)] },
  upper: { id: 'upper', name: 'Upper', kind: 'upper', wants: [w('hPush', 'main', 1), w('hPull', 'main', 2), w('vPush', 'secondary', 3), w('vPull', 'secondary', 4), w('lateralRaise', 'accessory', 6), w('curl', 'accessory', 7), w('triceps', 'accessory', 8), w('coreStab', 'core', 9)] },
  'lower-a': { id: 'lower-a', name: 'Lower A', kind: 'lower', wants: [w('squat', 'main', 1), w(['hinge', 'bridge'], 'main', 2), w('lunge', 'secondary', 3), w(['kneeFlex', 'bridge'], 'accessory', 5), w('calf', 'accessory', 6), w('coreStab', 'core', 7), w('hipAbd', 'accessory', 9)] },
  'lower-b': { id: 'lower-b', name: 'Lower B', kind: 'lower', wants: [w(['hinge', 'bridge'], 'main', 1), w(['lunge', 'squat'], 'main', 2), w('bridge', 'secondary', 3), w(['kneeExt', 'squat'], 'accessory', 5), w('calf', 'accessory', 6), w('coreFlex', 'core', 7), w(['backExt', 'hipAbd'], 'accessory', 9)] },
  lower: { id: 'lower', name: 'Lower', kind: 'lower', wants: [w('squat', 'main', 1), w(['hinge', 'bridge'], 'main', 2), w('lunge', 'secondary', 3), w(['kneeFlex', 'bridge'], 'accessory', 5), w('calf', 'accessory', 6), w('coreRot', 'core', 7), w('hipAbd', 'accessory', 9)] },
  push: { id: 'push', name: 'Push', kind: 'push', wants: [w('hPush', 'main', 1), w('vPush', 'main', 2), w(['fly', 'hPush'], 'secondary', 3), w('lateralRaise', 'accessory', 4), w('triceps', 'accessory', 5), w('coreStab', 'core', 7), w('triceps', 'accessory', 9)] },
  'push-a': { id: 'push-a', name: 'Push A', kind: 'push', wants: [w('hPush', 'main', 1), w('vPush', 'main', 2), w(['fly', 'hPush'], 'secondary', 3), w('lateralRaise', 'accessory', 4), w('triceps', 'accessory', 5), w('coreStab', 'core', 7)] },
  'push-b': { id: 'push-b', name: 'Push B', kind: 'push', wants: [w('vPush', 'main', 1), w('hPush', 'main', 2), w(['hPush', 'fly'], 'secondary', 3), w('lateralRaise', 'accessory', 4), w('triceps', 'accessory', 5), w('coreFlex', 'core', 7)] },
  pull: { id: 'pull', name: 'Pull', kind: 'pull', wants: [w(['vPull', 'hPull'], 'main', 1), w('hPull', 'main', 2), w(['vPull', 'hPull'], 'secondary', 3), w('rearDelt', 'accessory', 4), w('curl', 'accessory', 5), w('coreFlex', 'core', 7), w(['grip', 'shrug', 'curl'], 'accessory', 9)] },
  'pull-a': { id: 'pull-a', name: 'Pull A', kind: 'pull', wants: [w(['vPull', 'hPull'], 'main', 1), w('hPull', 'main', 2), w(['vPull', 'hPull'], 'secondary', 3), w('rearDelt', 'accessory', 4), w('curl', 'accessory', 5), w('coreRot', 'core', 7)] },
  'pull-b': { id: 'pull-b', name: 'Pull B', kind: 'pull', wants: [w('hPull', 'main', 1), w(['vPull', 'hPull'], 'main', 2), w(['hPull', 'vPull'], 'secondary', 3), w('curl', 'accessory', 4), w('rearDelt', 'accessory', 5), w(['backExt', 'coreStab'], 'core', 7), w(['grip', 'shrug'], 'accessory', 9)] },
  legs: { id: 'legs', name: 'Legs', kind: 'legs', wants: [w('squat', 'main', 1), w(['hinge', 'bridge'], 'main', 2), w('lunge', 'secondary', 3), w(['bridge', 'kneeFlex'], 'accessory', 4), w('calf', 'accessory', 5), w('coreRot', 'core', 7), w(['kneeExt', 'hipAbd'], 'accessory', 9)] },
  'legs-a': { id: 'legs-a', name: 'Legs A', kind: 'legs', wants: [w('squat', 'main', 1), w(['hinge', 'bridge'], 'main', 2), w('lunge', 'secondary', 3), w(['kneeFlex', 'bridge'], 'accessory', 4), w('calf', 'accessory', 5), w('coreStab', 'core', 7)] },
  'legs-b': { id: 'legs-b', name: 'Legs B', kind: 'legs', wants: [w(['hinge', 'bridge'], 'main', 1), w(['lunge', 'squat'], 'main', 2), w('bridge', 'secondary', 3), w(['kneeExt', 'squat'], 'accessory', 4), w('calf', 'accessory', 5), w('coreFlex', 'core', 7), w('hipAbd', 'accessory', 9)] },
};

interface SplitDef {
  id: string;
  name: string;
  rotation: string[];
  why: string;
}

const SPLITS: Record<number, SplitDef> = {
  2: { id: 'full-body-2', name: 'Full Body ×2', rotation: ['full-a', 'full-b'], why: 'With two days a week, every session trains the whole body so each muscle is still worked twice.' },
  3: { id: 'full-body-3', name: 'Full Body ×3', rotation: ['full-a', 'full-b', 'full-c'], why: 'Three full-body sessions hit every muscle three times a week: the most efficient setup for three days.' },
  4: { id: 'upper-lower-4', name: 'Upper / Lower', rotation: ['upper-a', 'lower-a', 'upper-b', 'lower-b'], why: 'Four days split into upper and lower body: each muscle twice a week, with room for more work per session.' },
  5: { id: 'hybrid-5', name: 'Upper / Lower + Push / Pull / Legs', rotation: ['upper', 'lower', 'push', 'pull', 'legs'], why: 'Five days as an upper/lower pair followed by push, pull and legs: every muscle twice a week with focused sessions.' },
  6: { id: 'ppl-6', name: 'Push / Pull / Legs ×2', rotation: ['push-a', 'pull-a', 'legs-a', 'push-b', 'pull-b', 'legs-b'], why: 'Six days as push, pull, legs run twice: high weekly volume spread into short, focused sessions.' },
};

const KIND_PATTERNS: Record<SessionKind, Pattern[]> = {
  push: ['hPush', 'vPush', 'fly', 'lateralRaise', 'triceps'],
  pull: ['hPull', 'vPull', 'rearDelt', 'curl', 'shrug', 'grip'],
  upper: ['hPush', 'vPush', 'fly', 'lateralRaise', 'triceps', 'hPull', 'vPull', 'rearDelt', 'curl'],
  lower: ['squat', 'lunge', 'hinge', 'bridge', 'kneeFlex', 'kneeExt', 'calf', 'hipAbd'],
  legs: ['squat', 'lunge', 'hinge', 'bridge', 'kneeFlex', 'kneeExt', 'calf', 'hipAbd'],
  fullBody: ['hPush', 'vPush', 'fly', 'lateralRaise', 'triceps', 'hPull', 'vPull', 'rearDelt', 'curl', 'squat', 'lunge', 'hinge', 'bridge', 'kneeFlex', 'kneeExt', 'calf', 'hipAbd'],
};

/** Extra accessory work for a priority area, best first. */
const FOCUS_PATTERNS: Record<FocusArea, Pattern[]> = {
  chest: ['fly', 'hPush'],
  back: ['hPull', 'vPull', 'rearDelt'],
  shoulders: ['lateralRaise', 'rearDelt', 'vPush'],
  arms: ['curl', 'triceps'],
  core: ['coreFlex', 'coreRot', 'coreStab'],
  glutes: ['bridge', 'hipAbd', 'lunge'],
  legs: ['kneeExt', 'kneeFlex', 'lunge', 'calf'],
};
const CORE_PATTERNS: Pattern[] = ['coreFlex', 'coreStab', 'coreRot', 'backExt'];

// ───────────────────────────────────────────────────────────── prescription tables

const SETS: Record<SlotRole, Record<Experience, number>> = {
  main: { beginner: 3, intermediate: 4, advanced: 4 },
  secondary: { beginner: 3, intermediate: 3, advanced: 4 },
  accessory: { beginner: 2, intermediate: 3, advanced: 3 },
  core: { beginner: 2, intermediate: 3, advanced: 3 },
  conditioning: { beginner: 1, intermediate: 1, advanced: 1 },
};
const REPS: Record<TrainingEmphasis, Record<SlotRole, [number, number]>> = {
  aesthetic: { main: [6, 10], secondary: [8, 12], accessory: [10, 15], core: [10, 15], conditioning: [10, 15] },
  strength: { main: [4, 6], secondary: [6, 10], accessory: [8, 12], core: [8, 12], conditioning: [10, 15] },
  athletic: { main: [5, 8], secondary: [8, 12], accessory: [10, 15], core: [10, 15], conditioning: [10, 15] },
};
const REST: Record<SlotRole, number> = { main: 120, secondary: 90, accessory: 60, core: 45, conditioning: 30 };
const RIR: Record<SlotRole, number> = { main: 2, secondary: 2, accessory: 1, core: 1, conditioning: 2 };
const DELOAD_EVERY: Record<Experience, number> = { beginner: 8, intermediate: 6, advanced: 5 };
const WARMUP_MINUTES = 5;
const SHORT_WARMUP_MINUTES = 3;
const SHORT_SESSION = 30;
const MIN_SLOTS = 3;
const MAX_SLOTS = 9;

// ───────────────────────────────────────────────────────────── selection

interface Ctx {
  profile: Profile;
  goal: Goal;
  phase: PhaseType;
  chainLevels: Record<string, number>;
  pool: Exercise[];
  usedInProgram: Map<string, number>;
  seed: number;
}

/** Narrows a wide library range to the part that suits the slot. */
function fit(want: [number, number], bounds: [number, number]): [number, number] {
  const span = want[1] - want[0];
  if (want[1] <= bounds[0]) return [bounds[0], Math.min(bounds[1], bounds[0] + span)];
  if (want[0] >= bounds[1]) return [Math.max(bounds[0], bounds[1] - span), bounds[1]];
  let lo = Math.max(want[0], bounds[0]);
  let hi = Math.min(want[1], bounds[1]);
  if (hi - lo < 3) lo = Math.max(bounds[0], hi - span);
  if (hi - lo < 3) hi = Math.min(bounds[1], lo + span);
  return [lo, hi];
}

function repRange(ex: Exercise, role: SlotRole, ctx: Ctx): [number, number] {
  const big = role === 'main' || role === 'secondary';
  if (ex.load === 'external' && ex.measure === 'reps') {
    let want = REPS[ctx.goal.emphasis][role];
    // Beginners learn the main lifts with moderate reps before going heavy.
    if (ctx.profile.experience === 'beginner' && role === 'main') want = ctx.goal.emphasis === 'strength' ? [5, 8] : [8, 12];
    // Isolation moves are never programmed heavy.
    if (ex.kind === 'isolation' && want[0] < 8) want = [8, 12];
    return ex.range ? fit(want, ex.range) : want;
  }
  // Bodyweight, assisted and timed work: the top of the range is what unlocks the next step.
  const top = ex.range?.[1] ?? (ex.chain ? getChain(ex.chain.id)?.graduateAt : undefined) ?? (ex.measure === 'seconds' ? 45 : big ? 12 : 20);
  const floor = ex.range?.[0] ?? (ex.measure === 'seconds' ? 10 : 3);
  return [Math.min(top, Math.max(floor, Math.round(top * (ex.measure === 'seconds' ? 0.5 : 0.6)))), top];
}

function candidates(pattern: Pattern, ctx: Ctx, exclude: Set<string>): Exercise[] {
  const cap = MAX_LEVEL[ctx.profile.experience];
  return ctx.pool.filter((e) => {
    if (e.pattern !== pattern || exclude.has(e.id)) return false;
    if (e.chain) return e.chain.step <= (ctx.chainLevels[e.chain.id] ?? 1);
    return e.level <= cap;
  });
}

/** How well an implement suits heavy, progressive work. Supports (bench, rack) do not count. */
const IMPLEMENT_BIG: Partial<Record<Exercise['equipment'][number], number>> = { barbell: 12, dumbbells: 8, machines: 7, cable: 6, kettlebell: 3, bands: -8 };
const IMPLEMENT_SMALL: Partial<Record<Exercise['equipment'][number], number>> = { barbell: 2, dumbbells: 4, machines: 4, cable: 5, kettlebell: 1, bands: -2 };

function score(ex: Exercise, role: SlotRole, ctx: Ctx, jitter: number): number {
  const { profile, goal } = ctx;
  const big = role === 'main' || role === 'secondary';
  let s = jitter * 6;
  if (ex.chain) {
    // On a progression chain the right step matters more than anything else.
    const current = ctx.chainLevels[ex.chain.id] ?? 1;
    s += (big ? 31 : 20) - 15 * (current - ex.chain.step);
    if (goal.emphasis === 'athletic') s += 5;
  } else if (ex.staple) s += big ? 25 : 12;
  if (ex.improvised) s -= 30;
  else if (ex.load === 'external') s += 14;
  else if (ex.load === 'weightedBodyweight') s += 10;
  else if (ex.load === 'assisted') s += 4;
  const table = big ? IMPLEMENT_BIG : IMPLEMENT_SMALL;
  const implement = ex.equipment.map((e) => table[e]).filter((v): v is number => v !== undefined);
  if (implement.length > 0) s += Math.max(...implement);
  if (big && ex.measure === 'seconds') s -= 40;
  if (big && ex.kind === 'isolation') s -= 20;
  if (goal.emphasis === 'strength' && big && ex.equipment.includes('barbell')) s += 8;
  if (profile.experience === 'beginner') s -= 4 * (ex.level - 1);
  else if (!ex.chain) s += 2 * (ex.level - 1);
  if (role === 'main' && ex.unilateral && ex.pattern !== 'lunge') s -= 6;
  s -= 12 * (ctx.usedInProgram.get(ex.id) ?? 0);
  return s;
}

function pick(want: Want, ctx: Ctx, exclude: Set<string>, salt: string, full: Set<Pattern>): Exercise | null {
  let best: Exercise | null = null;
  let bestScore = -Infinity;
  want.patterns.forEach((pattern, rank) => {
    if (full.has(pattern)) return;
    const rng = createRng(mixSeed(ctx.seed, salt, pattern));
    for (const ex of candidates(pattern, ctx, exclude)) {
      // A later pattern is a fallback: it must be clearly better to win.
      const sc = score(ex, want.role, ctx, rng.next()) - 9 * rank;
      if (sc > bestScore) {
        best = ex;
        bestScore = sc;
      }
    }
  });
  return best;
}

// ───────────────────────────────────────────────────────────── time

function slotSeconds(slot: ExerciseSlot, ex: Exercise, short: boolean): number {
  const perSet = ex.measure === 'seconds' ? (slot.reps[0] + slot.reps[1]) / 2 : 40;
  const work = perSet * (ex.unilateral ? 1.8 : 1);
  const rest = slot.superset ? slot.restSec * 0.55 : slot.restSec;
  const rampUp = slot.role === 'main' && ex.load === 'external' ? (short ? 60 : 90) : 0;
  return slot.sets * (work + rest) + 45 + rampUp;
}

/** Estimated session length in minutes, warm-up included. */
export function estimateMinutes(slots: ExerciseSlot[], finisherMinutes = 0, budgetMinutes = 60): number {
  const short = budgetMinutes <= SHORT_SESSION;
  const seconds = slots.reduce((sum, s) => sum + slotSeconds(s, getExercise(s.exerciseId), short), 0);
  return Math.round((short ? SHORT_WARMUP_MINUTES : WARMUP_MINUTES) + seconds / 60 + finisherMinutes);
}

// ───────────────────────────────────────────────────────────── session assembly

function focusMuscles(focus: FocusArea[]): Set<Muscle> {
  return new Set(focus.flatMap((f) => FOCUS_INFO[f].muscles));
}

function buildSession(bp: Blueprint, ctx: Ctx): SessionTemplate {
  const { profile, goal } = ctx;
  const exp = profile.experience;
  const allowed = new Set<Pattern>([...KIND_PATTERNS[bp.kind], ...CORE_PATTERNS]);
  const priority = focusMuscles(goal.focus);

  // Priority areas get an extra accessory slot early in the queue, where this session trains them.
  const wants: Want[] = [...bp.wants];
  goal.focus.forEach((area, i) => {
    const patterns = FOCUS_PATTERNS[area].filter((p) => allowed.has(p));
    if (patterns.length > 0) wants.push({ patterns, role: area === 'core' ? 'core' : 'accessory', p: 5.5 + i * 0.1 });
  });
  wants.sort((a, b) => a.p - b.p);

  const used = new Set<string>();
  type Draft = { want: Want; ex: Exercise; slot: ExerciseSlot };
  const drafts: Draft[] = [];
  wants.forEach((want, i) => {
    if (drafts.length >= MAX_SLOTS) return;
    // No more than two slots of one pattern in a session.
    const full = new Set<Pattern>(want.patterns.filter((p) => drafts.filter((d) => d.ex.pattern === p).length >= 2));
    const ex = pick(want, ctx, used, `${bp.id}:${i}`, full);
    if (!ex) return;
    used.add(ex.id);
    let sets = SETS[want.role][exp];
    if (ex.primary.some((m) => priority.has(m)) && want.role !== 'main') sets += 1;
    if (ctx.phase === 'cut' && exp !== 'beginner' && want.role === 'accessory') sets -= 1;
    if (ex.measure === 'seconds' && sets > 3) sets = 3;
    let rest = REST[want.role];
    if (want.role === 'main' && ex.load === 'external') rest = goal.emphasis === 'strength' ? 180 : exp === 'beginner' ? 120 : 150;
    else if (want.role === 'main' && ex.level >= 3) rest = 120;
    else if (want.role === 'main') rest = 90;
    drafts.push({
      want,
      ex,
      slot: { id: '', exerciseId: ex.id, pattern: ex.pattern, role: want.role, sets: Math.max(2, Math.min(5, sets)), reps: repRange(ex, want.role, ctx), rir: exp === 'beginner' && want.role === 'main' ? 3 : RIR[want.role], restSec: rest },
    });
  });

  const budget = profile.sessionMinutes;
  const minutes = (): number => estimateMinutes(drafts.map((d) => d.slot), 0, budget);
  const backbone = (): number => drafts.filter((d) => d.want.p <= 3).length;

  // 1. Too long: superset the small stuff, 2. drop the least important slots, 3. trim sets.
  if (minutes() > budget) {
    const small = drafts.filter((d) => d.want.role === 'accessory' || d.want.role === 'core');
    for (let i = 0; i + 1 < small.length; i += 2) {
      const tag = String.fromCharCode(65 + i / 2);
      const a = small[i];
      const b = small[i + 1];
      if (a && b) {
        a.slot.superset = tag;
        b.slot.superset = tag;
      }
    }
  }
  while (minutes() > budget && drafts.length > Math.max(MIN_SLOTS, backbone())) {
    const worst = drafts.reduce((m, d) => (d.want.p >= m.want.p ? d : m));
    drafts.splice(drafts.indexOf(worst), 1);
    // A superset partner left alone is no longer a superset.
    for (const d of drafts) if (d.slot.superset && drafts.filter((o) => o.slot.superset === d.slot.superset).length < 2) delete d.slot.superset;
  }
  for (const role of ['accessory', 'core', 'secondary', 'main'] as SlotRole[]) {
    for (const d of drafts) if (minutes() > budget && d.want.role === role && d.slot.sets > 2) d.slot.sets -= 1;
  }
  while (minutes() > budget && drafts.length > MIN_SLOTS) drafts.splice(drafts.indexOf(drafts.reduce((m, d) => (d.want.p >= m.want.p ? d : m))), 1);
  if (minutes() > budget) for (const d of drafts) d.slot.restSec = Math.round((d.slot.restSec * 0.75) / 5) * 5;
  if (minutes() > budget) {
    // Very short sessions: pair everything that is left so the rests do double duty.
    for (const d of drafts) delete d.slot.superset;
    for (let i = 0; i + 1 < drafts.length; i += 2) {
      const tag = String.fromCharCode(65 + i / 2);
      drafts[i]!.slot.superset = tag;
      drafts[i + 1]!.slot.superset = tag;
    }
  }

  if (minutes() > budget) for (const d of drafts) d.slot.restSec = Math.min(d.slot.restSec, 60);

  // Order: big lifts first, then accessories, core last; supersets stay adjacent.
  const roleOrder: Record<SlotRole, number> = { main: 0, secondary: 1, accessory: 2, core: 3, conditioning: 4 };
  const tagOrder = (d: Draft): number => {
    if (!d.slot.superset) return roleOrder[d.want.role] * 10 + 5;
    // A pair sits where its more important member would.
    return Math.min(...drafts.filter((o) => o.slot.superset === d.slot.superset).map((o) => roleOrder[o.want.role])) * 10 + (d.slot.superset.charCodeAt(0) - 64) / 10;
  };
  drafts.sort((a, b) => tagOrder(a) - tagOrder(b) || a.want.p - b.want.p);
  const slots = drafts.map((d, i) => ({ ...d.slot, id: `${bp.id}:${i}` }));
  for (const d of drafts) ctx.usedInProgram.set(d.ex.id, (ctx.usedInProgram.get(d.ex.id) ?? 0) + 1);

  // A short conditioning finisher when there is time and the phase or goal calls for it.
  let finisher: SessionTemplate['finisher'];
  const spare = budget - estimateMinutes(slots, 0, budget);
  if (spare >= 6 && (ctx.phase === 'cut' || goal.emphasis === 'athletic')) {
    const moves = EXERCISES.filter((e) => e.pattern === 'cardio' && e.equipment.length === 0 && e.level <= Math.max(2, MAX_LEVEL[exp] - 1) && (e.met ?? 0) >= 6 && !stressesLimitation(e, profile.limitations));
    const rng = createRng(mixSeed(ctx.seed, bp.id, 'finisher'));
    const chosen = rng.shuffle(moves).slice(0, 3);
    if (chosen.length >= 2) {
      const mins = Math.min(8, Math.floor(spare / 2) * 2);
      finisher = { name: 'Conditioning finisher', detail: `${mins} minutes, 30 s on / 30 s easy: rotate ${chosen.map((e) => e.name.toLowerCase()).join(', ')}.`, minutes: mins };
    }
  }

  const areaSets = new Map<FocusArea, number>();
  for (const d of drafts) for (const m of d.ex.primary) areaSets.set(MUSCLE_INFO[m].area, (areaSets.get(MUSCLE_INFO[m].area) ?? 0) + d.slot.sets);
  const focus = [...areaSets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a]) => FOCUS_INFO[a].label).join(' · ');

  return { id: bp.id, name: bp.name, kind: bp.kind, focus, warmup: buildWarmup(bp.kind, drafts[0]?.ex, ctx), slots, finisher, estMinutes: estimateMinutes(slots, finisher?.minutes ?? 0, budget) };
}

function buildWarmup(kind: SessionKind, first: Exercise | undefined, ctx: Ctx): WarmupStep[] {
  const lim = ctx.profile.limitations;
  const ok = (id: string): Exercise | null => {
    const e = getExercise(id);
    return hasEquipmentFor(e, ctx.profile.equipment) && !stressesLimitation(e, lim) ? e : null;
  };
  const pulse = ok('jumping-jack') ?? ok('step-jack') ?? getExercise('march-in-place');
  const upper = ['arm-circle', 'cat-cow', 'scapular-push-up', 'thread-the-needle', 'open-book'];
  const lower = ['leg-swing', 'worlds-greatest-stretch', 'ankle-rock', 'hip-90-90', 'cat-cow'];
  const ids = kind === 'upper' || kind === 'push' || kind === 'pull' ? upper : kind === 'fullBody' ? ['worlds-greatest-stretch', 'arm-circle', 'leg-swing', 'cat-cow'] : lower;
  const drills = ids.map(ok).filter((e): e is Exercise => e !== null).slice(0, 2);
  const steps: WarmupStep[] = [{ name: pulse.name, detail: 'Easy pace, just enough to feel warm.', seconds: 90 }];
  for (const d of drills) steps.push({ name: d.name, detail: d.unilateral ? '8 slow reps each side.' : '10 slow reps.', seconds: 60 });
  if (first) {
    steps.push({
      name: `Ramp-up: ${first.name}`,
      detail: first.load === 'external' ? 'Two lighter sets (about half, then three-quarters of your working weight) for 5 reps before the first work set.' : 'One easy set at half your usual reps before the first work set.',
    });
  }
  return steps;
}

// ───────────────────────────────────────────────────────────── cardio and habits

const BASE_STEPS: Record<Profile['activity'], number> = { sedentary: 6000, light: 7500, moderate: 8500, active: 10000, veryActive: 10000 };

export function cardioFor(profile: Profile, goal: Goal, phase: PhaseType): CardioPrescription {
  const gentle = profile.limitations.some((l) => l === 'knee' || l === 'ankle' || l === 'hip') || profile.weightKg / (profile.heightCm / 100) ** 2 >= 35;
  const stepsPerDay = Math.min(12000, BASE_STEPS[profile.activity] + (phase === 'cut' ? 1500 : 0));
  let sessionsPerWeek = phase === 'build' ? 1 : 2;
  let minutesPerSession = phase === 'cut' ? 25 : 20;
  if (profile.daysPerWeek >= 5 && phase !== 'cut') sessionsPerWeek = 1;
  let type: CardioPrescription['type'] = 'liss';
  if (goal.emphasis === 'athletic' && !gentle && profile.experience !== 'beginner') {
    type = 'mixed';
    sessionsPerWeek = Math.max(2, sessionsPerWeek);
  }
  if (profile.age >= 65) minutesPerSession = Math.min(minutesPerSession, 20);
  const modes = gentle ? 'walking, cycling or swimming' : 'brisk walking, cycling, rowing or an easy jog';
  const easy = `${minutesPerSession} minutes of ${modes} at a pace where you can still talk`;
  const description =
    type === 'mixed'
      ? `One easy session (${easy}) and one interval session: 8 rounds of 30 s hard, 90 s easy.`
      : `${sessionsPerWeek === 1 ? 'Once' : 'Twice'} a week on non-lifting days: ${easy}. ${phase === 'cut' ? 'It helps with fat loss and is easy to recover from.' : 'It keeps your heart fit without eating into recovery.'}`;
  return { stepsPerDay, sessionsPerWeek, minutesPerSession, type, description };
}

// ───────────────────────────────────────────────────────────── the program

export function weeklySetsOf(sessions: SessionTemplate[], rotation: string[], daysPerWeek: number): Record<Muscle, number> {
  const out = emptyMuscleRecord();
  const factor = rotation.length > 0 ? daysPerWeek / rotation.length : 0;
  for (const id of rotation) {
    const session = sessions.find((s) => s.id === id);
    if (!session) continue;
    for (const slot of session.slots) {
      const ex = getExercise(slot.exerciseId);
      for (const m of ex.primary) out[m] += slot.sets * factor;
      for (const m of ex.secondary) out[m] += slot.sets * 0.5 * factor;
    }
  }
  for (const m of Object.keys(out) as Muscle[]) out[m] = Math.round(out[m] * 2) / 2;
  return out;
}

/** Most weekly sets a muscle is given: more than this adds fatigue faster than it adds growth. */
const WEEKLY_SET_CAP: Record<Experience, number> = { beginner: 18, intermediate: 24, advanced: 28 };
const SHED_ORDER: SlotRole[] = ['accessory', 'core', 'secondary', 'main'];

/** Trims sets where a muscle is hit by so many overlapping lifts that its weekly volume runs away. */
function governVolume(sessions: SessionTemplate[], rotation: string[], profile: Profile, goal: Goal): void {
  const priority = focusMuscles(goal.focus);
  const skip = new Set<Muscle>();
  for (let guard = 0; guard < 80; guard++) {
    const sets = weeklySetsOf(sessions, rotation, profile.daysPerWeek);
    let worst: Muscle | null = null;
    let excess = 0;
    for (const m of Object.keys(sets) as Muscle[]) {
      const over = sets[m] - (WEEKLY_SET_CAP[profile.experience] + (priority.has(m) ? 4 : 0));
      if (!skip.has(m) && over > excess) {
        worst = m;
        excess = over;
      }
    }
    if (!worst) break;
    const muscle: Muscle = worst;
    const slots = sessions.flatMap((s) => s.slots).filter((x) => x.sets > 2 && getExercise(x.exerciseId).primary.includes(muscle));
    slots.sort((a, b) => SHED_ORDER.indexOf(a.role) - SHED_ORDER.indexOf(b.role) || b.sets - a.sets);
    const target = slots[0];
    if (!target) {
      skip.add(muscle);
      continue;
    }
    target.sets -= 1;
  }
  for (const s of sessions) s.estMinutes = estimateMinutes(s.slots, s.finisher?.minutes ?? 0, profile.sessionMinutes);
}

export interface ProgramOptions {
  /** Current step on each progression chain; defaults to the placement from the profile. */
  chainLevels?: Record<string, number>;
  seed?: number;
}

/** Builds a training program fitted to the person's schedule, equipment, level, joints and goal. */
export function buildProgram(profile: Profile, goal: Goal, phase: PhaseType, options: ProgramOptions = {}): Program {
  const seed = options.seed ?? 1;
  const split = SPLITS[profile.daysPerWeek] ?? SPLITS[3]!;
  const ctx: Ctx = {
    profile,
    goal,
    phase,
    chainLevels: options.chainLevels ?? initialChainLevels(profile),
    pool: EXERCISES.filter((e) => e.kind !== 'cardio' && e.kind !== 'mobility' && hasEquipmentFor(e, profile.equipment) && !stressesLimitation(e, profile.limitations)),
    usedInProgram: new Map(),
    seed,
  };
  const sessions = split.rotation.map((id) => buildSession(BLUEPRINTS[id]!, ctx));
  governVolume(sessions, split.rotation, profile, goal);
  const weeklySets = weeklySetsOf(sessions, split.rotation, profile.daysPerWeek);
  const deloadEveryWeeks = Math.max(4, DELOAD_EVERY[profile.experience] - (phase === 'cut' ? 1 : 0));

  const rationale: string[] = [split.why];
  const longest = Math.max(...sessions.map((s) => s.estMinutes));
  rationale.push(`Sessions are built to fit your ${profile.sessionMinutes} minutes (longest: about ${longest}). The most important lifts come first, so a shortened session still counts.`);
  if (profile.equipment.length === 0) rationale.push('No equipment needed: bodyweight progressions get harder as you get stronger, from easier variations up to advanced ones.');
  else if (!profile.equipment.includes('barbell') && !profile.equipment.includes('machines')) rationale.push('Built around the equipment you have, with bodyweight progressions filling the gaps.');
  if (goal.focus.length > 0) rationale.push(`Extra sets go to your priority areas: ${goal.focus.map((f) => FOCUS_INFO[f].label.toLowerCase()).join(', ')}.`);
  if (profile.limitations.length > 0) rationale.push(`Moves that load your ${profile.limitations.map(limitationLabel).join(', ')} heavily are left out and replaced with joint-friendlier options.`);
  if (phase === 'cut') rationale.push('While you lose fat the weights stay heavy, which tells your body to keep its muscle. A few of the smaller sets are dropped because you recover a little slower.');
  if (phase === 'build') rationale.push('While you build muscle, the goal each session is to beat last time by one rep or a little weight. That is what turns the extra food into muscle.');
  rationale.push(`Every ${deloadEveryWeeks}th week is an easy week so that joints and motivation recover before the next push.`);

  return { split: split.id, splitName: split.name, daysPerWeek: profile.daysPerWeek, rotation: split.rotation, sessions, weeklySets, cardio: cardioFor(profile, goal, phase), deloadEveryWeeks, rationale, phaseType: phase, seed };
}

export function limitationLabel(l: Profile['limitations'][number]): string {
  return l === 'lowerBack' ? 'lower back' : `${l}${l === 'neck' || l === 'hip' ? '' : 's'}`;
}

/**
 * Alternatives for a slot: same pattern, same equipment and joint rules, nearest in difficulty first.
 * Used by the "swap exercise" sheet.
 */
export function alternativesFor(exerciseId: string, profile: Profile, chainLevels: Record<string, number>, limit = 8): Exercise[] {
  const current = getExercise(exerciseId);
  return EXERCISES.filter((e) => e.id !== current.id && e.pattern === current.pattern && e.kind !== 'cardio' && e.kind !== 'mobility' && hasEquipmentFor(e, profile.equipment) && !stressesLimitation(e, profile.limitations) && (!e.chain || e.chain.step <= (chainLevels[e.chain.id] ?? 1) + 1) && (e.chain !== undefined || e.level <= MAX_LEVEL[profile.experience] + 1))
    .sort((a, b) => Number(a.improvised ?? false) - Number(b.improvised ?? false) || Math.abs(a.level - current.level) - Math.abs(b.level - current.level) || Number(b.staple ?? false) - Number(a.staple ?? false))
    .slice(0, limit);
}
