import { addDays, diffDays } from './dates';
import { CALORIE_FLOOR, KCAL_PER_KG_FAT, macrosFor, nutritionTargets } from './energy';
import { buildExplanations, currentPhase, phaseWeek, planWeek } from './plan';
import { buildProgram } from './program';
import type { BodyLog, BodyState, CheckIn, DayLog, IsoDate, Macros, NutritionTargets, Plan } from './types';
import { clamp, round, roundTo } from './units';

/** Daily smoothing weight: about a ten-day memory, enough to see through water and salt swings. */
const TREND_ALPHA = 0.18;
const WINDOW_DAYS = 21;
const MIN_WEIGH_INS = 4;
const MIN_SPAN_DAYS = 9;
const MAX_STEP_KCAL = 150;
const MIN_STEP_KCAL = 80;

export interface TrendPoint {
  date: IsoDate;
  weightKg: number;
  trendKg: number;
}

/** Exponentially smoothed body weight. Gaps between weigh-ins are handled by time-aware smoothing. */
export function weightTrend(body: readonly BodyLog[]): TrendPoint[] {
  const out: TrendPoint[] = [];
  let trend: number | null = null;
  let prev: IsoDate | null = null;
  for (const entry of body) {
    if (entry.weightKg === undefined) continue;
    if (trend === null || prev === null) trend = entry.weightKg;
    else {
      const gap = clamp(diffDays(prev, entry.date), 1, 30);
      trend += (1 - (1 - TREND_ALPHA) ** gap) * (entry.weightKg - trend);
    }
    prev = entry.date;
    out.push({ date: entry.date, weightKg: entry.weightKg, trendKg: trend });
  }
  return out;
}

/** The latest smoothed weight, or the fallback when nothing is logged. */
export function currentWeightKg(body: readonly BodyLog[], fallback: number): number {
  const trend = weightTrend(body);
  return trend[trend.length - 1]?.trendKg ?? fallback;
}

export function dayTotals(day: DayLog | undefined): Macros {
  const t: Macros = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  for (const f of day?.foods ?? []) {
    t.kcal += f.kcal;
    t.proteinG += f.proteinG;
    t.carbsG += f.carbsG;
    t.fatG += f.fatG;
  }
  return { kcal: Math.round(t.kcal), proteinG: round(t.proteinG, 1), carbsG: round(t.carbsG, 1), fatG: round(t.fatG, 1) };
}

/** Best estimate of the body right now: the weight trend plus measured or projected body fat. */
export function estimateBody(plan: Plan, body: readonly BodyLog[], today: IsoDate): BodyState {
  const weightKg = currentWeightKg(body, plan.profile.weightKg);
  const measured = [...body].reverse().find((b) => b.bodyFatPct !== undefined && diffDays(b.date, today) <= 30);
  let bodyFatPct: number;
  if (measured?.bodyFatPct !== undefined) bodyFatPct = measured.bodyFatPct;
  else {
    // Assume lean mass is following the projection; the rest of the weight is fat.
    const week = Math.min(planWeek(plan, today), plan.roadmap.weekly.length - 1);
    const lean = plan.roadmap.weekly[week]?.leanKg ?? plan.analysis.leanKg;
    bodyFatPct = clamp((1 - lean / weightKg) * 100, 4, 60);
  }
  const fatKg = (weightKg * bodyFatPct) / 100;
  return { weightKg, bodyFatPct, fatKg, leanKg: weightKg - fatKg };
}

/** Planned weight change for the current phase, % of body weight per week. */
export function plannedRatePct(plan: Plan, weightKg: number): number {
  const phase = currentPhase(plan);
  if (phase.type === 'build') return phase.weeklyRatePct;
  return ((plan.nutrition.deltaKcal * 7) / KCAL_PER_KG_FAT / weightKg) * 100;
}

/** A check-in is due a week after the last one (or after the phase started). */
export function checkInDue(plan: Plan, checkIns: readonly CheckIn[], today: IsoDate): boolean {
  const last = checkIns[checkIns.length - 1]?.date;
  const since = last && diffDays(plan.phaseStartedOn, last) >= 0 ? last : plan.phaseStartedOn;
  return diffDays(since, today) >= 7;
}

export interface CheckInArgs {
  plan: Plan;
  body: readonly BodyLog[];
  days: Readonly<Record<IsoDate, DayLog>>;
  today: IsoDate;
}

/** Compares the real weight trend with the plan and decides what, if anything, to change. */
export function evaluateCheckIn({ plan, body, days, today }: CheckInArgs): CheckIn {
  const phase = currentPhase(plan);
  const sex = plan.profile.sex;
  const kcalBefore = plan.nutrition.kcal;
  const trend = weightTrend(body).filter((p) => diffDays(p.date, today) >= 0);
  const latest = trend[trend.length - 1];
  const windowStart = addDays(today, -WINDOW_DAYS);
  const recent = trend.filter((p) => diffDays(windowStart, p.date) >= 0);
  const base: CheckIn = { date: today, verdict: 'needData', trendKg: latest?.trendKg ?? null, ratePctPerWeek: null, plannedRatePct: round(plannedRatePct(plan, latest?.trendKg ?? plan.profile.weightKg), 2), kcalBefore, kcalAfter: kcalBefore, observedTdee: null, headline: '', detail: '' };
  const isLast = plan.phaseIndex >= plan.roadmap.phases.length - 1;
  const weeksIn = phaseWeek(plan, today);

  // Phases that end on the calendar: diet breaks, recomps and maintenance blocks that have a successor.
  if (!isLast && (phase.type === 'maintain' || phase.type === 'recomp') && weeksIn >= phase.weeks) {
    return { ...base, verdict: 'phaseComplete', headline: `${phase.title} complete`, detail: `That was the planned ${phase.weeks} week${phase.weeks === 1 ? '' : 's'}. Time for the next phase.` };
  }

  const first = recent[0];
  if (!latest || !first || recent.length < MIN_WEIGH_INS || diffDays(first.date, latest.date) < MIN_SPAN_DAYS) {
    const have = recent.length;
    return { ...base, headline: 'Keep weighing in', detail: `FORMA needs at least ${MIN_WEIGH_INS} weigh-ins spread over ${MIN_SPAN_DAYS}+ days to judge the trend (you have ${have} in the last three weeks). Same time of day, ideally after waking. Targets stay as they are.` };
  }

  const spanDays = diffDays(first.date, latest.date);
  // Least-squares slope through the raw weigh-ins: unlike a difference of smoothed values it does not lag.
  const xs = recent.map((p) => diffDays(first.date, p.date));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = recent.reduce((a, p) => a + p.weightKg, 0) / recent.length;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const slope = sxx > 0 ? recent.reduce((a, p, i) => a + ((xs[i] ?? 0) - mx) * (p.weightKg - my), 0) / sxx : 0;
  const deltaKg = slope * spanDays;
  const rate = slope * 7;
  const ratePct = (rate / my) * 100;
  const planned = base.plannedRatePct;
  base.ratePctPerWeek = round(ratePct, 2);

  // Maintenance inferred from what was eaten and what the scale did.
  const logged = Object.values(days).filter((d) => diffDays(first.date, d.date) >= 0 && diffDays(d.date, latest.date) >= 0 && dayTotals(d).kcal >= 800);
  if (logged.length >= Math.min(10, Math.ceil(spanDays * 0.7))) {
    const avg = logged.reduce((sum, d) => sum + dayTotals(d).kcal, 0) / logged.length;
    base.observedTdee = roundTo(avg - (deltaKg * KCAL_PER_KG_FAT) / spanDays, 10);
  }

  if (phase.type === 'cut' && weeksIn >= 2 && latest.trendKg <= phase.end.weightKg + 0.2) {
    return { ...base, verdict: 'phaseComplete', headline: `${phase.title} complete`, detail: `Your trend weight (${round(latest.trendKg, 1)} kg) has reached the phase target of ${round(phase.end.weightKg, 1)} kg.` };
  }
  if (phase.type === 'build' && !isLast && weeksIn >= 8 && (latest.trendKg >= phase.end.weightKg - 0.2 || weeksIn >= Math.ceil(phase.weeks * 1.3))) {
    return { ...base, verdict: 'phaseComplete', headline: `${phase.title} complete`, detail: latest.trendKg >= phase.end.weightKg - 0.2 ? `Your trend weight (${round(latest.trendKg, 1)} kg) has reached the phase target of ${round(phase.end.weightKg, 1)} kg.` : 'This build has run its planned length. Time to move on.' };
  }

  // kcal/day needed to turn the observed rate into the planned one.
  const needed = (((planned - ratePct) / 100) * latest.trendKg * KCAL_PER_KG_FAT) / 7;
  const tolerance = phase.type === 'cut' ? Math.max(0.15, Math.abs(planned) * 0.35) : phase.type === 'build' ? Math.max(0.1, Math.abs(planned) * 0.6) : 0.3;
  const show = `${ratePct >= 0 ? '+' : '−'}${round(Math.abs(ratePct), 2)} % a week (${rate >= 0 ? '+' : '−'}${round(Math.abs(rate), 2)} kg)`;
  if (Math.abs(planned - ratePct) <= tolerance || Math.abs(needed) < MIN_STEP_KCAL) {
    return { ...base, verdict: 'onTrack', headline: 'On track', detail: `Your trend is moving at ${show}, right where the plan wants it (${planned >= 0 ? '+' : '−'}${round(Math.abs(planned), 2)} %). Nothing changes.` };
  }

  const step = roundTo(clamp(needed, -MAX_STEP_KCAL, MAX_STEP_KCAL), 10);
  let kcalAfter = kcalBefore + step;
  const floor = CALORIE_FLOOR[sex];
  const losingFaster = ratePct < planned;
  const verdict: CheckIn['verdict'] = phase.type === 'build' ? (losingFaster ? 'tooSlow' : 'tooFast') : losingFaster ? 'tooFast' : 'tooSlow';
  if (kcalAfter < floor) {
    kcalAfter = floor;
    if (kcalAfter >= kcalBefore) {
      return { ...base, verdict, kcalAfter: kcalBefore, headline: 'Slower than planned', detail: `Your trend is ${show} against a plan of ${round(planned, 2)} %. Calories are already at the minimum FORMA will set, so the lever is movement: add about 2,000 steps a day and check your portions for a week.` };
    }
  }
  const change = kcalAfter - kcalBefore;
  const headline = phase.type === 'build' ? (verdict === 'tooSlow' ? 'Gaining slower than planned' : 'Gaining faster than planned') : phase.type === 'cut' ? (verdict === 'tooSlow' ? 'Losing slower than planned' : 'Losing faster than planned') : 'Weight is drifting';
  const why =
    phase.type === 'recomp' || phase.type === 'maintain'
      ? 'Calories are nudged to bring your weight back to where the plan wants it.'
      : verdict === 'tooFast' && phase.type === 'cut'
      ? 'Losing faster than this costs muscle and energy, so calories come up a little.'
      : verdict === 'tooSlow' && phase.type === 'cut'
        ? 'Your real maintenance is a little lower than the first estimate, so calories come down a little.'
        : verdict === 'tooSlow'
          ? 'Muscle needs a surplus to grow, so calories come up a little.'
          : 'Gaining faster than this mostly adds fat, so calories come down a little.';
  return { ...base, verdict, kcalAfter, headline, detail: `Your trend is ${show}; the plan is ${planned >= 0 ? '+' : '−'}${round(Math.abs(planned), 2)} %. ${why} New target: ${kcalAfter} kcal (${change > 0 ? '+' : '−'}${Math.abs(change)}).` };
}

function retarget(plan: Plan, kcal: number, body: BodyState, observedTdee: number | null): NutritionTargets {
  const phase = currentPhase(plan);
  const macros = macrosFor({ phase: phase.type, kcal, body });
  const tdee = observedTdee ?? plan.nutrition.tdee;
  return { ...plan.nutrition, ...macros, tdee, deltaKcal: kcal - tdee, floorApplied: kcal <= CALORIE_FLOOR[plan.profile.sex], notes: plan.nutrition.notes };
}

/** Returns the plan after a check-in: new calories, or the next phase with fresh targets and training. */
export function applyCheckIn(plan: Plan, checkIn: CheckIn, body: readonly BodyLog[], chainLevels: Record<string, number>): Plan {
  const now = estimateBody(plan, body, checkIn.date);
  if (checkIn.verdict === 'phaseComplete' && plan.phaseIndex < plan.roadmap.phases.length - 1) {
    const before = currentPhase(plan);
    const next: Plan = { ...plan, phaseIndex: plan.phaseIndex + 1, phaseStartedOn: checkIn.date };
    const phase = currentPhase(next);
    const profile = { ...plan.profile, weightKg: round(now.weightKg, 1), bodyFatPct: round(now.bodyFatPct, 1) };
    next.nutrition = nutritionTargets(profile, now, phase.type, plan.goal.pace, plan.target.target.bodyFatPct);
    // Training only changes when the kind of phase does; a diet break keeps the cut's program.
    const breakInvolved = phase.title === 'Diet break' || before.title === 'Diet break';
    if (phase.type !== plan.program.phaseType && !breakInvolved) next.program = buildProgram(plan.profile, plan.goal, phase.type, { seed: plan.program.seed, chainLevels });
    next.habits = { ...plan.habits, stepsPerDay: next.program.cardio.stepsPerDay, waterMl: next.nutrition.waterMl };
    next.explanations = buildExplanations(next);
    return next;
  }
  if (checkIn.kcalAfter === checkIn.kcalBefore && checkIn.observedTdee === null) return plan;
  const next: Plan = { ...plan, nutrition: retarget(plan, checkIn.kcalAfter, now, checkIn.observedTdee) };
  next.explanations = buildExplanations(next);
  return next;
}
