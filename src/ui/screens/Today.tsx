import { ArrowRight, Check, ChevronRight, ClipboardCheck, Droplets, Footprints, Minus, Moon, Play, Scale, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import * as engine from '@/engine';
import type { CheckIn } from '@/engine';
import { PHASE_COLOR, useData, useSnapshot, useToday, useUnits } from '@/state/selectors';
import { isNative } from '@/native';
import { syncHealth, useHealthReport } from '@/state/health';
import { actions, toast } from '@/state/store';
import { BodyFigure } from '../figure/BodyFigure';
import { Bar, Button, Dim, LinkButton, Note, NumberInput, Panel, Ring, Screen, SectionTitle, Sheet, Stat, Stepper, Tag, cx, kit } from '../kit/kit';
import { href, navigate } from '../router';
import { ThemeButton } from './look';
import s from './Today.module.css';

const dose = (slot: engine.ExerciseSlot): string => `${slot.sets} × ${slot.reps[0]}–${slot.reps[1]}${engine.getExercise(slot.exerciseId).measure === 'seconds' ? ' s' : ''}`;

export function Today() {
  const data = useData();
  const today = useToday();
  const units = useUnits();
  const snap = useSnapshot();
  const [sheet, setSheet] = useState<null | 'weight' | 'steps' | 'water' | 'sleep'>(null);
  const [review, setReview] = useState<CheckIn | null>(null);

  const schedule = useMemo(() => (data.plan ? engine.weekSchedule({ plan: data.plan, workouts: data.workouts, rotationIndex: data.rotationIndex }, today) : []), [data.plan, data.workouts, data.rotationIndex, today]);
  const quests = useMemo(() => engine.weeklyQuests(data, today), [data, today]);
  const streak = useMemo(() => engine.weekStreak(data.workouts, data.plan?.profile.daysPerWeek ?? 3, today), [data.workouts, data.plan, today]);
  if (!snap) return null;
  const { plan, phase, body, level, day } = snap;

  const todayPlan = schedule.find((d) => d.isToday);
  const doneToday = data.workouts.filter((w) => w.date === today).at(-1);
  const upNext = engine.sessionAt(plan, data.rotationIndex);
  const active = data.activeWorkout;
  const totals = engine.dayTotals(day);
  const score = engine.scoreDay(day, plan);
  const weighedToday = data.body.some((b) => b.date === today && b.weightKg !== undefined);
  const reviewDue = engine.checkInDue(plan, data.checkIns, today);
  const nextDay = engine.nextTrainingDay(plan, today);
  const w = (kg: number, d = 1): string => String(engine.weightValue(kg, units, d));
  const unit = engine.weightUnit(units);
  const start = (sessionId?: string): void => {
    actions.startWorkout(sessionId);
    navigate('workout');
  };

  return (
    <Screen
      testId="screen-today"
      eyebrow={`${engine.formatDayLong(today)} · Week ${snap.week + 1}`}
      title={plan.profile.name ? `Hi, ${plan.profile.name}` : 'Today'}
      right={
        <>
          <ThemeButton />
          <a href={href('progress')} className={s.level} aria-label={`Level ${level.level}. Open your progress`}>
            <span className="t-label" style={{ color: 'var(--ink-hi)' }}>
              Level
            </span>
            <span className={cx('t-num', s.levelNum)}>{level.level}</span>
          </a>
        </>
      }
    >
      <FirstSteps onHabit={() => setSheet('water')} />

      {/* where you are on the way to the goal */}
      <Panel ticks className={s.hero} onClick={() => navigate('plan')} label="Open your plan">
        <div className={s.heroFigure}>
          <BodyFigure height={196} current={{ sex: plan.profile.sex, bodyFatPct: body.bodyFatPct, ffmi: snap.ffmi }} target={{ sex: plan.profile.sex, bodyFatPct: plan.target.target.bodyFatPct, ffmi: snap.targetFfmi }} label="Your body now, with your goal outlined" />
        </div>
        <div className={s.heroBody}>
          <div className={kit.row}>
            <Tag color={PHASE_COLOR[phase.type]}>{phase.title}</Tag>
            {snap.deload && <Tag color="var(--cyan)">Easy week</Tag>}
          </div>
          <div className={s.heroWeights}>
            <span className={cx('t-num', s.heroNow)}>{w(body.weightKg)}</span>
            <span className={s.heroArrow}>→</span>
            <span className={cx('t-num', s.heroGoal)}>
              {w(plan.target.target.weightKg)} {unit}
            </span>
          </div>
          <Bar value={snap.progress} />
          <div className={cx(kit.stack, kit.stackTight)}>
            <Dim label="Body fat" value={`${engine.round(body.bodyFatPct, 1)} → ${engine.round(plan.target.target.bodyFatPct, 1)} %`} />
            <Dim label={plan.roadmap.reachesGoal ? 'Goal date' : 'Roadmap to'} value={plan.roadmap.totalWeeks === 0 ? 'Reached' : engine.formatDay(snap.eta, true)} />
          </div>
        </div>
      </Panel>

      {/* the session */}
      {active ? (
        <Panel tone="volt" className={s.session} testId="session-card">
          <div className={kit.stack}>
            <p className="t-label volt" style={{ color: 'var(--volt)' }}>
              In progress
            </p>
            <h2 className={cx('t-display', s.sessionTitle)}>{active.name}</h2>
            <p className="t-small">
              {active.items.reduce((n, i) => n + i.sets.filter((x) => x.done).length, 0)} of {active.items.reduce((n, i) => n + i.sets.length, 0)} sets logged
            </p>
          </div>
          <LinkButton to="workout" variant="primary" size="lg" block icon={Play}>
            Resume workout
          </LinkButton>
        </Panel>
      ) : doneToday ? (
        <Panel tone="volt" className={s.session} testId="session-card">
          <div className={kit.stack}>
            <p className="t-label" style={{ color: 'var(--volt)' }}>
              Done today
            </p>
            <h2 className={cx('t-display', s.sessionTitle)}>{doneToday.name}</h2>
          </div>
          <div className={s.summaryGrid}>
            <Stat label="Sets" value={engine.workSetCount(doneToday)} />
            <Stat label="New bests" value={doneToday.records?.length ?? 0} />
            <Stat label="XP" value={`+${doneToday.xp ?? 0}`} color="var(--volt)" />
          </div>
          <p className="t-small">{nextDay ? `Next up: ${upNext.name} on ${engine.formatDayLong(nextDay)}.` : 'Rest, eat, sleep: that is where it turns into progress.'}</p>
        </Panel>
      ) : todayPlan?.kind === 'train' ? (
        <Panel tone="volt" className={s.session} testId="session-card">
          <div className={kit.stack}>
            <div className={cx(kit.row, kit.rowBetween)}>
              <p className="t-label" style={{ color: 'var(--volt)' }}>
                Today’s session
              </p>
              <span className="t-label">≈ {upNext.estMinutes} min</span>
            </div>
            <h2 className={cx('t-display', s.sessionTitle)}>{upNext.name}</h2>
            <p className="t-small">{upNext.focus}</p>
          </div>
          <div className={s.moves}>
            {upNext.slots.map((slot) => (
              <div key={slot.id} className={s.move}>
                <span className={s.moveName}>{engine.resolveSlotExercise(slot, { profile: plan.profile, chainLevels: data.chainLevels, swaps: data.swaps }).name}</span>
                <span className={s.moveDose}>{dose(slot)}</span>
              </div>
            ))}
          </div>
          <Button variant="primary" size="lg" block icon={Play} onClick={() => start()} data-testid="start-workout">
            Start workout
          </Button>
        </Panel>
      ) : (
        <Panel className={s.session} testId="session-card">
          <div className={kit.stack}>
            <p className="t-label">Rest day</p>
            <h2 className={cx('t-display', s.sessionTitle)}>Recover</h2>
            <p className="t-small">
              Muscle is built between sessions. Hit your steps and protein today.
              {nextDay ? ` Next: ${upNext.name} on ${engine.formatDayLong(nextDay)}.` : ''}
            </p>
          </div>
          <Button variant="quiet" block iconRight={ArrowRight} onClick={() => start()} data-testid="start-workout">
            Train anyway: {upNext.name}
          </Button>
        </Panel>
      )}

      {/* the week */}
      <Panel label="This week">
        <div className={kit.stack}>
          <div className={cx(kit.row, kit.rowBetween)}>
            <h2 className="t-label">This week</h2>
            <span className="t-label" style={{ color: streak.current > 0 ? 'var(--volt)' : undefined }}>
              {streak.current > 0 ? `${streak.current}-week streak` : 'Start a streak this week'}
            </span>
          </div>
          <div className={s.week}>
            {schedule.map((d) => (
              <div key={d.date} className={cx(s.day, d.isToday && s.dayToday, d.kind === 'done' && s.dayDone, d.kind === 'train' && s.dayTrain, d.kind === 'missed' && s.dayMissed, d.kind === 'rest' && s.dayRest)} title={d.kind === 'done' ? 'Done' : d.kind === 'train' ? (d.session?.name ?? 'Planned') : d.kind === 'missed' ? 'Missed: the session moves to your next training day' : 'Rest'}>
                <span className="t-label" style={d.isToday ? { color: 'var(--ink-hi)' } : undefined}>
                  {engine.WEEKDAY_SHORT[d.weekday]}
                </span>
                <span className={s.dayMark}>{d.kind === 'done' ? <Check size={14} strokeWidth={3} aria-hidden /> : d.kind === 'missed' ? <X size={12} aria-hidden /> : d.kind === 'train' ? <span style={{ width: 6, height: 6, borderRadius: 3, background: 'currentColor' }} /> : <Minus size={12} aria-hidden />}</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* review */}
      {reviewDue && (
        <Panel tone="raised" testId="checkin-card">
          <div className={kit.stack}>
            <div className={kit.row}>
              <ClipboardCheck size={18} color="var(--volt)" aria-hidden />
              <h2 className="t-h3">Weekly review is ready</h2>
            </div>
            <p className="t-small">FORMA compares your weight trend with the plan and adjusts your calories if needed. It takes a second.</p>
            <Button
              block
              onClick={() => {
                const result = actions.runCheckIn();
                if (result) setReview(result);
              }}
              data-testid="run-checkin"
            >
              Run review
            </Button>
          </div>
        </Panel>
      )}

      {/* food */}
      <SectionTitle
        action={
          <a href={href('fuel')} className="t-label" style={{ color: 'var(--volt)', display: 'inline-flex', alignItems: 'center', gap: 2, minHeight: 44, margin: '-14px 0', padding: '0 4px' }}>
            Log food <ChevronRight size={12} aria-hidden />
          </a>
        }
      >
        Food today
      </SectionTitle>
      <Panel onClick={() => navigate('fuel')} label="Open food log">
        <div className={s.fuel}>
          <Ring value={totals.kcal / plan.nutrition.kcal} size={104} stroke={9} label={`${totals.kcal} of ${plan.nutrition.kcal} kilocalories`}>
            <div>
              <div className="t-num" style={{ fontSize: 'var(--fs-xl)' }}>
                {Math.max(0, plan.nutrition.kcal - totals.kcal)}
              </div>
              <div className="t-label" style={{ fontSize: 'var(--fs-micro)', marginTop: 3 }}>
                kcal left
              </div>
            </div>
          </Ring>
          <div className={s.macros}>
            {(
              [
                ['Protein', totals.proteinG, plan.nutrition.proteinG, 'var(--macro-protein)'],
                ['Carbs', totals.carbsG, plan.nutrition.carbsG, 'var(--macro-carbs)'],
                ['Fat', totals.fatG, plan.nutrition.fatG, 'var(--macro-fat)'],
              ] as const
            ).map(([name, have, want, color]) => (
              <div key={name} className={s.macro}>
                <div className={s.macroHead}>
                  <span className="t-label">{name}</span>
                  <span className={s.macroValue}>
                    {Math.round(have)} / {want} g
                  </span>
                </div>
                <Bar value={have / want} color={color} height={5} />
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* habits */}
      <SectionTitle>Healthy habits</SectionTitle>
      <div className={s.habits}>
        <button type="button" className={cx(s.habit, score.steps && s.habitDone)} onClick={() => setSheet('steps')} data-testid="habit-steps">
          <span className={cx(kit.row, kit.rowBetween)}>
            <span className="t-label">Steps</span>
            <Footprints size={14} color={score.steps ? 'var(--volt)' : 'var(--ink-faint)'} aria-hidden />
          </span>
          <span className={cx('t-num', s.habitValue)}>{day.steps === null ? '–' : day.steps >= 1000 ? `${engine.round(day.steps / 1000, 1)}k` : day.steps}</span>
          <span className="t-label" style={{ fontSize: 'var(--fs-micro)' }}>
            of {engine.round(plan.habits.stepsPerDay / 1000, 1)}k
          </span>
        </button>
        <button type="button" className={cx(s.habit, score.water && s.habitDone)} onClick={() => setSheet('water')} data-testid="habit-water">
          <span className={cx(kit.row, kit.rowBetween)}>
            <span className="t-label">Water</span>
            <Droplets size={14} color={score.water ? 'var(--volt)' : 'var(--ink-faint)'} aria-hidden />
          </span>
          <span className={cx('t-num', s.habitValue)}>
            {engine.round(day.waterMl / 1000, 1)}
            <span className={s.habitUnit}>L</span>
          </span>
          <span className="t-label" style={{ fontSize: 'var(--fs-micro)' }}>
            of {engine.round(plan.habits.waterMl / 1000, 1)} L
          </span>
        </button>
        <button type="button" className={cx(s.habit, score.sleep && s.habitDone)} onClick={() => setSheet('sleep')} data-testid="habit-sleep">
          <span className={cx(kit.row, kit.rowBetween)}>
            <span className="t-label">Sleep</span>
            <Moon size={14} color={score.sleep ? 'var(--volt)' : 'var(--ink-faint)'} aria-hidden />
          </span>
          <span className={cx('t-num', s.habitValue)}>
            {day.sleepHours === null ? '–' : day.sleepHours}
            <span className={s.habitUnit}>h</span>
          </span>
          <span className="t-label" style={{ fontSize: 'var(--fs-micro)' }}>
            7 h or more
          </span>
        </button>
      </div>

      {!weighedToday && (
        <Button block icon={Scale} onClick={() => setSheet('weight')} data-testid="open-weigh-in">
          Log today’s weight
        </Button>
      )}

      {/* quests */}
      <SectionTitle>This week’s goals</SectionTitle>
      <Panel>
        {quests.map((q) => (
          <div key={q.id} className={s.quest}>
            <div className={cx(kit.row, kit.rowBetween)}>
              <span className="t-h3" style={{ fontSize: 'var(--fs-md)' }}>
                {q.title}
              </span>
              <span className="t-label" style={{ color: q.done ? 'var(--volt)' : undefined }}>
                {q.done ? 'Done' : `${q.progress} / ${q.target}`} · {q.xp} XP
              </span>
            </div>
            <p className="t-small">{q.description}</p>
            <Bar value={q.progress / q.target} height={4} />
          </div>
        ))}
      </Panel>

      <QuickSheets sheet={sheet} onClose={() => setSheet(null)} />
      <ReviewSheet review={review} onClose={() => setReview(null)} />
    </Screen>
  );
}

/** Shown until a new user has tried each part of the app once, or closes it. */
function FirstSteps({ onHabit }: { onHabit: () => void }) {
  const data = useData();
  const days = Object.values(data.days);
  const steps = [
    { id: 'plan', title: 'Set your goal and get a plan', done: true, go: () => navigate('plan') },
    { id: 'workout', title: 'Do your first workout', done: data.workouts.length > 0, go: () => document.querySelector('[data-testid="session-card"]')?.scrollIntoView({ block: 'center', behavior: data.settings.reducedMotion ? 'auto' : 'smooth' }) },
    { id: 'food', title: 'Log something you ate', done: days.some((d) => d.foods.length > 0), go: () => navigate('fuel') },
    { id: 'habit', title: 'Log a glass of water', done: days.some((d) => d.waterMl > 0), go: onHabit },
  ];
  if (data.settings.guideClosed || steps.every((x) => x.done)) return null;
  return (
    <Panel testId="first-steps">
      <div className={cx(kit.row, kit.rowBetween)}>
        <h2 className="t-h3">Getting started</h2>
        <Button size="sm" variant="quiet" onClick={() => actions.updateSettings({ guideClosed: true })} data-testid="close-guide">
          Hide
        </Button>
      </div>
      {steps.map((x) => (
        <button key={x.id} type="button" className={kit.listRow} onClick={x.go} disabled={x.done} style={{ width: '100%', textAlign: 'left' }}>
          <span className={cx(s.stepMark, x.done && s.stepDone)}>{x.done && <Check size={13} strokeWidth={3} aria-label="Done" />}</span>
          <span className={cx(kit.grow, !x.done && kit.hi)}>{x.title}</span>
          {!x.done && <ChevronRight size={16} aria-hidden />}
        </button>
      ))}
    </Panel>
  );
}

function QuickSheets({ sheet, onClose }: { sheet: null | 'weight' | 'steps' | 'water' | 'sleep'; onClose: () => void }) {
  const data = useData();
  const today = useToday();
  const units = useUnits();
  const snap = useSnapshot();
  const day = engine.dayOf(data, today);
  const [weight, setWeight] = useState<number | null>(null);
  // Not touched, or emptied: an emptied field lets the phone fill it in again.
  const [steps, setSteps] = useState<number | null | undefined>();
  const [sleep, setSleep] = useState(7.5);
  const phoneDay = useHealthReport((r) => r.days?.find((d) => d.date === today));
  if (!snap) return null;
  const shownWeight = weight ?? engine.weightValue(snap.body.weightKg, units, 1);
  const automatic = isNative && !data.settings.phoneHealth && (
    <Button block variant="quiet" onClick={() => navigate('health')}>
      Fill this in automatically
    </Button>
  );
  const cup = units === 'imperial' ? engine.flOzToMl(8) : 250;
  return (
    <>
      <Sheet open={sheet === 'weight'} onClose={onClose} eyebrow="Weigh-in" title="Today’s weight" testId="sheet-weight">
        <p className="t-small">Same conditions each time works best: after waking, before eating. Single readings jump around; FORMA follows the trend.</p>
        <Stepper label="weight" value={shownWeight} onChange={setWeight} step={0.1} decimals={1} min={units === 'imperial' ? 77 : 35} max={units === 'imperial' ? 660 : 300} unit={engine.weightUnit(units)} testId="weight-stepper" />
        <Button
          variant="primary"
          block
          size="lg"
          data-testid="save-weight"
          onClick={() => {
            actions.logBody({ date: today, weightKg: engine.round(engine.parseWeight(shownWeight, units), 2) });
            toast('Weight logged');
            setWeight(null);
            onClose();
          }}
        >
          Save
        </Button>
      </Sheet>
      <Sheet open={sheet === 'steps'} onClose={onClose} eyebrow="Movement" title="Steps today" testId="sheet-steps">
        <p className="t-small">
          {day.auto?.steps ? 'From your phone. Type a number only if this one is wrong.' : 'Copy the number from your phone or watch.'} Target: {snap.plan.habits.stepsPerDay.toLocaleString('en-US')}.
        </p>
        <NumberInput value={steps === undefined ? day.steps : steps} onChange={setSteps} unit="steps" min={0} max={100000} label="Steps" placeholder="e.g. 8400" testId="steps-input" />
        <Button
          variant="primary"
          block
          size="lg"
          data-testid="save-steps"
          onClick={() => {
            if (steps !== undefined) actions.setDay(today, { steps });
            if (steps === null) void syncHealth();
            setSteps(undefined);
            onClose();
          }}
        >
          Save
        </Button>
        {automatic}
      </Sheet>
      <Sheet open={sheet === 'water'} onClose={onClose} eyebrow="Hydration" title="Water today" testId="sheet-water">
        <Stat label="So far" value={engine.formatVolume(day.waterMl, units)} sub={`Target ${engine.formatVolume(snap.plan.habits.waterMl, units)}`} />
        <Bar value={day.waterMl / snap.plan.habits.waterMl} color="var(--cyan)" />
        <div className={kit.grid3}>
          <Button onClick={() => actions.setDay(today, { waterMl: day.waterMl + cup })} data-testid="water-glass">
            + Glass
          </Button>
          <Button onClick={() => actions.setDay(today, { waterMl: day.waterMl + cup * 2 })}>+ Bottle</Button>
          <Button variant="quiet" onClick={() => actions.setDay(today, { waterMl: Math.max(0, day.waterMl - cup) })}>
            Undo
          </Button>
        </div>
      </Sheet>
      <Sheet open={sheet === 'sleep'} onClose={onClose} eyebrow="Recovery" title="Last night’s sleep" testId="sheet-sleep">
        {day.auto?.sleepHours && <p className="t-small">From your phone. Change it only if it is wrong.</p>}
        <Stepper label="hours of sleep" value={day.sleepHours ?? sleep} onChange={(v) => (day.sleepHours === null ? setSleep(v) : actions.setDay(today, { sleepHours: v }))} step={0.5} decimals={1} min={0} max={14} unit="h" />
        <Button
          variant="primary"
          block
          size="lg"
          onClick={() => {
            if (day.sleepHours === null) actions.setDay(today, { sleepHours: sleep });
            onClose();
          }}
        >
          Save
        </Button>
        {day.sleepHours !== null && !day.auto?.sleepHours && (
          <Button
            block
            variant="quiet"
            data-testid="clear-sleep"
            onClick={() => {
              // Clearing without a number to put in its place would only lose the typed one.
              if (phoneDay?.sleepHours) actions.takeMeasured('sleepHours', phoneDay);
              else actions.setDay(today, { sleepHours: null });
              onClose();
            }}
          >
            {phoneDay?.sleepHours ? `Use ${phoneDay.sleepHours} h from my phone` : 'Clear'}
          </Button>
        )}
        {automatic}
      </Sheet>
    </>
  );
}

const VERDICT_TITLE: Record<CheckIn['verdict'], string> = { needData: 'Not enough data yet', onTrack: 'On track', tooSlow: 'Adjusting', tooFast: 'Adjusting', phaseComplete: 'Phase complete' };

function ReviewSheet({ review, onClose }: { review: CheckIn | null; onClose: () => void }) {
  const snap = useSnapshot();
  const units = useUnits();
  return (
    <Sheet open={review !== null} onClose={onClose} eyebrow="Weekly review" title={review ? review.headline || VERDICT_TITLE[review.verdict] : ''} testId="sheet-review">
      {review && snap && (
        <div className={s.verdict}>
          <p className="t-body">{review.detail}</p>
          <div className={kit.grid3}>
            <Stat label="Trend" value={review.trendKg === null ? '–' : engine.weightValue(review.trendKg, units, 1)} unit={engine.weightUnit(units)} size="var(--fs-xl)" />
            <Stat label="Per week" value={review.ratePctPerWeek === null ? '–' : `${review.ratePctPerWeek > 0 ? '+' : ''}${review.ratePctPerWeek}`} unit="%" size="var(--fs-xl)" />
            <Stat label="Calories" value={review.kcalAfter} color={review.kcalAfter !== review.kcalBefore ? 'var(--volt)' : undefined} unit="kcal" size="var(--fs-xl)" />
          </div>
          {review.verdict === 'phaseComplete' && <Note>Now in: {snap.phase.title}. {snap.phase.rationale}</Note>}
          {review.observedTdee !== null && <Dim label="You burn about" value={`${review.observedTdee} kcal a day`} />}
          <Button variant="primary" block size="lg" onClick={onClose}>
            Got it
          </Button>
        </div>
      )}
    </Sheet>
  );
}
