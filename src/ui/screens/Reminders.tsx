/** Phone notifications for meals, workouts and weigh-ins, at times the person picks. */
import { Bell, Info, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as engine from '@/engine';
import type { ReminderKind, ReminderSettings } from '@/engine';
import { askNotifyPermission, isNative, notifyPermission, sendTestReminder, type NotifyPermission } from '@/native';
import { resyncReminders } from '@/state/reminders';
import { useData } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { Button, Note, Panel, Screen, SectionTitle, Segmented, cx, kit } from '../kit/kit';
import m from './Me.module.css';
import s from './Reminders.module.css';

const NAME: Record<ReminderKind, string> = { weighIn: 'Weigh-in', breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner', workout: 'Workout' };
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayList = (days: readonly number[]): string => [...days].sort((a, b) => a - b).map((d) => DAY[d]).join(', ');

export function Reminders() {
  const data = useData();
  const [permission, setPermission] = useState<NotifyPermission | null>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    const check = (): void => void notifyPermission().then(setPermission);
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  if (!data.plan) return null;
  const { reminders } = data.settings;
  const kinds = engine.reminderKinds(data);
  const anyOn = kinds.some((k) => reminders.times[k].on);
  const save = (patch: Partial<ReminderSettings>): void => actions.updateSettings({ reminders: { ...reminders, ...patch } });
  const change = (kind: ReminderKind, patch: Partial<{ on: boolean; time: string }>): void => save({ times: { ...reminders.times, [kind]: { ...reminders.times[kind], ...patch } } });
  const ask = async (): Promise<void> => {
    setPermission(await askNotifyPermission());
    resyncReminders();
  };
  const detail: Record<ReminderKind, string> = {
    breakfast: 'Every day, unless it is logged',
    lunch: 'Every day, unless it is logged',
    snack: 'Every day, unless it is logged',
    dinner: 'Every day, unless it is logged',
    workout: `Your training days: ${dayList(data.plan.profile.weekdays)}`,
    weighIn: reminders.weighInDaily ? 'Every day' : dayList(engine.WEIGH_IN_DAYS),
  };
  const row = (kind: ReminderKind) => {
    const { on, time } = reminders.times[kind];
    return (
      <div key={kind} className={s.reminder}>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={`${NAME[kind]} reminder`}
          className={cx(m.switchRow, s.switch)}
          onClick={() => {
            change(kind, { on: !on });
            if (!on && isNative && permission !== 'granted') void ask();
          }}
          data-testid={`reminder-${kind}`}
        >
          <span className={m.rowBody}>
            <span className={m.rowTitle}>{NAME[kind]}</span>
            <span className="t-small">{detail[kind]}</span>
          </span>
          <span className={m.track} aria-hidden>
            <span className={m.thumb} />
          </span>
        </button>
        {on && (
          <label className={s.time}>
            <span className="t-small">Remind me at</span>
            <input className={kit.input} type="time" value={time} required aria-label={`${NAME[kind]} time`} onChange={(e) => engine.minutesOf(e.target.value) !== null && change(kind, { time: e.target.value })} data-testid={`time-${kind}`} />
          </label>
        )}
      </div>
    );
  };

  return (
    <Screen testId="screen-reminders" eyebrow="Settings" title="Reminders" onBack>
      {!isNative && <Note icon={Info}>Reminders arrive only in the FORMA app for Android or iPhone. You can choose the times here, but a browser will not send anything.</Note>}
      {isNative && anyOn && permission === 'denied' && (
        <Note tone="warn" icon={TriangleAlert}>
          Notifications are turned off for FORMA. Open your phone’s Settings, then Apps, FORMA, Notifications, and allow them.
        </Note>
      )}
      {isNative && anyOn && permission === 'ask' && (
        <Panel tone="volt">
          <div className={kit.stack}>
            <p className="t-small">Your phone still has to allow notifications.</p>
            <Button variant="primary" block onClick={() => void ask()}>
              Allow notifications
            </Button>
          </div>
        </Panel>
      )}

      <SectionTitle>Meals</SectionTitle>
      <Panel>{kinds.filter((k) => k !== 'workout' && k !== 'weighIn').map(row)}</Panel>

      <SectionTitle>Training and progress</SectionTitle>
      <Panel>
        {row('workout')}
        {row('weighIn')}
        {reminders.times.weighIn.on && (
          <div className={s.often}>
            <Segmented label="How often to weigh in" value={reminders.weighInDaily ? 'daily' : 'some'} onChange={(v) => save({ weighInDaily: v === 'daily' })} options={[{ value: 'some', label: '3 days a week' }, { value: 'daily', label: 'Every day' }]} />
          </div>
        )}
      </Panel>

      {isNative && permission === 'granted' && (
        <Button block icon={Bell} onClick={() => void sendTestReminder().then((ok) => toast(ok ? 'A test reminder comes in 5 seconds' : 'The phone did not accept the reminder'))} data-testid="test-reminder">
          Send a test reminder
        </Button>
      )}
      <Note icon={Info}>If you do not open FORMA for 10 days or more, reminders stop until you open it again.</Note>
      {isNative && <p className="t-small">A reminder did not arrive? Some phones stop apps to save battery. In your phone’s Settings, open Apps, FORMA, Battery, and allow background activity and auto launch.</p>}
    </Screen>
  );
}
