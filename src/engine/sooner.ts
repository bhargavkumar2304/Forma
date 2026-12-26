import { planWeek } from './plan';
import { addDays } from './dates';
import { chooseRoadmap } from './roadmap';
import type { BodyState, Goal, IsoDate, Plan, Profile } from './types';
import { round } from './units';

export interface SoonerOption {
  id: 'update' | 'pace' | 'most' | 'half';
  profile: Profile;
  goal: Goal;
  weeks: number;
  date: IsoDate;
  /** Weeks earlier than the plan as it stands; null when that plan has no goal date. */
  savedWeeks: number | null;
  /** Muscle still to add from today. */
  muscleKg: number;
}

/** An option has to be worth the change. */
const MIN_SAVED_WEEKS = 4;
const MIN_MUSCLE_KG = 2;

/** Honest ways to reach a goal sooner from today's body: a better route, a faster safe pace, or a nearer first goal. */
export function soonerOptions(plan: Plan, body: BodyState, today: IsoDate): SoonerOption[] {
  const left = plan.roadmap.totalWeeks - planWeek(plan, today);
  if (plan.roadmap.reachesGoal && left <= MIN_SAVED_WEEKS) return [];
  const profile: Profile = { ...plan.profile, weightKg: round(body.weightKg, 1), bodyFatPct: round(body.bodyFatPct, 1), leanCeilingKg: plan.analysis.potential.ceilingLeanKg };
  const muscle = Math.max(0, plan.target.target.leanKg - body.leanKg);
  const goalFor = (share: number, pace = plan.goal.pace): Goal => ({ ...plan.goal, archetype: 'custom', targetBodyFatPct: plan.target.target.bodyFatPct, targetLeanGainKg: round(muscle * share, 1), pace });
  const before = plan.roadmap.reachesGoal ? left : null;
  /** Each option has to beat the plan and every option above it. */
  let shortest = before ?? Infinity;
  const out: SoonerOption[] = [];
  const offer = (id: SoonerOption['id'], goal: Goal): void => {
    const { roadmap, pace } = chooseRoadmap(profile, goal);
    if (!roadmap.reachesGoal || roadmap.totalWeeks === 0 || shortest - roadmap.totalWeeks < MIN_SAVED_WEEKS) return;
    shortest = roadmap.totalWeeks;
    out.push({ id, profile, goal: { ...goal, pace }, weeks: roadmap.totalWeeks, date: addDays(today, roadmap.totalWeeks * 7), savedWeeks: before === null ? null : before - roadmap.totalWeeks, muscleKg: goal.targetLeanGainKg });
  };
  offer('update', goalFor(1));
  if (plan.goal.pace !== 'aggressive') offer('pace', goalFor(1, 'aggressive'));
  if (muscle >= MIN_MUSCLE_KG) {
    offer('most', goalFor(0.75));
    offer('half', goalFor(0.5));
  }
  return out;
}
