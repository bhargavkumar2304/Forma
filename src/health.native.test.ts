import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ available: true, granted: ['steps', 'sleep'], asked: [] as unknown[], stepRanges: [] as string[][], sleep: [] as unknown[], failSteps: false }));
vi.mock('@capacitor/core', async (original) => {
  const core = await original<typeof import('@capacitor/core')>();
  return { ...core, Capacitor: { ...core.Capacitor, isNativePlatform: () => true, getPlatform: () => 'android' } };
});
vi.mock('@capgo/capacitor-health', () => ({
  Health: {
    isAvailable: async () => ({ available: phone.available }),
    checkAuthorization: async () => ({ readAuthorized: phone.granted }),
    requestAuthorization: async (o: unknown) => (phone.asked.push(o), { readAuthorized: phone.granted }),
    queryAggregated: async ({ startDate, endDate }: { startDate: string; endDate: string }) => {
      if (phone.failSteps) throw new Error('no');
      phone.stepRanges.push([startDate, endDate]);
      return { samples: [{ value: 4000.4 }, { value: 100 }] };
    },
    readSamples: async ({ dataType }: { dataType: string }) => ({ samples: dataType === 'steps' ? [{ sourceId: 'com.google.android.apps.fitness' }, { sourceId: 'com.google.android.apps.fitness' }, { sourceId: 'x.y', sourceName: 'My Band' }] : phone.sleep }),
  },
}));
const { askHealth, checkHealth, readHealth, readStepApps } = await import('./native');
const both = { store: 'ready', steps: true, sleep: true } as const;
const iso = (day: number, hour: number): string => new Date(2026, 10, day, hour).toISOString();

describe('health data on the phone', () => {
  beforeEach(() => Object.assign(phone, { available: true, granted: ['steps', 'sleep'], asked: [], stepRanges: [], sleep: [], failSteps: false }));
  it('asks to read steps and sleep, and never to write', async () => {
    expect(await askHealth()).toEqual(both);
    expect(phone.asked).toEqual([{ read: ['steps', 'sleep'] }]);
    phone.granted = ['steps'];
    expect(await checkHealth()).toEqual({ store: 'ready', steps: true, sleep: false });
    phone.available = false;
    expect(await checkHealth()).toEqual({ store: 'missing', steps: false, sleep: false });
  });
  it('reads each day from midnight to midnight on the phone’s clock', async () => {
    const { steps } = await readHealth(['2026-11-22', '2026-11-23'], both);
    expect(steps).toEqual([{ date: '2026-11-22', steps: 4100 }, { date: '2026-11-23', steps: 4100 }]);
    expect(phone.stepRanges).toEqual([[iso(22, 0), iso(23, 0)], [iso(23, 0), iso(24, 0)]]);
  });
  it('counts only time asleep, from nights with and without stages', async () => {
    phone.sleep = [
      { startDate: iso(21, 23), endDate: iso(22, 6) },
      { startDate: iso(22, 22), endDate: iso(23, 6), stages: [{ stage: 'awake', startDate: iso(22, 22), endDate: iso(22, 23) }, { stage: 'deep', startDate: iso(22, 23), endDate: iso(23, 6) }] },
      { startDate: iso(23, 21), endDate: iso(23, 22), sleepState: 'inBed' },
    ];
    const { sleep } = await readHealth(['2026-11-22', '2026-11-23'], both);
    expect(sleep.map((s) => [new Date(s.start).toISOString(), new Date(s.end).toISOString()])).toEqual([[iso(21, 23), iso(22, 6)], [iso(22, 23), iso(23, 6)]]);
  });
  it('still brings sleep when steps fail, and skips what is not allowed', async () => {
    phone.failSteps = true;
    phone.sleep = [{ startDate: iso(22, 23), endDate: iso(23, 6) }];
    expect(await readHealth(['2026-11-23'], both)).toMatchObject({ steps: [], sleep: [{}], failed: true });
    expect(await readHealth(['2026-11-23'], { ...both, steps: false })).toMatchObject({ steps: [], sleep: [{}], failed: false });
    expect(await readHealth(['2026-11-23'], { ...both, sleep: false })).toEqual({ steps: [], sleep: [], failed: true });
  });
  it('gives the apps names people know', async () => {
    expect(await readStepApps('2026-11-23')).toEqual(['Google Fit', 'My Band']);
    phone.sleep = [{ startDate: iso(22, 23), endDate: iso(23, 6), sourceId: 'com.coveiot.android.boat', sourceName: 'com.coveiot.android.boat' }];
    expect((await readHealth(['2026-11-23'], both)).sleep[0]!.app).toBe('boAt');
  });
});
