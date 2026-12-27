/** Keeps the phone's waiting notifications in step with the plan, the settings and what is logged. */
import * as engine from '@/engine';
import { isNative, setNativeReminders } from '../native';
import { useApp } from './store';

let timer: ReturnType<typeof setTimeout> | null = null;
let last = '';

function sync(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const { data, ready, volatile } = useApp.getState();
  if (!ready || volatile) return;
  const now = new Date();
  const list = engine.upcomingReminders(data, engine.todayIso(now), now.getHours() * 60 + now.getMinutes());
  const key = JSON.stringify(list);
  if (key === last) return;
  last = key;
  void setNativeReminders(list.map(({ id, title, body, route, date, time }) => ({ id, title, body, route, at: new Date(`${date}T${time}:00`) })));
}

/** Call again after the permission changes: the list is the same, but now it can be scheduled. */
export function resyncReminders(): void {
  last = '';
  if (isNative) sync();
}

export function startReminders(): void {
  if (!isNative) return;
  useApp.subscribe(() => {
    timer ??= setTimeout(sync, 800);
  });
  document.addEventListener('visibilitychange', () => {
    // Leaving: do not wait for the timer, it may never run. Coming back: the permission may have changed in the phone's settings.
    if (document.visibilityState === 'hidden') sync();
    else resyncReminders();
  });
}
