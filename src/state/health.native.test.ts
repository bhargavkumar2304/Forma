import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ answers: [] as Array<{ failed: boolean; hours?: number }>, reads: 0 }));
vi.mock('../native', async (original) => ({
  ...(await original<typeof import('../native')>()),
  isNative: true,
  checkHealth: async () => ({ store: 'ready', steps: true, sleep: true }),
  readStepApps: async () => ['Google Fit'],
  readHealth: async (dates: string[]) => {
    const a = phone.answers[Math.min(phone.reads++, phone.answers.length - 1)]!;
    const wake = new Date(`${dates.at(-1)}T07:00:00`).getTime();
    return a.failed ? { steps: [], sleep: [], failed: true } : { steps: dates.map((date) => ({ date, steps: 3000 })), sleep: a.hours ? [{ start: wake - a.hours * 3_600_000, end: wake, app: 'Google Fit' }] : [], failed: false };
  },
}));
vi.mock('./persist', () => ({ loadValue: async () => null, saveValue: async () => true, clearValue: async () => undefined }));
const { syncHealth, useHealthReport, healthDates } = await import('./health');
const { demoState, useApp } = await import('./store');
const TODAY = '2026-11-23';

describe('reading the phone', () => {
  beforeEach(() => {
    phone.reads = 0;
    const demo = demoState(TODAY);
    useApp.setState({ data: { ...demo, days: {}, settings: { ...demo.settings, phoneHealth: true } }, ready: true, volatile: false, today: TODAY });
    useHealthReport.setState({ access: null, days: null, failed: false });
  });
  it('tries once more when the phone refuses', async () => {
    phone.answers = [{ failed: true }, { failed: false, hours: 6.4 }];
    await syncHealth(true);
    expect(useApp.getState().data.days[TODAY]).toMatchObject({ steps: 3000, sleepHours: 6.4 });
    expect(useHealthReport.getState()).toMatchObject({ failed: false });
    expect(useHealthReport.getState().days!.at(-1)).toMatchObject({ stepApps: ['Google Fit'], sleepApps: ['Google Fit'] });
  });
  it('tells a refusal apart from a night without a record, and keeps what it knew', async () => {
    phone.answers = [{ failed: false }, { failed: true }, { failed: true }];
    await syncHealth(true);
    expect(useHealthReport.getState().days!.at(-1)!.sleepHours).toBeUndefined();
    await syncHealth();
    const { failed, days } = useHealthReport.getState();
    expect(failed).toBe(true);
    expect(days!.at(-1)).toMatchObject({ steps: 3000, stepApps: ['Google Fit'] });
  });
  it('asks only for days of the plan', () => {
    expect(healthDates(TODAY, '2026-11-22')).toEqual(['2026-11-22', TODAY]);
    expect(healthDates(TODAY, '2026-01-01')).toHaveLength(7);
  });
});
