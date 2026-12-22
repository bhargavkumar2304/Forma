/** Conditioning, steady cardio and mobility. */
import { cyclic, demo, foot, frontStanding, FRONT_ARM, holdPose, quadruped, standing, STAND_HIP, supine, toes } from './archetypes';
import { highPlank } from './moves-core';
import { gaitFoot, type GaitOpts } from './moves-pull';
import { fk, ik, pts, type DemoDef, type Limb, type Pose, type Prop } from './rig';

const TAU = Math.PI * 2;
const sin = (p: number): number => Math.sin(p * TAU);
const cos = (p: number): number => Math.cos(p * TAU);

// ───────────────────────────────────────────────────────────── gait

export interface LocomotionOpts extends GaitOpts {
  duration: number;
  /** Arm swing amplitude and elbow bend, degrees. */
  swing: number;
  elbow: number;
  slope?: number;
  props?: Prop[];
}

export function locomotion(o: LocomotionOpts): DemoDef {
  const hipY = o.hip ?? STAND_HIP - 0.02;
  const bounce = o.bounce ?? 0.01;
  const lean = o.lean ?? 87;
  // The arm opposes the leg on the same side.
  const arm = (p: number): Limb => {
    const a = -92 - o.swing * cos(p);
    return fk(a, a + o.elbow + 0.35 * o.swing * Math.max(0, -cos(p)));
  };
  return cyclic(
    16,
    (p) => ({
      hip: [0, hipY + bounce * Math.cos(p * TAU * 2)],
      torso: lean,
      armN: arm(p),
      armF: arm(p + 0.5),
      legN: gaitFoot(p, o),
      legF: gaitFoot(p + 0.5, o),
    }),
    { duration: o.duration, travel: o.stride * 4, props: o.props, slope: o.slope, accent: ['legs'] },
  );
}

export const march = (): DemoDef =>
  cyclic(
    16,
    (p) => {
      const leg = (q: number): Limb => {
        const lift = Math.max(0, sin(q));
        return ik(0.13 * lift, 0.04 + 0.24 * lift, 1, { end: -20 - 25 * lift });
      };
      return { hip: [0, STAND_HIP - 0.008], torso: 90, armN: fk(-92 - 42 * sin(p), -62 - 48 * sin(p)), armF: fk(-92 + 42 * sin(p), -62 + 48 * sin(p)), legN: leg(p), legF: leg(p + 0.5) };
    },
    { duration: 1.6, still: 0.25, accent: ['legs'] },
  );

export const highKnees = (): DemoDef =>
  cyclic(
    16,
    (p) => {
      const leg = (q: number): Limb => {
        const lift = Math.max(0, sin(q));
        return ik(0.14 * lift, 0.075 + 0.27 * lift, 1, { end: -55 });
      };
      return { hip: [0, STAND_HIP + 0.02 + 0.015 * Math.cos(p * TAU * 2)], torso: 88, armN: fk(-95 - 55 * sin(p), -10 - 55 * sin(p)), armF: fk(-95 + 55 * sin(p), -10 + 55 * sin(p)), legN: leg(p), legF: leg(p + 0.5) };
    },
    { duration: 0.8, still: 0.25, accent: ['legs'] },
  );

export function stairs(machine: boolean): DemoDef {
  // Two steps of a staircase that scrolls under the feet.
  const rise = 0.11;
  const run = 0.17;
  const leg = (p: number): Limb => {
    const q = ((p % 1) + 1) % 1;
    if (q < 0.5) {
      const u = q * 2;
      return ik(0.13 - run * u, 0.04 + rise * (1 - u) + 0.02, 1, { end: -20 });
    }
    const u = (q - 0.5) * 2;
    return ik(0.13 - run + run * u, 0.06 + rise * u + 0.07 * Math.sin(u * Math.PI), 1, { end: -25 });
  };
  const steps: number[] = [-0.3, 0, -0.04, 0, -0.04, 0.04, 0.06, 0.04, 0.06, 0.15, 0.23, 0.15, 0.23, 0.26, 0.4, 0.26];
  const props: Prop[] = [{ k: 'line', pts: steps, strong: true }];
  if (machine) props.push({ k: 'line', pts: [0.42, 0, 0.42, 0.72, 0.22, 0.66] });
  return cyclic(
    16,
    (p) => ({
      hip: [0, STAND_HIP + 0.04 + 0.012 * Math.cos(p * TAU * 2)],
      torso: 82,
      armN: machine ? ik(0.24, 0.66, -1) : fk(-92 - 25 * cos(p), -70 - 30 * cos(p)),
      armF: machine ? ik(0.24, 0.66, -1) : fk(-92 + 25 * cos(p), -70 + 30 * cos(p)),
      legN: leg(p),
      legF: leg(p + 0.5),
    }),
    { duration: 1.7, props, accent: ['legs'] },
  );
}

export function cycling(): DemoDef {
  const bb = { x: 0.04, y: 0.2 };
  const crank = 0.085;
  const leg = (p: number): Limb => ik(bb.x + crank * cos(-p) - 0.02, bb.y + crank * sin(-p) + 0.035, 1, { end: -18 + 12 * sin(p) });
  const bike: Prop[] = [
    { k: 'wheel', x: -0.3, y: 0.17, r: 0.165 },
    { k: 'wheel', x: 0.4, y: 0.17, r: 0.165 },
    { k: 'line', pts: [-0.3, 0.17, bb.x, bb.y, 0.28, 0.46, -0.1, 0.45, -0.3, 0.17], strong: true },
    { k: 'line', pts: [bb.x, bb.y, -0.12, 0.485], strong: true },
    { k: 'line', pts: [0.4, 0.17, 0.27, 0.5, 0.32, 0.53], strong: true },
    { k: 'pad', x1: -0.19, y1: 0.485, x2: -0.07, y2: 0.485, legs: false },
    { k: 'wheel', x: bb.x, y: bb.y, r: crank },
  ];
  return cyclic(12, (p) => ({ hip: [-0.11, 0.535], torso: 46, head: -26, armN: ik(0.31, 0.53, -1), legN: leg(p), legF: leg(p + 0.5) }), { duration: 1.3, props: bike, accent: ['legs'] });
}

export function elliptical(): DemoDef {
  const leg = (p: number): Limb => ik(0.15 * cos(p), 0.13 + 0.05 * Math.max(-0.3, sin(p)), 1, { end: -20 - 8 * sin(p) });
  const hand = (p: number): Limb => ik(0.24 - 0.11 * cos(p), 0.74, -1);
  return cyclic(
    16,
    (p) => ({ hip: [0, 0.57 + 0.012 * Math.cos(p * TAU * 2)], torso: 87, armN: hand(p), armF: hand(p + 0.5), legN: leg(p), legF: leg(p + 0.5) }),
    {
      duration: 1.6,
      props: [
        { k: 'wheel', x: -0.34, y: 0.12, r: 0.11 },
        { k: 'line', pts: [-0.34, 0.12, 0.34, 0.045], strong: true },
        { k: 'line', pts: [0.34, 0, 0.34, 0.85] },
        { k: 'lever', from: [0.3, 0.12], to: 'handN' },
        { k: 'roller', at: 'footN', off: [0.035, -0.04], r: 0.014 },
        { k: 'roller', at: 'footF', off: [0.035, -0.04], r: 0.014 },
      ],
      accent: ['legs', 'arms'],
    },
  );
}

export function rowingMachine(): DemoDef {
  // Legs first, then lean back, then arms; the recovery runs the other way.
  const at = (hx: number, torso: number, arm: Limb, w = 1): Pose => ({ hip: [hx, 0.215], torso, armN: arm, legN: ik(0.24, 0.17, 1, { end: 62 }), w });
  const catchPose = at(-0.04, 66, fk(-22, -18), 1.3);
  const drive = at(-0.22, 72, fk(-20, -16));
  const lean = at(-0.235, 106, fk(-34, -20), 0.6);
  const finish = at(-0.235, 108, fk(-128, 4), 0.6);
  const away = at(-0.23, 80, fk(-20, -14), 0.9);
  return demo({
    loop: 'cycle',
    keys: [catchPose, drive, lean, finish, away],
    duration: 2.8,
    hold: 0,
    still: 0.6,
    props: [
      { k: 'line', pts: [-0.42, 0.13, 0.3, 0.09], strong: true },
      { k: 'line', pts: [-0.4, 0.13, -0.4, 0, 0.3, 0.09, 0.34, 0] },
      { k: 'wheel', x: 0.42, y: 0.22, r: 0.12 },
      { k: 'band', from: [0.36, 0.26], to: 'handN' },
      { k: 'line', pts: [0.23, 0.08, 0.3, 0.27], strong: true },
      { k: 'roller', at: 'hip', off: [0.0, -0.07], r: 0.022 },
    ],
    accent: ['legs', 'arms'],
  });
}

export function swimming(): DemoDef {
  return cyclic(
    16,
    (p) => ({
      hip: [-0.1, 0.45],
      torso: 3,
      head: -8,
      armN: fk(-360 * p, -360 * p - 14),
      armF: fk(-360 * p - 180, -360 * p - 194),
      legN: fk(180 + 11 * sin(p * 3), 180 + 17 * sin(p * 3 - 0.12), { end: 186 }),
      legF: fk(180 - 11 * sin(p * 3), 180 - 17 * sin(p * 3 - 0.12), { end: 186 }),
    }),
    { duration: 2.2, still: 0.1, floor: false, props: [{ k: 'water', y: 0.43 }], accent: ['arms'] },
  );
}

// ───────────────────────────────────────────────────────────── conditioning

const jackLegs = (spread: number, y = 0): { legN: Limb; legF: Limb } => ({
  legN: ik(0.07 + spread, 0.038 + y, 1, { end: -50 }),
  legF: ik(-0.07 - spread, 0.038 + y, -1, { end: -130 }),
});

const overhead: Limb = fk(70, 108);

export function jumpingJack(): DemoDef {
  const closed: Pose = frontStanding({ ...jackLegs(0) });
  const air: Pose = frontStanding({ hip: [0, 0.54], armN: fk(2, 8), ...jackLegs(0.08, 0.05) });
  const open: Pose = frontStanding({ hip: [0, 0.485], armN: overhead, ...jackLegs(0.17) });
  return demo({ view: 'front', keys: [closed, air, open], duration: 1.1, hold: 0, accent: ['arms', 'legs'] });
}

export function stepJack(): DemoDef {
  const closed: Pose = frontStanding({ ...jackLegs(0) });
  const side = (s: 1 | -1): Pose => {
    const legs = jackLegs(0);
    const out: Limb = ik(s * 0.28, 0.038, s, { end: s === 1 ? -50 : -130 });
    return frontStanding({ hip: [s * 0.04, 0.49], armN: overhead, legN: s === 1 ? out : legs.legN, legF: s === 1 ? legs.legF : out });
  };
  return demo({ view: 'front', loop: 'cycle', keys: [closed, side(1), closed, side(-1)], duration: 2.6, hold: 0.05, still: 0.25, accent: ['arms', 'legs'] });
}

export function mountainClimber(): DemoDef {
  const base = highPlank();
  const driven = ik(0.02, 0.14, 1, { end: -70 });
  return demo({
    loop: 'cycle',
    keys: [
      { ...base, legN: driven, legF: base.legN },
      { ...base, legN: base.legN, legF: driven },
    ],
    duration: 0.9,
    hold: 0,
    still: 0,
    accent: ['legs', 'torso'],
  });
}

export function burpee(full: boolean): DemoDef {
  const stand = standing({ hip: [0.11, STAND_HIP], legN: foot(0.12) });
  const crouch: Pose = { hip: [-0.02, 0.27], torso: 34, head: -20, armN: ik(0.27, 0.022, -1, { end: 0 }), legN: ik(0.06, 0.07, 1, { end: -35 }) };
  const plankPose = highPlank();
  const chest: Pose = { ...plankPose, hip: [plankPose.hip[0], 0.115], torso: 2, legN: fk(182, 182, { end: -78 }) };
  const jump: Pose = { hip: [0.1, 0.66], torso: 90, armN: fk(86, 90), legN: fk(-92, -93, { end: -70 }) };
  const keys = full ? [stand, crouch, plankPose, chest, plankPose, crouch, jump] : [stand, crouch, plankPose, crouch];
  return demo({ loop: 'cycle', keys, duration: full ? 4.4 : 3.2, hold: 0.08, still: full ? 6 / 7 : 0.5, accent: ['legs', 'arms'] });
}

export function skaterJump(): DemoDef {
  const land = (s: 1 | -1): Pose => {
    const stance: Limb = ik(s * 0.24, 0.038, s, { end: s === 1 ? -60 : -120 });
    const sweep: Limb = ik(s * 0.02, 0.13, s === 1 ? -1 : 1, { end: s === 1 ? -100 : -80 });
    return {
      hip: [s * 0.19, 0.39],
      torso: 90 - s * 16,
      ts: 0.85,
      armN: s === 1 ? pts(0.04, -0.15, -0.09, -0.11) : pts(0.15, -0.06, 0.3, -0.08),
      armF: s === 1 ? pts(-0.15, -0.06, -0.3, -0.08) : pts(-0.04, -0.15, 0.09, -0.11),
      legN: s === 1 ? stance : sweep,
      legF: s === 1 ? sweep : stance,
    };
  };
  const air: Pose = { hip: [0, 0.55], torso: 90, armN: FRONT_ARM, legN: ik(0.14, 0.14, 1, { end: -60 }), legF: ik(-0.14, 0.14, -1, { end: -120 }), w: 0.7 };
  return demo({ view: 'front', loop: 'cycle', keys: [land(1), air, land(-1), air], duration: 2, hold: 0.1, still: 0, accent: ['legs'] });
}

export function jumpRope(): DemoDef {
  return cyclic(
    12,
    (p) => {
      // Feet leave the ground as the rope passes underneath.
      const air = Math.max(0, -cos(p)) * 0.055;
      return { hip: [0, STAND_HIP - 0.005 + air], torso: 89, armN: fk(-100 + 4 * sin(p), -22 + 8 * sin(p)), legN: ik(0, 0.07 + air, 1, { end: -45 }) };
    },
    { duration: 0.75, still: 0.5, props: [{ k: 'rope' }], accent: ['legs'] },
  );
}

export function shadowBoxing(): DemoDef {
  const guard: Limb = pts(0.065, -0.14, 0.11, 0.03);
  const jab: Limb = pts(0.17, -0.005, 0.343, 0.01);
  const pose = (near: Limb, far: Limb, torso: number, hx: number): Pose => ({ hip: [hx, 0.46], torso, head: 6, armN: near, armF: far, legN: ik(0.17, 0.038, 1, { end: -20 }), legF: ik(-0.19, 0.06, 1, { end: -45 }) });
  const rest = pose(guard, guard, 84, -0.01);
  return demo({ loop: 'cycle', keys: [rest, pose(jab, guard, 82, 0.02), rest, pose(guard, jab, 76, 0.04)], duration: 1.6, hold: 0.04, still: 0.25, accent: ['arms'] });
}

export function bearCrawl(): DemoDef {
  const hand = (p: number): Limb => {
    const x = 0.13 + 0.07 * cos(p);
    return ik(x, 0.022 + 0.05 * Math.max(0, -sin(p)), -1, { end: 0 });
  };
  const leg = (p: number): Limb => ik(-0.38 + 0.07 * cos(p), 0.105 + 0.05 * Math.max(0, -sin(p)), 1, { end: -75 });
  return cyclic(12, (p) => ({ hip: [-0.15, 0.33], torso: 8, head: -8, armN: hand(p), armF: hand(p + 0.5), legN: leg(p + 0.5), legF: leg(p) }), {
    duration: 1.6,
    travel: 0.3,
    accent: ['arms', 'legs'],
  });
}

// ───────────────────────────────────────────────────────────── mobility

export function catCow(): DemoDef {
  const pose = (curl: number, head: number): Pose => quadruped({ torso: 14 + curl / 2, curl, head, armN: ik(0.14, 0.022, -1, { end: 0 }) });
  return demo({ keys: [pose(-34, -26), pose(44, 34)], duration: 4.4, accent: ['torso'] });
}

export function worldsGreatestStretch(): DemoDef {
  const base: Pose = { hip: [-0.08, 0.27], torso: 20, head: -10, armN: ik(0.14, 0.022, -1, { end: 0 }), armF: ik(0.2, 0.022, -1, { end: 0 }), legN: foot(0.2), legF: toes(-0.52) };
  const elbowDown: Pose = { ...base, torso: 12, armN: pts(-0.06, -0.16, 0.11, -0.19) };
  const reach: Pose = { ...base, torso: 24, head: -30, armN: fk(94, 94) };
  const straighten: Pose = { ...base, hip: [-0.14, 0.42], torso: 2, armN: ik(0.14, 0.022, -1, { end: 0 }), legN: ik(0.2, 0.05, 1, { end: 30 }) };
  return demo({ loop: 'cycle', keys: [base, elbowDown, reach, straighten], duration: 7, hold: 0.25, still: 0.5, accent: ['torso', 'legs'] });
}

export function armCircle(): DemoDef {
  const circle = (p: number, r: number): Limb => fk(2 + r * sin(p), 2 + r * 1.25 * sin(p), { s: 1 - 0.05 * Math.abs(cos(p)) });
  return cyclic(24, (p) => frontStanding({ armN: circle(p * 3, 8 + 26 * Math.sin(p * Math.PI)) }), { view: 'front', duration: 4.5, still: 0.08, accent: ['arms'] });
}

export function bandDislocate(): DemoDef {
  const pose = (a: number): Pose => standing({ armN: fk(a, a) });
  return demo({ keys: [pose(-72), pose(90), pose(248)], duration: 4.4, hold: 0.05, still: 0.25, props: [{ k: 'band', from: 'handN', to: 'handF' }, { k: 'roller', at: 'handN', r: 0.022 }], accent: ['arms'] });
}

/** Seen from above: lying on the side, knees stacked, the top arm opens to the other side. */
export function openBook(): DemoDef {
  const legs = fk(98, 6, { end: 60 });
  const pose = (arm: Limb): Pose => ({ hip: [0.12, 0.35], torso: 180, armN: arm, armF: fk(90, 90), legN: legs });
  return demo({
    keys: [pose(pts(0.0, 0.17, 0.0, 0.34)), pose(pts(-0.04, 0.02, -0.07, 0.03)), pose(pts(-0.02, -0.17, -0.04, -0.34))],
    duration: 5,
    hold: 0.12,
    floor: false,
    accent: ['armN', 'torso'],
  });
}

export function threadTheNeedle(): DemoDef {
  const hand = ik(0.14, 0.022, -1, { end: 0 });
  const through: Pose = quadruped({ torso: -16, head: 16, armN: pts(-0.1, -0.11, -0.25, -0.17), armF: ik(0.3, 0.022, -1, { end: 0 }) });
  const open: Pose = quadruped({ torso: 18, head: -28, armN: fk(94, 94), armF: hand });
  return demo({ loop: 'cycle', keys: [quadruped({ armN: hand }), through, quadruped({ armN: hand }), open], duration: 7, hold: 0.25, still: 0.25, accent: ['torso', 'armN'] });
}

export function hip9090(): DemoDef {
  const front = pts(0.24, -0.02, 0.12, -0.05, { end: -10 });
  const back = pts(-0.14, -0.04, -0.36, -0.05, { end: 185 });
  const pose = (torso: number): Pose => ({ hip: [-0.02, 0.085], torso, armN: ik(-0.14, 0.022, 1, { end: 180 }), armF: ik(0.22, 0.03, -1, { end: 0 }), legN: front, legF: back });
  return demo({ keys: [pose(96), pose(52)], duration: 5, hold: 0.3, accent: ['legs'] });
}

export function legSwing(): DemoDef {
  const pose = (a: number, b: number): Pose => ({ hip: [0, 0.525], torso: 90, armN: fk(-80, -40), armF: ik(0.3, 0.72, -1), legN: fk(a, b), legF: foot(0) });
  return demo({ keys: [pose(-132, -140), pose(-34, -42)], duration: 2, hold: 0, still: 0.5, props: [{ k: 'wall', x: 0.33 }], accent: ['legN'] });
}

export function deepSquatHold(): DemoDef {
  const a: Pose = { hip: [-0.085, 0.185], torso: 68, head: -8, armN: pts(0.08, -0.14, 0.16, -0.04), legN: foot(0) };
  return holdPose(a, { hip: [-0.075, 0.19], torso: 71 }, { accent: ['legs'] });
}

export function ankleRock(): DemoDef {
  const pose = (hx: number, hy: number): Pose => ({ hip: [hx, hy], torso: 90, armN: pts(0.09, -0.14, 0.13, -0.19), legN: foot(0.14), legF: ik(hx - 0.235, 0.045, 1, { end: 188 }) });
  return demo({ keys: [pose(-0.1, 0.29), pose(0.0, 0.265)], duration: 2.8, hold: 0.25, props: [{ k: 'wall', x: 0.33 }], accent: ['legN'] });
}

export function couchStretch(): DemoDef {
  const pose = (torso: number, arm: Limb): Pose => ({ hip: [-0.16, 0.285], torso, armN: arm, legF: foot(0.14), legN: ik(-0.33, 0.27, 1, { end: 100 }) });
  return demo({
    keys: [pose(62, ik(0.14, 0.3, -1)), pose(92, ik(0.11, 0.34, -1))],
    duration: 5,
    hold: 0.4,
    props: [{ k: 'wall', x: -0.39 }, { k: 'pad', x1: -0.31, y1: 0.016, x2: -0.18, y2: 0.016, legs: false }],
    accent: ['legs'],
  });
}

export function hamstringStretch(): DemoDef {
  const pose = (a: number): Pose => supine({ head: 6, armN: ik(0.05 + Math.cos((a * Math.PI) / 180) * 0.2, 0.062 + Math.sin((a * Math.PI) / 180) * 0.2 - 0.03, -1), legN: fk(a, a, { end: a + 55 }), legF: fk(1, 0, { end: 40 }) });
  return demo({ keys: [pose(64), pose(92)], duration: 5, hold: 0.45, accent: ['legN'] });
}

export function doorwayStretch(): DemoDef {
  // Front view: the forearm stays on the frame while the body steps through and away from it.
  const hand = { x: 0.3, y: 0.98 };
  const elbow = { x: 0.3, y: 0.805 };
  const pose = (hx: number, lean: number): Pose => {
    // Right shoulder: half the shoulder width out from the chest.
    const shoulder = { x: hx + 0.098, y: 0.783 };
    return frontStanding({
      hip: [hx, STAND_HIP - 0.01],
      torso: lean,
      armN: pts(elbow.x - (shoulder.x + (0.29 * (90 - lean) * Math.PI) / 180), elbow.y - shoulder.y, hand.x - (shoulder.x + (0.29 * (90 - lean) * Math.PI) / 180), hand.y - shoulder.y, { end: 90 }),
      armF: fk(-99, -93),
    });
  };
  return demo({ view: 'front', keys: [pose(0.05, 90), pose(-0.04, 95)], duration: 5, hold: 0.45, props: [{ k: 'line', pts: [0.33, 0, 0.33, 1.14], strong: true }], accent: ['armN', 'torso'] });
}

export function childsPose(): DemoDef {
  const a: Pose = { hip: [-0.19, 0.145], torso: 3, curl: 8, head: 10, armN: ik(0.4, 0.022, -1, { end: 0 }), legN: ik(-0.24, 0.045, 1, { end: 185 }) };
  return holdPose(a, { curl: 3, hip: [-0.19, 0.14] }, { accent: ['torso'] });
}

export function downwardDog(): DemoDef {
  const pose = (near: number, far: number): Pose => ({
    hip: [-0.07, 0.53],
    torso: -44,
    head: -6,
    armN: ik(0.36, 0.022, -1, { end: 0 }),
    legN: ik(-0.31, 0.04 + near, 1, { end: -20 - near * 800 }),
    legF: ik(-0.31, 0.04 + far, 1, { end: -20 - far * 800 }),
  });
  return demo({ keys: [pose(0.0, 0.06), pose(0.06, 0.0)], duration: 3.6, hold: 0.25, still: 0, accent: ['legs', 'torso'] });
}

export function inchworm(): DemoDef {
  const stand = standing({ hip: [-0.29, STAND_HIP], legN: foot(-0.3) });
  const fold: Pose = { hip: [-0.3, 0.515], torso: -62, head: -6, armN: ik(-0.1, 0.022, -1, { end: 0 }), legN: foot(-0.3) };
  const walk: Pose = { ...fold, hip: [-0.17, 0.49], torso: -26, armN: ik(0.14, 0.022, -1, { end: 0 }), legN: ik(-0.34, 0.06, 1, { end: -45 }) };
  const base = highPlank();
  return demo({ keys: [stand, fold, walk, base], duration: 6, hold: 0.08, still: 1 / 3, accent: ['torso', 'arms'] });
}

export function wristCircle(): DemoDef {
  return cyclic(
    12,
    (p) => standing({ armN: pts(0.06, -0.155, 0.19 + 0.022 * cos(p), -0.07 + 0.022 * sin(p), { end: -15 + 35 * sin(p) }) }),
    { duration: 1.8, accent: ['arms'] },
  );
}
