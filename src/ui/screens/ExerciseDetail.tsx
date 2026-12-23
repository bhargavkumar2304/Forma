import { ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as engine from '@/engine';
import { useData, useUnits } from '@/state/selectors';
import { ExerciseDemo } from '../demo/ExerciseDemo';
import { Button, Empty, LinkButton, Panel, Screen, SectionTitle, Stat, Tag, cx, kit } from '../kit/kit';
import { href } from '../router';
import { AREA_LABEL, areaOf, equipmentText } from './Library';
import s from './ExerciseDetail.module.css';

export function ExerciseDetail({ id }: { id: string }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  const ex = engine.findExercise(id);
  if (!ex) {
    return (
      <Screen testId="screen-exercise" onBack bare eyebrow="Library" title="Not found">
        <Panel>
          <Empty title="We could not find that exercise" action={<LinkButton to="library">Open the library</LinkButton>}>
            The link may be old or mistyped. Every movement FORMA uses is in the library.
          </Empty>
        </Panel>
      </Screen>
    );
  }
  return <Detail key={ex.id} ex={ex} />;
}

function Detail({ ex }: { ex: engine.Exercise }) {
  const data = useData();
  const units = useUnits();
  const [playing, setPlaying] = useState(true);
  const history = engine.exerciseHistory(data.workouts, ex.id).slice(-5).reverse();
  const alternatives = data.plan ? engine.alternativesFor(ex.id, data.plan.profile, data.chainLevels, 6) : [];

  const best = (h: (typeof history)[number]): string => {
    if (ex.measure === 'seconds') return h.weightKg > 0 ? `${engine.formatWeight(h.weightKg, units)} × ${h.seconds} s` : `${h.seconds} s`;
    if (h.weightKg <= 0) return `${h.reps} reps`;
    return `${ex.load === 'weightedBodyweight' ? '+' : ''}${engine.formatWeight(h.weightKg, units)}${ex.perHand ? ' each' : ''} × ${h.reps}`;
  };

  return (
    <Screen testId="screen-exercise" onBack bare eyebrow={AREA_LABEL[areaOf(ex.pattern)]} title={ex.name}>
      <Panel ticks className={s.stage}>
        <ExerciseDemo id={ex.id} size={300} playing={playing} className={s.demo} label={`Demonstration of ${ex.name}`} />
        <Button size="sm" icon={playing ? Pause : Play} onClick={() => setPlaying(!playing)} className={s.play}>
          {playing ? 'Pause' : 'Play'}
        </Button>
      </Panel>

      <Panel label="Facts">
        <div className={s.facts}>
          <Stat label="Level" value={ex.level} unit="of 5" size="var(--fs-xl)" />
          <Stat label="Measured in" value={ex.measure === 'seconds' ? 'Seconds' : 'Reps'} size="var(--fs-xl)" />
          <Stat label="Equipment" value={<span className={s.factText}>{equipmentText(ex.equipment)}</span>} size="var(--fs-xl)" />
          <Stat label="Unilateral" value={ex.unilateral ? 'Yes' : 'No'} sub={ex.unilateral ? 'Counted per side' : undefined} size="var(--fs-xl)" />
        </div>
        {ex.gear && <p className={cx('t-small', s.gear)}>You need: {ex.gear}</p>}
      </Panel>

      <SectionTitle>Muscles</SectionTitle>
      <Panel>
        <div className={kit.stack}>
          {(
            [
              ['Primary', ex.primary, 'var(--ink-hi)'],
              ['Secondary', ex.secondary, undefined],
            ] as const
          ).map(([title, muscles, color]) => (
            <div key={title} className={s.muscles}>
              <span className="t-label">{title}</span>
              <div className={kit.chipRow}>
                {muscles.length === 0 ? (
                  <span className="t-small">None in particular</span>
                ) : (
                  muscles.map((m) => (
                    <Tag key={m} color={color}>
                      {engine.MUSCLE_INFO[m].label}
                    </Tag>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <SectionTitle>How to do it</SectionTitle>
      <Panel>
        <ol className={s.cues}>
          {ex.cues.map((cue, i) => (
            <li key={cue}>
              <span className={cx('t-num', s.cueNum)} aria-hidden>
                {i + 1}
              </span>
              <span>{cue}</span>
            </li>
          ))}
        </ol>
      </Panel>

      <SectionTitle>Common mistakes</SectionTitle>
      <Panel>
        <ul>
          {ex.mistakes.map((entry) => {
            const at = entry.indexOf(': ');
            const mistake = at < 0 ? entry : entry.slice(0, at);
            const fix = at < 0 ? '' : entry.slice(at + 2);
            return (
              <li key={entry} className={s.mistake}>
                <p className={s.mistakeName}>{mistake}</p>
                {fix && <p className="t-small">{fix.charAt(0).toUpperCase() + fix.slice(1)}</p>}
              </li>
            );
          })}
        </ul>
      </Panel>

      {ex.chain && <Ladder ex={ex} chainId={ex.chain.id} current={data.chainLevels[ex.chain.id]} />}

      {history.length > 0 && (
        <>
          <SectionTitle>Your history</SectionTitle>
          <Panel>
            {history.map((h, i) => (
              <div key={`${h.date}-${i}`} className={kit.listRow}>
                <span className={cx(kit.grow, 't-small')}>{engine.formatDay(h.date)}</span>
                <span className={s.best}>{best(h)}</span>
                <span className={cx('t-label', s.sets)}>
                  {h.sets} {h.sets === 1 ? 'set' : 'sets'}
                </span>
              </div>
            ))}
          </Panel>
        </>
      )}

      {alternatives.length > 0 && (
        <>
          <SectionTitle>Alternatives</SectionTitle>
          <Panel>
            {alternatives.map((other) => (
              <a key={other.id} href={href(`exercise/${other.id}`)} className={kit.listRow}>
                <span className={cx(kit.grow, kit.hi)}>{other.name}</span>
                <span className={cx('t-label', s.altMeta)}>{equipmentText(other.equipment)}</span>
                <ChevronRight size={16} aria-hidden />
              </a>
            ))}
          </Panel>
        </>
      )}
    </Screen>
  );
}

function Ladder({ ex, chainId, current }: { ex: engine.Exercise; chainId: string; current: number | undefined }) {
  const all = engine.chainExercises(chainId);
  const steps = [...new Set(all.map((e) => e.chain?.step ?? 0))];
  const chain = engine.getChain(chainId);
  return (
    <>
      <SectionTitle>{chain ? `Progression · ${chain.name}` : 'Progression'}</SectionTitle>
      <Panel>
        <p className={cx('t-small', s.ladderNote)}>Easiest first. Hit the top of the rep range on every set and you unlock the next step.</p>
        <ol className={s.ladder}>
          {steps.map((step) => (
            <li key={step} className={cx(s.step, step === current && s.stepCurrent)}>
              <span className={cx('t-num', s.stepNum)}>{step}</span>
              <div className={s.stepBody}>
                {step === current && <span className={cx('t-label', s.here)}>You are here</span>}
                {all
                  .filter((e) => e.chain?.step === step)
                  .map((e) => (
                    <a key={e.id} href={href(`exercise/${e.id}`)} className={cx(s.rung, e.id === ex.id && s.rungThis)} aria-current={e.id === ex.id ? 'page' : undefined}>
                      <span className={kit.grow}>{e.name}</span>
                      {e.id === ex.id ? <span className="t-label">Viewing</span> : <ChevronRight size={16} aria-hidden />}
                    </a>
                  ))}
              </div>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}
