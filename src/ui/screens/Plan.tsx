import { ArrowRight, ChevronDown, Footprints, Play, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import * as engine from '@/engine';
import type { Phase, PhaseType, Plan as PlanData, SessionTemplate, UnitSystem } from '@/engine';
import { PHASE_COLOR, useData, useSnapshot, useToday, useUnits } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { LineChart, type LineSeries } from '../charts/charts';
import { Bar, Button, Dim, LinkButton, Note, Panel, Screen, SectionTitle, Segmented, Sheet, Stat, Tag, cx, kit } from '../kit/kit';
import { Help } from '../kit/Help';
import { href, navigate, useRoute } from '../router';
import { NowGoal, PhaseStrip, durationWords } from './parts';
import s from './Plan.module.css';

type Tab = 'roadmap' | 'training' | 'why';
const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: 'roadmap', label: 'Roadmap' },
  { value: 'training', label: 'Training' },
  { value: 'why', label: 'Why' },
];
const PHASE_VERB: Record<PhaseType, string> = { cut: 'Lose fat, keep muscle', build: 'Add muscle, stay lean', recomp: 'Trade fat for muscle', maintain: 'Hold your new shape' };
const signed = (v: number, unit = ''): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}${unit}`;

export function Plan() {
  const snap = useSnapshot();
  const route = useRoute();
  const initial = TABS.find((t) => t.value === route.query.get('tab'))?.value ?? 'roadmap';
  const [tab, setTab] = useState<Tab>(initial);
  if (!snap) return null;
  return (
    <Screen
      eyebrow="Your plan"
      title={tab === 'roadmap' ? 'Roadmap' : tab === 'training' ? 'Training' : 'The reasoning'}
      testId="screen-plan"
      right={
        <LinkButton to="replan" size="sm" icon={SlidersHorizontal}>
          Adjust
        </LinkButton>
      }
    >
      <Segmented options={TABS} value={tab} onChange={setTab} label="Plan sections" />
      {tab === 'roadmap' && <RoadmapTab plan={snap.plan} body={snap.body} />}
      {tab === 'training' && <TrainingTab plan={snap.plan} />}
      {tab === 'why' && <WhyTab plan={snap.plan} />}
    </Screen>
  );
}

// ───────────────────────────────────────────────────────────── roadmap

const SOONER_TITLE: Record<engine.SoonerOption['id'], string> = { update: 'Use a better route', pace: 'Go at the fast pace', most: 'Aim for most of the muscle first', half: 'Aim for half of the muscle first' };

/** Answers "can it go faster?" with real dates instead of a slider. */
function Sooner({ plan, body }: { plan: PlanData; body: engine.BodyState }) {
  const today = useToday();
  const units = useUnits();
  const options = useMemo(() => engine.soonerOptions(plan, body, today), [plan, body, today]);
  const [picked, setPicked] = useState<engine.SoonerOption | null>(null);
  if (options.length === 0) return null;
  const muscle = (o: engine.SoonerOption): string => `+${engine.formatWeight(o.muscleKg, units)} of muscle`;
  const saved = (o: engine.SoonerOption): string => (o.savedWeeks !== null ? `${durationWords(o.savedWeeks).replace('about ', '')} sooner` : o.id === 'update' ? 'your plan now stops before the goal' : durationWords(o.weeks));
  const detail = (o: engine.SoonerOption): string =>
    o.id === 'update'
      ? 'The planner found a shorter or more complete order of phases for the same goal.'
      : o.id === 'pace'
        ? 'Same goal. Fat-loss phases are stricter, still within safe limits.'
        : `${muscle(o)} at the same body fat. A visible change much earlier; you can set the full goal again when you get there.`;
  return (
    <>
      <SectionTitle>Get there sooner</SectionTitle>
      <Panel testId="sooner">
        {options.map((o) => (
          <button key={o.id} type="button" className={kit.listRow} style={{ width: '100%', textAlign: 'left' }} onClick={() => setPicked(o)} data-testid={`sooner-${o.id}`}>
            <span className={kit.grow}>
              <span className={kit.hi} style={{ display: 'block', fontWeight: 650 }}>
                {SOONER_TITLE[o.id]}
              </span>
              <span className="t-small" style={{ display: 'block' }}>
                Goal by {engine.formatDay(o.date, true)} · {saved(o)}
              </span>
            </span>
            <ArrowRight size={16} aria-hidden />
          </button>
        ))}
        <p className="t-small" style={{ marginTop: 12 }}>
          Muscle grows slowly for everyone, so eating or training far beyond the plan does not speed it up. Never missing protein, sleep or a session does the most to stay on time.
        </p>
      </Panel>
      <Sheet open={picked !== null} onClose={() => setPicked(null)} eyebrow="Change your plan" title={picked ? SOONER_TITLE[picked.id] : ''} testId="sheet-sooner">
        {picked && (
          <>
            <p className="t-body">{detail(picked)}</p>
            <div>
              <Dim label="Goal date" value={engine.formatDay(picked.date, true)} />
              <Dim label="Takes" value={durationWords(picked.weeks)} />
            </div>
            <p className="t-small">Your plan is rebuilt from today. Workouts, weigh-ins and food logs are kept.</p>
            <Button
              variant="primary"
              size="lg"
              block
              data-testid="apply-sooner"
              onClick={() => {
                actions.replan(picked.profile, picked.goal);
                setPicked(null);
                toast('Plan updated');
                window.scrollTo(0, 0);
              }}
            >
              Use this plan
            </Button>
            <Button block variant="quiet" onClick={() => setPicked(null)}>
              Keep my plan
            </Button>
          </>
        )}
      </Sheet>
    </>
  );
}

function RoadmapTab({ plan, body }: { plan: PlanData; body: engine.BodyState }) {
  const data = useData();
  const today = useToday();
  const units = useUnits();
  const week = engine.planWeek(plan, today);
  const total = plan.roadmap.totalWeeks;
  const end = engine.dateOfWeek(plan, total);
  const unit = engine.weightUnit(units);
  const t = plan.target;

  const chart = useMemo(() => {
    const projected: LineSeries = { id: 'plan', label: 'Plan', color: 'var(--ink-dim)', style: 'dashed', points: plan.roadmap.weekly.map((p) => ({ x: p.week * 7, y: engine.weightValue(p.weightKg, units, 2) })) };
    const logged: LineSeries = {
      id: 'logged',
      label: 'You',
      color: 'var(--volt)',
      points: engine.weightTrend(data.body).filter((p) => p.date >= plan.startDate).map((p) => ({ x: engine.dayNumber(p.date) - engine.dayNumber(plan.startDate), y: engine.weightValue(p.trendKg, units, 2) })),
    };
    const span = Math.max(7, total * 7);
    const labels = [0, 1, 2, 3].map((i) => {
      const x = Math.round((span * i) / 3);
      return { x, label: engine.formatDay(engine.addDays(plan.startDate, x), i === 0 || i === 3) };
    });
    return { series: logged.points.length > 1 ? [projected, logged] : [projected], labels };
  }, [plan, data.body, units, total]);

  return (
    <>
      <Panel ticks>
        <div className={kit.stackLoose}>
          <NowGoal plan={plan} units={units} height={190} />
          <PhaseStrip plan={plan} />
          <div>
            <Dim label="Fat" value={`${signed(engine.weightValue(t.fatChangeKg, units, 1))} ${unit}`} />
            <Dim label="Muscle" value={`${signed(engine.weightValue(t.leanChangeKg, units, 1))} ${unit}`} />
            <Dim label="Timeline" value={total === 0 ? 'Already there' : `${durationWords(total)} · ${engine.formatDay(end, true)}`} />
            {total > 0 && <Dim label="You are in" value={`Week ${Math.min(week + 1, total)} of ${total}`} />}
          </div>
        </div>
      </Panel>

      {plan.roadmap.warnings.map((w) => (
        <Note key={w} tone="warn">
          {w}
        </Note>
      ))}
      {t.notes.map((n) => (
        <Note key={n}>{n}</Note>
      ))}

      <Sooner plan={plan} body={body} />

      {plan.roadmap.weekly.length > 2 && (
        <Panel>
          <div className={kit.stack}>
            <SectionTitle>Projected body weight</SectionTitle>
            <LineChart series={chart.series} height={190} yUnit={unit} xLabels={chart.labels} markers={[{ y: engine.weightValue(t.target.weightKg, units, 2), label: `Goal ${engine.formatWeight(t.target.weightKg, units)}` }]} ariaLabel={`Projected body weight from ${engine.formatWeight(t.start.weightKg, units)} to ${engine.formatWeight(t.target.weightKg, units)} over ${durationWords(total)}.`} />
            <p className="t-small">The dashed line is the plan. It is a projection, not a promise: your weekly review moves the calories to keep you on it.</p>
          </div>
        </Panel>
      )}

      <SectionTitle action={<Help term="phases" />}>Phases</SectionTitle>
      {plan.roadmap.phases.map((p, i) => (
        <PhaseCard key={p.id} plan={plan} phase={p} index={i} units={units} today={today} />
      ))}

      {plan.roadmap.milestones.length > 0 && (
        <>
          <SectionTitle>Milestones</SectionTitle>
          <Panel>
            <div className={s.miles}>
              {plan.roadmap.milestones.map((m) => (
                <div key={`${m.week}-${m.title}`} className={cx(s.mile, m.week <= week && s.mileDone)}>
                  <span className="t-label">{engine.formatDay(engine.dateOfWeek(plan, m.week), true)}</span>
                  <span>
                    <span className={s.mileTitle}>{m.title}</span>
                    <span className="t-small" style={{ display: 'block' }}>
                      {m.detail}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </Panel>
        </>
      )}

      <LinkButton to="replan" block icon={RefreshCw}>
        Change goal, schedule or equipment
      </LinkButton>
    </>
  );
}

function PhaseCard({ plan, phase, index, units, today }: { plan: PlanData; phase: Phase; index: number; units: UnitSystem; today: string }) {
  const now = index === plan.phaseIndex;
  const done = index < plan.phaseIndex;
  const from = engine.dateOfWeek(plan, phase.startWeek);
  const to = engine.dateOfWeek(plan, phase.startWeek + phase.weeks);
  const nutrition = now ? plan.nutrition : phase.nutrition;
  const inPhase = engine.phaseWeek(plan, today);
  return (
    <Panel tone={now ? 'raised' : undefined} style={done ? { opacity: 0.6 } : undefined} testId={`phase-${index}`}>
      <div className={s.phase}>
        <span className={s.phaseRail} style={{ background: PHASE_COLOR[phase.type] }} />
        <div className={s.phaseBody}>
          <div className={s.phaseHead}>
            <div>
              <p className="t-label">
                {engine.formatDay(from)} → {engine.formatDay(to, true)} · {phase.weeks} wk
              </p>
              <h3 className={s.phaseTitle}>{phase.title}</h3>
              <p className="t-small">{PHASE_VERB[phase.type]}</p>
            </div>
            {now ? <Tag color="var(--volt)">{`Now · wk ${Math.min(inPhase + 1, Math.max(1, phase.weeks))}`}</Tag> : done ? <Tag>Done</Tag> : null}
          </div>
          <div className={s.shift}>
            <div>
              <span className={cx('t-num', s.shiftValue)}>{engine.formatWeight(phase.start.weightKg, units)}</span>
              <span className="t-label" style={{ display: 'block' }}>
                {engine.round(phase.start.bodyFatPct, 1)} % fat
              </span>
            </div>
            <ArrowRight size={16} color="var(--ink-faint)" aria-hidden />
            <div className={s.shiftEnd}>
              <span className={cx('t-num', s.shiftValue)}>{engine.formatWeight(phase.end.weightKg, units)}</span>
              <span className="t-label" style={{ display: 'block' }}>
                {engine.round(phase.end.bodyFatPct, 1)} % fat
              </span>
            </div>
          </div>
          <div className={kit.grid3}>
            <Stat label="Calories" value={nutrition.kcal.toLocaleString('en-US')} size="var(--fs-lg)" sub={Math.abs(nutrition.deltaKcal) < 40 ? 'maintenance' : `${signed(Math.round(nutrition.deltaKcal))} / day`} />
            <Stat label="Protein" value={nutrition.proteinG} unit="g" size="var(--fs-lg)" />
            <Stat label="Pace" value={phase.weeklyRatePct === 0 ? '0' : signed(engine.round(phase.weeklyRatePct, 2))} unit="% / wk" size="var(--fs-lg)" />
          </div>
          <p className={s.prose}>{phase.rationale}</p>
          <p className="t-small">
            <strong style={{ color: 'var(--ink-hi)' }}>How long:</strong> {phase.exit.charAt(0).toLowerCase() + phase.exit.slice(1)}
          </p>
        </div>
      </div>
    </Panel>
  );
}

// ───────────────────────────────────────────────────────────── training

function TrainingTab({ plan }: { plan: PlanData }) {
  const data = useData();
  const today = useToday();
  const program = plan.program;
  const next = engine.sessionAt(plan, data.rotationIndex);
  const [open, setOpen] = useState<string | null>(next.id);
  const deload = engine.isDeloadWeek(plan, today);
  const volume = useMemo(
    () =>
      (Object.entries(program.weeklySets) as Array<[engine.Muscle, number]>)
        .filter(([, sets]) => sets >= 1)
        .sort((a, b) => b[1] - a[1]),
    [program],
  );
  const top = Math.max(1, ...volume.map(([, v]) => v));
  const focusMuscles = new Set(plan.goal.focus);
  return (
    <>
      <Panel ticks>
        <div className={kit.stackLoose}>
          <div>
            <p className="t-label">{program.daysPerWeek} days a week</p>
            <h2 className="t-h2">{program.splitName}</h2>
          </div>
          <div className={s.days} role="img" aria-label={`Training days: ${plan.profile.weekdays.map((d) => engine.WEEKDAY_LONG[d]).join(', ')}`}>
            {engine.WEEKDAY_SHORT.map((d, i) => (
              <span key={d} className={cx(s.day, plan.profile.weekdays.includes(i as engine.Weekday) && s.dayOn)}>
                {d}
              </span>
            ))}
          </div>
          <div>
            <Dim label="Session length" value={`about ${Math.round(program.sessions.reduce((n, x) => n + x.estMinutes, 0) / Math.max(1, program.sessions.length))} min`} />
            <Dim label={<>Easy week <Help term="easyWeek" /></>} value={`every ${program.deloadEveryWeeks} weeks`} />
            <Dim label="Order" value={program.rotation.map((id) => program.sessions.find((x) => x.id === id)?.name ?? id).join(' · ')} />
          </div>
          {deload && <Note>This is an easy week: same exercises, fewer sets, lighter weights. It is part of the plan, not a step back.</Note>}
        </div>
      </Panel>

      <SectionTitle action={<Help term="sets" />}>Sessions</SectionTitle>
      {program.sessions.map((session) => (
        <SessionCard key={session.id} session={session} isNext={session.id === next.id} open={open === session.id} onToggle={() => setOpen(open === session.id ? null : session.id)} />
      ))}

      <SectionTitle>Weekly sets per muscle</SectionTitle>
      <Panel>
        <div className={s.volume}>
          {volume.map(([muscle, sets]) => {
            const info = engine.MUSCLE_INFO[muscle];
            const focus = focusMuscles.has(info.area);
            return (
              <div key={muscle} className={s.volRow}>
                <span style={focus ? { color: 'var(--volt)' } : undefined}>{info.label}</span>
                <Bar value={sets / top} color={focus ? 'var(--volt)' : 'var(--ink-dim)'} height={6} />
                <span className={s.volNum}>{Math.round(sets)}</span>
              </div>
            );
          })}
        </div>
        <p className="t-small" style={{ marginTop: 12 }}>
          How many sets each muscle gets in a week. Muscles that only help count as half. {plan.goal.focus.length > 0 ? 'Your focus areas are highlighted and get extra work.' : 'Around 10 or more per muscle is the range where most growth happens.'}
        </p>
      </Panel>

      <SectionTitle>Movement outside the gym</SectionTitle>
      <Panel>
        <div className={kit.stack}>
          <div className={kit.grid3}>
            <Stat label="Steps" value={program.cardio.stepsPerDay.toLocaleString('en-US')} unit="/ day" size="var(--fs-lg)" />
            <Stat label="Cardio" value={program.cardio.sessionsPerWeek} unit="× / wk" size="var(--fs-lg)" />
            <Stat label="Each" value={program.cardio.minutesPerSession} unit="min" size="var(--fs-lg)" />
          </div>
          <div className={kit.row} style={{ alignItems: 'flex-start' }}>
            <Footprints size={16} color="var(--ink-dim)" style={{ flex: 'none', marginTop: 3 }} aria-hidden />
            <p className={s.prose}>{program.cardio.description}</p>
          </div>
        </div>
      </Panel>

      <SectionTitle>Why it is built this way</SectionTitle>
      <Panel>
        <ul className={s.bullets}>
          {program.rationale.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Panel>
      <LinkButton to="library" block>
        Browse the exercise library
      </LinkButton>
    </>
  );
}

function SessionCard({ session, isNext, open, onToggle }: { session: SessionTemplate; isNext: boolean; open: boolean; onToggle: () => void }) {
  const data = useData();
  const plan = data.plan!;
  const resolved = useMemo(() => {
    const taken = new Set<string>();
    return session.slots.map((slot) => {
      const ex = engine.resolveSlotExercise(slot, { profile: plan.profile, chainLevels: data.chainLevels, swaps: data.swaps }, taken);
      taken.add(ex.id);
      return { slot, ex };
    });
  }, [session, plan.profile, data.chainLevels, data.swaps]);
  const sets = session.slots.reduce((n, x) => n + x.sets, 0);
  const active = data.activeWorkout;
  return (
    <Panel tone={isNext ? 'raised' : undefined} testId={`session-${session.id}`}>
      <div className={s.session}>
        <button type="button" className={s.sessionHead} onClick={onToggle} aria-expanded={open}>
          <span>
            <span className="t-label">
              {session.focus} · {session.estMinutes} min · {sets} sets
            </span>
            <span className={s.sessionName} style={{ display: 'block' }}>
              {session.name}
            </span>
          </span>
          <span className={kit.row}>
            {isNext && <Tag color="var(--volt)">Next up</Tag>}
            <ChevronDown size={18} className={cx(s.chev, open && s.chevOpen)} aria-hidden />
          </span>
        </button>
        {open && (
          <>
            {session.warmup.length > 0 && (
              <p className="t-small">
                <strong style={{ color: 'var(--ink-hi)' }}>Warm-up:</strong> {session.warmup.map((w) => w.name).join(', ')}.
              </p>
            )}
            <div className={s.slots}>
              {resolved.map(({ slot, ex }, i) => (
                <a key={slot.id} href={href(`exercise/${ex.id}`)} className={s.slot}>
                  <span className="t-label">{slot.superset ?? String(i + 1).padStart(2, '0')}</span>
                  <span>
                    <span className={s.slotName}>{ex.name}</span>
                    {slot.note && (
                      <span className="t-small" style={{ display: 'block' }}>
                        {slot.note}
                      </span>
                    )}
                  </span>
                  <span className={s.slotDose}>
                    {slot.sets} × {slot.reps[0] === slot.reps[1] ? slot.reps[0] : `${slot.reps[0]}–${slot.reps[1]}`}
                    {ex.measure === 'seconds' ? ' s' : ''}
                  </span>
                </a>
              ))}
            </div>
            {session.slots.some((x) => x.superset) && <p className="t-small">Moves sharing a letter are done back to back to save time.</p>}
            {session.finisher && (
              <p className="t-small">
                <strong style={{ color: 'var(--ink-hi)' }}>Finisher:</strong> {session.finisher.name}, {session.finisher.minutes} min. {session.finisher.detail}
              </p>
            )}
            {active ? (
              active.sessionId === session.id && (
                <LinkButton to="workout" variant="primary" block icon={Play}>
                  Continue this workout
                </LinkButton>
              )
            ) : (
              <Button
                variant={isNext ? 'primary' : 'default'}
                block
                icon={Play}
                data-testid={`start-${session.id}`}
                onClick={() => {
                  actions.startWorkout(session.id);
                  navigate('workout');
                }}
              >
                Start {session.name}
              </Button>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

// ───────────────────────────────────────────────────────────── why

function WhyTab({ plan }: { plan: PlanData }) {
  const items = useMemo(() => engine.buildExplanations(plan), [plan]);
  return (
    <>
      <p className="t-small">Every number in your plan comes from a published method. Nothing here is a secret formula, and you can check each source.</p>
      {items.map((e) => (
        <Panel key={e.id} testId={`why-${e.id}`}>
          <div className={s.why}>
            <h3 className={s.whyTitle}>{e.title}</h3>
            <p className={s.prose}>{e.body}</p>
            {(e.refs?.length ?? 0) > 0 && (
              <div className={s.refs}>
                {e.refs?.map((id) => {
                  const ref = engine.findReference(id);
                  return ref ? (
                    <a key={id} href={href('science')} className="t-label" style={{ color: 'var(--volt)' }}>
                      {`${ref.authors.split(',')[0]} ${ref.year}`}
                    </a>
                  ) : null;
                })}
              </div>
            )}
          </div>
        </Panel>
      ))}
      <LinkButton to="science" block>
        All sources and limits of this app
      </LinkButton>
      <p className="t-small">{engine.DISCLAIMER}</p>
    </>
  );
}
