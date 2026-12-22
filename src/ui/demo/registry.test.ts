import { describe, expect, it } from 'vitest';
import { EXERCISES } from '@/engine/exercises';
import { demoFor, DEMOS, hasDemo, NEUTRAL } from './registry';
import { frameDemo, sampleDemo, type Skeleton, type Vec } from './rig';

const points = (sk: Skeleton): Vec[] => [
  sk.hip,
  sk.waist,
  sk.chest,
  sk.head,
  ...[sk.armN, sk.armF, sk.legN, sk.legF].flatMap((l) => [l.root, l.mid, l.end]),
];

describe('demo registry', () => {
  it('has an explicit demo for every exercise (no fallbacks)', () => {
    expect(EXERCISES.filter((e) => !hasDemo(e.id)).map((e) => e.id)).toEqual([]);
  });

  it('has no entries for ids that are not in the library', () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    expect(Object.keys(DEMOS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it('samples every demo without NaN at 20 points', () => {
    const broken: string[] = [];
    for (const { id } of EXERCISES) {
      const def = demoFor(id);
      const box = frameDemo(def);
      const numbers = [box.x, box.y, box.size];
      for (let i = 0; i < 20; i++) {
        const sk = sampleDemo(def, i / 20);
        for (const p of points(sk)) numbers.push(p.x, p.y);
        numbers.push(sk.armN.angle, sk.legN.angle, sk.armF.angle, sk.legF.angle);
      }
      if (!numbers.every(Number.isFinite)) broken.push(id);
    }
    expect(broken).toEqual([]);
  });

  it('keeps every figure inside a sensible window above the floor', () => {
    const odd: string[] = [];
    for (const { id } of EXERCISES) {
      const def = demoFor(id);
      const { size } = frameDemo(def);
      let low = Infinity;
      for (let i = 0; i < 20; i++) for (const p of points(sampleDemo(def, i / 20))) low = Math.min(low, p.y);
      if (size > 1.9 || (def.floor !== false && low < -0.06)) odd.push(`${id} size=${size.toFixed(2)} low=${low.toFixed(2)}`);
    }
    expect(odd).toEqual([]);
  });

  it('falls back to a neutral figure for unknown ids', () => {
    expect(demoFor('no-such-exercise')).toBe(NEUTRAL);
  });
});
