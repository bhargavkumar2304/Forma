import { MUSCLES } from '../muscles';
import type { ChainMeta, EquipmentId, Exercise, ExerciseKind, Limitation, Pattern } from '../types';

/**
 * Structural rules every exercise entry must satisfy. Returns human-readable problems (empty = valid).
 * The library tests run this over each category file and over the merged library.
 */

const EQUIPMENT: readonly EquipmentId[] = ['bands', 'pullupBar', 'dipStation', 'rings', 'dumbbells', 'kettlebell', 'bench', 'barbell', 'rack', 'cable', 'machines'];
const LIMITATIONS: readonly Limitation[] = ['shoulder', 'elbow', 'wrist', 'lowerBack', 'hip', 'knee', 'ankle', 'neck'];

const PATTERN_KINDS: Record<Pattern, readonly ExerciseKind[]> = {
  hPush: ['compound'],
  vPush: ['compound'],
  hPull: ['compound'],
  vPull: ['compound', 'isolation'],
  squat: ['compound'],
  lunge: ['compound'],
  hinge: ['compound'],
  bridge: ['compound', 'isolation'],
  kneeFlex: ['isolation', 'compound'],
  kneeExt: ['isolation'],
  calf: ['isolation'],
  hipAbd: ['isolation'],
  fly: ['isolation'],
  lateralRaise: ['isolation'],
  rearDelt: ['isolation'],
  curl: ['isolation'],
  triceps: ['isolation', 'compound'],
  shrug: ['isolation'],
  grip: ['isolation'],
  coreFlex: ['core'],
  coreStab: ['core'],
  coreRot: ['core'],
  backExt: ['core'],
  cardio: ['cardio'],
  mobility: ['mobility'],
};

export const PATTERNS = Object.keys(PATTERN_KINDS) as Pattern[];

function validateOne(ex: Exercise, chains: ReadonlyMap<string, ChainMeta>): string[] {
  const out: string[] = [];
  const bad = (msg: string): void => {
    out.push(`${ex.id || '(no id)'}: ${msg}`);
  };

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ex.id)) bad('id must be kebab-case');
  if (ex.name.trim().length < 3) bad('name too short');
  if (ex.name !== ex.name.trim()) bad('name has stray whitespace');

  const kinds = PATTERN_KINDS[ex.pattern];
  if (!kinds) bad(`unknown pattern ${String(ex.pattern)}`);
  else if (!kinds.includes(ex.kind)) bad(`kind '${ex.kind}' does not fit pattern '${ex.pattern}' (allowed: ${kinds.join(', ')})`);

  if (ex.kind !== 'mobility' && ex.kind !== 'cardio') {
    if (ex.primary.length < 1 || ex.primary.length > 3) bad('needs 1–3 primary muscles');
  }
  for (const m of [...ex.primary, ...ex.secondary]) if (!MUSCLES.includes(m)) bad(`unknown muscle '${m}'`);
  if (new Set([...ex.primary, ...ex.secondary]).size !== ex.primary.length + ex.secondary.length) bad('a muscle is listed twice across primary/secondary');

  for (const e of ex.equipment) if (!EQUIPMENT.includes(e)) bad(`unknown equipment '${e}'`);
  if (new Set(ex.equipment).size !== ex.equipment.length) bad('duplicate equipment');
  if (ex.improvised && ex.equipment.length > 0) bad('improvised moves must need no real equipment');
  if (ex.improvised && !ex.gear) bad('improvised moves must describe their household gear');

  if (![1, 2, 3, 4, 5].includes(ex.level)) bad('level must be 1–5');
  for (const s of ex.stress ?? []) if (!LIMITATIONS.includes(s)) bad(`unknown stress '${s}'`);

  if (ex.load === 'external') {
    if (ex.equipment.length === 0 && !ex.improvised) bad("load 'external' needs equipment (or improvised gear)");
    if (ex.measure === 'reps' && !ex.improvised && (ex.startLoad === undefined || ex.startLoad <= 0 || ex.startLoad > 1.5)) bad('external rep exercises need startLoad in (0, 1.5]');
  } else if (ex.startLoad !== undefined) {
    bad('startLoad only applies to external loads');
  }
  if (ex.perHand && ex.load !== 'external') bad('perHand only applies to external loads');
  if (ex.bwFactor !== undefined && (ex.bwFactor <= 0 || ex.bwFactor > 1.2)) bad('bwFactor must be in (0, 1.2]');
  if (ex.load === 'assisted' && ex.equipment.length === 0) bad('assisted moves need the assisting equipment');

  if (ex.range) {
    const [lo, hi] = ex.range;
    if (!(lo > 0 && hi >= lo)) bad('range must be [low, high] with 0 < low <= high');
    if (ex.measure === 'reps' && hi > 60) bad('rep range upper bound is implausible');
    if (ex.measure === 'seconds' && hi > 1800) bad('seconds range upper bound is implausible');
  }
  if (ex.measure === 'seconds' && !ex.range && ex.kind !== 'cardio' && ex.kind !== 'mobility') bad('timed strength/core moves need an explicit seconds range');

  if (ex.kind === 'cardio' && (ex.met === undefined || ex.met < 2 || ex.met > 16)) bad('cardio needs a MET value between 2 and 16');
  if (ex.kind !== 'cardio' && ex.met !== undefined) bad('met only applies to cardio');

  if (ex.cues.length < 2 || ex.cues.length > 4) bad('needs 2–4 cues');
  if (ex.mistakes.length < 2 || ex.mistakes.length > 3) bad('needs 2–3 mistakes');
  for (const c of ex.cues) if (c.length < 12 || c.length > 140) bad(`cue length out of bounds: "${c}"`);
  for (const m of ex.mistakes) {
    if (!/^[^:]{4,80}: .{8,140}$/.test(m)) bad(`mistake must read "mistake: fix": "${m}"`);
  }

  if (ex.chain) {
    const meta = chains.get(ex.chain.id);
    if (!meta) bad(`chain '${ex.chain.id}' has no ChainMeta`);
    else if (meta.pattern !== ex.pattern) bad(`chain '${ex.chain.id}' is for pattern '${meta.pattern}', exercise is '${ex.pattern}'`);
    if (!Number.isInteger(ex.chain.step) || ex.chain.step < 1) bad('chain.step must be a positive integer');
    if (ex.load === 'external') bad('externally loaded moves do not belong on a bodyweight chain');
  }
  return out;
}

export function validateExercises(exercises: readonly Exercise[], chainMetas: readonly ChainMeta[]): string[] {
  const problems: string[] = [];
  const chains = new Map<string, ChainMeta>();
  for (const c of chainMetas) {
    if (chains.has(c.id)) problems.push(`chain '${c.id}' is defined twice`);
    chains.set(c.id, c);
    if (c.graduateAt <= 0) problems.push(`chain '${c.id}': graduateAt must be positive`);
    if (c.thresholds) {
      if (!c.test) problems.push(`chain '${c.id}': thresholds need a test`);
      for (let i = 1; i < c.thresholds.length; i++) {
        if ((c.thresholds[i] as number) <= (c.thresholds[i - 1] as number)) problems.push(`chain '${c.id}': thresholds must ascend`);
      }
    }
  }

  const ids = new Set<string>();
  const names = new Set<string>();
  for (const ex of exercises) {
    if (ids.has(ex.id)) problems.push(`${ex.id}: duplicate id`);
    ids.add(ex.id);
    const key = ex.name.toLowerCase();
    if (names.has(key)) problems.push(`${ex.id}: duplicate name '${ex.name}'`);
    names.add(key);
    problems.push(...validateOne(ex, chains));
  }

  // Every chain must be used, start at step 1 and have no gaps.
  for (const c of chainMetas) {
    const steps = exercises.filter((e) => e.chain?.id === c.id).map((e) => (e.chain as { step: number }).step);
    if (steps.length < 2) {
      problems.push(`chain '${c.id}' needs at least two exercises`);
      continue;
    }
    const max = Math.max(...steps);
    for (let s = 1; s <= max; s++) if (!steps.includes(s)) problems.push(`chain '${c.id}' is missing step ${s}`);
    if (c.thresholds && c.thresholds.length > max - 1) problems.push(`chain '${c.id}' has more thresholds than steps`);
  }
  return problems;
}
