import { CHAINS, chainExercises, hasEquipmentFor, stressesLimitation } from './exercises';
import type { EquipmentId, Exercise, Experience, Limitation, Profile } from './types';

/** Highest exercise level a person is offered by default. */
export const MAX_LEVEL: Record<Experience, number> = { beginner: 2, intermediate: 3, advanced: 5 };

export function chainMaxStep(chainId: string): number {
  return chainExercises(chainId).reduce((m, e) => Math.max(m, e.chain?.step ?? 0), 0);
}

/**
 * Where a new user starts on every bodyweight progression: from their self-test where one exists
 * (max push-ups, pull-ups, squats, plank), otherwise from training experience.
 */
export function initialChainLevels(profile: Pick<Profile, 'experience' | 'baseline'>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const chain of CHAINS) {
    const exercises = chainExercises(chain.id);
    const max = chainMaxStep(chain.id);
    const tested = chain.test ? profile.baseline[chain.test] : undefined;
    let step: number;
    if (tested !== undefined && chain.thresholds) {
      step = 1 + chain.thresholds.filter((t) => tested >= t).length;
    } else {
      if (profile.experience === 'beginner') step = max >= 4 ? 2 : 1;
      else if (profile.experience === 'intermediate') step = Math.round(max * 0.5);
      else step = Math.round(max * 0.7);
      // Without a test, never start someone on a move beyond their experience band.
      const cap = MAX_LEVEL[profile.experience];
      while (step > 1 && !exercises.some((e) => e.chain?.step === step && e.level <= cap)) step -= 1;
    }
    out[chain.id] = Math.min(Math.max(1, step), max);
  }
  return out;
}

/**
 * The exercises a user can actually do at (or nearest below) a chain step with their equipment and joints.
 * Returns the step that was resolved, which may be lower than asked when a step needs gear they lack.
 */
export function resolveChainStep(chainId: string, step: number, equipment: readonly EquipmentId[], limitations: readonly Limitation[] = []): { step: number; exercises: Exercise[] } | null {
  const all = chainExercises(chainId).filter((e) => hasEquipmentFor(e, equipment) && !stressesLimitation(e, limitations));
  for (let s = Math.min(step, chainMaxStep(chainId)); s >= 1; s--) {
    const at = all.filter((e) => e.chain?.step === s);
    if (at.length > 0) return { step: s, exercises: at };
  }
  return null;
}

/** The next harder step the user can do with their equipment and joints, or null at the top. */
export function nextChainStep(chainId: string, step: number, equipment: readonly EquipmentId[], limitations: readonly Limitation[] = []): { step: number; exercises: Exercise[] } | null {
  const all = chainExercises(chainId).filter((e) => hasEquipmentFor(e, equipment) && !stressesLimitation(e, limitations));
  const max = chainMaxStep(chainId);
  for (let s = step + 1; s <= max; s++) {
    const at = all.filter((e) => e.chain?.step === s);
    if (at.length > 0) return { step: s, exercises: at };
  }
  return null;
}
