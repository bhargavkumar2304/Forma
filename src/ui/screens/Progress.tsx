import { Camera, ChevronRight, Scale, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import * as engine from '@/engine';
import type { BodyLog, IsoDate, PersonalRecord, UnitSystem, WorkoutLog } from '@/engine';
import { loadPhotos, usePhotos } from '@/state/photos';
import { useData, useSnapshot, useToday, useUnits, type Snapshot } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { BarChart, LineChart, Radar, type LineSeries } from '../charts/charts';
import { AchievementIcon, Bar, Button, Chip, Empty, Field, Note, NumberInput, Panel, Screen, SectionTitle, Segmented, Sheet, Stat, Stepper, Tag, cx, kit } from '../kit/kit';
import { Help } from '../kit/Help';
import { href } from '../router';
import s from './Progress.module.css';

type Range = '4w' | '12w' | 'all';

const signed = (v: number): string => `${v > 0 ? '+' : ''}${v}`;
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
const weight = (kg: number, units: UnitSystem): string => engine.formatWeight(kg, units);

/** Four evenly spaced dates across a range of day numbers. */
function dayLabels(from: number, to: number): Array<{ x: number; label: string }> {
  const steps = to > from ? [0, 1, 2, 3] : [0];
  return steps.map((i) => {
    const x = Math.round(from + ((to - from) * i) / 3);
    return { x, label: engine.formatDay(engine.fromDayNumber(x)) };
  });
}

/** The part of a line between two x values, with interpolated ends. */
function clip(points: Array<{ x: number; y: number }>, from: number, to: number): Array<{ x: number; y: number }> {
  const at = (x: number): Array<{ x: number; y: number }> => {
    const i = points.findIndex((p) => p.x >= x);
    const a = points[i - 1];
    const b = points[i];
    return a && b && b.x > x ? [{ x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) }] : [];
  };
  return [...at(from), ...points.filter((p) => p.x >= from && p.x <= to), ...at(to)];
}

export function Progress() {
  const data = useData();
  const today = useToday();
  const units = useUnits();
  const snap = useSnapshot();
  if (!snap) return null;

  return (
    <Screen testId="screen-progress" eyebrow="Your record" title="Progress">
      <LevelCard snap={snap} data={data} today={today} />
      <Attributes data={data} today={today} />
      <Weight snap={snap} body={data.body} today={today} units={units} />
      <PhotosLink />
      <Composition snap={snap} units={units} />
      <Training snap={snap} workouts={data.workouts} today={today} />
      <Strength workouts={data.workouts} units={units} />
      <Records workouts={data.workouts} units={units} />
      <History workouts={data.workouts} bodyKg={snap.body.weightKg} units={units} />
      <Achievements data={data} today={today} />
      <Reviews checkIns={data.checkIns} />
    </Screen>
  );
}

type Data = ReturnType<typeof useData>;

// ───────────────────────────────────────────────────────────── level and attributes

function LevelCard({ snap, data, today }: { snap: Snapshot; data: Data; today: IsoDate }) {
  const { level, plan } = snap;
  const streak = useMemo(() => engine.weekStreak(data.workouts, plan.profile.daysPerWeek, today), [data.workouts, plan.profile.daysPerWeek, today]);
  const next = engine.RANKS.find((r) => r.from > level.level);
  return (
    <Panel ticks testId="level-card" className={s.level}>
      <div className={s.levelHead}>
        <span className={cx('t-num', s.levelNum)}>{level.level}</span>
        <div className={s.levelName}>
          <span className="t-label">Level</span>
          <h2 className={cx('t-display', s.rank)}>{level.title}</h2>
          <span className="t-label">{level.totalXp.toLocaleString('en-US')} XP total</span>
        </div>
      </div>
      <div className={cx(kit.stack, kit.stackTight)}>
        <Bar value={level.progress} />
        <div className={s.split}>
          <span className={s.mono}>
            {level.xpIntoLevel} / {level.xpForLevel}
          </span>
          <span className={s.mono}>
            {level.xpForLevel - level.xpIntoLevel} XP to level {level.level + 1}
          </span>
        </div>
        <p className="t-small">{next ? `Next rank: ${next.title} at level ${next.from}.` : 'You hold the highest rank.'}</p>
      </div>
      <div className={cx(kit.grid2, s.ruled)}>
        <Stat label="Week streak" value={streak.current} unit={streak.current === 1 ? 'week' : 'weeks'} color={streak.current > 0 ? 'var(--volt)' : undefined} />
        <Stat label="Best streak" value={streak.best} unit={streak.best === 1 ? 'week' : 'weeks'} />
      </div>
    </Panel>
  );
}

function Attributes({ data, today }: { data: Data; today: IsoDate }) {
  const axes = useMemo(() => {
    const a = engine.attributes(data, today);
    return [
      { label: 'Strength', value: a.strength },
      { label: 'Muscle', value: a.muscle },
      { label: 'Conditioning', value: a.conditioning },
      { label: 'Consistency', value: a.consistency },
      { label: 'Nutrition', value: a.nutrition },
      { label: 'Recovery', value: a.recovery },
    ];
  }, [data, today]);
  return (
    <>
      <SectionTitle>Your fitness profile</SectionTitle>
      <Panel>
        <Radar axes={axes} size={240} ariaLabel={`Attributes out of 100: ${axes.map((a) => `${a.label} ${a.value}`).join(', ')}`} />
        <p className={cx('t-small', kit.center, s.caption)}>Scored from 0 to 100 using only what you have logged.</p>
      </Panel>
    </>
  );
}

// ───────────────────────────────────────────────────────────── weight and body

function Weight({ snap, body, today, units }: { snap: Snapshot; body: BodyLog[]; today: IsoDate; units: UnitSystem }) {
  const { plan } = snap;
  const [range, setRange] = useState<Range>('12w');
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const unit = engine.weightUnit(units);
  const trend = useMemo(() => engine.weightTrend(body), [body]);
  const goalKg = plan.target.target.weightKg;

  const chart = useMemo(() => {
    const now = engine.dayNumber(today);
    const value = (kg: number): number => engine.weightValue(kg, units, 2);
    const first = trend[0] ? engine.dayNumber(trend[0].date) : now;
    const from = range === 'all' ? Math.min(first, engine.dayNumber(plan.startDate)) : now - (range === '4w' ? 28 : 84);
    // Look a little ahead so the plan line shows where the trend is heading.
    const ahead = range === '4w' ? 7 : range === '12w' ? 14 : Math.max(28, Math.round((now - from) / 4));
    const to = now + ahead;
    const shown = trend.filter((p) => engine.dayNumber(p.date) >= from);
    const projection = clip(
      plan.roadmap.weekly.map((p) => ({ x: engine.dayNumber(engine.addDays(plan.startDate, p.week * 7)), y: value(p.weightKg) })),
      shown[0] ? Math.max(from, Math.min(engine.dayNumber(shown[0].date), engine.dayNumber(plan.startDate))) : from,
      to,
    );
    const series: LineSeries[] = [
      { id: 'raw', label: 'Weigh-ins', color: 'var(--ink-faint)', style: 'dots', points: shown.map((p) => ({ x: engine.dayNumber(p.date), y: value(p.weightKg) })) },
      { id: 'plan', label: 'Plan', color: 'var(--ink-dim)', style: 'dashed', points: projection },
      { id: 'trend', label: 'Trend', color: 'var(--ink-hi)', style: 'line', points: shown.map((p) => ({ x: engine.dayNumber(p.date), y: value(p.trendKg) })) },
    ];
    const xs = series.flatMap((l) => l.points.map((p) => p.x));
    return { series, labels: xs.length ? dayLabels(Math.min(...xs), Math.max(...xs)) : [] };
  }, [trend, range, today, units, plan]);

  const first = trend[0];
  const latest = trend.at(-1);
  const change = first && latest ? engine.round(engine.weightValue(latest.trendKg, units, 3) - engine.weightValue(first.trendKg, units, 3), 1) : null;
  const goalText = `Goal ${engine.weightValue(goalKg, units)}`;

  return (
    <>
      <SectionTitle>Weight</SectionTitle>
      <Panel testId="weight-chart" className={kit.stack}>
        <Segmented<Range>
          label="Chart range"
          value={range}
          onChange={setRange}
          options={[
            { value: '4w', label: '4 weeks' },
            { value: '12w', label: '12 weeks' },
            { value: 'all', label: 'All' },
          ]}
        />
        <LineChart
          series={chart.series}
          height={200}
          yUnit={unit}
          xLabels={chart.labels}
          markers={[{ y: engine.weightValue(goalKg, units, 2), label: goalText }]}
          ariaLabel={latest ? `Body weight. Trend now ${weight(latest.trendKg, units)}, goal ${weight(goalKg, units)}.` : `Body weight plan toward a goal of ${weight(goalKg, units)}. No weigh-ins in this range.`}
        />
        <div className={s.legend}>
          <span>
            <i className={s.keyDot} /> Weigh-ins
          </span>
          <span>
            <i className={s.keyLine} /> Trend
          </span>
          <span>
            <i className={s.keyDash} /> Plan
          </span>
          <span>
            <i className={s.keyGoal} /> Goal
          </span>
        </div>
        <div className={cx(kit.grid3, s.ruled)}>
          <Stat label="Trend now" value={latest ? engine.weightValue(latest.trendKg, units) : '–'} unit={unit} sub="smoothed" size="var(--fs-xl)" />
          <Stat label="Change" value={change === null ? '–' : signed(change)} unit={unit} sub={first ? `since ${engine.formatDay(first.date)}` : 'no weigh-ins'} size="var(--fs-xl)" />
          <Stat label="Body fat" value={engine.round(snap.body.bodyFatPct, 1)} unit="%" sub="estimate" size="var(--fs-xl)" />
        </div>
        <Button block icon={Scale} onClick={() => setOpen(true)} data-testid="log-body">
          Log weight or measurements
        </Button>
      </Panel>
      {open && <BodySheet snap={snap} body={body} today={today} units={units} onClose={close} />}
    </>
  );
}

const TAPE = [
  ['neckCm', 'Neck'],
  ['waistCm', 'Waist'],
  ['hipsCm', 'Hips'],
  ['chestCm', 'Chest'],
  ['armCm', 'Arm'],
  ['thighCm', 'Thigh'],
] as const;
type TapeKey = (typeof TAPE)[number][0];

/** Mounted only while open, so every visit starts from a clean form. */
function BodySheet({ snap, body, today, units, onClose }: { snap: Snapshot; body: BodyLog[]; today: IsoDate; units: UnitSystem; onClose: () => void }) {
  const { profile } = snap.plan;
  const lastKg = [...body].reverse().find((b) => b.weightKg !== undefined)?.weightKg ?? snap.body.weightKg;
  const [kg, setKg] = useState<number | null>(null);
  const [fat, setFat] = useState<number | null>(null);
  const [tape, setTape] = useState<Partial<Record<TapeKey, number | null>>>({});
  const shown = kg ?? engine.weightValue(lastKg, units);
  const lengthUnit = units === 'imperial' ? 'in' : 'cm';
  const cm = (key: TapeKey): number | undefined => {
    const v = tape[key];
    return v ? engine.round(engine.parseLength(v, units), 1) : undefined;
  };

  const neck = cm('neckCm');
  const waist = cm('waistCm');
  const hips = cm('hipsCm');
  const ready = neck !== undefined && waist !== undefined && (profile.sex === 'male' || hips !== undefined);
  const navy = ready ? engine.navyBodyFat({ sex: profile.sex, heightCm: profile.heightCm, neckCm: neck, waistCm: waist, hipsCm: hips }) : null;

  const save = (): void => {
    const entry: BodyLog = { date: today };
    for (const [key] of TAPE) {
      const v = cm(key);
      if (v !== undefined) entry[key] = v;
    }
    if (fat) entry.bodyFatPct = engine.round(engine.clamp(fat, 3, 60), 1);
    // An untouched weight is only a weigh-in when there is nothing else to save.
    if (kg !== null || Object.keys(entry).length === 1) entry.weightKg = engine.round(engine.parseWeight(shown, units), 2);
    actions.logBody(entry);
    toast('Saved');
    onClose();
  };

  return (
    <Sheet open onClose={onClose} eyebrow={engine.formatDayLong(today)} title="Weight and measurements" testId="sheet-body">
      <div className={cx(kit.stack, kit.stackTight)}>
        <span className="t-label">Body weight</span>
        <Stepper label="weight" value={shown} onChange={setKg} step={0.1} decimals={1} min={units === 'imperial' ? 77 : 35} max={units === 'imperial' ? 660 : 300} unit={engine.weightUnit(units)} />
        <p className="t-small">Everything below is optional. If you fill any of it, weight is saved only when you change it.</p>
      </div>
      <Field label="Body fat">
        <NumberInput value={fat} onChange={setFat} unit="%" step={0.1} min={3} max={60} label="Body fat percent" />
      </Field>
      <div className={s.tape}>
        {TAPE.map(([key, label]) => (
          <Field key={key} label={label}>
            <NumberInput value={tape[key] ?? null} onChange={(v) => setTape((t) => ({ ...t, [key]: v }))} unit={lengthUnit} step={0.1} label={`${label}, ${lengthUnit}`} />
          </Field>
        ))}
      </div>
      {navy !== null && (
        <Note>
          <div className={cx(kit.row, kit.rowBetween)}>
            <span>Tape estimate (US Navy method): about {engine.round(navy, 1)} % body fat.</span>
            <Button size="sm" onClick={() => setFat(engine.round(navy, 1))}>
              Use this
            </Button>
          </div>
        </Note>
      )}
      <Button variant="primary" block size="lg" onClick={save} data-testid="save-body">
        Save
      </Button>
    </Sheet>
  );
}

function PhotosLink() {
  const { photos } = usePhotos();
  useEffect(() => void loadPhotos(), []);
  const last = photos.at(-1);
  return (
    <>
      <SectionTitle>Progress photos</SectionTitle>
      <Panel>
        <a className={kit.listRow} href={href('photos')} data-testid="open-photos">
          <Camera size={18} aria-hidden />
          <span className={kit.grow}>
            <span className={kit.hi} style={{ display: 'block' }}>
              {last ? 'Compare and add photos' : 'Take your first photo'}
            </span>
            <span className="t-small">{last ? `${plural(photos.length, 'photo')}, last on ${engine.formatDay(last.date)}` : 'Shows what the scale misses. Kept on this device only'}</span>
          </span>
          <ChevronRight size={16} aria-hidden />
        </a>
      </Panel>
    </>
  );
}

function Composition({ snap, units }: { snap: Snapshot; units: UnitSystem }) {
  const { body, plan } = snap;
  const unit = engine.weightUnit(units);
  return (
    <>
      <SectionTitle action={<Help term="body" />}>What your body is made of</SectionTitle>
      <Panel className={s.four}>
        <Stat label="Lean mass" value={engine.weightValue(body.leanKg, units)} unit={unit} sub="Everything that is not fat" />
        <Stat label="Fat mass" value={engine.weightValue(body.fatKg, units)} unit={unit} sub="Estimated weight of body fat" />
        <Stat label="BMI" value={engine.round(engine.bmi(body.weightKg, plan.profile.heightCm), 1)} sub="Weight relative to height" />
        <Stat label="Muscle index" value={engine.round(engine.ffmi(body.leanKg, plan.profile.heightCm), 1)} sub="Muscle relative to height" />
      </Panel>
    </>
  );
}

// ───────────────────────────────────────────────────────────── training

function Training({ snap, workouts, today }: { snap: Snapshot; workouts: WorkoutLog[]; today: IsoDate }) {
  const { plan } = snap;
  const target = plan.profile.daysPerWeek;

  const weeks = useMemo(() => {
    const monday = engine.startOfWeek(today);
    return Array.from({ length: 10 }, (_, i) => {
      const start = engine.addDays(monday, (i - 9) * 7);
      const count = workouts.filter((w) => engine.startOfWeek(w.date) === start).length;
      return { label: engine.formatDay(start), value: count, highlight: i === 9 };
    });
  }, [workouts, today]);

  const areas = useMemo(() => {
    const done = engine.emptyMuscleRecord();
    for (const w of workouts) {
      const ago = engine.diffDays(w.date, today);
      if (ago < 0 || ago > 6) continue;
      for (const log of w.exercises) {
        const ex = engine.findExercise(log.exerciseId);
        if (!ex || ex.kind === 'mobility' || ex.kind === 'cardio') continue;
        const sets = log.sets.filter((x) => x.done && !x.warmup).length;
        for (const m of ex.primary) done[m] += sets;
        for (const m of ex.secondary) done[m] += sets * 0.5;
      }
    }
    return engine.FOCUS_AREAS.map((area) => {
      const info = engine.FOCUS_INFO[area];
      return {
        area,
        label: info.label,
        have: engine.round(info.muscles.reduce((n, m) => n + done[m], 0), 1),
        want: Math.round(info.muscles.reduce((n, m) => n + plan.program.weeklySets[m], 0)),
      };
    });
  }, [workouts, today, plan.program.weeklySets]);

  const max = Math.max(1, ...areas.map((a) => Math.max(a.have, a.want)));

  return (
    <>
      <SectionTitle>Training</SectionTitle>
      <Panel className={kit.stack}>
        <div className={s.split}>
          <h3 className="t-label">Sessions per week</h3>
          <span className="t-label">Target {target}</span>
        </div>
        <BarChart bars={weeks} target={target} height={140} ariaLabel={`Sessions per week for the last 10 weeks, oldest first: ${weeks.map((w) => w.value).join(', ')}. Target ${target}.`} />
        <div className={cx(s.split, s.ruled)}>
          <h3 className="t-label">Sets per muscle, last 7 days</h3>
          <span className="t-label">Done / plan</span>
        </div>
        <ul className={s.areas}>
          {areas.map((a) => (
            <li key={a.area} className={s.area}>
              <span className={s.areaName}>{a.label}</span>
              <span className={s.track} aria-hidden>
                <span className={s.fill} style={{ width: `${(a.have / max) * 100}%`, background: a.have >= a.want && a.want > 0 ? 'var(--volt)' : undefined }} />
                {a.want > 0 && <span className={s.goalTick} style={{ left: `${(a.want / max) * 100}%` }} />}
              </span>
              <span className={s.mono}>
                {a.have} / {a.want}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function Strength({ workouts, units }: { workouts: WorkoutLog[]; units: UnitSystem }) {
  const top = useMemo(() => {
    const count = new Map<string, number>();
    for (const w of workouts) {
      for (const log of w.exercises) {
        const ex = engine.findExercise(log.exerciseId);
        if (!ex || ex.kind === 'mobility' || ex.kind === 'cardio' || !log.sets.some((x) => x.done && !x.warmup)) continue;
        count.set(ex.id, (count.get(ex.id) ?? 0) + 1);
      }
    }
    return [...count]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => engine.getExercise(id));
  }, [workouts]);
  const [picked, setPicked] = useState<string | null>(null);
  const ex = top.find((e) => e.id === picked) ?? top[0];

  const view = useMemo(() => {
    if (!ex) return null;
    const history = engine.exerciseHistory(workouts, ex.id);
    const metric = history.some((h) => h.e1rm > 0) ? 'e1rm' : ex.measure === 'seconds' ? 'seconds' : 'reps';
    const points = history.filter((h) => h[metric] > 0).map((h) => ({ x: engine.dayNumber(h.date), y: metric === 'e1rm' ? engine.weightValue(h.e1rm, units) : h[metric] }));
    const unit = metric === 'e1rm' ? engine.weightUnit(units) : metric === 'seconds' ? 's' : 'reps';
    const name = metric === 'e1rm' ? 'Estimated one-rep max' : metric === 'seconds' ? 'Longest hold' : 'Most reps in a set';
    const xs = points.map((p) => p.x);
    return { points, unit, name, labels: xs.length ? dayLabels(Math.min(...xs), Math.max(...xs)) : [] };
  }, [ex, workouts, units]);

  const first = view?.points[0];
  const last = view?.points.at(-1);
  const change = first && last ? engine.round(last.y - first.y, 1) : 0;

  return (
    <>
      <SectionTitle>Strength</SectionTitle>
      <Panel testId="strength" className={kit.stack}>
        {!ex || !view ? (
          <Empty title="No lifts logged yet">Finish a workout and your progress on each exercise is charted here.</Empty>
        ) : (
          <>
            <div className={kit.chipRow}>
              {top.map((e) => (
                <span key={e.id} className={s.chipBox}>
                  <Chip active={e.id === ex.id} onClick={() => setPicked(e.id)}>
                    {e.name}
                  </Chip>
                </span>
              ))}
            </div>
            {view.points.length === 0 || !first || !last ? (
              <p className="t-small">No reps recorded for this exercise yet.</p>
            ) : (
              <>
                <div className={cx(kit.grid3, s.ruled)}>
                  <Stat label="Latest" value={last.y} unit={view.unit} sub={engine.formatDay(engine.fromDayNumber(last.x))} size="var(--fs-xl)" />
                  <Stat label="First" value={first.y} unit={view.unit} sub={engine.formatDay(engine.fromDayNumber(first.x))} size="var(--fs-xl)" />
                  <Stat label="Change" value={signed(change)} unit={view.unit} sub={plural(view.points.length, 'session')} color={change > 0 ? 'var(--volt)' : undefined} size="var(--fs-xl)" />
                </div>
                <p className="t-label">
                  {view.name}
                  {view.name.startsWith('Estimated') ? ' · from weight and reps' : ''}
                </p>
                <LineChart series={[{ id: ex.id, label: ex.name, color: 'var(--volt)', points: view.points }]} height={160} yUnit={view.unit} xLabels={view.labels} ariaLabel={`${ex.name}, ${view.name.toLowerCase()}: ${first.y} ${view.unit} at first, ${last.y} ${view.unit} latest, over ${plural(view.points.length, 'session')}.`} />
              </>
            )}
          </>
        )}
      </Panel>
    </>
  );
}

const RECORD_KIND: Record<PersonalRecord['kind'], string> = { weight: 'Heaviest weight', reps: 'Most reps', e1rm: 'Estimated one-rep max', volume: 'Most volume', hold: 'Longest hold' };

function recordValue(r: PersonalRecord, units: UnitSystem): string {
  if (r.kind === 'reps') return `${r.value} reps`;
  if (r.kind === 'hold') return `${r.value} s`;
  return weight(r.value, units);
}

function Records({ workouts, units }: { workouts: WorkoutLog[]; units: UnitSystem }) {
  const records = useMemo(
    () =>
      workouts
        .flatMap((w) => w.records ?? [])
        .reverse()
        .slice(0, 8),
    [workouts],
  );
  return (
    <>
      <SectionTitle>Records</SectionTitle>
      <Panel>
        {records.length === 0 ? (
          <Empty title="No records yet">The first session of a move sets your baseline. Beat it and it shows up here.</Empty>
        ) : (
          records.map((r, i) => (
            <div key={`${r.date}-${r.exerciseId}-${i}`} className={kit.listRow}>
              <div className={kit.grow}>
                <p className={s.rowTitle}>{engine.findExercise(r.exerciseId)?.name ?? r.exerciseId}</p>
                <p className={s.rowSub}>
                  {RECORD_KIND[r.kind]} · {engine.formatDay(r.date)}
                </p>
              </div>
              <span className={cx('t-num', s.rowValue)}>{recordValue(r, units)}</span>
            </div>
          ))
        )}
      </Panel>
    </>
  );
}

// ───────────────────────────────────────────────────────────── history

const volumeText = (w: WorkoutLog, bodyKg: number, units: UnitSystem): string => `${Math.round(engine.weightValue(engine.workoutVolumeKg(w, bodyKg), units, 0)).toLocaleString('en-US')} ${engine.weightUnit(units)}`;

function setText(set: WorkoutLog['exercises'][number]['sets'][number], seconds: boolean, units: UnitSystem): string {
  const amount = seconds ? `${set.seconds ?? 0} s` : `${set.reps ?? 0} reps`;
  return set.weightKg ? `${weight(set.weightKg, units)} × ${seconds ? amount : (set.reps ?? 0)}` : amount;
}

function History({ workouts, bodyKg, units }: { workouts: WorkoutLog[]; bodyKg: number; units: UnitSystem }) {
  const recent = useMemo(() => workouts.slice(-12).reverse(), [workouts]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const open = workouts.find((w) => w.id === openId);
  const close = useCallback(() => {
    setOpenId(null);
    setConfirm(false);
  }, []);
  return (
    <>
      <SectionTitle>History</SectionTitle>
      <Panel testId="history">
        {recent.length === 0 ? (
          <Empty title="No workouts yet">Every session you finish is kept here, set by set.</Empty>
        ) : (
          recent.map((w) => (
            <button key={w.id} type="button" className={kit.listRow} onClick={() => setOpenId(w.id)}>
              <span className={kit.grow}>
                <span className={s.rowTitle}>{w.name}</span>
                <span className={s.rowSub}>
                  {engine.formatDayLong(w.date)} · {plural(engine.workSetCount(w), 'set')} · {volumeText(w, bodyKg, units)}
                </span>
              </span>
              <span className={s.mono}>+{w.xp ?? engine.workoutXp(w)} XP</span>
              <ChevronRight size={16} color="var(--ink-faint)" aria-hidden />
            </button>
          ))
        )}
      </Panel>
      <Sheet open={open !== undefined} onClose={close} eyebrow={open ? engine.formatDayLong(open.date) : undefined} title={open?.name ?? ''} testId="sheet-workout">
        {open && (
          <>
            <div>
              {open.exercises.map((log, i) => {
                const ex = engine.findExercise(log.exerciseId);
                const done = log.sets.filter((x) => x.done);
                return (
                  <div key={`${log.exerciseId}-${i}`} className={s.log}>
                    <p className={s.rowTitle}>{ex?.name ?? log.exerciseId}</p>
                    {done.length === 0 ? (
                      <p className={s.rowSub}>Skipped</p>
                    ) : (
                      <ul className={s.sets}>
                        {done.map((set, j) => (
                          <li key={j} className={cx(s.set, set.warmup && s.warmup)}>
                            {set.warmup ? 'Warm-up ' : ''}
                            {setText(set, ex?.measure === 'seconds', units)}
                            {ex?.perHand && set.weightKg ? ' per hand' : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
            {open.note && <Note>{open.note}</Note>}
            {confirm && <p className="t-small">This removes the session and the XP it earned. It cannot be undone.</p>}
            <Button
              variant="danger"
              block
              icon={Trash2}
              onClick={() => {
                if (!confirm) return setConfirm(true);
                actions.deleteWorkout(open.id);
                toast('Workout deleted');
                close();
              }}
              data-testid="delete-workout"
            >
              {confirm ? 'Tap again to delete' : 'Delete workout'}
            </Button>
          </>
        )}
      </Sheet>
    </>
  );
}

// ───────────────────────────────────────────────────────────── achievements and reviews

function Achievements({ data, today }: { data: Data; today: IsoDate }) {
  const all = useMemo(
    () =>
      [...engine.achievementStatuses(data, today)].sort((a, b) => {
        if (a.unlockedOn && b.unlockedOn) return b.unlockedOn.localeCompare(a.unlockedOn);
        if (a.unlockedOn || b.unlockedOn) return a.unlockedOn ? -1 : 1;
        return b.progress - a.progress;
      }),
    [data, today],
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const close = useCallback(() => setOpenId(null), []);
  const open = all.find((a) => a.id === openId);
  const unlocked = all.filter((a) => a.unlockedOn).length;
  return (
    <>
      <SectionTitle>Achievements</SectionTitle>
      <Panel testId="achievements" className={kit.stack}>
        <p className="t-small">
          {unlocked} of {all.length} unlocked
        </p>
        <div className={s.tiles}>
          {all.map((a) => (
            <button key={a.id} type="button" className={cx(s.tile, a.unlockedOn ? s.unlocked : s.locked)} onClick={() => setOpenId(a.id)} aria-label={`${a.title}, ${a.tier}, ${a.unlockedOn ? 'unlocked' : `locked, ${a.have} of ${a.need}`}`}>
              <span className={s.tileIcon}>
                <AchievementIcon name={a.icon} size={22} />
              </span>
              <span className={s.tileTitle}>{a.title}</span>
              <span className={s.tier}>{a.tier}</span>
              {!a.unlockedOn && (
                <span className={s.tileProgress}>
                  <Bar value={a.progress} height={3} color="var(--ink-dim)" />
                  <span className={s.tier}>
                    {a.have} / {a.need}
                  </span>
                </span>
              )}
            </button>
          ))}
        </div>
      </Panel>
      <Sheet open={open !== undefined} onClose={close} eyebrow="Achievement" title={open?.title ?? ''} testId="sheet-achievement">
        {open && (
          <>
            <div className={kit.row}>
              <Tag>{open.tier}</Tag>
              <Tag>{open.xp} XP</Tag>
            </div>
            <p className="t-body">{open.description}</p>
            {open.unlockedOn ? (
              <p className="t-small">Unlocked on {engine.formatDay(open.unlockedOn, true)}.</p>
            ) : (
              <div className={cx(kit.stack, kit.stackTight)}>
                <Bar value={open.progress} />
                <p className="t-small">
                  Not unlocked yet: {open.have} of {open.need}.
                </p>
              </div>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}

function Reviews({ checkIns }: { checkIns: Data['checkIns'] }) {
  const recent = useMemo(() => checkIns.slice(-6).reverse(), [checkIns]);
  return (
    <>
      <SectionTitle>Reviews</SectionTitle>
      <Panel testId="reviews">
        {recent.length === 0 ? (
          <Empty title="No reviews yet">Once a week FORMA compares your weight trend with the plan. Results are listed here.</Empty>
        ) : (
          recent.map((c) => (
            <div key={c.date} className={kit.listRow}>
              <div className={kit.grow}>
                <p className={s.rowTitle}>{c.headline}</p>
                <p className={s.rowSub}>{engine.formatDayLong(c.date)}</p>
              </div>
              {c.kcalAfter !== c.kcalBefore && (
                <span className={s.mono}>
                  {c.kcalBefore} → {c.kcalAfter} kcal
                </span>
              )}
            </div>
          ))
        )}
      </Panel>
    </>
  );
}
