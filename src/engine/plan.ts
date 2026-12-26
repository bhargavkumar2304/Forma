import { analyzeBody, resolveGoal } from './body';
import { initialChainLevels } from './chains';
import { addDays, diffDays, startOfWeek, weekdayOf, weeksBetween } from './dates';
import { buildProgram } from './program';
import { chooseRoadmap } from './roadmap';
import type { Explanation, Goal, Habits, IsoDate, Phase, Plan, Profile, SessionTemplate, Weekday, WorkoutLog } from './types';
import { round } from './units';

export interface CreatePlanArgs {
  profile: Profile;
  goal: Goal;
  /** First day of the plan. */
  today: IsoDate;
  /** Epoch ms, for the record only. */
  now: number;
  seed?: number;
  chainLevels?: Record<string, number>;
}

/** Everything in one object: where you are, where you are going, how long it takes and what to do. */
export function createPlan(args: CreatePlanArgs): Plan {
  const { profile, today, now } = args;
  const seed = args.seed ?? 1;
  const analysis = analyzeBody(profile);
  const target = resolveGoal(profile, args.goal);
  const { roadmap, pace } = chooseRoadmap(profile, args.goal);
  const goal: Goal = { ...args.goal, pace };
  const first = roadmap.phases[0];
  if (!first) throw new Error('Roadmap has no phases');
  const program = buildProgram(profile, goal, first.type, { seed, chainLevels: args.chainLevels ?? initialChainLevels(profile) });
  const habits: Habits = { stepsPerDay: program.cardio.stepsPerDay, sleepHours: 8, waterMl: first.nutrition.waterMl };
  const plan: Plan = { id: `plan-${now}`, createdAt: now, startDate: today, profile, goal, analysis, target, roadmap, phaseIndex: 0, phaseStartedOn: today, nutrition: first.nutrition, program, habits, explanations: [] };
  plan.explanations = buildExplanations(plan);
  return plan;
}

export function currentPhase(plan: Plan): Phase {
  const phase = plan.roadmap.phases[Math.min(plan.phaseIndex, plan.roadmap.phases.length - 1)];
  if (!phase) throw new Error('Plan has no phases');
  return phase;
}

/** Whole weeks since the plan began (0 in the first week). */
export const planWeek = (plan: Plan, today: IsoDate): number => Math.max(0, weeksBetween(plan.startDate, today));
/** Whole weeks into the current phase. */
export const phaseWeek = (plan: Plan, today: IsoDate): number => Math.max(0, weeksBetween(plan.phaseStartedOn, today));

/** Every Nth week of a phase is a deload. Diet breaks and the first weeks never are. */
export function isDeloadWeek(plan: Plan, today: IsoDate): boolean {
  const n = plan.program.deloadEveryWeeks;
  const week = phaseWeek(plan, today) + 1;
  return n > 0 && week >= n && week % n === 0;
}

export function sessionAt(plan: Plan, rotationIndex: number): SessionTemplate {
  const rotation = plan.program.rotation;
  const id = rotation[((rotationIndex % rotation.length) + rotation.length) % rotation.length];
  const session = plan.program.sessions.find((s) => s.id === id) ?? plan.program.sessions[0];
  if (!session) throw new Error('Program has no sessions');
  return session;
}

export interface DayPlan {
  date: IsoDate;
  weekday: Weekday;
  /** done: trained that day · train: a session is planned · missed: a planned day went by · rest. */
  kind: 'done' | 'train' | 'missed' | 'rest';
  /** The planned (or, for done days, the performed) session. */
  session?: SessionTemplate;
  workout?: WorkoutLog;
  isToday: boolean;
}

/**
 * Monday-to-Sunday view of the current week. Sessions are a queue, not a calendar: a missed day does
 * not skip a workout, the next training day simply picks up where you left off.
 */
export function weekSchedule(args: { plan: Plan; workouts: readonly WorkoutLog[]; rotationIndex: number }, today: IsoDate): DayPlan[] {
  const { plan, workouts } = args;
  const monday = startOfWeek(today);
  let idx = args.rotationIndex;
  const out: DayPlan[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    const weekday = weekdayOf(date);
    const workout = workouts.find((w) => w.date === date);
    const planned = plan.profile.weekdays.includes(weekday);
    const rel = diffDays(today, date);
    const day: DayPlan = { date, weekday, kind: 'rest', isToday: rel === 0 };
    if (workout) {
      day.kind = 'done';
      day.workout = workout;
      const s = plan.program.sessions.find((x) => x.id === workout.sessionId);
      if (s) day.session = s;
    } else if (planned && rel < 0) day.kind = 'missed';
    else if (planned) {
      day.kind = 'train';
      day.session = sessionAt(plan, idx);
      idx += 1;
    }
    out.push(day);
  }
  return out;
}

/** The next day (after today) with a planned session, within two weeks. */
export function nextTrainingDay(plan: Plan, today: IsoDate): IsoDate | null {
  for (let i = 1; i <= 14; i++) {
    const date = addDays(today, i);
    if (plan.profile.weekdays.includes(weekdayOf(date))) return date;
  }
  return null;
}

/** Projected calendar date of a roadmap week. */
export const dateOfWeek = (plan: Plan, week: number): IsoDate => addDays(plan.startDate, week * 7);

const kg = (v: number): string => `${round(v, 1)} kg`;
const PHASE_NOUN: Record<Phase['type'], string> = { cut: 'losing fat', build: 'building muscle', recomp: 'reshaping', maintain: 'maintaining' };

/** Short, honest "why" texts for every number in the plan. */
export function buildExplanations(plan: Plan): Explanation[] {
  const { profile, goal, nutrition: n, program, target, roadmap, analysis } = plan;
  const phase = currentPhase(plan);
  const lean = analysis.leanKg;
  const out: Explanation[] = [];
  const months = Math.max(1, Math.round(roadmap.totalWeeks / 4.345));

  out.push({
    id: 'goal',
    title: 'Where you are going',
    body: `You are at ${kg(target.start.weightKg)} and about ${round(target.start.bodyFatPct, 1)} % body fat. The target is about ${kg(target.target.weightKg)} at ${round(target.target.bodyFatPct, 1)} %: ${target.fatChangeKg < -0.5 ? `${kg(-target.fatChangeKg)} less fat` : 'the same fat mass'}${target.leanChangeKg > 0.3 ? ` and ${kg(target.leanChangeKg)} more lean mass` : ''}. ${roadmap.totalWeeks === 0 ? 'You are already there, so the plan is about holding it.' : roadmap.reachesGoal ? `At safe rates that takes about ${months} month${months === 1 ? '' : 's'}.` : 'That is a multi-year project, so the roadmap covers the first leg.'} Body-fat numbers are estimates: the trend matters more than any single value.`,
    refs: ['gallagher2000', 'kouri1995'],
  });
  out.push({
    id: 'calories',
    title: `Why ${n.kcal} kcal`,
    body: `Your body burns roughly ${n.tdee} kcal a day: about ${n.bmr} at rest (average of two equations), scaled for your daily life, plus training. ${n.deltaKcal < -30 ? `Eating ${-n.deltaKcal} below that loses about ${kg((-n.deltaKcal * 7) / 7700)} a week, a pace that protects muscle.` : n.deltaKcal > 30 ? `Eating ${n.deltaKcal} above that gives muscle the material to grow without piling on fat.` : 'Eating right at that level holds your weight steady.'}${n.floorApplied ? ' The target is held at the minimum FORMA will go.' : ''} This is a starting estimate: after two weeks of weigh-ins FORMA corrects it from your real trend.`,
    refs: ['mifflin1990', 'katch', 'hall2008', 'garthe2011'],
  });
  out.push({
    id: 'protein',
    title: `Why ${n.proteinG} g protein`,
    body: `That is ${round(n.proteinG / lean, 1)} g per kg of lean mass (${round(n.proteinG / profile.weightKg, 1)} g per kg of body weight). ${phase.type === 'cut' ? 'While losing fat, higher protein is the best-supported way to keep muscle and stay full.' : 'It is the range where studies stop finding extra muscle gain from more protein.'} Fat is set to at least ${n.fatG} g for hormones and health, and carbohydrate (${n.carbsG} g) takes the rest to fuel training.`,
    refs: ['morton2018', 'helms2014protein', 'helms2014prep'],
  });
  out.push({
    id: 'phases',
    title: `${plan.phaseIndex === 0 ? 'Why you start with' : 'Why you are now'} ${PHASE_NOUN[phase.type]}`,
    body: `${phase.rationale} ${roadmap.phases.length > 2 ? 'Later phases follow from where each one leaves you, and FORMA moves you on when your real numbers get there, not when the calendar says so.' : ''}`.trim(),
    refs: phase.type === 'cut' ? ['helms2014prep', 'byrne2018', 'trexler2014'] : phase.type === 'recomp' ? ['barakat2020', 'murphy2022'] : ['iraki2019'],
  });
  out.push({
    id: 'training',
    title: `Why ${program.splitName.toLowerCase()}`,
    body: `${program.rationale[0] ?? ''} Training each muscle about twice a week with enough hard sets is what drives growth; the exact split matters much less than showing up. Most sets stop when you could do only one to three more reps: close enough to count, not so close that you cannot recover.`,
    refs: ['schoenfeld2016frequency', 'schoenfeld2017volume', 'refalo2023'],
  });
  out.push({
    id: 'progression',
    title: 'How the plan gets harder',
    body: `Each exercise has a rep range. Add reps until every set reaches the top, then the weight goes up and you start again at the bottom. Bodyweight moves work the same way, except that topping out unlocks a harder variation. ${goal.emphasis === 'strength' ? 'Main lifts use lower reps because strength is specific to heavy loads.' : 'Muscle grows across a wide range of reps as long as sets are hard, so ranges are chosen for joint comfort and time.'}`,
    refs: ['schoenfeld2021reps', 'zourdos2016'],
  });
  out.push({
    id: 'deload',
    title: `Why every ${program.deloadEveryWeeks}th week is lighter`,
    body: 'Fatigue builds up more slowly than fitness shows. A planned easy week (fewer sets, a little lighter) lets joints and motivation recover so that the next block starts fresh instead of stale.',
    refs: ['bell2023'],
  });
  out.push({
    id: 'movement',
    title: `Why ${plan.habits.stepsPerDay.toLocaleString('en-US')} steps`,
    body: `Daily walking burns more energy across a week than the workouts do, costs almost nothing in recovery, and is strongly linked with living longer. ${program.cardio.description}`,
    refs: ['paluch2022', 'bull2020'],
  });
  out.push({
    id: 'sleep',
    title: 'Why sleep is part of the plan',
    body: 'Adults need at least seven hours. Short sleep raises hunger, lowers training quality and shifts weight loss away from fat and toward muscle. It is the cheapest performance aid there is.',
    refs: ['watson2015'],
  });
  return out;
}
