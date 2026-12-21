import type { Profile } from './types';

/** A sensible default person for tests and demos; override what matters. */
export function makeProfile(over: Partial<Profile> = {}): Profile {
  const base: Profile = {
    name: 'Alex',
    sex: 'male',
    age: 30,
    heightCm: 178,
    weightKg: 82,
    bodyFatPct: 22,
    bodyFatSource: 'visual',
    experience: 'beginner',
    activity: 'light',
    daysPerWeek: 3,
    weekdays: [0, 2, 4],
    sessionMinutes: 45,
    equipment: [],
    limitations: [],
    diet: 'omnivore',
    mealsPerDay: 3,
    baseline: {},
  };
  const merged = { ...base, ...over };
  if (over.daysPerWeek !== undefined && over.weekdays === undefined) {
    const patterns: Record<number, Profile['weekdays']> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
    merged.weekdays = patterns[over.daysPerWeek] ?? base.weekdays;
  }
  return merged;
}
