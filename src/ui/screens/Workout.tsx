import { ArrowLeft, ArrowRight, BookOpen, Check, ListChecks, Minus, Plus, Repeat, Square, Timer, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as engine from '@/engine';
import type { ActiveItem, Exercise, FinishResult, SetLog, UnitSystem } from '@/engine';
import { useData, useToday, useUnits } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { ExerciseDemo } from '../demo/ExerciseDemo';
import { AchievementIcon, Button, Empty, IconButton, Note, Panel, Screen, Sheet, Stat, Stepper, Tag, TextInput, cx, kit } from '../kit/kit';
import { href, navigate } from '../router';
import { useBackHandler } from '../back';
import { beep, buzz, keepAwake, primeAudio } from '../sound';
import s from './Workout.module.css';

const ROLE_LABEL: Record<engine.SlotRole, string> = { main: 'Main lift', secondary: 'Secondary', accessory: 'Accessory', core: 'Core', conditioning: 'Conditioning' };

function useNow(active: boolean, everyMs = 500): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [active, everyMs]);
  return now;
}

const amountOf = (set: SetLog | engine.SetTarget, ex: Exercise): number => (ex.measure === 'seconds' ? (set.seconds ?? 0) : (set.reps ?? 0));

function setText(set: SetLog | engine.SetTarget, ex: Exercise, units: UnitSystem): string {
  const amount = `${amountOf(set, ex)}${ex.measure === 'seconds' ? ' s' : ''}`;
  return set.weightKg ? `${amount} × ${engine.formatWeight(set.weightKg, units)}` : amount;
}

export function Workout() {
  const data = useData();
  const active = data.activeWorkout;
  const [result, setResult] = useState<FinishResult | null>(null);

  useEffect(() => {
    if (!active || !data.settings.keepAwake) return;
    return keepAwake();
  }, [active !== null, data.settings.keepAwake]);

  if (result?.workout) return <Summary result={result} />;
  if (!active) {
    return (
      <Screen onBack={() => navigate('today')} title="Workout" bare>
        <Empty title="No workout in progress" action={<Button onClick={() => navigate('today')}>Back to today</Button>}>
          Start a session from the Today screen.
        </Empty>
      </Screen>
    );
  }
  return <Player onFinished={setResult} />;
}

function Player({ onFinished }: { onFinished: (r: FinishResult) => void }) {
  const data = useData();
  const today = useToday();
  const units = useUnits();
  const active = data.activeWorkout!;
  const plan = data.plan;
  const cursor = Math.min(active.cursor, active.items.length - 1);
  const item = active.items[cursor] as ActiveItem;
  const ex = engine.getExercise(item.prescription.exerciseId);
  const [picked, setPicked] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | 'form' | 'swap' | 'list' | 'leave' | 'finish' | 'add'>(null);
  const [effort, setEffort] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [note, setNote] = useState('');
  const [playing, setPlaying] = useState(true);
  const resting = active.restEndsAt !== null;
  const now = useNow(true, resting ? 250 : 1000);

  useEffect(() => setPicked(null), [cursor, item.prescription.exerciseId]);
  useBackHandler(sheet === null, () => setSheet('leave'));

  // Rest timer end: one cue, then clear.
  const restLeft = active.restEndsAt === null ? 0 : Math.max(0, Math.ceil((active.restEndsAt - now) / 1000));
  const fired = useRef<number | null>(null);
  useEffect(() => {
    if (active.restEndsAt !== null && now >= active.restEndsAt && fired.current !== active.restEndsAt) {
      fired.current = active.restEndsAt;
      if (data.settings.sound) beep('done');
      if (data.settings.haptics) buzz([120, 60, 120]);
      actions.setRest(null);
    }
  }, [now, active.restEndsAt, data.settings.sound, data.settings.haptics]);

  const firstOpen = item.sets.findIndex((x) => !x.done);
  const current = picked ?? (firstOpen === -1 ? item.sets.length - 1 : firstOpen);
  const set = item.sets[current] as SetLog;
  const implement = engine.implementOf(ex);
  const loaded = implement !== null && (ex.load === 'external' || (set.weightKg ?? 0) > 0);
  const stepKg = implement ? engine.loadStepKg(implement, units) : 0;
  const stepShown = units === 'imperial' ? engine.round(engine.kgToLb(stepKg), 1) : stepKg;
  const allDone = item.sets.every((x) => x.done);
  const totalSets = active.items.reduce((n, i) => n + i.sets.length, 0);
  const doneSets = active.items.reduce((n, i) => n + i.sets.filter((x) => x.done).length, 0);
  const isLast = cursor === active.items.length - 1;
  const [lo, hi] = item.prescription.repRange;
  const partner = item.prescription.superset ? active.items.findIndex((it, i) => i !== cursor && it.prescription.superset === item.prescription.superset) : -1;

  const patch = (p: Partial<SetLog>): void => actions.updateSet(cursor, current, p);
  const logSet = (): void => {
    const wasDone = set.done;
    if (data.settings.sound) primeAudio();
    patch({ done: true });
    if (data.settings.haptics) buzz(25);
    setPicked(null);
    if (wasDone) return;
    const remaining = item.sets.filter((x, i) => !x.done && i !== current).length;
    // In a superset, alternate with the partner before resting.
    if (partner !== -1 && active.items[partner]?.sets.some((x) => !x.done) && partner > cursor) {
      actions.setCursor(partner);
      return;
    }
    if (data.settings.autoRest && (remaining > 0 || !isLast)) actions.setRest(Date.now() + item.prescription.restSec * 1000);
    if (partner !== -1 && partner < cursor && remaining > 0) actions.setCursor(partner);
  };
  const finish = (): void => {
    const r = actions.finishWorkout({ ...(effort ? { effort } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
    setSheet(null);
    if (r.workout) onFinished(r);
    else navigate('today', { replace: true });
  };

  const elapsed = Math.max(0, Math.floor((now - active.startedAt) / 1000));
  const alternatives = useMemo(() => (plan ? engine.alternativesFor(ex.id, plan.profile, data.chainLevels, 8) : []), [plan, ex.id, data.chainLevels]);

  return (
    <div className={s.wrap} data-testid="screen-workout">
      <div className={s.top}>
        <IconButton icon={X} label="Leave workout" onClick={() => setSheet('leave')} style={{ marginLeft: -10 }} />
        <div className={s.topText}>
          <span className={s.topName}>
            {active.name}
            {active.deload ? ' · Deload' : ''}
          </span>
          <span className={s.clock}>
            {engine.formatClock(elapsed)} · {doneSets}/{totalSets} sets
          </span>
        </div>
        <IconButton icon={ListChecks} label="All exercises" lined onClick={() => setSheet('list')} data-testid="open-list" />
        <Button size="sm" onClick={() => setSheet('finish')} data-testid="open-finish">
          Finish
        </Button>
      </div>
      <div className={s.pips}>
        {active.items.map((it, i) => {
          const done = it.sets.filter((x) => x.done).length;
          return <button key={`${it.prescription.exerciseId}-${i}`} type="button" aria-label={`Exercise ${i + 1}: ${engine.getExercise(it.prescription.exerciseId).name}`} aria-current={i === cursor} className={cx(s.pip, done > 0 && s.pipPart, done === it.sets.length && s.pipDone, i === cursor && s.pipNow)} onClick={() => actions.setCursor(i)} />;
        })}
      </div>

      <div className={s.body}>
        <Panel ticks className={s.stage}>
          <div className={s.stageTags}>
            <Tag>{`${cursor + 1} / ${active.items.length}`}</Tag>
            {item.prescription.superset && <Tag color="var(--cyan)">{`Superset ${item.prescription.superset}`}</Tag>}
          </div>
          <ExerciseDemo id={ex.id} size={210} playing={playing && !data.settings.reducedMotion} />
          <div className={s.stageTools}>
            <IconButton icon={playing ? Square : Repeat} size={16} label={playing ? 'Pause animation' : 'Play animation'} onClick={() => setPlaying((p) => !p)} />
            <IconButton icon={BookOpen} size={18} label="How to do it" onClick={() => setSheet('form')} data-testid="open-form" />
          </div>
        </Panel>

        <div className={kit.stack}>
          <div className={cx(kit.row, kit.rowBetween)} style={{ alignItems: 'flex-start' }}>
            <h1 className={cx('t-h1', s.name)} data-testid="exercise-name">
              {ex.name}
            </h1>
            <Button size="sm" variant="quiet" icon={Repeat} onClick={() => setSheet('swap')} data-testid="open-swap">
              Swap
            </Button>
          </div>
          <div className={s.meta}>
            <Tag>{ROLE_LABEL[item.prescription.role]}</Tag>
            <Tag>{`${lo}–${hi} ${ex.measure === 'seconds' ? 'sec' : 'reps'}${ex.unilateral ? ' / side' : ''}`}</Tag>
            <Tag>{`${item.prescription.rir} in reserve`}</Tag>
            <Tag>{`Rest ${engine.formatClock(item.prescription.restSec)}`}</Tag>
          </div>
          <p className={s.coach} data-testid="coach">
            {item.prescription.message}
          </p>
          {item.prescription.warmupSets.length > 0 && current === 0 && !set.done && <p className="t-small">Ramp-up first: {item.prescription.warmupSets.map((w) => `${w.reps} × ${engine.formatWeight(w.weightKg ?? 0, units)}`).join(', then ')}.</p>}
        </div>

        <Panel tone="raised" className={s.editor}>
          <div className={cx(kit.row, kit.rowBetween)}>
            <span className="t-label" style={{ color: 'var(--ink-hi)' }}>
              Set {current + 1} of {item.sets.length}
              {set.done ? ' · logged' : ''}
            </span>
            <div className={kit.row} style={{ gap: 2 }}>
              <IconButton icon={Minus} size={16} label="Remove a set" onClick={() => actions.removeSet(cursor, item.sets.length - 1)} disabled={item.sets.length <= 1} />
              <IconButton icon={Plus} size={16} label="Add a set" onClick={() => actions.addSet(cursor)} />
            </div>
          </div>
          <div className={cx(s.editorGrid, !loaded && ex.load !== 'weightedBodyweight' && s.editorSolo)}>
            {(loaded || ex.load === 'weightedBodyweight') && (
              <div className={kit.stack} style={{ gap: 6 }}>
                <span className="t-label">{ex.load === 'weightedBodyweight' ? 'Added weight' : ex.perHand ? 'Weight / hand' : 'Weight'}</span>
                <Stepper label="weight" value={engine.weightValue(set.weightKg ?? 0, units, units === 'imperial' ? 1 : 2)} onChange={(v) => patch({ weightKg: engine.round(engine.parseWeight(v, units), 3) })} step={stepShown || 1} decimals={1} min={0} max={units === 'imperial' ? 1500 : 700} unit={engine.weightUnit(units)} testId="set-weight" />
              </div>
            )}
            <div className={kit.stack} style={{ gap: 6 }}>
              <span className="t-label">{ex.measure === 'seconds' ? 'Seconds' : 'Reps'}</span>
              {ex.measure === 'seconds' ? <HoldInput value={set.seconds ?? lo} onChange={(seconds) => patch({ seconds })} sound={data.settings.sound} /> : <Stepper label="reps" value={set.reps ?? lo} onChange={(reps) => patch({ reps })} min={0} max={200} testId="set-reps" />}
            </div>
          </div>
          <div className={kit.stack} style={{ gap: 6 }}>
            <span className="t-label">Reps left in the tank (optional)</span>
            <div className={s.rir} role="radiogroup" aria-label="Reps in reserve">
              {[0, 1, 2, 3, 4].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={set.rir === n} className={cx(s.rirBtn, set.rir === n && s.rirOn)} onClick={() => patch(set.rir === n ? { rir: undefined } : { rir: n })}>
                  {n === 4 ? '4+' : n}
                </button>
              ))}
            </div>
          </div>
          <div className={s.sets}>
            {item.sets.map((x, i) => (
              <button key={i} type="button" className={cx(s.set, x.done && s.setDone, i === current && s.setNow)} onClick={() => setPicked(i)} aria-label={`Set ${i + 1}${x.done ? ', logged' : ''}`} data-testid={`set-row-${i}`}>
                <span className={s.setIndex}>{String(i + 1).padStart(2, '0')}</span>
                <span className={cx('t-num', s.setValue)}>{setText(x, ex, units)}</span>
                <span className={s.setTarget}>{x.done ? (x.rir !== undefined ? `${x.rir === 4 ? '4+' : x.rir} left` : '') : 'target'}</span>
                <span className={s.setMark}>{x.done && <Check size={15} strokeWidth={3} aria-hidden />}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className={s.foot}>
        {resting && (
          <div className={s.rest} role="timer" aria-label={`Rest: ${restLeft} seconds left`} data-testid="rest-timer">
            <span className={s.restFill} style={{ width: `${Math.min(100, (restLeft / Math.max(1, item.prescription.restSec)) * 100)}%` }} />
            <span className={cx('t-num', s.restTime)}>{engine.formatClock(restLeft)}</span>
            <span className="t-label" style={{ position: 'relative' }}>
              Rest
            </span>
            <span className={s.restBtns}>
              <Button size="sm" variant="quiet" onClick={() => actions.setRest((active.restEndsAt ?? Date.now()) + 15000)}>
                +15
              </Button>
              <Button size="sm" onClick={() => actions.setRest(null)} data-testid="skip-rest">
                Skip
              </Button>
            </span>
          </div>
        )}
        <div className={s.footRow}>
          <IconButton icon={ArrowLeft} label="Previous exercise" lined disabled={cursor === 0} onClick={() => actions.setCursor(cursor - 1)} />
          {allDone && picked === null ? (
            isLast ? (
              <Button variant="primary" size="lg" block onClick={() => setSheet('finish')} data-testid="finish-workout">
                Finish workout
              </Button>
            ) : (
              <Button variant="primary" size="lg" block iconRight={ArrowRight} onClick={() => actions.setCursor(cursor + 1)} data-testid="next-exercise">
                Next exercise
              </Button>
            )
          ) : (
            <Button variant="primary" size="lg" block icon={Check} onClick={logSet} data-testid="log-set">
              {set.done ? 'Update set' : `Log set ${current + 1}`}
            </Button>
          )}
          <IconButton icon={ArrowRight} label="Next exercise" lined disabled={isLast} onClick={() => actions.setCursor(cursor + 1)} />
        </div>
      </div>

      <Sheet open={sheet === 'form'} onClose={() => setSheet(null)} eyebrow="How to do it" title={ex.name} testId="sheet-form">
        {ex.gear && <Note>You need: {ex.gear}.</Note>}
        <ol className={s.cues}>
          {ex.cues.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <h3 className="t-label">Common mistakes</h3>
        {ex.mistakes.map((m) => {
          const [bad, fix] = m.split(/: (.*)/s);
          return (
            <div key={m} className={s.mistake}>
              <span style={{ color: 'var(--ink-hi)', fontWeight: 600 }}>{bad}</span>
              <span className="t-small">{fix}</span>
            </div>
          );
        })}
        <a className="t-link" href={href(`exercise/${ex.id}`)}>
          Full exercise page
        </a>
      </Sheet>

      <Sheet open={sheet === 'swap'} onClose={() => setSheet(null)} eyebrow="Same movement, different exercise" title={`Swap ${ex.name}`} testId="sheet-swap">
        {alternatives.length === 0 ? (
          <p className="t-small">No alternatives fit your equipment for this movement.</p>
        ) : (
          <div>
            {alternatives.map((alt) => (
              <button
                key={alt.id}
                type="button"
                className={s.alt}
                data-testid={`swap-${alt.id}`}
                onClick={() => {
                  actions.swapExercise(cursor, alt.id, item.prescription.slotId !== null);
                  setSheet(null);
                  toast(`Swapped to ${alt.name}`);
                }}
              >
                <ExerciseDemo id={alt.id} size={56} playing={false} />
                <span style={{ display: 'grid', gap: 2 }}>
                  <span style={{ color: 'var(--ink-hi)', fontWeight: 600 }}>{alt.name}</span>
                  <span className="t-label">{alt.equipment.length === 0 ? (alt.gear ?? 'No equipment') : alt.equipment.join(' · ')}</span>
                </span>
                <span className="t-label">L{alt.level}</span>
              </button>
            ))}
          </div>
        )}
        <p className="t-small">The swap is remembered for this slot in future sessions.</p>
      </Sheet>

      <Sheet open={sheet === 'list'} onClose={() => setSheet(null)} eyebrow={`${doneSets} of ${totalSets} sets logged`} title={active.name} testId="sheet-list">
        <div>
          {active.items.map((it, i) => {
            const e = engine.getExercise(it.prescription.exerciseId);
            const done = it.sets.filter((x) => x.done).length;
            return (
              <button
                key={`${e.id}-${i}`}
                type="button"
                className={kit.listRow}
                onClick={() => {
                  actions.setCursor(i);
                  setSheet(null);
                }}
              >
                <span className="t-label" style={{ width: 22 }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className={kit.grow} style={{ color: i === cursor ? 'var(--volt)' : 'var(--ink-hi)', fontWeight: 600 }}>
                  {e.name}
                </span>
                <span className="t-label" style={done === it.sets.length ? { color: 'var(--volt)' } : undefined}>
                  {done}/{it.sets.length}
                </span>
              </button>
            );
          })}
        </div>
        <Button icon={Plus} block onClick={() => setSheet('add')} data-testid="add-exercise">
          Add an exercise
        </Button>
      </Sheet>

      <AddExerciseSheet open={sheet === 'add'} onClose={() => setSheet(null)} today={today} />

      <Sheet open={sheet === 'leave'} onClose={() => setSheet(null)} eyebrow="Workout in progress" title="Leave this session?" testId="sheet-leave">
        <p className="t-small">Your logged sets are saved as you go. You can come back and continue any time today.</p>
        <Button block onClick={() => navigate('today')} data-testid="leave-keep">
          Pause and go back
        </Button>
        <Button block onClick={() => setSheet('finish')}>
          Finish and save what I did
        </Button>
        <Button
          block
          variant="danger"
          data-testid="leave-discard"
          onClick={() => {
            actions.discardWorkout();
            navigate('today', { replace: true });
          }}
        >
          Discard this workout
        </Button>
      </Sheet>

      <Sheet open={sheet === 'finish'} onClose={() => setSheet(null)} eyebrow={`${doneSets} of ${totalSets} sets logged`} title="Finish workout" testId="sheet-finish">
        {doneSets === 0 ? (
          <p className="t-small">Nothing is logged yet, so there is nothing to save.</p>
        ) : (
          <>
            {doneSets < totalSets && <Note>Some sets are not logged. That is fine: a shorter session still counts.</Note>}
            <div className={kit.stack} style={{ gap: 6 }}>
              <span className="t-label">How hard was it?</span>
              <div className={s.rir} role="radiogroup" aria-label="Effort">
                {(['Easy', 'OK', 'Solid', 'Hard', 'Brutal'] as const).map((label, i) => (
                  <button key={label} type="button" role="radio" aria-checked={effort === i + 1} className={cx(s.rirBtn, effort === i + 1 && s.rirOn)} onClick={() => setEffort((i + 1) as 1 | 2 | 3 | 4 | 5)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <TextInput value={note} onChange={setNote} placeholder="Note for next time (optional)" label="Note" />
          </>
        )}
        <Button variant="primary" size="lg" block onClick={finish} disabled={doneSets === 0} data-testid="save-workout">
          Save workout
        </Button>
      </Sheet>
    </div>
  );
}

/** Seconds entry with a stopwatch, for holds and carries. */
function HoldInput({ value, onChange, sound }: { value: number; onChange: (seconds: number) => void; sound: boolean }) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const now = useNow(startedAt !== null, 200);
  const running = startedAt !== null;
  const shown = running ? Math.floor((now - startedAt) / 1000) : value;
  const target = useRef(value);
  const cued = useRef(false);
  useEffect(() => {
    if (running && !cued.current && shown >= target.current) {
      cued.current = true;
      if (sound) beep('tick');
    }
  }, [running, shown, sound]);
  return (
    <div className={s.hold}>
      {running ? (
        <span className="t-num" style={{ fontSize: 'var(--fs-2xl)', color: 'var(--volt)', textAlign: 'center' }} role="timer">
          {shown} s
        </span>
      ) : (
        <Stepper label="seconds" value={value} onChange={onChange} step={5} min={0} max={3600} unit="s" testId="set-seconds" />
      )}
      <Button
        icon={running ? Square : Timer}
        onClick={() => {
          if (running) {
            onChange(Math.max(1, shown));
            setStartedAt(null);
          } else {
            target.current = value;
            cued.current = false;
            setStartedAt(Date.now());
          }
        }}
      >
        {running ? 'Stop' : 'Timer'}
      </Button>
    </div>
  );
}

function AddExerciseSheet({ open, onClose, today: _today }: { open: boolean; onClose: () => void; today: string }) {
  const data = useData();
  const [query, setQuery] = useState('');
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = engine.EXERCISES.filter((e) => e.kind !== 'mobility' && (!data.plan || engine.hasEquipmentFor(e, data.plan.profile.equipment)));
    return (q ? pool.filter((e) => e.name.toLowerCase().includes(q) || e.aliases?.some((a) => a.toLowerCase().includes(q))) : pool.filter((e) => e.staple)).slice(0, 30);
  }, [query, data.plan]);
  return (
    <Sheet open={open} onClose={onClose} eyebrow="Extra work" title="Add an exercise" testId="sheet-add-exercise">
      <TextInput value={query} onChange={setQuery} placeholder="Search exercises" label="Search exercises" testId="add-exercise-search" />
      <div>
        {list.map((e) => (
          <button
            key={e.id}
            type="button"
            className={s.alt}
            data-testid={`add-${e.id}`}
            onClick={() => {
              actions.addExercise(e.id);
              setQuery('');
              onClose();
            }}
          >
            <ExerciseDemo id={e.id} size={56} playing={false} />
            <span style={{ color: 'var(--ink-hi)', fontWeight: 600 }}>{e.name}</span>
            <Plus size={16} aria-hidden />
          </button>
        ))}
        {list.length === 0 && <p className="t-small">Nothing matches with your equipment.</p>}
      </div>
    </Sheet>
  );
}

const RECORD_LABEL: Record<engine.RecordKind, string> = { weight: 'Heaviest weight', reps: 'Most reps', e1rm: 'Best estimated max', volume: 'Most volume', hold: 'Longest hold' };

function Summary({ result }: { result: FinishResult }) {
  const data = useData();
  const units = useUnits();
  const workout = result.workout!;
  const level = engine.levelFor(data.game.xp);
  const gained = data.game.xp - result.xpBefore;
  const minutes = Math.max(1, Math.round((workout.finishedAt - workout.startedAt) / 60000));
  const bodyWeight = engine.currentWeightKg(data.body, data.plan?.profile.weightKg ?? 70);
  const value = (r: engine.PersonalRecord): string => (r.kind === 'weight' || r.kind === 'e1rm' ? engine.formatWeight(r.value, units) : r.kind === 'hold' ? `${r.value} s` : `${r.value} reps`);
  const unlockedMoves = Object.entries(result.chainChanges).map(([chainId, step]) => engine.chainExercises(chainId).find((e) => e.chain?.step === step)).filter((e): e is Exercise => e !== undefined);
  return (
    <Screen bare testId="screen-summary">
      <div className={s.summaryHero}>
        <p className="t-label">{workout.deload ? 'Deload done' : 'Workout saved'}</p>
        <h1 className="t-display" style={{ fontSize: 'var(--fs-3xl)' }}>
          {workout.name}
        </h1>
        <p className={cx('t-num', s.xp)} data-testid="summary-xp">
          +{gained} XP
        </p>
        <p className="t-small">
          Level {level.level} · {level.title} · {level.xpForLevel - level.xpIntoLevel} XP to the next level
        </p>
      </div>
      <Panel>
        <div className={kit.grid3}>
          <Stat label="Time" value={minutes} unit="min" size="var(--fs-xl)" />
          <Stat label="Sets" value={engine.workSetCount(workout)} size="var(--fs-xl)" />
          <Stat label="Volume" value={engine.weightValue(engine.workoutVolumeKg(workout, bodyWeight), units, 0).toLocaleString('en-US')} unit={engine.weightUnit(units)} size="var(--fs-xl)" />
        </div>
      </Panel>
      {(workout.records?.length ?? 0) > 0 && (
        <Panel tone="volt">
          <div className={kit.stack}>
            <div className={kit.row}>
              <Trophy size={16} color="var(--volt)" aria-hidden />
              <h2 className="t-label" style={{ color: 'var(--volt)' }}>
                Personal records
              </h2>
            </div>
            <div className={s.records}>
              {workout.records?.map((r) => (
                <div key={`${r.exerciseId}-${r.kind}`} className={s.record}>
                  <span style={{ color: 'var(--ink-hi)', fontWeight: 600 }}>{engine.findExercise(r.exerciseId)?.name}</span>
                  <span className="t-mono">
                    {RECORD_LABEL[r.kind]}: {value(r)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}
      {unlockedMoves.map((e) => (
        <Note key={e.id}>
          New step unlocked: <strong style={{ color: 'var(--ink-hi)' }}>{e.name}</strong>. It replaces the easier variation next time.
        </Note>
      ))}
      {result.unlocked.length > 0 && (
        <Panel>
          <div className={kit.stack}>
            <h2 className="t-label">Achievements</h2>
            {result.unlocked.map((a) => (
              <div key={a.id} className={kit.row}>
                <span style={{ color: 'var(--volt)' }}>
                  <AchievementIcon name={a.icon} />
                </span>
                <span className={kit.grow}>
                  <span style={{ color: 'var(--ink-hi)', fontWeight: 600 }}>{a.title}</span>
                  <span className="t-small" style={{ display: 'block' }}>
                    {a.description}
                  </span>
                </span>
                <span className="t-label">+{a.xp} XP</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <Button variant="primary" size="lg" block onClick={() => navigate('today', { replace: true })} data-testid="summary-done">
        Done
      </Button>
    </Screen>
  );
}
