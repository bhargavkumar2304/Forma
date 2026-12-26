import { dayTotals, weightTrend } from './adapt';
import { ffmi } from './body';
import { chainMaxStep } from './chains';
import { addDays, diffDays, startOfWeek } from './dates';
import { CHAINS, findExercise } from './exercises';
import { epley, workSetCount } from './progression';
import { hashString } from './rng';
import type { Achievement, AppState, Attributes, DayLog, DayTargets, IsoDate, LevelInfo, Plan, Quest, WorkoutLog } from './types';
import { clamp } from './units';

// ───────────────────────────────────────────────────────────── levels

/** XP needed to go from `level` to the next one. */
export const xpToNext = (level: number): number => 300 + 120 * (level - 1);

/** Rank names: a figure taking shape, from a blank page to a finished work. */
export const RANKS: ReadonlyArray<{ from: number; title: string }> = [
  { from: 1, title: 'Blank' },
  { from: 3, title: 'Sketch' },
  { from: 6, title: 'Outline' },
  { from: 10, title: 'Draft' },
  { from: 15, title: 'Study' },
  { from: 20, title: 'Relief' },
  { from: 28, title: 'Form' },
  { from: 38, title: 'Sculpture' },
  { from: 50, title: 'Masterwork' },
];

export function rankTitle(level: number): string {
  let title = RANKS[0]?.title ?? '';
  for (const r of RANKS) if (level >= r.from) title = r.title;
  return title;
}

export function levelFor(totalXp: number): LevelInfo {
  let level = 1;
  let left = Math.max(0, Math.floor(totalXp));
  while (left >= xpToNext(level)) {
    left -= xpToNext(level);
    level += 1;
  }
  const need = xpToNext(level);
  return { level, title: rankTitle(level), totalXp: Math.max(0, Math.floor(totalXp)), xpIntoLevel: left, xpForLevel: need, progress: left / need };
}

// ───────────────────────────────────────────────────────────── xp

/** XP for a finished workout: showing up, the work done, and records. */
export function workoutXp(workout: Pick<WorkoutLog, 'exercises' | 'records'>): number {
  return 40 + 4 * Math.min(30, workSetCount(workout)) + 20 * Math.min(3, workout.records?.length ?? 0);
}

export interface DayScore {
  protein: boolean;
  calories: boolean;
  steps: boolean;
  sleep: boolean;
  water: boolean;
  xp: number;
}

export const dayTargets = (plan: Plan): DayTargets => ({ kcal: plan.nutrition.kcal, proteinG: plan.nutrition.proteinG, stepsPerDay: plan.habits.stepsPerDay, waterMl: plan.habits.waterMl });

/** Which daily targets were hit, and the XP they are worth. */
export function scoreDay(day: DayLog | undefined, plan: Plan | null): DayScore {
  const score: DayScore = { protein: false, calories: false, steps: false, sleep: false, water: false, xp: 0 };
  const targets = day?.targets ?? (plan ? dayTargets(plan) : null);
  if (!day || !targets) return score;
  const t = dayTotals(day);
  score.protein = t.proteinG >= targets.proteinG * 0.9;
  score.calories = t.kcal > 0 && Math.abs(t.kcal - targets.kcal) <= targets.kcal * 0.1;
  score.steps = (day.steps ?? 0) >= targets.stepsPerDay;
  score.sleep = (day.sleepHours ?? 0) >= 7;
  score.water = day.waterMl >= targets.waterMl;
  score.xp = (score.protein ? 15 : 0) + (score.calories ? 15 : 0) + (score.steps ? 10 : 0) + (score.sleep ? 5 : 0) + (score.water ? 5 : 0);
  return score;
}

// ───────────────────────────────────────────────────────────── streaks

function sessionsByWeek(workouts: readonly WorkoutLog[]): Map<IsoDate, number> {
  const out = new Map<IsoDate, number>();
  for (const w of workouts) {
    const monday = startOfWeek(w.date);
    out.set(monday, (out.get(monday) ?? 0) + 1);
  }
  return out;
}

/**
 * Weeks in a row with enough sessions. Forgiving on purpose: one missed session a week keeps the
 * streak, and the week in progress never breaks it.
 */
export function weekStreak(workouts: readonly WorkoutLog[], daysPerWeek: number, today: IsoDate): { current: number; best: number } {
  const need = Math.max(1, daysPerWeek - 1);
  const weeks = sessionsByWeek(workouts);
  const first = workouts[0]?.date;
  if (!first) return { current: 0, best: 0 };
  const thisWeek = startOfWeek(today);
  let best = 0;
  let run = 0;
  for (let monday = startOfWeek(first); diffDays(monday, thisWeek) > 0; monday = addDays(monday, 7)) {
    run = (weeks.get(monday) ?? 0) >= need ? run + 1 : 0;
    best = Math.max(best, run);
  }
  if ((weeks.get(thisWeek) ?? 0) >= need) run += 1;
  return { current: run, best: Math.max(best, run) };
}

// ───────────────────────────────────────────────────────────── stats

export interface GameStats {
  workouts: number;
  sets: number;
  records: number;
  streak: number;
  bestStreak: number;
  weighIns: number;
  proteinDays: number;
  calorieDays: number;
  stepDays: number;
  sleepDays: number;
  foodDays: number;
  checkIns: number;
  /** Progress toward the goal weight, 0–1 (1 when there is nothing to change). */
  goalProgress: number;
  /** Change in trend weight in the direction the plan wants, kg. */
  kgTowardGoal: number;
  chainStepsGained: number;
  bestPushups: number;
  bestPullups: number;
  bestPlankSec: number;
  /** Best estimated 1RM over body weight on any press, squat or deadlift pattern. */
  bestRelativeLift: number;
  phasesCompleted: number;
  deloads: number;
  earlySessions: number;
  longestSessionMin: number;
}

export function gameStats(state: AppState, today: IsoDate): GameStats {
  const plan = state.plan;
  const days = Object.values(state.days);
  const scores = days.map((d) => scoreDay(d, plan));
  const trend = weightTrend(state.body);
  const startKg = plan?.profile.weightKg ?? trend[0]?.trendKg ?? 0;
  const nowKg = trend[trend.length - 1]?.trendKg ?? startKg;
  const wantKg = plan ? plan.target.target.weightKg - plan.target.start.weightKg : 0;
  const movedKg = nowKg - startKg;
  const toward = wantKg === 0 ? 0 : Math.sign(wantKg) * movedKg;
  const streak = weekStreak(state.workouts, plan?.profile.daysPerWeek ?? 3, today);
  const weight = nowKg || 70;

  let bestPushups = 0;
  let bestPullups = 0;
  let bestPlankSec = 0;
  let bestRelativeLift = 0;
  for (const w of state.workouts) {
    for (const log of w.exercises) {
      const ex = findExercise(log.exerciseId);
      if (!ex) continue;
      for (const s of log.sets) {
        if (!s.done || s.warmup) continue;
        if (ex.id === 'push-up') bestPushups = Math.max(bestPushups, s.reps ?? 0);
        if (ex.id === 'pull-up' || ex.id === 'chin-up') bestPullups = Math.max(bestPullups, s.reps ?? 0);
        if (ex.id === 'plank') bestPlankSec = Math.max(bestPlankSec, s.seconds ?? 0);
        if (ex.equipment.includes('barbell') && (ex.pattern === 'squat' || ex.pattern === 'hinge' || ex.pattern === 'hPush') && (s.reps ?? 0) <= 12) bestRelativeLift = Math.max(bestRelativeLift, epley(s.weightKg ?? 0, s.reps ?? 0) / weight);
      }
    }
  }
  let chainStepsGained = 0;
  if (plan) {
    for (const chain of CHAINS) {
      const start = planStartLevels(plan)[chain.id] ?? 1;
      chainStepsGained += Math.max(0, (state.chainLevels[chain.id] ?? start) - start);
    }
  }
  return {
    workouts: state.workouts.length,
    sets: state.workouts.reduce((n, w) => n + workSetCount(w), 0),
    records: state.workouts.reduce((n, w) => n + (w.records?.length ?? 0), 0),
    streak: streak.current,
    bestStreak: streak.best,
    weighIns: state.body.filter((b) => b.weightKg !== undefined).length,
    proteinDays: scores.filter((s) => s.protein).length,
    calorieDays: scores.filter((s) => s.calories).length,
    stepDays: scores.filter((s) => s.steps).length,
    sleepDays: scores.filter((s) => s.sleep).length,
    foodDays: days.filter((d) => d.foods.length >= 2).length,
    checkIns: state.checkIns.filter((c) => c.verdict !== 'needData').length,
    goalProgress: wantKg === 0 ? 1 : clamp(toward / Math.abs(wantKg), 0, 1),
    kgTowardGoal: Math.max(0, toward),
    chainStepsGained,
    bestPushups,
    bestPullups,
    bestPlankSec,
    bestRelativeLift,
    phasesCompleted: plan?.phaseIndex ?? 0,
    deloads: state.workouts.filter((w) => w.deload).length,
    earlySessions: state.workouts.filter((w) => new Date(w.startedAt).getHours() < 8).length,
    longestSessionMin: state.workouts.reduce((m, w) => Math.max(m, (w.finishedAt - w.startedAt) / 60000), 0),
  };
}

const startLevelCache = new WeakMap<Plan, Record<string, number>>();
function planStartLevels(plan: Plan): Record<string, number> {
  let levels = startLevelCache.get(plan);
  if (!levels) {
    levels = {};
    const tested = plan.profile.baseline;
    for (const chain of CHAINS) {
      const value = chain.test ? tested[chain.test] : undefined;
      levels[chain.id] = value !== undefined && chain.thresholds ? Math.min(chainMaxStep(chain.id), 1 + chain.thresholds.filter((t) => value >= t).length) : 1;
    }
    startLevelCache.set(plan, levels);
  }
  return levels;
}

// ───────────────────────────────────────────────────────────── achievements

interface Rule extends Achievement {
  /** Progress toward the unlock as [have, need]. */
  measure: (s: GameStats) => [number, number];
}

const a = (id: string, title: string, description: string, tier: Achievement['tier'], category: Achievement['category'], icon: string, measure: Rule['measure']): Rule => ({ id, title, description, tier, category, icon, xp: { bronze: 50, silver: 120, gold: 250, platinum: 500 }[tier], measure });

const RULES: Rule[] = [
  a('first-session', 'First mark', 'Finish your first workout.', 'bronze', 'consistency', 'pencil', (s) => [s.workouts, 1]),
  a('sessions-10', 'Ten sessions', 'Finish 10 workouts.', 'bronze', 'consistency', 'layers', (s) => [s.workouts, 10]),
  a('sessions-25', 'Twenty-five sessions', 'Finish 25 workouts.', 'silver', 'consistency', 'layers', (s) => [s.workouts, 25]),
  a('sessions-50', 'Fifty sessions', 'Finish 50 workouts.', 'silver', 'consistency', 'layers', (s) => [s.workouts, 50]),
  a('sessions-100', 'One hundred sessions', 'Finish 100 workouts.', 'gold', 'consistency', 'layers', (s) => [s.workouts, 100]),
  a('sessions-250', 'Two hundred and fifty', 'Finish 250 workouts.', 'platinum', 'consistency', 'layers', (s) => [s.workouts, 250]),
  a('streak-2', 'Two in a row', 'Hit your sessions two weeks running.', 'bronze', 'consistency', 'flame', (s) => [s.bestStreak, 2]),
  a('streak-4', 'A solid month', 'Hit your sessions four weeks running.', 'silver', 'consistency', 'flame', (s) => [s.bestStreak, 4]),
  a('streak-8', 'Two months straight', 'Hit your sessions eight weeks running.', 'gold', 'consistency', 'flame', (s) => [s.bestStreak, 8]),
  a('streak-12', 'A full quarter', 'Hit your sessions twelve weeks running.', 'gold', 'consistency', 'flame', (s) => [s.bestStreak, 12]),
  a('streak-26', 'Half a year', 'Hit your sessions 26 weeks running.', 'platinum', 'consistency', 'flame', (s) => [s.bestStreak, 26]),
  a('early-5', 'Before the world wakes', 'Start five workouts before 8 am.', 'bronze', 'consistency', 'sunrise', (s) => [s.earlySessions, 5]),
  a('deload-1', 'Smart, not soft', 'Complete an easy-week session as planned.', 'bronze', 'consistency', 'feather', (s) => [s.deloads, 1]),
  a('sets-100', 'One hundred sets', 'Log 100 hard sets.', 'bronze', 'strength', 'dumbbell', (s) => [s.sets, 100]),
  a('sets-500', 'Five hundred sets', 'Log 500 hard sets.', 'silver', 'strength', 'dumbbell', (s) => [s.sets, 500]),
  a('sets-2000', 'Two thousand sets', 'Log 2,000 hard sets.', 'gold', 'strength', 'dumbbell', (s) => [s.sets, 2000]),
  a('pr-1', 'New best', 'Set your first personal record.', 'bronze', 'strength', 'trophy', (s) => [s.records, 1]),
  a('pr-10', 'Ten records', 'Set 10 personal records.', 'silver', 'strength', 'trophy', (s) => [s.records, 10]),
  a('pr-50', 'Fifty records', 'Set 50 personal records.', 'gold', 'strength', 'trophy', (s) => [s.records, 50]),
  a('chain-1', 'Next step', 'Unlock a harder bodyweight variation.', 'bronze', 'strength', 'stairs', (s) => [s.chainStepsGained, 1]),
  a('chain-5', 'Climbing', 'Unlock five harder bodyweight variations.', 'silver', 'strength', 'stairs', (s) => [s.chainStepsGained, 5]),
  a('chain-12', 'Mastery of the body', 'Unlock twelve harder bodyweight variations.', 'gold', 'strength', 'stairs', (s) => [s.chainStepsGained, 12]),
  a('pushups-20', 'Twenty push-ups', 'Do 20 strict push-ups in one set.', 'silver', 'strength', 'arrow-up', (s) => [s.bestPushups, 20]),
  a('pullups-5', 'Five pull-ups', 'Do 5 strict pull-ups or chin-ups in one set.', 'silver', 'strength', 'arrow-up', (s) => [s.bestPullups, 5]),
  a('pullups-12', 'Twelve pull-ups', 'Do 12 strict pull-ups or chin-ups in one set.', 'gold', 'strength', 'arrow-up', (s) => [s.bestPullups, 12]),
  a('plank-120', 'Two-minute plank', 'Hold a plank for two minutes.', 'silver', 'strength', 'timer', (s) => [s.bestPlankSec, 120]),
  a('lift-bw', 'Your own weight', 'Lift an estimated one-rep max equal to your body weight on a barbell lift.', 'silver', 'strength', 'weight', (s) => [Math.round(s.bestRelativeLift * 100), 100]),
  a('lift-1-5bw', 'One and a half', 'Lift an estimated one-rep max of 1.5× your body weight on a barbell lift.', 'gold', 'strength', 'weight', (s) => [Math.round(s.bestRelativeLift * 100), 150]),
  a('weigh-7', 'On the record', 'Log 7 weigh-ins.', 'bronze', 'body', 'scale', (s) => [s.weighIns, 7]),
  a('weigh-30', 'Thirty weigh-ins', 'Log 30 weigh-ins. The trend is now very reliable.', 'silver', 'body', 'scale', (s) => [s.weighIns, 30]),
  a('weigh-100', 'One hundred weigh-ins', 'Log 100 weigh-ins.', 'gold', 'body', 'scale', (s) => [s.weighIns, 100]),
  a('checkin-1', 'First review', 'Complete your first weekly check-in with enough data.', 'bronze', 'body', 'clipboard', (s) => [s.checkIns, 1]),
  a('checkin-8', 'Eight reviews', 'Complete eight weekly check-ins.', 'silver', 'body', 'clipboard', (s) => [s.checkIns, 8]),
  a('toward-2', 'The first two kilos', 'Move your trend weight 2 kg toward your goal.', 'bronze', 'body', 'trending', (s) => [Math.floor(s.kgTowardGoal * 10) / 10, 2]),
  a('toward-5', 'Five kilos', 'Move your trend weight 5 kg toward your goal.', 'silver', 'body', 'trending', (s) => [Math.floor(s.kgTowardGoal * 10) / 10, 5]),
  a('toward-10', 'Ten kilos', 'Move your trend weight 10 kg toward your goal.', 'gold', 'body', 'trending', (s) => [Math.floor(s.kgTowardGoal * 10) / 10, 10]),
  a('protein-7', 'Seven protein days', 'Hit your protein target on 7 days.', 'bronze', 'nutrition', 'egg', (s) => [s.proteinDays, 7]),
  a('protein-30', 'Thirty protein days', 'Hit your protein target on 30 days.', 'silver', 'nutrition', 'egg', (s) => [s.proteinDays, 30]),
  a('protein-100', 'One hundred protein days', 'Hit your protein target on 100 days.', 'gold', 'nutrition', 'egg', (s) => [s.proteinDays, 100]),
  a('calories-14', 'Dialled in', 'Land within 10 % of your calories on 14 days.', 'silver', 'nutrition', 'target', (s) => [s.calorieDays, 14]),
  a('food-30', 'Thirty days logged', 'Log your food on 30 days.', 'silver', 'nutrition', 'notebook', (s) => [s.foodDays, 30]),
  a('steps-14', 'On your feet', 'Hit your step target on 14 days.', 'bronze', 'nutrition', 'footprints', (s) => [s.stepDays, 14]),
  a('steps-60', 'Sixty step days', 'Hit your step target on 60 days.', 'gold', 'nutrition', 'footprints', (s) => [s.stepDays, 60]),
  a('sleep-14', 'Well rested', 'Sleep 7+ hours on 14 nights.', 'bronze', 'nutrition', 'moon', (s) => [s.sleepDays, 14]),
  a('phase-1', 'Phase complete', 'Finish the first phase of your roadmap.', 'silver', 'milestone', 'flag', (s) => [s.phasesCompleted, 1]),
  a('phase-3', 'Three phases', 'Finish three phases of your roadmap.', 'gold', 'milestone', 'flag', (s) => [s.phasesCompleted, 3]),
  a('halfway', 'Halfway there', 'Cover half the distance to your goal weight.', 'gold', 'milestone', 'milestone', (s) => [Math.floor(s.goalProgress * 100), 50]),
];

export const ACHIEVEMENTS: readonly Achievement[] = RULES.map(({ measure: _measure, ...rest }) => rest);
const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));

export function findAchievement(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((x) => x.id === id);
}

export interface AchievementStatus extends Achievement {
  unlockedOn: IsoDate | null;
  have: number;
  need: number;
  progress: number;
}

export function achievementStatuses(state: AppState, today: IsoDate): AchievementStatus[] {
  const stats = gameStats(state, today);
  return RULES.map(({ measure, ...rest }) => {
    const [have, need] = measure(stats);
    return { ...rest, unlockedOn: state.game.achievements[rest.id] ?? null, have: Math.min(have, need), need, progress: clamp(have / need, 0, 1) };
  });
}

/** Ids earned by the current data but not yet recorded as unlocked. */
export function newAchievements(state: AppState, today: IsoDate): string[] {
  const stats = gameStats(state, today);
  // "Halfway" only means something once there is a goal to move toward and a first check on progress.
  return RULES.filter((r) => {
    if (state.game.achievements[r.id]) return false;
    if (r.id === 'halfway' && (stats.weighIns < 4 || stats.kgTowardGoal < 0.5)) return false;
    const [have, need] = r.measure(stats);
    return have >= need;
  }).map((r) => r.id);
}

// ───────────────────────────────────────────────────────────── quests

const QUEST_XP = { sessions: 60, protein: 50, bonus: 40 } as const;
type BonusKind = 'weigh' | 'steps' | 'record' | 'sleep' | 'log';
const BONUS: BonusKind[] = ['weigh', 'steps', 'record', 'sleep', 'log'];

/** Three quests for the week that contains `today`. Deterministic for a given week. */
export function weeklyQuests(state: AppState, today: IsoDate): Quest[] {
  const plan = state.plan;
  const monday = startOfWeek(today);
  const inWeek = (date: IsoDate): boolean => diffDays(monday, date) >= 0 && diffDays(monday, date) < 7;
  const sessions = state.workouts.filter((w) => inWeek(w.date));
  const days = Object.values(state.days).filter((d) => inWeek(d.date));
  const scores = days.map((d) => scoreDay(d, plan));
  const target = plan?.profile.daysPerWeek ?? 3;
  const quest = (id: string, title: string, description: string, progress: number, goal: number, xp: number): Quest => ({ id, title, description, progress: Math.min(progress, goal), target: goal, xp, done: progress >= goal });
  const out: Quest[] = [
    quest('sessions', 'Show up', `Finish ${target} workouts this week.`, sessions.length, target, QUEST_XP.sessions),
    quest('protein', 'Feed the work', 'Hit your protein target on 5 days.', scores.filter((s) => s.protein).length, 5, QUEST_XP.protein),
  ];
  const kind = BONUS[hashString(monday) % BONUS.length] ?? 'weigh';
  if (kind === 'weigh') out.push(quest('bonus-weigh', 'Know your trend', 'Weigh in on 4 days.', state.body.filter((b) => inWeek(b.date) && b.weightKg !== undefined).length, 4, QUEST_XP.bonus));
  else if (kind === 'steps') out.push(quest('bonus-steps', 'Keep moving', 'Hit your step target on 5 days.', scores.filter((s) => s.steps).length, 5, QUEST_XP.bonus));
  else if (kind === 'record') out.push(quest('bonus-record', 'Beat yourself', 'Set a personal record.', sessions.reduce((n, w) => n + (w.records?.length ?? 0), 0), 1, QUEST_XP.bonus));
  else if (kind === 'sleep') out.push(quest('bonus-sleep', 'Recover', 'Sleep 7+ hours on 5 nights.', scores.filter((s) => s.sleep).length, 5, QUEST_XP.bonus));
  else out.push(quest('bonus-log', 'Eyes open', 'Log your food on 5 days.', days.filter((d) => d.foods.length >= 2).length, 5, QUEST_XP.bonus));
  return out;
}

const questXpById = (id: string): number => (id === 'sessions' ? QUEST_XP.sessions : id === 'protein' ? QUEST_XP.protein : id.startsWith('bonus-') ? QUEST_XP.bonus : 0);

/** Quests of the current week that are complete but not yet recorded as paid. */
export function unpaidQuests(state: AppState, today: IsoDate): Quest[] {
  const paid = state.game.questsPaid[startOfWeek(today)] ?? [];
  return weeklyQuests(state, today).filter((q) => q.done && !paid.includes(q.id));
}

// ───────────────────────────────────────────────────────────── totals

/** Total XP, re-derived from the record so that it can never drift or be paid twice. */
export function totalXp(state: AppState): number {
  let xp = 0;
  for (const w of state.workouts) xp += w.xp ?? workoutXp(w);
  for (const d of Object.values(state.days)) xp += scoreDay(d, state.plan).xp;
  for (const id of Object.keys(state.game.achievements)) xp += RULE_BY_ID.get(id)?.xp ?? 0;
  for (const ids of Object.values(state.game.questsPaid)) for (const id of ids) xp += questXpById(id);
  return xp;
}

// ───────────────────────────────────────────────────────────── attributes

/** Six scores from 0 to 100, each computed from what was actually logged. */
export function attributes(state: AppState, today: IsoDate): Attributes {
  const plan = state.plan;
  if (!plan) return { strength: 0, muscle: 0, conditioning: 0, consistency: 0, nutrition: 0, recovery: 0 };
  const stats = gameStats(state, today);
  const since = (n: number) => (date: IsoDate): boolean => diffDays(date, today) >= 0 && diffDays(date, today) < n;
  const last14 = Object.values(state.days).filter((d) => since(14)(d.date));
  const scores = last14.map((d) => scoreDay(d, plan));
  const share = (n: number, of: number): number => (of > 0 ? n / of : 0);

  // Strength: the better of relative barbell strength and progress up the bodyweight chains.
  const levels = CHAINS.map((c) => ((state.chainLevels[c.id] ?? 1) - 1) / Math.max(1, chainMaxStep(c.id) - 1));
  const chainScore = (levels.reduce((x, y) => x + y, 0) / Math.max(1, levels.length)) * 100;
  const liftScore = clamp((stats.bestRelativeLift - 0.4) / 1.6, 0, 1) * 100;
  // Without a barbell or a chain to climb, every record still counts as proof of getting stronger.
  const strength = Math.max(chainScore, liftScore, Math.min(60, stats.records * 0.8));

  const trend = weightTrend(state.body);
  const weight = trend[trend.length - 1]?.trendKg ?? plan.profile.weightKg;
  const lean = plan.analysis.leanKg + Math.max(0, weight - plan.profile.weightKg) * 0.4;
  const [low, high] = plan.profile.sex === 'male' ? [17, 25] : [13.5, 21.5];
  const muscle = clamp((ffmi(lean, plan.profile.heightCm) - low) / (high - low), 0, 1) * 100;

  const stepDays = last14.filter((d) => d.steps !== null);
  const avgSteps = stepDays.length > 0 ? stepDays.reduce((n, d) => n + (d.steps ?? 0), 0) / stepDays.length : 0;
  const recent = state.workouts.filter((w) => since(28)(w.date)).length;
  const consistency = clamp(share(recent, plan.profile.daysPerWeek * 4), 0, 1) * 100;
  const conditioning = clamp(avgSteps / 10000, 0, 1) * 60 + (consistency / 100) * 40;
  const nutrition = (share(scores.filter((s) => s.protein).length, 14) * 0.5 + share(scores.filter((s) => s.calories).length, 14) * 0.5) * 100;
  const sleepDays = last14.filter((d) => d.sleepHours !== null);
  const avgSleep = sleepDays.length > 0 ? sleepDays.reduce((n, d) => n + (d.sleepHours ?? 0), 0) / sleepDays.length : 0;
  const recovery = sleepDays.length === 0 ? 0 : clamp((avgSleep - 4.5) / 3.5, 0, 1) * 80 + share(scores.filter((s) => s.water).length, 14) * 20;

  const r = (v: number): number => Math.round(clamp(v, 0, 100));
  return { strength: r(strength), muscle: r(muscle), conditioning: r(conditioning), consistency: r(consistency), nutrition: r(nutrition), recovery: r(recovery) };
}
