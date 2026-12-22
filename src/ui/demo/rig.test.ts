import { describe, expect, it } from 'vitest';
import { dist, fk, ik, L, sampleDemo, solveIk, solvePose, timeline, v, type DemoDef, type Pose } from './rig';

const pose = (hipY: number): Pose => ({ hip: [0, hipY], torso: 90, armN: fk(-90), legN: ik(0, 0.038, 1) });
const def: DemoDef = { view: 'side', keys: [pose(0.515), pose(0.3)], loop: 'pingpong', duration: 2, props: [], accent: [], still: 0.5 };

describe('solveIk', () => {
  it('reaches a reachable target with exact segment lengths', () => {
    const { mid, end } = solveIk(v(0, 0), v(0.3, -0.2), 0.25, 0.25, 1);
    expect(dist(v(0, 0), mid)).toBeCloseTo(0.25, 6);
    expect(dist(mid, end)).toBeCloseTo(0.25, 6);
    expect(end.x).toBeCloseTo(0.3, 6);
    expect(end.y).toBeCloseTo(-0.2, 6);
  });

  it('puts the joint on the side chosen by bend', () => {
    // Knee forward (+x) for a leg pointing down.
    expect(solveIk(v(0, 1), v(0, 0.6), 0.25, 0.25, 1).mid.x).toBeGreaterThan(0);
    expect(solveIk(v(0, 1), v(0, 0.6), 0.25, 0.25, -1).mid.x).toBeLessThan(0);
  });

  it('straightens towards unreachable targets and never returns NaN', () => {
    const far = solveIk(v(0, 0), v(10, 0), 0.2, 0.2, 1);
    expect(far.end.x).toBeCloseTo(0.4, 4);
    expect(Math.abs(far.mid.y)).toBeLessThan(0.01);
    for (const target of [v(0, 0), v(1e-12, 0), v(0.01, 0)]) {
      const r = solveIk(v(0, 0), target, 0.3, 0.1, -1);
      expect([r.mid.x, r.mid.y, r.end.x, r.end.y].every(Number.isFinite)).toBe(true);
    }
  });
});

describe('forward kinematics', () => {
  it('builds a standing figure about one unit tall', () => {
    const sk = solvePose('side', pose(0.515));
    expect(sk.head.y + L.head).toBeGreaterThan(0.95);
    expect(sk.head.y + L.head).toBeLessThan(1.05);
    expect(sk.armN.end.y).toBeCloseTo(sk.chest.y - L.upperArm - L.foreArm, 6);
  });

  it('flexes the spine towards the front', () => {
    const flat = solvePose('side', { ...pose(0.5), torso: 180 });
    const curled = solvePose('side', { ...pose(0.5), torso: 180, curl: 40 });
    expect(curled.chest.y).toBeGreaterThan(flat.chest.y);
  });

  it('mirrors limbs in the front view', () => {
    const sk = solvePose('front', { ...pose(0.515), armN: fk(0), legN: ik(0.1, 0.038, 1) });
    expect(sk.armF.end.x).toBeCloseTo(-sk.armN.end.x, 6);
    expect(sk.legF.mid.x).toBeCloseTo(-sk.legN.mid.x, 6);
  });
});

describe('sampling', () => {
  it('ping-pongs between the key poses', () => {
    expect(sampleDemo(def, 0).hip.y).toBeCloseTo(0.515);
    expect(sampleDemo(def, 0.5).hip.y).toBeCloseTo(0.3);
    expect(sampleDemo(def, 0.25).hip.y).toBeCloseTo(sampleDemo(def, 0.75).hip.y);
    expect(sampleDemo(def, 1).hip.y).toBeCloseTo(0.515);
  });

  it('keeps planted feet planted', () => {
    for (let i = 0; i <= 20; i++) {
      const sk = sampleDemo(def, i / 20);
      expect(sk.legN.end.x).toBeCloseTo(0, 6);
      expect(sk.legN.end.y).toBeCloseTo(0.038, 6);
    }
  });

  it('wraps out-of-range and rejects non-finite times', () => {
    expect(timeline(def, 1.25)).toEqual(timeline(def, 0.25));
    expect(timeline(def, -0.75)).toEqual(timeline(def, 0.25));
    expect(sampleDemo(def, Number.NaN).hip.y).toBeCloseTo(0.515);
  });

  it('blends limbs authored in different modes', () => {
    const mixed: DemoDef = { ...def, keys: [pose(0.5), { ...pose(0.5), armN: ik(0.2, 0.7, -1) }] };
    const sk = sampleDemo(mixed, 0.25);
    expect(Number.isFinite(sk.armN.mid.x + sk.armN.end.y + sk.armN.angle)).toBe(true);
  });
});
