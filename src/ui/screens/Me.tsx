import { ChevronRight, Database, Download, Pencil, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import * as engine from '@/engine';
import { deleteAllPhotos } from '@/state/photos';
import { useData, useSnapshot, useToday, useUnits } from '@/state/selectors';
import { isNative, shareTextFile } from '@/native';
import { actions, exportBackup, importBackup, loadDemo, resetAll, toast } from '@/state/store';
import { BodyFigure } from '../figure/BodyFigure';
import { Button, Dim, LinkButton, Panel, Screen, SectionTitle, Segmented, Sheet, cx, kit } from '../kit/kit';
import { href, navigate } from '../router';
import { equipmentText } from './Library';
import { ThemePicker } from './look';
import s from './Me.module.css';

const SWITCHES = [
  ['sound', 'Sound', 'A tone when rest is over'],
  ['haptics', 'Vibration', 'On phones that support it'],
  ['autoRest', 'Auto rest timer', 'Starts when you log a set'],
  ['keepAwake', 'Keep screen awake', isNative ? 'During a workout' : 'During a workout, where the browser allows it'],
  ['reducedMotion', 'Less animation', 'Still pictures instead of moving ones'],
] as const;

export function Me() {
  const data = useData();
  const today = useToday();
  const units = useUnits();
  const snap = useSnapshot();
  const file = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<null | 'demo' | 'reset'>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  if (!snap) return null;
  const { plan, body } = snap;
  const profile = plan.profile;
  const archetype = engine.findArchetype(profile.sex, plan.goal.archetype)?.name ?? 'Custom';
  const remindersOn = engine.reminderKinds(data).filter((k) => data.settings.reminders.times[k].on).length;
  const close = (): void => setConfirm(null);

  const download = (): void => {
    if (isNative) {
      // No downloads folder inside an app: hand the file to the system share sheet instead.
      void shareTextFile(`forma-backup-${today}.json`, exportBackup()).then((ok) => {
        if (!ok) toast('The backup could not be shared');
      });
      return;
    }
    const url = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `forma-backup-${today}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const restore = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = e.target;
    const chosen = input.files?.[0];
    if (!chosen) return;
    const error = await chosen.text().then(importBackup, () => 'This file could not be read.');
    input.value = '';
    toast(error ?? 'Backup restored');
  };

  return (
    <Screen testId="screen-me" eyebrow="Profile and settings" title={profile.name || 'Me'}>
      <Panel ticks label="Profile">
        <div className={s.profile}>
          <BodyFigure height={150} current={{ sex: profile.sex, bodyFatPct: body.bodyFatPct, ffmi: snap.ffmi }} label="Estimate of your body now" />
          <div className={s.facts}>
            <Dim label="Age" value={profile.age} />
            <Dim label="Height" value={engine.formatHeight(profile.heightCm, units)} />
            <Dim label="Weight" value={`≈ ${engine.formatWeight(body.weightKg, units)}`} />
            <Dim label="Goal" value={archetype} />
            <Dim label="Training" value={`${profile.daysPerWeek} days a week`} />
            <div className={s.equipment}>
              <span className="t-label">Equipment</span>
              <span className="t-small">{equipmentText(profile.equipment)}</span>
            </div>
          </div>
        </div>
        <div className={cx(kit.stack, kit.stackTight, s.edit)}>
          <span className={s.editButton} data-testid="edit-plan">
            <LinkButton to="replan" block icon={Pencil}>
              Edit profile and goal
            </LinkButton>
          </span>
          <p className="t-small">Changing these rebuilds the plan and keeps all your logs.</p>
        </div>
      </Panel>

      <SectionTitle>Food, reminders and phone data</SectionTitle>
      <Panel>
        <a className={kit.listRow} href={href('diet')} data-testid="open-diet">
          <span className={kit.grow}>
            <span className={kit.hi} style={{ display: 'block' }}>
              Diet and allergies
            </span>
            <span className="t-small">
              {engine.DIET_INFO[profile.diet].label} · {profile.allergies === undefined ? 'allergies not set' : profile.allergies.length === 0 ? 'no allergies' : `no ${profile.allergies.map((a) => engine.allergenLabel(a).toLowerCase()).join(', ')}`}
            </span>
          </span>
          <ChevronRight size={16} aria-hidden />
        </a>
        <a className={kit.listRow} href={href('reminders')} data-testid="open-reminders">
          <span className={kit.grow}>
            <span className={kit.hi} style={{ display: 'block' }}>
              Reminders
            </span>
            <span className="t-small">{remindersOn === 0 ? 'Off. Meals, workouts and weigh-ins' : `${remindersOn} on`}</span>
          </span>
          <ChevronRight size={16} aria-hidden />
        </a>
        <a className={kit.listRow} href={href('health')} data-testid="open-health">
          <span className={kit.grow}>
            <span className={kit.hi} style={{ display: 'block' }}>
              Steps and sleep
            </span>
            <span className="t-small">{data.settings.phoneHealth ? 'Filled in from your phone' : 'Typed in by hand'}</span>
          </span>
          <ChevronRight size={16} aria-hidden />
        </a>
      </Panel>

      <SectionTitle>Settings</SectionTitle>
      <Panel>
        <div className={s.units} data-testid="theme-picker">
          <span className={s.rowTitle}>Theme</span>
          <ThemePicker />
        </div>
        <div className={s.units} data-testid="text-size">
          <span className={s.rowTitle}>Text size</span>
          <Segmented
            label="Text size"
            value={data.settings.textSize}
            onChange={(textSize) => actions.updateSettings({ textSize })}
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'large', label: 'Large' },
            ]}
          />
        </div>
        <div className={s.units} data-testid="units-toggle">
          <span className={s.rowTitle}>Units</span>
          <Segmented
            label="Units"
            value={units}
            onChange={(value) => actions.updateSettings({ units: value })}
            options={[
              { value: 'metric', label: 'kg · cm' },
              { value: 'imperial', label: 'lb · ft' },
            ]}
          />
        </div>
        {SWITCHES.map(([key, title, detail]) => (
          <button key={key} type="button" role="switch" aria-checked={data.settings[key]} className={s.switchRow} onClick={() => actions.updateSettings({ [key]: !data.settings[key] })}>
            <span className={s.rowBody}>
              <span className={s.rowTitle}>{title}</span>
              <span className="t-small">{detail}</span>
            </span>
            <span className={s.track} aria-hidden>
              <span className={s.thumb} />
            </span>
          </button>
        ))}
      </Panel>

      <SectionTitle>Learn more</SectionTitle>
      <Panel>
        <a className={kit.listRow} href={href('library')}>
          <span className={cx(kit.grow, kit.hi)}>Exercise library</span>
          <ChevronRight size={16} aria-hidden />
        </a>
        <a className={kit.listRow} href={href('science')}>
          <span className={cx(kit.grow, kit.hi)}>How FORMA works and the research</span>
          <ChevronRight size={16} aria-hidden />
        </a>
      </Panel>

      <SectionTitle>Your data</SectionTitle>
      <Panel>
        <div className={kit.stack}>
          <p className="t-small">All your data stays on this device and never leaves it. Export a backup to keep a copy or move to another device. Progress photos are not part of it.</p>
          <div className={s.backup}>
            <Button icon={Download} onClick={download} data-testid="export-backup">
              Export backup
            </Button>
            <Button icon={Upload} onClick={() => file.current?.click()} data-testid="import-backup">
              Import backup
            </Button>
          </div>
          <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => void restore(e)} />
          <Button block variant="quiet" icon={Database} onClick={() => setConfirm('demo')}>
            Load example data
          </Button>
          <Button block variant="danger" icon={Trash2} onClick={() => setConfirm('reset')} data-testid="reset-all">
            Erase everything
          </Button>
        </div>
      </Panel>

      {!isNative && <p className="t-small">To add FORMA to your home screen, open the browser menu and choose “Install app” or “Add to Home Screen”. It then opens like any app and works offline.</p>}

      <footer className={s.footer}>
        <p className="t-small">{engine.DISCLAIMER}</p>
        <p className="t-label">FORMA 1.0</p>
      </footer>

      <Sheet open={confirm === 'demo'} onClose={close} eyebrow="Your data" title="Load demo data?">
        <p className="t-small">This replaces your profile, plan and logs with a made-up person and nine weeks of history. Export a backup first if you want to keep yours.</p>
        <Button
          block
          size="lg"
          onClick={() => {
            loadDemo();
            close();
            toast('Demo data loaded');
          }}
        >
          Replace with demo data
        </Button>
        <Button block variant="quiet" onClick={close}>
          Cancel
        </Button>
      </Sheet>
      <Sheet open={confirm === 'reset'} onClose={close} eyebrow="Your data" title="Erase everything?">
        <p className="t-small">Your profile, plan, workouts, weigh-ins, food log and progress photos are deleted from this device. This cannot be undone.</p>
        <Button
          block
          size="lg"
          variant="danger"
          data-testid="confirm-reset"
          onClick={() => {
            void deleteAllPhotos();
            resetAll();
            navigate('onboarding');
          }}
        >
          Yes, erase everything
        </Button>
        <Button block variant="quiet" onClick={close}>
          Cancel
        </Button>
      </Sheet>
    </Screen>
  );
}
