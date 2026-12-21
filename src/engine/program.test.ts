import { describe, expect, it } from 'vitest';
import { goalFromArchetype } from './body';
import { initialChainLevels } from './chains';
import { getExercise, hasEquipmentFor, stressesLimitation } from './exercises';
import { alternativesFor, buildProgram, estimateMinutes } from './program';
import { makeProfile } from './testkit';
import type { EquipmentId, Experience, Limitation, PhaseType, Program } from './types';

export const SITUATIONS: Record<string, EquipmentId[]> = {
  nothing: [],
  minimal: ['bands', 'pullupBar'],
  dumbbells: ['dumbbells'],
  dumbbellsBench: ['dumbbells', 'bench'],
  kettlebell: ['kettlebell'],
  homeGym: ['barbell', 'rack', 'bench', 'dumbbells', 'pullupBar'],
  fullGym: ['barbell', 'rack', 'bench', 'dumbbells', 'kettlebell', 'pullupBar', 'dipStation', 'cable', 'machines', 'bands'],
};

const show = (p: Program): string =>
  p.sessions.map((s) => `  ${s.name} (${s.estMinutes}m): ${s.slots.map((x) => `${x.exerciseId} ${x.sets}×${x.reps[0]}-${x.reps[1]}${x.superset ? `[${x.superset}]` : ''}`).join(', ')}${s.finisher ? ' + finisher' : ''}`).join('\n');

describe('program generator', () => {
  it('places chains from baseline tests', () => {
    const lv = initialChainLevels({ experience: 'beginner', baseline: { pushups: 8, pullups: 0, squats: 35, plankSec: 70 } });
    expect(lv.pushup).toBe(4);
    expect(lv.pullup).toBe(2);
    expect(lv.squat).toBe(3);
    expect(lv.plank).toBe(3);
    const none = initialChainLevels({ experience: 'beginner', baseline: {} });
    expect(none.pushup).toBe(2);
    expect(none['ham-curl']).toBe(1);
    expect(initialChainLevels({ experience: 'advanced', baseline: {} }).pullup).toBe(5);
  });

  it('is sound for every schedule, equipment situation, level and session length', () => {
    let n = 0;
    for (const [name, equipment] of Object.entries(SITUATIONS))
      for (const daysPerWeek of [2, 3, 4, 5, 6] as const)
        for (const experience of ['beginner', 'intermediate', 'advanced'] as Experience[])
          for (const sessionMinutes of [20, 30, 45, 60, 90])
            for (const phase of ['cut', 'build'] as PhaseType[]) {
              const profile = makeProfile({ equipment, daysPerWeek, experience, sessionMinutes, sex: n % 2 ? 'female' : 'male' });
              const goal = goalFromArchetype(profile, n % 3 === 0 ? 'athletic' : n % 3 === 1 ? 'muscular' : 'powerful');
              const p = buildProgram(profile, goal, phase, { seed: n });
              n++;
              const tag = `${name}/${daysPerWeek}d/${experience}/${sessionMinutes}m/${phase}`;
              expect(p.rotation.length, tag).toBe(daysPerWeek);
              expect(p.sessions.length, tag).toBe(daysPerWeek);
              for (const s of p.sessions) {
                expect(s.slots.length, `${tag} ${s.id} slots`).toBeGreaterThanOrEqual(3);
                expect(s.slots.length, `${tag} ${s.id} slots`).toBeLessThanOrEqual(10);
                expect(new Set(s.slots.map((x) => x.exerciseId)).size, `${tag} ${s.id} unique`).toBe(s.slots.length);
                expect(s.estMinutes, `${tag} ${s.id} minutes`).toBeLessThanOrEqual(sessionMinutes + (sessionMinutes <= 20 ? 8 : 6));
                expect(s.estMinutes).toBe(estimateMinutes(s.slots, s.finisher?.minutes ?? 0, sessionMinutes));
                expect(s.warmup.length).toBeGreaterThanOrEqual(2);
                s.slots.forEach((slot, i) => {
                  const ex = getExercise(slot.exerciseId);
                  expect(slot.id).toBe(`${s.id}:${i}`);
                  expect(hasEquipmentFor(ex, equipment), `${tag} ${ex.id} equipment`).toBe(true);
                  expect(slot.sets >= 2 && slot.sets <= 5).toBe(true);
                  expect(slot.reps[0]).toBeLessThanOrEqual(slot.reps[1]);
                  expect(ex.kind === 'cardio' || ex.kind === 'mobility').toBe(false);
                  if (slot.superset) expect(s.slots.filter((o) => o.superset === slot.superset).length).toBe(2);
                });
              }
              // Every big area is trained every week, whatever the constraints.
              const ws = p.weeklySets;
              expect(ws.chest + ws.frontDelts + ws.triceps, `${tag} push volume`).toBeGreaterThanOrEqual(4);
              expect(ws.lats + ws.upperBack + ws.biceps, `${tag} pull volume`).toBeGreaterThanOrEqual(4);
              expect(ws.quads + ws.glutes + ws.hamstrings, `${tag} leg volume`).toBeGreaterThanOrEqual(6);
              for (const m of Object.keys(ws) as (keyof typeof ws)[]) expect(ws[m], `${tag} ${m} cap`).toBeLessThanOrEqual(34);
            }
    expect(n).toBe(7 * 5 * 3 * 5 * 2);
  });

  it('gives sensible weekly volume when there is time', () => {
    for (const experience of ['beginner', 'intermediate', 'advanced'] as Experience[])
      for (const daysPerWeek of [3, 4, 5, 6] as const) {
        const profile = makeProfile({ equipment: SITUATIONS.fullGym, daysPerWeek, experience, sessionMinutes: 70 });
        const ws = buildProgram(profile, goalFromArchetype(profile, 'muscular'), 'build').weeklySets;
        for (const m of ['chest', 'lats', 'quads', 'glutes', 'hamstrings'] as const) expect(ws[m], `${experience}/${daysPerWeek}d ${m}`).toBeGreaterThanOrEqual(6);
        expect(ws.sideDelts + ws.frontDelts).toBeGreaterThanOrEqual(6);
      }
  });

  it('avoids moves that load flagged joints', () => {
    for (const lim of ['shoulder', 'knee', 'lowerBack', 'wrist', 'elbow', 'neck', 'hip', 'ankle'] as Limitation[])
      for (const equipment of Object.values(SITUATIONS)) {
        const profile = makeProfile({ equipment, limitations: [lim], daysPerWeek: 4, sessionMinutes: 60 });
        const p = buildProgram(profile, goalFromArchetype(profile, 'athletic'), 'recomp');
        for (const s of p.sessions) {
          expect(s.slots.length).toBeGreaterThanOrEqual(3);
          for (const slot of s.slots) expect(stressesLimitation(getExercise(slot.exerciseId), [lim]), `${lim}: ${slot.exerciseId}`).toBe(false);
        }
      }
  });

  it('is deterministic, varies with the seed, and offers swaps', () => {
    const profile = makeProfile({ equipment: SITUATIONS.fullGym, daysPerWeek: 4, sessionMinutes: 60, experience: 'intermediate' });
    const goal = goalFromArchetype(profile, 'muscular');
    expect(buildProgram(profile, goal, 'build', { seed: 7 })).toEqual(buildProgram(profile, goal, 'build', { seed: 7 }));
    const ids = (seed: number): string => buildProgram(profile, goal, 'build', { seed }).sessions.flatMap((s) => s.slots.map((x) => x.exerciseId)).join();
    expect(new Set([1, 2, 3, 4, 5, 6].map(ids)).size).toBeGreaterThan(1);
    const alts = alternativesFor('barbell-bench-press', profile, initialChainLevels(profile));
    expect(alts.length).toBeGreaterThanOrEqual(4);
    expect(alts.every((e) => e.pattern === 'hPush')).toBe(true);
    const focused = buildProgram(profile, { ...goal, focus: ['glutes'] }, 'build').weeklySets.glutes;
    const plain = buildProgram(profile, { ...goal, focus: [] }, 'build').weeklySets.glutes;
    expect(focused).toBeGreaterThan(plain);
  });

  it('prints sample programs when asked', () => {
    if (!process.env.FORMA_PRINT) return;
    const samples: Array<[string, Parameters<typeof makeProfile>[0], 'athletic' | 'muscular' | 'toned']> = [
      ['nothing 3d 45m beginner', { equipment: [], daysPerWeek: 3, sessionMinutes: 45 }, 'athletic'],
      ['fullGym 4d 60m intermediate', { equipment: SITUATIONS.fullGym, daysPerWeek: 4, sessionMinutes: 60, experience: 'intermediate' }, 'muscular'],
      ['dumbbellsBench 5d 45m female beginner', { equipment: SITUATIONS.dumbbellsBench, daysPerWeek: 5, sessionMinutes: 45, sex: 'female' }, 'toned'],
      ['minimal 6d 30m advanced', { equipment: SITUATIONS.minimal, daysPerWeek: 6, sessionMinutes: 30, experience: 'advanced' }, 'athletic'],
    ];
    for (const [label, over, arch] of samples) {
      const profile = makeProfile(over);
      const p = buildProgram(profile, goalFromArchetype(profile, arch), 'cut');
      console.log(`\n# ${label} — ${p.splitName}\n${show(p)}\n  sets: ${Object.entries(p.weeklySets).map(([m, v]) => `${m} ${v}`).join(', ')}`);
    }
  });
});
