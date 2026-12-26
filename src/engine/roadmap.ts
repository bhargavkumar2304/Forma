import { BAND_LABEL, HEALTHY_BMI_MIN, POTENTIAL_K, TARGET_BODY_FAT_LIMITS, analyzeBody, bmi, bodyFatBand, composition, fromMasses, resolveGoal } from './body';
import { KCAL_PER_KG_FAT, KCAL_PER_KG_LEAN, SURPLUS_STORED_SHARE, estimateTdee, nutritionTargets, phaseCalories } from './energy';
import type { BodyState, Experience, Goal, Milestone, Pace, Phase, PhaseType, Profile, ProjectionPoint, Roadmap, Sex } from './types';
import { round } from './units';

/** Three years: beyond this a projection is fiction, so the roadmap covers the first leg and says so. */
export const HORIZON_WEEKS = 156;
const WEEKS_PER_MONTH = 4.345;
const MAX_PHASES = 14;
/** Stop a lean build and trim once body fat reaches this (or target + 4, if higher). */
const BULK_CEILING: Record<Sex, number> = { male: 17, female: 27 };
/** Fewer switches between building and trimming save weeks, so a faster pace may build this much further (body-fat points) first. */
const CEILING_LIFTS: Record<Pace, readonly number[]> = { relaxed: [0], steady: [0, 1], aggressive: [0, 1, 2, 3] };
/** A less usual route has to save at least this many weeks. */
const WORTH_WEEKS = 3;
/** Near the healthy minimum weight there is no room to trim: keep building until this far above it, or to the higher ceiling. */
const TRIM_ROOM_KG = 2.5;
const LIGHT_CEILING: Record<Sex, number> = { male: 22, female: 32 };
/** Lean enough to start building. */
const LEAN_ENOUGH: Record<Sex, number> = { male: 14, female: 23 };
/** Share of the potential lean-gain rate realised at maintenance (Barakat 2020: recomposition works best for novices). */
const RECOMP_GAIN: Record<Experience, number> = { beginner: 0.6, intermediate: 0.35, advanced: 0.15 };
/** Novices and people carrying more fat still gain muscle in a deficit (Murphy & Koehler 2022: large deficits blunt it). */
const CUT_GAIN_BODY_FAT: Record<Sex, { beginner: number; intermediate: number }> = { male: { beginner: 15, intermediate: 18 }, female: { beginner: 24, intermediate: 27 } };
/** Share of weight lost that is lean tissue when no muscle is being gained. */
const LEAN_LOSS_SHARE: Record<Pace, number> = { relaxed: 0.05, steady: 0.08, aggressive: 0.14 };
const VERY_LEAN: Record<Sex, number> = { male: 12, female: 20 };
const VERY_LEAN_EXTRA_LOSS = 0.05;
/** Diet breaks (Byrne 2018, Trexler 2014): a maintenance week after this many deficit weeks. */
const DIET_BREAK_EVERY = 10;
const DIET_BREAK_MIN_REMAINING = 3;
const MIN_BUILD_WEEKS = 12;
const MAX_RECOMP_WEEKS = 24;
const FINAL_MAINTAIN_WEEKS = 4;
const BF_TOLERANCE = 0.5;
const LEAN_TOLERANCE = 0.7;

export function describePhase(type: PhaseType): { title: string; blurb: string } {
  switch (type) {
    case 'cut':
      return { title: 'Lose fat', blurb: 'Eat a little less than you burn, with plenty of protein and hard training: lose fat, keep muscle.' };
    case 'build':
      return { title: 'Build muscle', blurb: 'Eat a little more than you burn and keep getting stronger: add muscle with as little fat as possible.' };
    case 'recomp':
      return { title: 'Reshape', blurb: 'Eat about what you burn and train hard: trade fat for muscle at the same weight.' };
    case 'maintain':
      return { title: 'Maintain', blurb: 'Eat what you burn, keep training, let the new shape settle.' };
  }
}

export interface StepContext {
  profile: Profile;
  pace: Pace;
  ceilingLeanKg: number;
  targetBodyFatPct: number;
}

/** Advances the body by one week in a phase. Returns the new state and the calorie change applied. */
export function stepWeek(state: BodyState, phase: PhaseType, ctx: StepContext): { next: BodyState; deltaKcal: number } {
  const { profile, pace } = ctx;
  const tdee = estimateTdee(profile, state);
  const decision = phaseCalories({ phase, tdee, body: state, sex: profile.sex, experience: profile.experience, pace, targetBodyFatPct: ctx.targetBodyFatPct });
  const delta = decision.deltaKcal;
  const weeklyPotential = (Math.max(0, ctx.ceilingLeanKg - state.leanKg) * POTENTIAL_K) / WEEKS_PER_MONTH;
  let dLean = 0;
  let dFat = 0;

  if (phase === 'build') {
    const stored = Math.max(0, SURPLUS_STORED_SHARE * 7 * delta);
    dLean = Math.min(weeklyPotential, stored / KCAL_PER_KG_LEAN);
    dFat = Math.max(0, (stored - KCAL_PER_KG_LEAN * dLean) / KCAL_PER_KG_FAT);
  } else if (phase === 'recomp') {
    dLean = weeklyPotential * RECOMP_GAIN[profile.experience];
    dFat = (7 * delta - KCAL_PER_KG_LEAN * dLean) / KCAL_PER_KG_FAT;
  } else if (phase === 'cut') {
    const gates = CUT_GAIN_BODY_FAT[profile.sex];
    let gainFactor = 0;
    if (profile.experience === 'beginner') gainFactor = state.bodyFatPct >= gates.beginner ? 0.35 : 0.15;
    else if (profile.experience === 'intermediate') gainFactor = state.bodyFatPct >= gates.intermediate ? 0.1 : 0;
    if (gainFactor > 0) {
      dLean = weeklyPotential * gainFactor;
      dFat = (7 * delta - KCAL_PER_KG_LEAN * dLean) / KCAL_PER_KG_FAT;
    } else {
      const f = LEAN_LOSS_SHARE[pace] + (state.bodyFatPct < VERY_LEAN[profile.sex] ? VERY_LEAN_EXTRA_LOSS : 0);
      const dWeight = (7 * delta) / (KCAL_PER_KG_FAT * (1 - f) + KCAL_PER_KG_LEAN * f);
      dLean = f * dWeight;
      dFat = (1 - f) * dWeight;
    }
  }

  const leanKg = state.leanKg + dLean;
  // Fat never falls below what the safe minimum body fat allows at this lean mass.
  const minBf = TARGET_BODY_FAT_LIMITS[profile.sex].min;
  const minFat = (leanKg * minBf) / (100 - minBf);
  const fatKg = Math.max(dFat < 0 ? Math.min(state.fatKg, minFat) : 0, state.fatKg + dFat);
  return { next: fromMasses(leanKg, fatKg), deltaKcal: delta };
}

interface Draft {
  type: PhaseType;
  dietBreak: boolean;
  startWeek: number;
  weeks: number;
  start: BodyState;
  end: BodyState;
  exit: string;
  rationale: string;
}

const fmtKg = (kg: number): string => `${round(kg, 1)} kg`;
const fmtPct = (p: number): string => `${round(p, 1)} %`;

interface Route {
  ceilingLift: number;
  reshapeFirst: boolean;
}

/**
 * Builds the whole plan over time: which phase when, how long, and the projected body each week.
 * Tries every sensible order of phases and keeps the shortest that reaches the goal. The weekly rates of
 * fat loss and muscle gain, and all safety limits, are the same on every route.
 */
export function buildRoadmap(profile: Profile, goal: Goal): Roadmap {
  const { target } = resolveGoal(profile, goal);
  const missing = (r: Roadmap): number => {
    const end = r.weekly[r.totalWeeks];
    return end ? Math.max(0, target.leanKg - end.leanKg) + Math.max(0, end.bodyFatPct - target.bodyFatPct) / 2 : Infinity;
  };
  let best = buildRoute(profile, goal, { ceilingLift: 0, reshapeFirst: true });
  for (const reshapeFirst of [true, false]) {
    for (const ceilingLift of CEILING_LIFTS[goal.pace]) {
      if (reshapeFirst && ceilingLift === 0) continue;
      const r = buildRoute(profile, goal, { ceilingLift, reshapeFirst });
      const better = r.reachesGoal !== best.reachesGoal ? r.reachesGoal : r.reachesGoal ? r.totalWeeks <= best.totalWeeks - WORTH_WEEKS : missing(r) < missing(best) - 0.5;
      if (better) best = r;
    }
  }
  return best;
}

/**
 * The roadmap for the chosen pace, or for a gentler one when that arrives sooner: fat lost too fast
 * takes muscle with it, which then has to be built again.
 */
export function chooseRoadmap(profile: Profile, goal: Goal): { roadmap: Roadmap; pace: Pace } {
  let best = { roadmap: buildRoadmap(profile, goal), pace: goal.pace };
  const gentler: Pace[] = goal.pace === 'aggressive' ? ['steady', 'relaxed'] : goal.pace === 'steady' ? ['relaxed'] : [];
  for (const pace of gentler) {
    const roadmap = buildRoadmap(profile, { ...goal, pace });
    if (roadmap.reachesGoal && (!best.roadmap.reachesGoal || roadmap.totalWeeks <= best.roadmap.totalWeeks - WORTH_WEEKS)) best = { roadmap, pace };
  }
  if (best.pace !== goal.pace) {
    const note = `This plan uses the ${best.pace} pace because it gets you there sooner: losing fat faster would cost muscle that you then have to rebuild.`;
    best = { ...best, roadmap: { ...best.roadmap, warnings: [...best.roadmap.warnings, note] } };
  }
  return best;
}

function buildRoute(profile: Profile, goal: Goal, route: Route): Roadmap {
  const target = resolveGoal(profile, goal);
  const analysis = analyzeBody(profile);
  const sex = profile.sex;
  const tBf = target.target.bodyFatPct;
  const tLean = target.target.leanKg;
  const ceiling = Math.max(BULK_CEILING[sex], tBf + 4) + route.ceilingLift;
  const buildFloor = Math.min(Math.max(LEAN_ENOUGH[sex], tBf), ceiling - route.ceilingLift - 3);
  const minWeightKg = HEALTHY_BMI_MIN * (profile.heightCm / 100) ** 2;
  const startsUnderweight = bmi(profile.weightKg, profile.heightCm) < HEALTHY_BMI_MIN;
  const ctx: StepContext = { profile, pace: goal.pace, ceilingLeanKg: analysis.potential.ceilingLeanKg, targetBodyFatPct: tBf };
  const warnings: string[] = target.adjusted ? [...target.notes] : [];
  if (startsUnderweight) warnings.push('You are starting below a healthy weight for your height, so the plan builds first and never takes you under a healthy weight.');

  let state: BodyState = composition(profile.weightKg, profile.bodyFatPct);
  let week = 0;
  const drafts: Draft[] = [];
  const points: BodyState[] = [state];
  let stalled = false;
  let floorHit = false;
  let healthyFloorHit = false;
  /** Trimming ran into the healthy minimum weight with muscle still to add: build next. */
  let buildNext = false;

  const reached = (s: BodyState): boolean => s.bodyFatPct <= tBf + BF_TOLERANCE && s.leanKg >= tLean - LEAN_TOLERANCE;
  const realPhases = (): number => drafts.filter((d) => !d.dietBreak).length;

  const decide = (s: BodyState): { type: PhaseType; cutTo: number } | null => {
    const needFat = s.bodyFatPct > tBf + 0.3;
    const needLean = tLean - s.leanKg > 0.4;
    if (reached(s) && !(needFat && needLean)) return null;
    if (!needFat && !needLean) return null;
    const underweight = s.weightKg < minWeightKg + 0.5;
    if (!needLean) return underweight ? null : { type: 'cut', cutTo: tBf };
    if (buildNext || underweight || s.bodyFatPct <= buildFloor + 1) return { type: 'build', cutTo: tBf };
    if (route.reshapeFirst && profile.experience === 'beginner' && drafts.length === 0 && s.bodyFatPct <= buildFloor + 6) return { type: 'recomp', cutTo: buildFloor };
    return { type: 'cut', cutTo: buildFloor };
  };

  /** The cut to pick back up after a diet break. */
  let resume: { type: PhaseType; cutTo: number } | null = null;
  while (week < HORIZON_WEEKS && realPhases() < MAX_PHASES && !stalled) {
    const choice: { type: PhaseType; cutTo: number } | null = resume ?? decide(state);
    resume = null;
    buildNext = false;
    if (!choice) break;
    const type: PhaseType = choice.type;
    const cutTo: number = choice.cutTo;
    const start = state;
    const startWeek = week;
    let deficitWeeks = 0;
    let needsBreak = false;

    while (week < HORIZON_WEEKS) {
      const inPhase = week - startWeek;
      if (type === 'cut' && state.bodyFatPct <= cutTo) break;
      if (type === 'build' && (state.leanKg >= tLean + 0.3 || (inPhase >= MIN_BUILD_WEEKS && state.bodyFatPct >= (state.weightKg < minWeightKg + TRIM_ROOM_KG ? Math.max(ceiling, LIGHT_CEILING[sex]) : ceiling)))) break;
      if (type === 'recomp' && (inPhase >= MAX_RECOMP_WEEKS || state.bodyFatPct <= buildFloor || tLean - state.leanKg <= 0)) break;

      const { next, deltaKcal } = stepWeek(state, type, ctx);
      if (type === 'cut') {
        if (next.weightKg < minWeightKg) {
          if (tLean - state.leanKg > 0.4) buildNext = true;
          else healthyFloorHit = true;
          break;
        }
        const lost = state.fatKg - next.fatKg;
        if (deltaKcal > -40 || lost < 0.02) {
          stalled = true;
          warnings.push('Your maintenance calories are already close to the safe minimum, so fat loss from food alone would be very slow. Adding daily walking is the lever that works here.');
          break;
        }
        const goalFat = (next.leanKg * cutTo) / (100 - cutTo);
        const remainingWeeks = (next.fatKg - goalFat) / lost;
        if (deficitWeeks + 1 >= DIET_BREAK_EVERY && remainingWeeks >= DIET_BREAK_MIN_REMAINING) needsBreak = true;
        if (phaseCalories({ phase: 'cut', tdee: estimateTdee(profile, state), body: state, sex, experience: profile.experience, pace: goal.pace }).floorApplied) floorHit = true;
      }
      state = next;
      week += 1;
      deficitWeeks += 1;
      points.push(state);
      if (needsBreak) break;
    }

    if (week > startWeek) {
      drafts.push({ type, dietBreak: false, startWeek, weeks: week - startWeek, start, end: state, ...explain(type, start, cutTo, { tBf, tLean, ceiling, buildFloor, profile }) });
    }
    if (needsBreak && week < HORIZON_WEEKS) {
      drafts.push({
        type: 'maintain',
        dietBreak: true,
        startWeek: week,
        weeks: 1,
        start: state,
        end: state,
        exit: 'One week, then back to losing fat',
        rationale: 'A week of eating as much as you burn. It restores training energy, eases hunger and makes the next stretch of fat loss far easier to stick to.',
      });
      week += 1;
      points.push(state);
      resume = { type, cutTo };
    }
    if ((week === startWeek && !buildNext) || healthyFloorHit) break;
  }

  const reachesGoal = !stalled && (reached(state) || decide(state) === null);
  const totalWeeks = week;
  if (reachesGoal) {
    drafts.push({
      type: 'maintain',
      dietBreak: false,
      startWeek: week,
      weeks: FINAL_MAINTAIN_WEEKS,
      start: state,
      end: state,
      exit: 'Ongoing',
      rationale: drafts.length === 0 ? 'You are already at this goal. Eat as much as you burn, keep training, and set a new target when you are ready.' : 'Goal reached. Bring calories up to what you burn over a couple of weeks and keep training: this is where the new shape becomes your normal.',
    });
    for (let i = 0; i < FINAL_MAINTAIN_WEEKS; i++) points.push(state);
  } else if (healthyFloorHit) {
    warnings.push(`The plan stops at ${fmtKg(state.weightKg)}, the bottom of the healthy weight range for your height, instead of going lower.`);
  } else if (!stalled) {
    warnings.push(`This is a multi-year goal. The roadmap covers the first ${Math.round(totalWeeks / 4.345)} months and gets you to about ${fmtKg(state.weightKg)} at ${fmtPct(state.bodyFatPct)} body fat; FORMA re-plans the rest from your real progress.`);
  }
  if (floorHit) warnings.push('Part of the fat loss runs at the minimum safe calories. Extra steps, not less food, are how to speed it up.');

  for (let i = drafts.length - 1; i > 0; i--) {
    const a = drafts[i - 1];
    const b = drafts[i];
    if (a && b && a.type === b.type && !a.dietBreak && !b.dietBreak) {
      a.weeks += b.weeks;
      a.end = b.end;
      drafts.splice(i, 1);
    }
  }
  // A run of cuts (with diet breaks between) is one stretch of dieting: describe every part of it by where the run really ends.
  for (let i = 0; i < drafts.length; i++) {
    const d = drafts[i];
    if (!d || d.type !== 'cut') continue;
    let last = i;
    while (last + 1 < drafts.length && (drafts[last + 1]?.type === 'cut' || drafts[last + 1]?.dietBreak)) last += 1;
    while (drafts[last]?.type !== 'cut') last -= 1;
    const endBf = drafts[last]?.end.bodyFatPct ?? d.end.bodyFatPct;
    const thenBuilds = drafts.slice(last + 1).some((x) => x.type === 'build' || x.type === 'recomp');
    const to = !thenBuilds && endBf <= tBf + 0.5 ? tBf : Math.round(endBf);
    Object.assign(d, explain('cut', d.start, thenBuilds ? to : Math.min(to, tBf), { tBf: thenBuilds ? tBf : Math.max(tBf, to), tLean, ceiling, buildFloor, profile }));
    d.exit = `Until body fat reaches ${fmtPct(to)}`;
  }
  // Titles: number a kind only when it occurs more than once.
  const counts: Record<PhaseType, number> = { cut: 0, build: 0, recomp: 0, maintain: 0 };
  for (const d of drafts) if (!d.dietBreak) counts[d.type] += 1;
  const seen: Record<PhaseType, number> = { cut: 0, build: 0, recomp: 0, maintain: 0 };
  const phases: Phase[] = drafts.map((d, i) => {
    let title = describePhase(d.type).title;
    if (d.dietBreak) title = 'Diet break';
    else {
      seen[d.type] += 1;
      if (counts[d.type] > 1) title = `${title} ${seen[d.type]}`;
    }
    return {
      id: `p${i + 1}`,
      type: d.type,
      title,
      startWeek: d.startWeek,
      weeks: d.weeks,
      start: d.start,
      end: d.end,
      nutrition: nutritionTargets(profile, d.start, d.type, goal.pace, tBf),
      weeklyRatePct: d.weeks > 0 ? ((d.end.weightKg - d.start.weightKg) / d.weeks / d.start.weightKg) * 100 : 0,
      rationale: d.rationale,
      exit: d.exit,
    };
  });

  const weekly: ProjectionPoint[] = points.map((p, w) => {
    const owner = phases.find((ph) => w >= ph.startWeek && w < ph.startWeek + ph.weeks) ?? phases[phases.length - 1];
    return { ...p, week: w, phaseId: owner ? owner.id : 'p1' };
  });

  return { phases, weekly, totalWeeks, reachesGoal, milestones: buildMilestones(weekly, sex, totalWeeks, reachesGoal, target.target), warnings };
}

function explain(
  type: PhaseType,
  start: BodyState,
  cutTo: number,
  k: { tBf: number; tLean: number; ceiling: number; buildFloor: number; profile: Profile },
): { exit: string; rationale: string } {
  if (type === 'cut') {
    const final = cutTo <= k.tBf + 0.01;
    return {
      exit: `Until body fat reaches ${fmtPct(cutTo)}`,
      rationale: final
        ? `You are at ${fmtPct(start.bodyFatPct)} body fat and the goal is ${fmtPct(k.tBf)}. Eating a little less than you burn, with plenty of protein and hard training, takes the fat off while keeping the muscle you have.`
        : `At ${fmtPct(start.bodyFatPct)} body fat, getting leaner first makes the building phase that follows cleaner: muscle gained from ${fmtPct(cutTo)} shows, and there is room to eat more.`,
    };
  }
  if (type === 'build') {
    return {
      exit: `Until you have added ${fmtKg(Math.max(0, k.tLean - start.leanKg))} of lean mass, or body fat reaches ${fmtPct(k.ceiling)}`,
      rationale: `You are lean enough (${fmtPct(start.bodyFatPct)}) to build. A little extra food lets the plan add muscle at the fastest rate your experience allows and stops before fat gain gets ahead of it.`,
    };
  }
  if (type === 'recomp') {
    return {
      exit: `Until body fat reaches ${fmtPct(k.buildFloor)}, or 24 weeks`,
      rationale: 'New lifters can lose fat and gain muscle at the same time. Eating about what you burn, with plenty of protein, lets you do both while you learn the lifts, with no hard dieting.',
    };
  }
  return { exit: 'Ongoing', rationale: describePhase('maintain').blurb };
}

function buildMilestones(weekly: ProjectionPoint[], sex: Sex, totalWeeks: number, reachesGoal: boolean, goal: BodyState): Milestone[] {
  const out: Milestone[] = [];
  const first = weekly[0];
  if (!first || totalWeeks === 0) return reachesGoal ? [{ week: 0, title: 'Goal reached', detail: 'You are already there.' }] : [];
  const change = (p: ProjectionPoint): string => {
    const dw = p.weightKg - first.weightKg;
    const dbf = p.bodyFatPct - first.bodyFatPct;
    return `About ${fmtKg(p.weightKg)} (${dw >= 0 ? '+' : '−'}${round(Math.abs(dw), 1)} kg) at ${fmtPct(p.bodyFatPct)} body fat (${dbf >= 0 ? '+' : '−'}${round(Math.abs(dbf), 1)} points).`;
  };
  for (const w of [4, 8, 12]) {
    const p = weekly[w];
    if (p && w < totalWeeks) out.push({ week: w, title: `Week ${w} check`, detail: change(p) });
  }
  let band = bodyFatBand(sex, first.bodyFatPct);
  for (const p of weekly) {
    if (p.week === 0 || p.week > totalWeeks) continue;
    const b = bodyFatBand(sex, p.bodyFatPct);
    if (b !== band && p.bodyFatPct < first.bodyFatPct) {
      out.push({ week: p.week, title: `Into the ${BAND_LABEL[b].toLowerCase()} range`, detail: `Body fat crosses into the ${BAND_LABEL[b].toLowerCase()} band at about ${fmtPct(p.bodyFatPct)}.` });
    }
    band = b;
  }
  const fatToLose = first.fatKg - goal.fatKg;
  const leanToGain = goal.leanKg - first.leanKg;
  const half = weekly.find((p) => p.week > 0 && p.week <= totalWeeks && (fatToLose > 1 ? first.fatKg - p.fatKg >= fatToLose / 2 : leanToGain > 0.5 && p.leanKg - first.leanKg >= leanToGain / 2));
  if (half) out.push({ week: half.week, title: 'Halfway', detail: fatToLose > 1 ? `Half of the fat is gone: ${fmtKg(first.fatKg - half.fatKg)} down.` : `Half of the muscle is built: ${fmtKg(half.leanKg - first.leanKg)} up.` });
  if (reachesGoal) {
    const end = weekly[totalWeeks];
    if (end) out.push({ week: totalWeeks, title: 'Goal reached', detail: change(end) });
  }
  const unique = new Map<string, Milestone>();
  for (const m of out.sort((a, b) => a.week - b.week)) if (!unique.has(`${m.week}:${m.title}`)) unique.set(`${m.week}:${m.title}`, m);
  const list = [...unique.values()];
  // Keep at most eight, always keeping the last one.
  while (list.length > 8) list.splice(list.length - 2, 1);
  return list;
}
