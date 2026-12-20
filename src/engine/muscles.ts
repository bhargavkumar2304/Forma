import type { FocusArea, Muscle } from './types';

export const MUSCLES: readonly Muscle[] = [
  'chest',
  'frontDelts',
  'sideDelts',
  'rearDelts',
  'biceps',
  'triceps',
  'forearms',
  'lats',
  'upperBack',
  'traps',
  'lowerBack',
  'abs',
  'obliques',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
] as const;

export const FOCUS_AREAS: readonly FocusArea[] = ['chest', 'back', 'shoulders', 'arms', 'core', 'glutes', 'legs'] as const;

export interface MuscleInfo {
  label: string;
  /** Three-to-five letter tag for dense charts. */
  short: string;
  area: FocusArea;
  /** Which side of the body shows it best on the muscle map. */
  view: 'front' | 'back';
}

export const MUSCLE_INFO: Record<Muscle, MuscleInfo> = {
  chest: { label: 'Chest', short: 'CHEST', area: 'chest', view: 'front' },
  frontDelts: { label: 'Front delts', short: 'F-DLT', area: 'shoulders', view: 'front' },
  sideDelts: { label: 'Side delts', short: 'S-DLT', area: 'shoulders', view: 'front' },
  rearDelts: { label: 'Rear delts', short: 'R-DLT', area: 'shoulders', view: 'back' },
  biceps: { label: 'Biceps', short: 'BICEP', area: 'arms', view: 'front' },
  triceps: { label: 'Triceps', short: 'TRICP', area: 'arms', view: 'back' },
  forearms: { label: 'Forearms', short: 'F-ARM', area: 'arms', view: 'front' },
  lats: { label: 'Lats', short: 'LATS', area: 'back', view: 'back' },
  upperBack: { label: 'Upper back', short: 'U-BCK', area: 'back', view: 'back' },
  traps: { label: 'Traps', short: 'TRAPS', area: 'back', view: 'back' },
  lowerBack: { label: 'Lower back', short: 'L-BCK', area: 'core', view: 'back' },
  abs: { label: 'Abs', short: 'ABS', area: 'core', view: 'front' },
  obliques: { label: 'Obliques', short: 'OBLQ', area: 'core', view: 'front' },
  glutes: { label: 'Glutes', short: 'GLUTE', area: 'glutes', view: 'back' },
  quads: { label: 'Quads', short: 'QUADS', area: 'legs', view: 'front' },
  hamstrings: { label: 'Hamstrings', short: 'HAMS', area: 'legs', view: 'back' },
  adductors: { label: 'Adductors', short: 'ADD', area: 'legs', view: 'front' },
  calves: { label: 'Calves', short: 'CALF', area: 'legs', view: 'back' },
};

export const FOCUS_INFO: Record<FocusArea, { label: string; muscles: Muscle[] }> = {
  chest: { label: 'Chest', muscles: ['chest'] },
  back: { label: 'Back', muscles: ['lats', 'upperBack', 'traps'] },
  shoulders: { label: 'Shoulders', muscles: ['sideDelts', 'rearDelts', 'frontDelts'] },
  arms: { label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  core: { label: 'Core', muscles: ['abs', 'obliques', 'lowerBack'] },
  glutes: { label: 'Glutes', muscles: ['glutes'] },
  legs: { label: 'Legs', muscles: ['quads', 'hamstrings', 'adductors', 'calves'] },
};

/** A zero-filled per-muscle record, handy for accumulating volume. */
export function emptyMuscleRecord(): Record<Muscle, number> {
  const out = {} as Record<Muscle, number>;
  for (const m of MUSCLES) out[m] = 0;
  return out;
}
