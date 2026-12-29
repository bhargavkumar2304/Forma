/** Steps and sleep from the phone's health data (Health Connect or Apple Health), switched on by the person. */
import { ExternalLink, Info, RefreshCw, Settings2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as engine from '@/engine';
import { askHealth, checkHealth, isNative, openHealthSettings, platform, type HealthAccess } from '@/native';
import { syncHealth } from '@/state/health';
import { useData, useToday } from '@/state/selectors';
import { actions, toast } from '@/state/store';
import { Button, Note, Panel, Screen, SectionTitle, kit } from '../kit/kit';
import m from './Me.module.css';

const HEALTH_CONNECT = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';
const STORE = platform === 'ios' ? 'Apple Health' : 'Health Connect';

export function PhoneHealth() {
  const data = useData();
  const today = useToday();
  const [access, setAccess] = useState<HealthAccess | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async (): Promise<void> => {
    setAccess(await checkHealth());
    await syncHealth();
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
  const days = Array.from({ length: engine.HEALTH_DAYS }, (_, i) => engine.dayOf(data, engine.addDays(today, -i)));
  const found = days.some((d) => d.auto?.steps || d.auto?.sleepHours);
  const connect = async (): Promise<void> => {
    setBusy(true);
    const got = await askHealth();
    setAccess(got);
    if (got.steps || got.sleep) await syncHealth();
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
          {!found && (
            <Note icon={Info}>
              No steps or sleep found for the last 7 days. {STORE} only holds what other apps put in it. Open the app that counts your steps (for example Google Fit, Samsung Health or your watch’s app), look in its settings for {STORE}, and switch on sharing.
            </Note>
          )}
          <Button block icon={RefreshCw} onClick={() => void refresh().then(() => toast('Up to date'))}>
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
        {days.map((d) => (
          <div key={d.date} className={kit.listRow}>
            <span className={kit.grow}>{d.date === today ? 'Today' : engine.formatDay(d.date)}</span>
            <span className={kit.hi}>
              {d.steps === null ? 'No steps' : `${d.steps.toLocaleString('en-US')} steps`} · {d.sleepHours === null ? 'no sleep' : `${d.sleepHours} h`}
            </span>
          </div>
        ))}
      </Panel>
      <Note icon={Info}>A number you type yourself is never replaced. To use the phone’s number again, clear yours on the Today screen. FORMA only reads: it never changes your health data, and nothing leaves your device.</Note>
    </Screen>
  );
}
