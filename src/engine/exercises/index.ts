import type { ChainMeta, EquipmentId, Exercise, Limitation, Pattern } from '../types';
import { CORE_CHAINS, CORE_EXERCISES } from './core';
import { LEGS_CHAINS, LEGS_EXERCISES } from './legs';
import { PULL_CHAINS, PULL_EXERCISES } from './pull';
import { PUSH_CHAINS, PUSH_EXERCISES } from './push';

/** The whole exercise library. */
export const EXERCISES: readonly Exercise[] = [...PUSH_EXERCISES, ...PULL_EXERCISES, ...LEGS_EXERCISES, ...CORE_EXERCISES];

export const CHAINS: readonly ChainMeta[] = [...PUSH_CHAINS, ...PULL_CHAINS, ...LEGS_CHAINS, ...CORE_CHAINS];

const BY_ID = new Map<string, Exercise>(EXERCISES.map((e) => [e.id, e]));
const CHAIN_BY_ID = new Map<string, ChainMeta>(CHAINS.map((c) => [c.id, c]));

export function findExercise(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

/** Like findExercise but throws on an unknown id — use where the id comes from our own data. */
export function getExercise(id: string): Exercise {
  const ex = BY_ID.get(id);
  if (!ex) throw new Error(`Unknown exercise '${id}'`);
  return ex;
}

export function getChain(id: string): ChainMeta | undefined {
  return CHAIN_BY_ID.get(id);
}

/** Exercises of a chain, easiest first (ties keep library order). */
export function chainExercises(chainId: string): Exercise[] {
  return EXERCISES.filter((e) => e.chain?.id === chainId).sort((a, b) => (a.chain?.step ?? 0) - (b.chain?.step ?? 0));
}

/** True when the user owns everything the exercise needs. */
export function hasEquipmentFor(ex: Exercise, equipment: readonly EquipmentId[]): boolean {
  return ex.equipment.every((e) => equipment.includes(e));
}

/** True when the exercise heavily loads a joint the user flagged. */
export function stressesLimitation(ex: Exercise, limitations: readonly Limitation[]): boolean {
  return (ex.stress ?? []).some((s) => limitations.includes(s));
}

export function exercisesByPattern(pattern: Pattern): Exercise[] {
  return EXERCISES.filter((e) => e.pattern === pattern);
}

/** Everything the user can do with what they have. */
export function availableExercises(equipment: readonly EquipmentId[]): Exercise[] {
  return EXERCISES.filter((e) => hasEquipmentFor(e, equipment));
}
