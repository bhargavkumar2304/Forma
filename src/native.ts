/**
 * Everything that differs between the browser and the installed Android / iOS app lives here.
 * In a browser every function is a no-op or reports "not native", and the web paths are used instead.
 */
import { App as NativeApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Health } from '@capgo/capacitor-health';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { KeepAwake } from '@capacitor-community/keep-awake';
import type { HealthDay, SleepSpan } from './engine';
import { handleBack } from './ui/back';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform() as 'web' | 'android' | 'ios';

const quiet = (p: Promise<unknown>): void => void p.catch(() => undefined);
const TAB_ROOTS = new Set(['', 'today']);
const TABS = new Set(['plan', 'fuel', 'progress', 'me']);

/** Call once at start-up. */
export function initNative(): void {
  if (!isNative) return;
  document.documentElement.dataset.platform = platform;
  quiet(
    NativeApp.addListener('backButton', ({ canGoBack }) => {
      if (handleBack()) return;
      const route = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
      if (TAB_ROOTS.has(route)) quiet(NativeApp.minimizeApp());
      else if (TABS.has(route) || !canGoBack) window.location.hash = '#/today';
      else window.history.back();
    }),
  );
  // Also delivered when the tap is what started the app.
  quiet(
    LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const route = (notification.extra as { route?: unknown } | undefined)?.route;
      if (typeof route === 'string') window.location.hash = `#/${route}`;
    }),
  );
}

/** Clock and icons: light on the dark theme, dark on the light one. */
export function setNativeBars(theme: 'light' | 'dark'): void {
  if (isNative) quiet(SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }));
}

/** The launch screen stays up until the saved data is on screen, so there is no flash of an empty app. */
export function hideSplash(): void {
  if (isNative) quiet(SplashScreen.hide());
}

// ───────────────────────────────────────────────────────────── storage

const fileOf = (key: string): string => `forma-${key}.json`;

/**
 * The app's own data folder: not visible to other apps, included in device backups, and never
 * cleared by the system the way browser storage can be.
 */
export async function readNativeValue<T>(key: string): Promise<T | null> {
  if (!isNative) return null;
  try {
    const { data } = await Filesystem.readFile({ path: fileOf(key), directory: Directory.Data, encoding: Encoding.UTF8 });
    return typeof data === 'string' ? (JSON.parse(data) as T) : null;
  } catch {
    return null;
  }
}

let writing: Promise<void> = Promise.resolve();

/** Writes to a side file first and renames it, so a crash mid-write cannot leave a half-written save. */
export function writeNativeValue(key: string, value: unknown): Promise<void> {
  if (!isNative) return Promise.resolve();
  const data = JSON.stringify(value);
  writing = writing
    .then(async () => {
      const temp = `${fileOf(key)}.tmp`;
      await Filesystem.writeFile({ path: temp, data, directory: Directory.Data, encoding: Encoding.UTF8 });
      await Filesystem.rename({ from: temp, to: fileOf(key), directory: Directory.Data, toDirectory: Directory.Data });
    })
    .catch(() => undefined);
  return writing;
}

export async function clearNativeValue(key: string): Promise<void> {
  if (!isNative) return;
  await Filesystem.deleteFile({ path: fileOf(key), directory: Directory.Data }).catch(() => undefined);
}

// ───────────────────────────────────────────────────────────── progress photos

const PHOTOS = 'photos';
const photoPath = (id: string): string => `${PHOTOS}/${id}.jpg`;
/** Private to the app. Left out of the cloud backup on Android by data_extraction_rules.xml, and on iPhone by this folder. */
const photoFolder = (): Directory => (platform === 'ios' ? Directory.LibraryNoCloud : Directory.Data);

export async function writeNativePhoto(id: string, base64: string): Promise<boolean> {
  if (!isNative) return false;
  return Filesystem.writeFile({ path: photoPath(id), data: base64, directory: photoFolder(), recursive: true }).then(() => true, () => false);
}

/** The ids that have a picture, or null in a browser. */
export async function listNativePhotos(): Promise<Set<string> | null> {
  if (!isNative) return null;
  return Filesystem.readdir({ path: PHOTOS, directory: photoFolder() }).then(({ files }) => new Set(files.map((f) => f.name.replace(/\.jpg$/, ''))), () => new Set());
}

export async function nativePhotoUrl(id: string): Promise<string | null> {
  if (!isNative) return null;
  return Filesystem.getUri({ path: photoPath(id), directory: photoFolder() }).then(({ uri }) => Capacitor.convertFileSrc(uri), () => null);
}

export async function deleteNativePhoto(id: string): Promise<void> {
  if (isNative) await Filesystem.deleteFile({ path: photoPath(id), directory: photoFolder() }).catch(() => undefined);
}

// ───────────────────────────────────────────────────────────── sharing a backup

/** Opens the system share sheet with the backup file (save to Files, Drive, send to yourself). False if not native or it failed. */
export async function shareTextFile(name: string, text: string): Promise<boolean> {
  if (!isNative) return false;
  try {
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri], dialogTitle: 'Save your FORMA backup' });
    return true;
  } catch (error) {
    // Closing the share sheet without choosing is not a failure.
    return /cancel/i.test(String((error as { message?: unknown })?.message ?? error));
  }
}

// ───────────────────────────────────────────────────────────── haptics and screen

/** A short tap for a logged set, a double pulse for "rest is over". */
export function nativeBuzz(strong: boolean): boolean {
  if (!isNative) return false;
  quiet(strong ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light }));
  return true;
}

/** Keeps the screen on. Returns a release function, or null when not native. */
export function nativeKeepAwake(): (() => void) | null {
  if (!isNative) return null;
  quiet(KeepAwake.keepAwake());
  return () => quiet(KeepAwake.allowSleep());
}

// ───────────────────────────────────────────────────────────── reminders

export type NotifyPermission = 'granted' | 'ask' | 'denied';
const CHANNEL = 'reminders';
const TEST_ID = 1;

const asPermission = (display: string): NotifyPermission => (display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'ask');

export async function notifyPermission(): Promise<NotifyPermission> {
  if (!isNative) return 'denied';
  return LocalNotifications.checkPermissions().then(({ display }) => asPermission(display), () => 'denied');
}

/** Shows the system question if it has not been answered yet. */
export async function askNotifyPermission(): Promise<NotifyPermission> {
  if (!isNative) return 'denied';
  return LocalNotifications.requestPermissions().then(({ display }) => asPermission(display), () => 'denied');
}

export interface NativeReminder {
  id: number;
  title: string;
  body: string;
  route: string;
  at: Date;
}

/** To the minute where the phone already allows it. Never sends people to the "Alarms and reminders" system page. */
async function send(reminders: NativeReminder[]): Promise<void> {
  if (reminders.length === 0) return;
  if (platform === 'android') await LocalNotifications.createChannel({ id: CHANNEL, name: 'Reminders', description: 'Meals, workouts and weigh-ins', importance: 4 });
  const exact = platform !== 'android' || (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
  await LocalNotifications.schedule({
    notifications: reminders.map(({ id, title, body, route, at }) => ({ id, title, body, channelId: CHANNEL, extra: { route }, isExactNotification: exact, schedule: { at, allowWhileIdle: true } })),
  });
}

let scheduling: Promise<void> = Promise.resolve();

/** Makes the phone's waiting notifications exactly these. Runs one at a time, so a quick second change cannot be lost. */
export function setNativeReminders(reminders: NativeReminder[]): Promise<void> {
  if (!isNative) return Promise.resolve();
  scheduling = scheduling
    .then(async () => {
      const { notifications } = await LocalNotifications.getPending();
      const old = notifications.filter((n) => n.id !== TEST_ID).map(({ id }) => ({ id }));
      if (old.length > 0) await LocalNotifications.cancel({ notifications: old });
      if ((await notifyPermission()) === 'granted') await send(reminders);
    })
    .catch(() => undefined);
  return scheduling;
}

/** One notification in a few seconds, to see that the phone lets them through. */
export async function sendTestReminder(): Promise<boolean> {
  if (!isNative) return false;
  return send([{ id: TEST_ID, title: 'Reminders are working', body: 'This is how FORMA will remind you.', route: 'reminders', at: new Date(Date.now() + 5000) }]).then(() => true, () => false);
}

// ───────────────────────────────────────────────────────────── steps and sleep

/** `missing`: the phone has no health store yet (Android 13 and older need the Health Connect app). */
export interface HealthAccess {
  store: 'ready' | 'missing';
  steps: boolean;
  sleep: boolean;
}
const NO_HEALTH: HealthAccess = { store: 'missing', steps: false, sleep: false };
const HEALTH_READ = { read: ['steps', 'sleep'] as Array<'steps' | 'sleep'> };

async function healthAccess(ask: boolean): Promise<HealthAccess> {
  if (!isNative) return NO_HEALTH;
  try {
    if (!(await Health.isAvailable()).available) return NO_HEALTH;
    const { readAuthorized } = ask ? await Health.requestAuthorization(HEALTH_READ) : await Health.checkAuthorization(HEALTH_READ);
    return { store: 'ready', steps: readAuthorized.includes('steps'), sleep: readAuthorized.includes('sleep') };
  } catch {
    return { ...NO_HEALTH, store: 'ready' };
  }
}
export const checkHealth = (): Promise<HealthAccess> => healthAccess(false);
/** Shows the system question. FORMA asks to read steps and sleep, and never to write anything. */
export const askHealth = (): Promise<HealthAccess> => healthAccess(true);

/** Where permissions are changed, and where other apps are allowed to add steps and sleep. */
export const openHealthSettings = (): Promise<boolean> => Health.openHealthConnectSettings().then(() => true, () => false);

const midnight = (date: string, plusDays = 0): Date => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(y, m - 1, d + plusDays);
};

/** Names people know, for the apps that usually hold this data. Others are shown by the name they give. */
const APP_NAMES: Record<string, string> = {
  'com.google.android.apps.fitness': 'Google Fit',
  'com.coveiot.android.boat': 'boAt',
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.xiaomi.wearable': 'Mi Fitness',
  'com.mi.health': 'Mi Fitness',
  'com.heytap.health.international': 'OHealth',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.google.android.apps.healthdata': 'Health Connect',
};
function appName(x: { sourceId?: string; sourceName?: string }): string {
  const id = x.sourceId ?? '';
  if (APP_NAMES[id]) return APP_NAMES[id];
  if (id === 'android' || id.startsWith('com.android.')) return 'this phone';
  return x.sourceName || id || 'another app';
}

export interface HealthReading {
  /** Counts from several apps are merged by the phone, so that a walk is not counted twice. */
  steps: HealthDay[];
  sleep: SleepSpan[];
  /** The phone did not answer, which is not the same as having nothing recorded. */
  failed: boolean;
}

/** Steps of each day and every stretch of sleep in the period. */
export async function readHealth(dates: readonly string[], access: HealthAccess): Promise<HealthReading> {
  const first = dates[0];
  const last = dates.at(-1);
  if (!isNative || !first || !last) return { steps: [], sleep: [], failed: false };
  const daySteps = async (date: string): Promise<HealthDay> => {
    const { samples } = await Health.queryAggregated({ dataType: 'steps', startDate: midnight(date).toISOString(), endDate: midnight(date, 1).toISOString(), bucket: 'day', aggregation: 'sum' });
    return { date, steps: Math.round(samples.reduce((n, x) => n + x.value, 0)) };
  };
  const nights = async (): Promise<SleepSpan[]> => {
    // From noon the day before: a night starts the evening before the first day.
    const { samples } = await Health.readSamples({ dataType: 'sleep', startDate: new Date(midnight(first).getTime() - 12 * 3_600_000).toISOString(), endDate: midnight(last, 1).toISOString(), limit: 1000 });
    const asleep = (state: string | undefined): boolean => state !== 'awake' && state !== 'inBed';
    // Android: one record per night, with stages if the watch knows them. iPhone: one record per stage.
    return samples.flatMap((x) => {
      const span = (g: { startDate: string; endDate: string }): SleepSpan => ({ start: Date.parse(g.startDate), end: Date.parse(g.endDate), app: appName(x) });
      return x.stages?.length ? x.stages.filter((g) => asleep(g.stage)).map(span) : asleep(x.sleepState) ? [span(x)] : [];
    });
  };
  let failed = false;
  const orNothing = (): [] => ((failed = true), []);
  const [steps, sleep] = await Promise.all([access.steps ? Promise.all(dates.map(daySteps)).catch(orNothing) : [], access.sleep ? nights().catch(orNothing) : []]);
  return { steps, sleep, failed };
}

/** Which apps counted steps on a day. Asked only for the overview, because it reads single records. */
export async function readStepApps(date: string): Promise<string[]> {
  if (!isNative) return [];
  const { samples } = await Health.readSamples({ dataType: 'steps', startDate: midnight(date).toISOString(), endDate: midnight(date, 1).toISOString(), limit: 300 });
  return [...new Set(samples.map(appName))];
}
