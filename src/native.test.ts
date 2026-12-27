import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ pending: [] as Array<{ id: number }>, permission: 'granted', exact: 'denied', sent: [] as Array<{ id: number; isExactNotification: boolean; extra: unknown }> }));
vi.mock('@capacitor/core', async (original) => {
  const core = await original<typeof import('@capacitor/core')>();
  return { ...core, Capacitor: { ...core.Capacitor, isNativePlatform: () => true, getPlatform: () => 'android' } };
});
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    getPending: async () => ({ notifications: [...phone.pending] }),
    cancel: async ({ notifications }: { notifications: Array<{ id: number }> }) => void (phone.pending = phone.pending.filter((p) => !notifications.some((n) => n.id === p.id))),
    checkPermissions: async () => ({ display: phone.permission }),
    checkExactNotificationSetting: async () => ({ exact_alarm: phone.exact }),
    createChannel: async () => undefined,
    schedule: async ({ notifications }: { notifications: typeof phone.sent }) => {
      phone.sent = notifications;
      phone.pending.push(...notifications);
    },
  },
}));
const { setNativeReminders } = await import('./native');
const make = (id: number) => ({ id, title: 't', body: 'b', route: 'fuel/now', at: new Date(2030, 0, 1) });

describe('phone reminders', () => {
  beforeEach(() => Object.assign(phone, { pending: [], permission: 'granted', exact: 'denied', sent: [] }));
  it('replaces the old list and leaves a waiting test alone', async () => {
    phone.pending = [{ id: 1 }, { id: 50 }];
    await setNativeReminders([make(60), make(61)]);
    expect(phone.pending.map((p) => p.id)).toEqual([1, 60, 61]);
    expect(phone.sent[0]).toMatchObject({ isExactNotification: false, extra: { route: 'fuel/now' } });
  });
  it('ends on the last of several quick changes', async () => {
    await Promise.all([setNativeReminders([make(60)]), setNativeReminders([make(61)]), setNativeReminders([])]);
    expect(phone.pending).toEqual([]);
  });
  it('clears but does not schedule without permission', async () => {
    phone.pending = [{ id: 50 }];
    phone.permission = 'denied';
    await setNativeReminders([make(60)]);
    expect(phone.pending).toEqual([]);
  });
  it('is exact to the minute when the phone already allows it', async () => {
    phone.exact = 'granted';
    await setNativeReminders([make(60)]);
    expect(phone.sent[0]!.isExactNotification).toBe(true);
  });
});
