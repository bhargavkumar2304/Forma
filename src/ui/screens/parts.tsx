/** Pieces shared by the onboarding reveal and the plan screen. */
import { ArrowRight } from 'lucide-react';
import * as engine from '@/engine';
import type { Plan, PhaseType, UnitSystem } from '@/engine';
import { PHASE_COLOR } from '@/state/selectors';
import { BodyFigure } from '../figure/BodyFigure';
import { cx } from '../kit/kit';
import s from './parts.module.css';

const PHASE_NAME: Record<PhaseType, string> = { cut: 'Lose fat', build: 'Build muscle', recomp: 'Reshape', maintain: 'Maintain' };

/** The whole roadmap as one proportional bar. */
export function PhaseStrip({ plan, showLegend = true }: { plan: Plan; showLegend?: boolean }) {
  const phases = plan.roadmap.phases;
  const used = [...new Set(phases.map((p) => p.type))];
  const end = engine.dateOfWeek(plan, plan.roadmap.totalWeeks);
  return (
    <div role="img" aria-label={`Roadmap: ${phases.map((p) => `${p.title} ${p.weeks} weeks`).join(', ')}`}>
      <div className={s.strip}>
        {phases.map((p, i) => (
          <div key={p.id} className={cx(s.stripSeg, i === plan.phaseIndex && s.stripSegNow)} style={{ flexGrow: Math.max(1, p.weeks), flexBasis: 0, background: PHASE_COLOR[p.type] }} title={`${p.title} · ${p.weeks} wk`} />
        ))}
      </div>
      <div className={s.stripLabels}>
        <span className="t-label">{engine.formatDay(plan.startDate, true)}</span>
        <span className="t-label">{plan.roadmap.totalWeeks === 0 ? 'Now' : engine.formatDay(end, true)}</span>
      </div>
      {showLegend && (
        <div className={s.legend}>
          {used.map((t) => (
            <span key={t} className={cx('t-label', s.legendItem)}>
              <span className={s.legendDot} style={{ background: PHASE_COLOR[t] }} />
              {PHASE_NAME[t]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Now and goal, side by side. */
export function NowGoal({ plan, units, height = 230 }: { plan: Plan; units: UnitSystem; height?: number }) {
  const { start, target, startFfmi, targetFfmi } = plan.target;
  const sex = plan.profile.sex;
  const unit = engine.weightUnit(units);
  return (
    <div className={s.pair}>
      <div className={s.pairCol}>
        <BodyFigure height={height} current={{ sex, bodyFatPct: start.bodyFatPct, ffmi: startFfmi }} label="Your body now" />
        <span className="t-label">Now</span>
        <span className={cx('t-num', s.pairWeight)}>
          {engine.weightValue(start.weightKg, units, 1)}
          <span className={s.pairUnit}>{unit}</span>
        </span>
        <span className="t-label">{engine.round(start.bodyFatPct, 1)} % body fat</span>
      </div>
      <ArrowRight className={s.pairArrow} size={20} aria-hidden />
      <div className={s.pairCol}>
        <BodyFigure height={height} tone="volt" current={{ sex, bodyFatPct: target.bodyFatPct, ffmi: targetFfmi }} label="Your goal body" />
        <span className="t-label" style={{ color: 'var(--volt)' }}>
          Goal
        </span>
        <span className={cx('t-num', s.pairWeight)} style={{ color: 'var(--volt)' }}>
          {engine.weightValue(target.weightKg, units, 1)}
          <span className={s.pairUnit}>{unit}</span>
        </span>
        <span className="t-label">{engine.round(target.bodyFatPct, 1)} % body fat</span>
      </div>
    </div>
  );
}

/** "about 9 months", "about 2 years". */
export function durationWords(weeks: number): string {
  if (weeks <= 0) return 'already there';
  if (weeks < 9) return `about ${weeks} weeks`;
  const months = Math.round(weeks / 4.345);
  if (months < 24) return `about ${months} months`;
  const years = Math.round((months / 12) * 2) / 2;
  return `about ${years} years`;
}
