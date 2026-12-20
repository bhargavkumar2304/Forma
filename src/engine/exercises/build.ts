import type { EquipmentId, Exercise, ExerciseKind, Muscle, Pattern } from '../types';

type Extra = Partial<Omit<Exercise, 'id' | 'name' | 'pattern' | 'kind' | 'level' | 'primary' | 'secondary' | 'equipment' | 'cues' | 'mistakes'>>;

/**
 * Compact constructor for library entries. Defaults: counted in reps; loaded externally when it needs
 * equipment, otherwise bodyweight. Anything else goes in `extra`.
 */
export function ex(
  id: string,
  name: string,
  pattern: Pattern,
  kind: ExerciseKind,
  level: Exercise['level'],
  primary: Muscle[],
  secondary: Muscle[],
  equipment: EquipmentId[],
  cues: string[],
  mistakes: string[],
  extra: Extra = {},
): Exercise {
  return {
    id,
    name,
    pattern,
    kind,
    level,
    primary,
    secondary,
    equipment,
    measure: 'reps',
    load: equipment.length > 0 ? 'external' : 'bodyweight',
    cues,
    mistakes,
    ...extra,
  };
}
