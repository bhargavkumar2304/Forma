/** Steps and sleep from the phone's health data (Health Connect or Apple Health), switched on by the person. */
import { ExternalLink, Info, RefreshCw, Settings2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as engine from '@/engine';
import type { DayLog } from '@/engine';
import { askHealth, checkHealth, isNative, openHealthSettings, platform, type HealthAccess } from '@/native';
import { healthDates, syncHealth, useHealthReport, type PhoneDay } from '@/state/health';
import { useData, useToday } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { Button, Note, Panel, Screen, SectionTitle, cx, kit } from '../kit/kit';
import m from './Me.module.css';
import s from './PhoneHealth.module.css';

const HEALTH_CONNECT = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';
const STORE = platform === 'ios' ? 'Apple Health' : 'Health Connect';

const list = (items: readonly string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** One number of one day: what the log holds, where it came from, and the phone's own number if that differs. */
function Reading({ field, day, phone }: { field: 'steps' | 'sleepHours'; day: DayLog; phone: PhoneDay | undefined }) {
  const show = (n: number): string => (field === 'steps' ? n.toLocaleString('en-US') : `${n} h`);
  const value = day[field];
  const measured = phone?.[field];
  const apps = list((field === 'steps' ? phone?.stepApps : phone?.sleepApps) ?? []);
  const typed = value !== null && !day.auto?.[field];
  const where = typed ? `Typed in by hand${!phone ? '' : measured ? '' : ', nothing recorded on the phone'}` : value !== null ? `From ${apps || 'your phone'}` : phone ? 'Nothing recorded' : 'Not filled in';
  return (
    <div className={s.reading} data-testid={`${field}-${day.date}`}>
      <span className={kit.grow}>
        <span className="t-label">{field === 'steps' ? 'Steps' : 'Sleep'}</span>
        <span className={cx('t-small', s.where)}>{where}</span>
      </span>
      {typed && measured && phone && measured !== value ? (
        <Button size="sm" onClick={() => actions.takeMeasured(field, phone)} aria-label={`Use ${show(measured)} from ${apps || 'your phone'} for ${engine.formatDay(day.date)}`}>
          Use {show(measured)}
        </Button>
      ) : null}
      <span className={cx(kit.hi, s.value)}>{value === null ? '–' : show(value)}</span>
    </div>
  );
}

export function PhoneHealth() {
  const data = useData();
  const today = useToday();
  const [access, setAccess] = useState<HealthAccess | null>(null);
  const [busy, setBusy] = useState(false);
  const report = useHealthReport();
  const refresh = useCallback(async (): Promise<void> => {
    setAccess(await checkHealth());
    await syncHealth(true);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    const visible = (): void => void (document.visibilityState === 'visible' && refresh());
    visible();
    // Back from the store or the phone's settings.
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [refresh]);
  if (!data.plan) return null;

  const on = data.settings.phoneHealth;
  const allowed = access !== null && (access.steps || access.sleep);
  const days = healthDates(today, data.plan.startDate).reverse().map((d) => engine.dayOf(data, d));
  const found = report.days?.some((d) => d.steps || d.sleepHours) ?? true;
  const noSleep = allowed && access?.sleep && !report.failed ? (report.days ?? []).filter((d) => !d.sleepHours && (d.date !== today || new Date().getHours() >= 11)).map((d) => (d.date === today ? 'last night' : engine.formatDay(d.date))) : [];
  const sleepApps = list([...new Set((report.days ?? []).flatMap((d) => d.sleepApps))]);
  const connect = async (): Promise<void> => {
    setBusy(true);
    const got = await askHealth();
    setAccess(got);
    if (got.steps || got.sleep) await syncHealth(true);
    setBusy(false);
  };
  const toggle = (): void => {
    actions.updateSettings({ phoneHealth: !on });
    if (!on && isNative && access?.store !== 'missing') void connect();
  };

  return (
    <Screen testId="screen-health" eyebrow="Settings" title="Steps and sleep" onBack>
      {!isNative && <Note icon={Info}>This works only in the FORMA app for Android or iPhone. In a browser, type your steps and sleep on the Today screen.</Note>}
      <Panel>
        <button type="button" role="switch" aria-checked={on} className={m.switchRow} onClick={toggle} disabled={busy} data-testid="health-switch">
          <span className={m.rowBody}>
            <span className={m.rowTitle}>Fill in from my phone</span>
            <span className="t-small">Reads your steps and sleep from {STORE}, so you do not have to type them</span>
          </span>
          <span className={m.track} aria-hidden>
            <span className={m.thumb} />
          </span>
        </button>
      </Panel>

      {isNative && on && access?.store === 'missing' && (
        <Note tone="warn" icon={TriangleAlert}>
          <div className={kit.stack}>
            <span>{platform === 'ios' ? 'This device has no health data.' : 'This needs Google’s free Health Connect app, or an update of it. Install it, then come back here.'}</span>
            {platform === 'android' && (
              <Button block icon={ExternalLink} onClick={() => window.open(HEALTH_CONNECT, '_blank')}>
                Get Health Connect
              </Button>
            )}
          </div>
        </Note>
      )}
      {isNative && on && access?.store === 'ready' && !allowed && (
        <Note tone="warn" icon={TriangleAlert}>
          <div className={kit.stack}>
            <span>FORMA is not allowed to read your steps or sleep yet. If no question appears, allow it in your phone’s settings.</span>
            <Button block variant="primary" onClick={() => void connect()} disabled={busy}>
              Allow access
            </Button>
          </div>
        </Note>
      )}
      {isNative && on && allowed && (
        <>
          {report.failed && (
            <Note tone="warn" icon={TriangleAlert}>
              {STORE} did not answer. Your saved numbers are unchanged. Wait a moment, then read again.
            </Note>
          )}
          {found && noSleep.length > 0 && (
            <Note icon={Info}>
              No sleep is recorded for {list(noSleep)}. {sleepApps ? `Your sleep comes from ${sleepApps}, so open it and your watch’s app and let them sync` : 'Open the app that tracks your sleep, let it sync, and switch on sharing with ' + STORE}, then read again. If the night is missing there too, type it in on the Today screen.
            </Note>
          )}
          {!found && !report.failed && (
            <Note icon={Info}>
              No steps or sleep found for the last 7 days. {STORE} only holds what other apps put in it. Open the app that counts your steps (for example Google Fit, Samsung Health or your watch’s app), look in its settings for {STORE}, and switch on sharing.
            </Note>
          )}
          <Button block icon={RefreshCw} onClick={() => void refresh().then(() => toast(useHealthReport.getState().failed ? 'The phone did not answer' : 'Up to date'))}>
            Read again now
          </Button>
        </>
      )}
      {isNative && platform === 'android' && access?.store === 'ready' && (
        <Button block variant="quiet" icon={Settings2} onClick={() => void openHealthSettings().then((ok) => ok || toast('Open Health Connect from your phone’s settings'))}>
          Health Connect settings
        </Button>
      )}

      <SectionTitle>Last 7 days</SectionTitle>
      <Panel testId="health-days">
        {days.map((d) => {
          const phone = on ? report.days?.find((x) => x.date === d.date) : undefined;
          return (
            <div key={d.date} className={s.day}>
              <h3 className="t-h3">{d.date === today ? 'Today' : engine.formatDay(d.date)}</h3>
              <Reading field="steps" day={d} phone={phone} />
              <Reading field="sleepHours" day={d} phone={phone} />
            </div>
          );
        })}
      </Panel>
      <Note icon={Info}>A number you type yourself is never replaced. If the phone has a different one, a button next to yours switches to it. FORMA only reads: it never changes your health data, and nothing leaves your device.</Note>
    </Screen>
  );
}
