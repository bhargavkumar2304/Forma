import { useMemo } from 'react';
import * as engine from '@/engine';
import type { AppState, BodyState, DayLog, IsoDate, LevelInfo, Phase, Plan } from '@/engine';
import { useApp } from './store';

export const useData = (): AppState => useApp((s) => s.data);
export const useToday = (): IsoDate => useApp((s) => s.today);
export const useUnits = (): engine.UnitSystem => useApp((s) => s.data.settings.units);
export const usePlan = (): Plan | null => useApp((s) => s.data.plan);

export interface Snapshot {
  plan: Plan;
  phase: Phase;
  /** Best estimate of the body today. */
  body: BodyState;
  ffmi: number;
  targetFfmi: number;
  week: number;
  phaseWeek: number;
  deload: boolean;
  /** 0–1 of the way from the starting weight to the goal weight. */
  progress: number;
  /** Projected date the roadmap ends. */
  eta: IsoDate;
  level: LevelInfo;
  day: DayLog;
}

/** Everything most screens need about "now", computed once per state change. */
export function useSnapshot(): Snapshot | null {
  const data = useData();
  const today = useToday();
  return useMemo(() => {
    const plan = data.plan;
    if (!plan) return null;
    const body = engine.estimateBody(plan, data.body, today);
    const want = plan.target.target.weightKg - plan.target.start.weightKg;
    const moved = body.weightKg - plan.target.start.weightKg;
    return {
      plan,
      phase: engine.currentPhase(plan),
      body,
      ffmi: engine.ffmi(body.leanKg, plan.profile.heightCm),
      targetFfmi: plan.target.targetFfmi,
      week: engine.planWeek(plan, today),
      phaseWeek: engine.phaseWeek(plan, today),
      deload: engine.isDeloadWeek(plan, today),
      progress: Math.abs(want) < 0.3 ? 1 : engine.clamp(moved / want, 0, 1),
      eta: engine.dateOfWeek(plan, plan.roadmap.totalWeeks),
      level: engine.levelFor(data.game.xp),
      day: engine.dayOf(data, today),
    };
  }, [data, today]);
}

export const PHASE_COLOR: Record<engine.PhaseType, string> = { cut: 'var(--phase-cut)', build: 'var(--phase-build)', recomp: 'var(--phase-recomp)', maintain: 'var(--phase-maintain)' };
