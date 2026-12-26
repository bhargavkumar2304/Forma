import { ArrowLeft, ArrowRight, Check, ShieldAlert, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import * as engine from '@/engine';
import type { ActivityLevel, ArchetypeId, DietStyle, EquipmentId, Experience, FocusArea, Goal, Limitation, Pace, Plan, Profile, Sex, UnitSystem, Weekday } from '@/engine';
import { useData, useToday } from '@/state/selectors';
import { actions, loadDemo } from '@/state/store';
import { BodyFigure } from '../figure/BodyFigure';
import { Button, Chip, Choice, Dim, Field, IconButton, Note, NumberInput, Panel, Segmented, Stat, Stepper, Tag, TextInput, cx, kit } from '../kit/kit';
import { ThemeButton } from './look';
import { useBackHandler } from '../back';
import { back, href, navigate } from '../router';
import { NowGoal, PhaseStrip, durationWords } from './parts';
import s from './Onboarding.module.css';

interface Draft {
  name: string;
  sex: Sex;
  age: number | null;
  units: UnitSystem;
  heightCm: number | null;
  weightKg: number | null;
  bfMethod: 'visual' | 'navy' | 'measured';
  bodyFatPct: number | null;
  neckCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  experience: Experience;
  pushups: number | null;
  pullups: number | null;
  squats: number | null;
  plankSec: number | null;
  daysPerWeek: 2 | 3 | 4 | 5 | 6;
  weekdays: Weekday[];
  sessionMinutes: number;
  activity: ActivityLevel;
  equipment: EquipmentId[];
  limitations: Limitation[];
  archetype: Exclude<ArchetypeId, 'custom'>;
  custom: boolean;
  targetBodyFatPct: number;
  targetLeanGainKg: number;
  focus: FocusArea[] | null;
  pace: Pace;
  diet: DietStyle;
  mealsPerDay: 3 | 4 | 5;
  flagged: boolean;
  agreed: boolean;
}

const DAY_PATTERNS: Record<number, Weekday[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const EQUIPMENT: Array<[EquipmentId, string]> = [['bands', 'Resistance bands'], ['pullupBar', 'Pull-up bar'], ['dipStation', 'Dip bars'], ['rings', 'Rings / suspension trainer'], ['dumbbells', 'Dumbbells'], ['kettlebell', 'Kettlebell'], ['bench', 'Bench'], ['barbell', 'Barbell and plates'], ['rack', 'Squat rack'], ['cable', 'Cable machine'], ['machines', 'Weight machines']];
const PRESETS: Array<[string, EquipmentId[]]> = [['Nothing', []], ['Bands + bar', ['bands', 'pullupBar']], ['Dumbbells', ['dumbbells', 'bench']], ['Home gym', ['barbell', 'rack', 'bench', 'dumbbells', 'pullupBar']], ['Full gym', ['barbell', 'rack', 'bench', 'dumbbells', 'kettlebell', 'pullupBar', 'dipStation', 'cable', 'machines', 'bands']]];
const LIMITS: Array<[Limitation, string]> = [['shoulder', 'Shoulder'], ['elbow', 'Elbow'], ['wrist', 'Wrist'], ['lowerBack', 'Lower back'], ['hip', 'Hip'], ['knee', 'Knee'], ['ankle', 'Ankle'], ['neck', 'Neck']];
const ACTIVITY: Array<[ActivityLevel, string, string]> = [['sedentary', 'Mostly sitting', 'Desk job, little walking'], ['light', 'Lightly active', 'Some walking, on your feet part of the day'], ['moderate', 'Active', 'On your feet most of the day'], ['active', 'Very active', 'Physical job or lots of daily movement'], ['veryActive', 'Extremely active', 'Heavy manual work most days']];
const VISUAL_BF: Record<Sex, number[]> = { male: [8, 12, 16, 20, 25, 30, 36, 42], female: [16, 20, 24, 28, 33, 38, 44, 50] };
const same = <T,>(a: T[], b: T[]): boolean => a.length === b.length && a.every((x) => b.includes(x));

function initialDraft(data: engine.AppState, today: engine.IsoDate): Draft {
  const p = data.profile;
  const g = data.goal;
  if (p && g && data.plan) {
    const body = engine.estimateBody(data.plan, data.body, today);
    const archetype = g.archetype === 'custom' ? 'athletic' : g.archetype;
    return { name: p.name, sex: p.sex, age: p.age, units: data.settings.units, heightCm: p.heightCm, weightKg: engine.round(body.weightKg, 1), bfMethod: 'measured', bodyFatPct: engine.round(body.bodyFatPct, 0), neckCm: null, waistCm: null, hipsCm: null, experience: p.experience, pushups: p.baseline.pushups ?? null, pullups: p.baseline.pullups ?? null, squats: p.baseline.squats ?? null, plankSec: p.baseline.plankSec ?? null, daysPerWeek: p.daysPerWeek, weekdays: p.weekdays, sessionMinutes: p.sessionMinutes, activity: p.activity, equipment: p.equipment, limitations: p.limitations, archetype, custom: g.archetype === 'custom', targetBodyFatPct: g.targetBodyFatPct, targetLeanGainKg: g.targetLeanGainKg, focus: g.focus, pace: g.pace, diet: p.diet, mealsPerDay: p.mealsPerDay, flagged: false, agreed: true };
  }
  return { name: '', sex: 'male', age: null, units: 'metric', heightCm: null, weightKg: null, bfMethod: 'visual', bodyFatPct: null, neckCm: null, waistCm: null, hipsCm: null, experience: 'beginner', pushups: null, pullups: null, squats: null, plankSec: null, daysPerWeek: 3, weekdays: [0, 2, 4], sessionMinutes: 45, activity: 'light', equipment: [], limitations: [], archetype: 'lean', custom: false, targetBodyFatPct: 12, targetLeanGainKg: 2, focus: null, pace: 'steady', diet: 'omnivore', mealsPerDay: 3, flagged: false, agreed: false };
}

function toProfile(d: Draft): Profile | null {
  if (d.age === null || d.heightCm === null || d.weightKg === null || d.bodyFatPct === null) return null;
  const baseline: Profile['baseline'] = {};
  if (d.pushups !== null) baseline.pushups = d.pushups;
  if (d.pullups !== null) baseline.pullups = d.pullups;
  if (d.squats !== null) baseline.squats = d.squats;
  if (d.plankSec !== null) baseline.plankSec = d.plankSec;
  return { name: d.name.trim(), sex: d.sex, age: d.age, heightCm: d.heightCm, weightKg: d.weightKg, bodyFatPct: d.bodyFatPct, bodyFatSource: d.bfMethod, experience: d.experience, activity: d.activity, daysPerWeek: d.daysPerWeek, weekdays: [...d.weekdays].sort((a, b) => a - b), sessionMinutes: d.sessionMinutes, equipment: d.equipment, limitations: d.limitations, diet: d.diet, mealsPerDay: d.mealsPerDay, baseline };
}

function toGoal(d: Draft, profile: Profile): Goal {
  const preset = engine.goalFromArchetype(profile, d.archetype, d.pace);
  const focus = d.focus ?? preset.focus;
  if (!d.custom) return { ...preset, focus };
  return { archetype: 'custom', targetBodyFatPct: d.targetBodyFatPct, targetLeanGainKg: d.targetLeanGainKg, focus, emphasis: preset.emphasis, pace: d.pace };
}

const STEPS = ['about', 'bodyfat', 'training', 'schedule', 'equipment', 'goal', 'food', 'safety', 'reveal'] as const;
type StepId = (typeof STEPS)[number];

export function Onboarding({ edit }: { edit?: boolean }) {
  const data = useData();
  const today = useToday();
  const [d, setD] = useState<Draft>(() => initialDraft(data, today));
  const steps = useMemo<StepId[]>(() => (edit ? STEPS.filter((x) => x !== 'safety') : [...STEPS]), [edit]);
  const [index, setIndex] = useState(edit ? 0 : -1);
  const set = (patch: Partial<Draft>): void => setD((prev) => ({ ...prev, ...patch }));
  const step = index < 0 ? null : (steps[index] ?? 'reveal');

  const profile = useMemo(() => toProfile(d), [d]);
  const issues = useMemo(() => (profile ? engine.validateProfile(profile) : []), [profile]);
  const blockers = issues.filter((i) => i.severity === 'blocker');
  const plan = useMemo<Plan | null>(() => {
    if (!profile || blockers.length > 0) return null;
    try {
      return engine.createPlan({ profile, goal: toGoal(d, profile), today, now: 0 });
    } catch {
      return null;
    }
  }, [profile, blockers.length, d, today]);

  // Android back: one step back, not out of the app.
  useBackHandler(index >= 0, () => {
    if (index > 0) setIndex((i) => i - 1);
    else if (edit) back('me');
    else setIndex(-1);
    window.scrollTo(0, 0);
  });

  if (step === null) return <Welcome onStart={() => setIndex(0)} />;

  const fieldError = (field: string): string | undefined => blockers.find((b) => b.field === field)?.message;
  const basicsMissing = d.age === null || d.heightCm === null || d.weightKg === null;
  const canContinue: Record<StepId, boolean> = {
    about: !basicsMissing && !fieldError('age') && !(d.heightCm !== null && (d.heightCm < 120 || d.heightCm > 230)) && !(d.weightKg !== null && (d.weightKg < 35 || d.weightKg > 300)),
    bodyfat: d.bodyFatPct !== null && d.bodyFatPct >= 3 && d.bodyFatPct <= 65,
    training: true,
    schedule: d.weekdays.length === d.daysPerWeek,
    equipment: true,
    goal: plan !== null,
    food: true,
    safety: d.agreed,
    reveal: plan !== null,
  };
  const next = (): void => {
    if (step === 'reveal') {
      if (!profile || !plan) return;
      if (edit) {
        actions.updateSettings({ units: d.units });
        actions.replan(profile, plan.goal);
        navigate('plan', { replace: true });
      } else {
        actions.completeOnboarding(profile, plan.goal, d.units);
        navigate('today', { replace: true });
      }
      return;
    }
    setIndex((i) => Math.min(steps.length - 1, i + 1));
    window.scrollTo(0, 0);
  };
  const prev = (): void => {
    if (index === 0) {
      if (edit) back('me');
      else setIndex(-1);
      return;
    }
    setIndex((i) => i - 1);
    window.scrollTo(0, 0);
  };

  return (
    <div className={s.wrap} data-testid={`onboarding-${step}`}>
      <div className={s.top}>
        <IconButton icon={ArrowLeft} label="Back" onClick={prev} style={{ marginLeft: -10 }} />
        <div className={s.dots} role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1} aria-label="Setup progress">
          {steps.map((x, i) => (
            <span key={x} className={cx(s.dot, i <= index && s.dotOn)} />
          ))}
        </div>
        <span className="t-label" style={{ minWidth: 34, textAlign: 'right' }}>
          {index + 1}/{steps.length}
        </span>
      </div>
      <div className={s.body}>
        {step === 'about' && <About d={d} set={set} ageError={fieldError('age')} />}
        {step === 'bodyfat' && <BodyFat d={d} set={set} />}
        {step === 'training' && <Training d={d} set={set} />}
        {step === 'schedule' && <Schedule d={d} set={set} />}
        {step === 'equipment' && <Equipment d={d} set={set} />}
        {step === 'goal' && profile && <GoalStep d={d} set={set} profile={profile} plan={plan} />}
        {step === 'food' && <Food d={d} set={set} />}
        {step === 'safety' && <Safety d={d} set={set} />}
        {step === 'reveal' && (plan ? <Reveal plan={plan} units={d.units} issues={issues.filter((i) => i.severity === 'caution').map((i) => i.message)} /> : <Note tone="danger" icon={TriangleAlert}>{blockers[0]?.message ?? 'Something in your details does not add up. Go back and check them.'}</Note>)}
      </div>
      <div className={s.foot}>
        <Button variant="primary" size="lg" block disabled={!canContinue[step]} onClick={next} iconRight={step === 'reveal' ? undefined : ArrowRight} data-testid="onboarding-next">
          {step === 'reveal' ? (edit ? 'Rebuild my plan' : 'Start my plan') : 'Continue'}
        </Button>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────── steps

type StepProps = { d: Draft; set: (patch: Partial<Draft>) => void };

function Heading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className={s.heading}>
      <p className="t-label">{eyebrow}</p>
      <h1 className={cx('t-h1', s.title)}>{title}</h1>
      {children && <p className="t-small">{children}</p>}
    </div>
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className={s.wrap} data-testid="onboarding-welcome">
      <div className={s.welcomeTheme}>
        <ThemeButton />
      </div>
      <div className={s.welcome}>
        <div className={s.welcomeFigure} aria-hidden>
          <BodyFigure height={210} current={{ sex: 'male', bodyFatPct: 27, ffmi: 19.5 }} target={{ sex: 'male', bodyFatPct: 12, ffmi: 21.5 }} annotate />
        </div>
        <div className={kit.stack}>
          <p className="t-label">The plan to your goal body</p>
          <h1 className={cx('t-display', s.brand)}>Forma</h1>
          <p className="t-body">Tell FORMA where you are and the body you want. It works out how long it really takes, what to eat, and exactly what to do in every session. Then it corrects itself from your results.</p>
        </div>
        <div className={s.points}>
          {[
            ['01', 'A roadmap with dates: when to lose fat, when to build muscle.'],
            ['02', 'Training that fits your days, your equipment and your joints.'],
            ['03', 'Food targets that adjust to your real results.'],
          ].map(([num, text]) => (
            <div key={num} className={s.point}>
              <span className="t-label" style={{ color: 'var(--volt)' }}>
                {num}
              </span>
              <span className="t-body">{text}</span>
            </div>
          ))}
        </div>
        <div className={kit.stack}>
          <Button variant="primary" size="lg" block onClick={onStart} iconRight={ArrowRight} data-testid="onboarding-start">
            Build my plan
          </Button>
          <Button
            variant="quiet"
            block
            data-testid="onboarding-demo"
            onClick={() => {
              loadDemo();
              navigate('today', { replace: true });
            }}
          >
            Look around with an example first
          </Button>
          <p className="t-small" style={{ textAlign: 'center' }}>
            Takes about two minutes. Everything stays on this device. For adults 18+. <a href={href('science')}>How it works</a>
          </p>
        </div>
      </div>
    </div>
  );
}

function About({ d, set, ageError }: StepProps & { ageError?: string }) {
  const imperial = d.units === 'imperial';
  const fi = d.heightCm !== null ? engine.cmToFeetInches(d.heightCm) : null;
  return (
    <>
      <Heading eyebrow="Step 1 · You" title="The basics">
        These set your energy needs. Estimates start here and get corrected from your own data.
      </Heading>
      <Field label="First name (optional)">
        <TextInput value={d.name} onChange={(name) => set({ name })} placeholder="What should FORMA call you?" testId="input-name" />
      </Field>
      <Field label="Sex" hint="Used for the energy and body-fat formulas, which were built on male and female data. Pick the one closest to your physiology.">
        <Segmented label="Sex" value={d.sex} onChange={(sex) => set({ sex, bodyFatPct: d.bfMethod === 'visual' ? null : d.bodyFatPct })} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
      </Field>
      <div className={kit.grid2}>
        <Field label="Age" hint={ageError}>
          <NumberInput value={d.age} onChange={(age) => set({ age })} unit="yrs" min={0} max={110} placeholder="30" label="Age" testId="input-age" />
        </Field>
        <Field label="Units">
          <Segmented label="Units" value={d.units} onChange={(units) => set({ units })} options={[{ value: 'metric', label: 'kg · cm' }, { value: 'imperial', label: 'lb · ft' }]} />
        </Field>
      </div>
      <div className={kit.grid2}>
        {imperial ? (
          <Field label="Height">
            <div className={kit.grid2} style={{ gap: 6 }}>
              <NumberInput value={fi?.feet ?? null} onChange={(ft) => set({ heightCm: ft === null ? null : engine.feetInchesToCm(ft, fi?.inches ?? 0) })} unit="ft" placeholder="5" label="Height, feet" testId="input-height" />
              <NumberInput value={fi ? Math.round(fi.inches) : null} onChange={(inch) => set({ heightCm: engine.feetInchesToCm(fi?.feet ?? 5, inch ?? 0) })} unit="in" placeholder="10" label="Height, inches" />
            </div>
          </Field>
        ) : (
          <Field label="Height">
            <NumberInput value={d.heightCm} onChange={(heightCm) => set({ heightCm })} unit="cm" placeholder="178" label="Height" testId="input-height" />
          </Field>
        )}
        <Field label="Weight">
          <NumberInput value={d.weightKg === null ? null : engine.weightValue(d.weightKg, d.units, 1)} onChange={(v) => set({ weightKg: v === null ? null : engine.parseWeight(v, d.units) })} unit={engine.weightUnit(d.units)} step={0.1} placeholder={imperial ? '180' : '82'} label="Weight" testId="input-weight" />
        </Field>
      </div>
    </>
  );
}

function BodyFat({ d, set }: StepProps) {
  const h = d.heightCm ?? 175;
  const w = d.weightKg ?? 75;
  const guess = Math.round(engine.bmiBodyFat(d.sex, d.age ?? 30, engine.bmi(w, h)));
  const navy = d.neckCm !== null && d.waistCm !== null ? engine.navyBodyFat({ sex: d.sex, heightCm: h, neckCm: d.neckCm, waistCm: d.waistCm, ...(d.hipsCm !== null ? { hipsCm: d.hipsCm } : {}) }) : null;
  const len = (cm: number | null): number | null => (cm === null ? null : engine.lengthValue(cm, d.units, 1));
  const tape = (key: 'neckCm' | 'waistCm' | 'hipsCm') => (v: number | null): void => {
    const next = { ...d, [key]: v === null ? null : engine.parseLength(v, d.units) };
    const est = next.neckCm !== null && next.waistCm !== null ? engine.navyBodyFat({ sex: d.sex, heightCm: h, neckCm: next.neckCm, waistCm: next.waistCm, ...(next.hipsCm !== null ? { hipsCm: next.hipsCm } : {}) }) : null;
    set({ [key]: next[key], bodyFatPct: est === null ? null : Math.round(est) } as Partial<Draft>);
  };
  const lu = d.units === 'imperial' ? 'in' : 'cm';
  return (
    <>
      <Heading eyebrow="Step 2 · Starting point" title="How lean are you now?">
        Body fat tells FORMA how much of your weight is muscle. A rough answer is fine: it is refined as you log.
      </Heading>
      <Segmented label="Method" value={d.bfMethod} onChange={(bfMethod) => set({ bfMethod, bodyFatPct: bfMethod === 'measured' ? (d.bodyFatPct ?? guess) : bfMethod === 'navy' ? (navy === null ? null : Math.round(navy)) : null })} options={[{ value: 'visual', label: 'Pick a look' }, { value: 'navy', label: 'Tape measure' }, { value: 'measured', label: 'I know it' }]} />
      {d.bfMethod === 'visual' && (
        <>
          <p className="t-small">Pick the shape closest to yours. Based on your height and weight, a typical value would be around {guess} %.</p>
          <div className={s.looks} role="radiogroup" aria-label="Body shape">
            {VISUAL_BF[d.sex].map((bf) => (
              <button key={bf} type="button" role="radio" aria-checked={d.bodyFatPct === bf} className={cx(s.look, d.bodyFatPct === bf && s.lookOn)} onClick={() => set({ bodyFatPct: bf })} data-testid={`look-${bf}`}>
                <BodyFigure height={150} current={{ sex: d.sex, bodyFatPct: bf, ffmi: engine.ffmi(w * (1 - bf / 100), h) }} label={`About ${bf} percent body fat`} />
                <span className="t-label" style={d.bodyFatPct === bf ? { color: 'var(--volt)' } : undefined}>
                  {bf} %
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {d.bfMethod === 'navy' && (
        <>
          <p className="t-small">Measure relaxed, tape level. Neck just below the larynx; waist at the navel{d.sex === 'female' ? '; hips at the widest point' : ''}.</p>
          <div className={d.sex === 'female' ? kit.grid3 : kit.grid2}>
            <Field label="Neck">
              <NumberInput value={len(d.neckCm)} onChange={tape('neckCm')} unit={lu} step={0.1} label="Neck" testId="input-neck" />
            </Field>
            <Field label="Waist">
              <NumberInput value={len(d.waistCm)} onChange={tape('waistCm')} unit={lu} step={0.1} label="Waist" testId="input-waist" />
            </Field>
            {d.sex === 'female' && (
              <Field label="Hips">
                <NumberInput value={len(d.hipsCm)} onChange={tape('hipsCm')} unit={lu} step={0.1} label="Hips" />
              </Field>
            )}
          </div>
          {d.neckCm !== null && d.waistCm !== null && navy === null && <Note tone="warn" icon={TriangleAlert}>Those measurements do not work in the formula. Check that the waist is larger than the neck{d.sex === 'female' ? ' and that hips are filled in' : ''}.</Note>}
        </>
      )}
      {d.bfMethod === 'measured' && (
        <Field label="Body fat" hint="From a DEXA scan, calipers or a smart scale. Smart scales can be off by several points.">
          <Stepper label="body fat percent" value={d.bodyFatPct ?? guess} onChange={(bodyFatPct) => set({ bodyFatPct })} min={3} max={65} unit="%" testId="input-bodyfat" />
        </Field>
      )}
      {d.bodyFatPct !== null && (
        <Panel tone="raised">
          <div className={kit.grid3}>
            <Stat label="Body fat" value={d.bodyFatPct} unit="%" size="var(--fs-xl)" />
            <Stat label="Lean mass" value={engine.weightValue(w * (1 - d.bodyFatPct / 100), d.units, 1)} unit={engine.weightUnit(d.units)} size="var(--fs-xl)" />
            <Stat label="Range" value={engine.BAND_LABEL[engine.bodyFatBand(d.sex, d.bodyFatPct)]} size="var(--fs-lg)" />
          </div>
        </Panel>
      )}
    </>
  );
}

function Training({ d, set }: StepProps) {
  const levels: Array<[Experience, string, string]> = [['beginner', 'New or returning', 'Less than a year of consistent strength training'], ['intermediate', 'Trained', 'One to three years of consistent, progressive training'], ['advanced', 'Experienced', 'More than three years, progress now comes slowly']];
  return (
    <>
      <Heading eyebrow="Step 3 · Experience" title="How trained are you?">
        This sets how fast muscle can realistically come, how much work each session holds, and where you start.
      </Heading>
      <div className={kit.stack} role="radiogroup" aria-label="Experience">
        {levels.map(([value, title, detail]) => (
          <Choice key={value} active={d.experience === value} onClick={() => set({ experience: value })} title={title} detail={detail} />
        ))}
      </div>
      <Heading eyebrow="Optional" title="Quick self-test">
        Your best single set, done with clean form. FORMA uses it to start you on the right variation. Skip any you have not tried.
      </Heading>
      <div className={kit.grid2}>
        <Field label="Push-ups">
          <NumberInput value={d.pushups} onChange={(pushups) => set({ pushups })} unit="reps" max={200} label="Max push-ups" placeholder="–" testId="input-pushups" />
        </Field>
        <Field label="Pull-ups">
          <NumberInput value={d.pullups} onChange={(pullups) => set({ pullups })} unit="reps" max={100} label="Max pull-ups" placeholder="–" />
        </Field>
        <Field label="Bodyweight squats">
          <NumberInput value={d.squats} onChange={(squats) => set({ squats })} unit="reps" max={500} label="Max squats" placeholder="–" />
        </Field>
        <Field label="Plank hold">
          <NumberInput value={d.plankSec} onChange={(plankSec) => set({ plankSec })} unit="sec" max={1800} label="Plank seconds" placeholder="–" />
        </Field>
      </div>
    </>
  );
}

function Schedule({ d, set }: StepProps) {
  const toggle = (day: Weekday): void => {
    const has = d.weekdays.includes(day);
    if (has) set({ weekdays: d.weekdays.filter((x) => x !== day) });
    else if (d.weekdays.length < d.daysPerWeek) set({ weekdays: [...d.weekdays, day] });
    else set({ weekdays: [...d.weekdays.slice(1), day] });
  };
  return (
    <>
      <Heading eyebrow="Step 4 · Your week" title="When can you train?">
        Pick what you can keep up for months. Three good sessions beat six you skip.
      </Heading>
      <Field label="Sessions per week">
        <Segmented label="Sessions per week" value={d.daysPerWeek} onChange={(n) => set({ daysPerWeek: n, weekdays: DAY_PATTERNS[n] ?? d.weekdays })} options={([2, 3, 4, 5, 6] as const).map((n) => ({ value: n, label: String(n) }))} />
      </Field>
      <Field label="Which days" hint={d.weekdays.length === d.daysPerWeek ? 'Miss a day? The session simply moves to your next training day.' : `Pick ${d.daysPerWeek} days (${d.weekdays.length} selected).`}>
        <div className={s.days}>
          {engine.WEEKDAY_SHORT.map((name, i) => (
            <button key={name} type="button" aria-pressed={d.weekdays.includes(i as Weekday)} className={cx(s.dayBtn, d.weekdays.includes(i as Weekday) && s.dayBtnOn)} onClick={() => toggle(i as Weekday)}>
              {name}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Time per session">
        <div className={kit.chipRow}>
          {[20, 30, 45, 60, 75, 90].map((m) => (
            <Chip key={m} active={d.sessionMinutes === m} onClick={() => set({ sessionMinutes: m })}>
              {m} min
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Outside of training, your days are">
        <div className={kit.stack} role="radiogroup" aria-label="Daily activity">
          {ACTIVITY.map(([value, title, detail]) => (
            <Choice key={value} active={d.activity === value} onClick={() => set({ activity: value })} title={title} detail={detail} />
          ))}
        </div>
      </Field>
    </>
  );
}

function Equipment({ d, set }: StepProps) {
  const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  return (
    <>
      <Heading eyebrow="Step 5 · Equipment" title="What can you train with?">
        FORMA only programs what you can actually do. No equipment is a complete answer: bodyweight progressions go a long way.
      </Heading>
      <div className={kit.chipRow}>
        {PRESETS.map(([label, items]) => (
          <Chip key={label} active={same(items, d.equipment)} onClick={() => set({ equipment: items })}>
            {label}
          </Chip>
        ))}
      </div>
      <div className={kit.stack}>
        {EQUIPMENT.map(([id, label]) => (
          <Choice key={id} multi active={d.equipment.includes(id)} onClick={() => set({ equipment: toggle(d.equipment, id) })} title={label} />
        ))}
      </div>
      <Heading eyebrow="Optional" title="Anything to go easy on?">
        Flag joints that bother you and FORMA picks friendlier movements. Pain that persists needs a physiotherapist, not a workaround.
      </Heading>
      <div className={kit.chipRow}>
        {LIMITS.map(([id, label]) => (
          <Chip key={id} active={d.limitations.includes(id)} onClick={() => set({ limitations: toggle(d.limitations, id) })}>
            {label}
          </Chip>
        ))}
      </div>
    </>
  );
}

function GoalStep({ d, set, profile, plan }: StepProps & { profile: Profile; plan: Plan | null }) {
  const analysis = useMemo(() => engine.analyzeBody(profile), [profile]);
  const limits = engine.TARGET_BODY_FAT_LIMITS[profile.sex];
  const maxGain = Math.max(0.5, Math.floor(engine.MAX_POTENTIAL_SHARE * analysis.potential.remainingKg * 2) / 2);
  const preset = engine.goalFromArchetype(profile, d.archetype, d.pace);
  const focus = d.focus ?? preset.focus;
  const toggleFocus = (area: FocusArea): void => {
    if (focus.includes(area)) set({ focus: focus.filter((x) => x !== area) });
    else if (focus.length < 3) set({ focus: [...focus, area] });
  };
  return (
    <>
      <Heading eyebrow="Step 6 · The goal" title="The body you want">
        Pick the closest look. Each one is a body-fat level and an amount of muscle, scaled to your frame.
      </Heading>
      <div className={s.archetypes} role="radiogroup" aria-label="Goal look">
        {engine.ARCHETYPES[profile.sex].map((a) => {
          const id = a.id as Exclude<ArchetypeId, 'custom'>;
          const on = d.archetype === id && !d.custom;
          return (
            <button key={a.id} type="button" role="radio" aria-checked={on} className={cx(s.archetype, on && s.archetypeOn)} onClick={() => set({ archetype: id, custom: false, focus: null })} data-testid={`archetype-${a.id}`}>
              <BodyFigure height={128} tone={on ? 'volt' : 'bone'} current={{ sex: profile.sex, bodyFatPct: a.bodyFatPct, ffmi: a.ffmi }} label={a.name} />
              <span className={s.archetypeName}>{a.name}</span>
              <span className="t-label" style={{ fontSize: 'var(--fs-micro)' }}>
                {a.bodyFatPct} % fat
              </span>
            </button>
          );
        })}
      </div>
      <Panel tone="raised">
        <div className={kit.stack}>
          <div className={cx(kit.row, kit.rowBetween)}>
            <h2 className="t-h3">{d.custom ? 'Custom target' : engine.findArchetype(profile.sex, d.archetype)?.tagline}</h2>
            <Button size="sm" variant="quiet" onClick={() => set(d.custom ? { custom: false } : { custom: true, targetBodyFatPct: preset.targetBodyFatPct, targetLeanGainKg: Math.min(maxGain, preset.targetLeanGainKg) })} data-testid="toggle-custom">
              {d.custom ? 'Use preset' : 'Fine-tune'}
            </Button>
          </div>
          {d.custom && (
            <>
              <div>
                <div className={s.sliderHead}>
                  <span className="t-label">Target body fat</span>
                  <span className="t-num" style={{ fontSize: 'var(--fs-lg)' }}>
                    {d.targetBodyFatPct} %
                  </span>
                </div>
                <input className={s.range} type="range" aria-label="Target body fat" min={limits.min} max={limits.max} step={1} value={d.targetBodyFatPct} onChange={(e) => set({ targetBodyFatPct: Number(e.target.value) })} />
              </div>
              <div>
                <div className={s.sliderHead}>
                  <span className="t-label">Muscle to add</span>
                  <span className="t-num" style={{ fontSize: 'var(--fs-lg)' }}>
                    +{engine.weightValue(d.targetLeanGainKg, d.units, 1)} {engine.weightUnit(d.units)}
                  </span>
                </div>
                <input className={s.range} type="range" aria-label="Muscle to add" min={0} max={maxGain} step={0.5} value={Math.min(maxGain, d.targetLeanGainKg)} onChange={(e) => set({ targetLeanGainKg: Number(e.target.value) })} />
                <p className="t-small">Up to about +{engine.weightValue(maxGain, d.units, 1)} {engine.weightUnit(d.units)} is realistic for you over the next few years without drugs.</p>
              </div>
            </>
          )}
          {plan && (
            <div className={s.kv}>
              <Dim label="Goal weight" value={`${engine.formatWeight(plan.target.target.weightKg, d.units)} at ${engine.round(plan.target.target.bodyFatPct, 1)} %`} />
              <Dim label="Fat" value={`${plan.target.fatChangeKg > 0 ? '+' : '−'}${engine.formatWeight(Math.abs(plan.target.fatChangeKg), d.units)}`} />
              <Dim label="Muscle" value={`+${engine.formatWeight(Math.max(0, plan.target.leanChangeKg), d.units)}`} />
              <Dim label="Time" value={plan.roadmap.reachesGoal ? durationWords(plan.roadmap.totalWeeks) : 'multi-year'} />
            </div>
          )}
          {plan?.target.notes.map((n) => (
            <Note key={n} tone="warn" icon={TriangleAlert}>
              {n}
            </Note>
          ))}
        </div>
      </Panel>
      <Field label="Areas to prioritise (up to 3)" hint="They get extra sets. Everything else is still trained.">
        <div className={kit.chipRow}>
          {engine.FOCUS_AREAS.map((area) => (
            <Chip key={area} active={focus.includes(area)} onClick={() => toggleFocus(area)}>
              {engine.FOCUS_INFO[area].label}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Pace" hint={d.pace === 'aggressive' ? 'Faster, but hungrier and harder to sustain. FORMA still caps it at safe rates.' : d.pace === 'relaxed' ? 'Slower and easier to live with. Takes longer.' : 'The rate most people can hold while keeping muscle and energy.'}>
        <Segmented label="Pace" value={d.pace} onChange={(pace) => set({ pace })} options={[{ value: 'relaxed', label: 'Relaxed' }, { value: 'steady', label: 'Steady' }, { value: 'aggressive', label: 'Aggressive' }]} />
      </Field>
    </>
  );
}

function Food({ d, set }: StepProps) {
  const diets: Array<[DietStyle, string, string]> = [['omnivore', 'Everything', 'Meat, fish, dairy, eggs and plants'], ['pescatarian', 'Pescatarian', 'Fish, dairy, eggs and plants'], ['vegetarian', 'Vegetarian', 'Dairy, eggs and plants'], ['vegan', 'Vegan', 'Plants only']];
  return (
    <>
      <Heading eyebrow="Step 7 · Food" title="How do you eat?">
        Used for the meal ideas. Your calorie and protein targets work with any way of eating.
      </Heading>
      <div className={kit.stack} role="radiogroup" aria-label="Diet">
        {diets.map(([value, title, detail]) => (
          <Choice key={value} active={d.diet === value} onClick={() => set({ diet: value })} title={title} detail={detail} />
        ))}
      </div>
      <Field label="Meals per day">
        <Segmented label="Meals per day" value={d.mealsPerDay} onChange={(mealsPerDay) => set({ mealsPerDay })} options={[{ value: 3, label: '3 meals' }, { value: 4, label: '3 + snack' }, { value: 5, label: '3 + 2 snacks' }]} />
      </Field>
    </>
  );
}

function Safety({ d, set }: StepProps) {
  return (
    <>
      <Heading eyebrow="Step 8 · Before you start" title="A quick health check">
        Does any of these apply to you?
      </Heading>
      <ul className={s.questions}>
        {engine.READINESS_QUESTIONS.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ul>
      <Segmented label="Does any apply" value={d.flagged ? 'yes' : 'no'} onChange={(v) => set({ flagged: v === 'yes' })} options={[{ value: 'no', label: 'None apply' }, { value: 'yes', label: 'At least one' }]} />
      {d.flagged && (
        <Note tone="warn" icon={ShieldAlert}>
          Please talk to your doctor before starting a new training or eating plan, and show them what FORMA suggests. You can still explore the plan now.
        </Note>
      )}
      <button type="button" role="checkbox" aria-checked={d.agreed} className={cx(s.check, d.agreed && s.checkOn)} onClick={() => set({ agreed: !d.agreed })} data-testid="agree">
        <span className={s.checkBox}>{d.agreed && <Check size={14} strokeWidth={3} aria-hidden />}</span>
        <span className="t-small" style={{ color: 'var(--ink)', textAlign: 'left' }}>
          I am 18 or older, and I understand that FORMA gives general guidance based on estimates. It is not medical advice.
        </span>
      </button>
    </>
  );
}

function Reveal({ plan, units, issues }: { plan: Plan; units: UnitSystem; issues: string[] }) {
  const n = plan.nutrition;
  const first = plan.roadmap.phases[0];
  const notes = [...new Set([...plan.roadmap.warnings, ...issues])];
  return (
    <>
      <Heading eyebrow="Your plan" title={plan.roadmap.totalWeeks === 0 ? 'You are already there' : plan.roadmap.reachesGoal ? `${durationWords(plan.roadmap.totalWeeks).replace('about ', 'About ')} to your goal` : 'A multi-year build, one leg at a time'}>
        {plan.roadmap.reachesGoal && plan.roadmap.totalWeeks > 0 ? `Projected for ${engine.formatDay(engine.dateOfWeek(plan, plan.roadmap.totalWeeks), true)}, at rates that keep your muscle and your sanity.` : 'Built from your numbers. FORMA re-plans from your real results every week.'}
      </Heading>
      <Panel ticks className={s.revealHero} testId="reveal-figures">
        <NowGoal plan={plan} units={units} height={210} />
      </Panel>
      <Panel>
        <div className={kit.stack}>
          <div className={cx(kit.row, kit.rowBetween)}>
            <h2 className="t-label">Roadmap</h2>
            {first && <Tag>{`Starts with: ${first.title}`}</Tag>}
          </div>
          <PhaseStrip plan={plan} />
          {first && <p className="t-small">{first.rationale}</p>}
        </div>
      </Panel>
      <div className={kit.grid2}>
        <Panel>
          <Stat label="Daily calories" value={n.kcal} unit="kcal" sub={n.deltaKcal < -30 ? `${-n.deltaKcal} below maintenance` : n.deltaKcal > 30 ? `${n.deltaKcal} above maintenance` : 'At maintenance'} />
        </Panel>
        <Panel>
          <Stat label="Protein" value={n.proteinG} unit="g" sub={`Carbs ${n.carbsG} g · Fat ${n.fatG} g`} />
        </Panel>
        <Panel>
          <Stat label="Training" value={plan.program.daysPerWeek} unit="× week" sub={plan.program.splitName} />
        </Panel>
        <Panel>
          <Stat label="Daily steps" value={`${engine.round(plan.habits.stepsPerDay / 1000, 1)}k`} sub={`Sessions ≈ ${Math.max(...plan.program.sessions.map((x) => x.estMinutes))} min`} />
        </Panel>
      </div>
      {notes.map((text) => (
        <Note key={text} tone="warn" icon={TriangleAlert}>
          {text}
        </Note>
      ))}
    </>
  );
}
