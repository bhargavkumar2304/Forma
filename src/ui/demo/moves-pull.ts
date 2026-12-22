/** Pulling families: hangs, pull-ups, pulldowns, rows, rear delts, curls, shrugs and carries. */
import { bodyLine, cyclic, demo, foot, frontSeated, frontStanding, holdPose, reachFrom, SEAT, seated, standing, STAND_HIP } from './archetypes';
import { ARM, fk, ik, L, pts, v, type DemoDef, type Limb, type Pose, type Prop } from './rig';

export const BAR_Y = 1.24;

/** A body hanging from the bar at x = 0: shoulder position and torso angle, hands fixed. */
export function hangPose(sx: number, sy: number, torso: number, legN: Limb, legF?: Limb, s = 1): Pose {
  const hip = reachFrom(v(sx, sy), torso + 180, L.torso);
  return { hip: [hip.x, hip.y], torso, armN: ik(0, BAR_Y, -1, { s }), legN, legF };
}

const BAR: Prop = { k: 'bar', x: 0, y: BAR_Y };
const DANGLE = fk(-86, -100, { end: -60 });

export function deadHang(): DemoDef {
  const a = hangPose(0, BAR_Y - ARM + 0.004, 90, DANGLE);
  return holdPose(a, { hip: [0.012, a.hip[1] - 0.004], torso: 91 }, { props: [BAR], accent: ['arms'] });
}

export function scapularPullUp(): DemoDef {
  return demo({
    keys: [hangPose(0, BAR_Y - ARM + 0.004, 90, DANGLE), hangPose(-0.015, BAR_Y - 0.295, 96, DANGLE, undefined, 0.87)],
    props: [BAR],
    accent: ['arms', 'torso'],
  });
}

export function pullUp(o: { kind?: 'pull' | 'chin' | 'band' | 'negative' | 'chest' } = {}): DemoDef {
  const kind = o.kind ?? 'pull';
  const legs = kind === 'band' ? fk(-70, -130) : fk(-84, -140, { end: -90 });
  const farLeg = kind === 'band' ? fk(-92, -100) : undefined;
  const bottom = hangPose(0, BAR_Y - ARM + 0.004, 90, legs, farLeg);
  const top = kind === 'chest' ? hangPose(-0.11, BAR_Y - 0.06, 112, legs, farLeg) : hangPose(-0.075, BAR_Y - 0.09, kind === 'chin' ? 97 : 100, legs, farLeg);
  const props: Prop[] = [BAR];
  if (kind === 'band') props.push({ k: 'band', from: [0, BAR_Y], to: 'footN' });
  if (kind === 'negative') {
    props.push({ k: 'box', x: -0.3, w: 0.2, h: 0.34 });
    // Slow lowering, quick reset.
    return demo({ keys: [{ ...top, w: 0.35 }, { ...bottom, w: 1.6 }], duration: 5.5, hold: 0.08, still: 0.2, props, accent: ['arms', 'torso'] });
  }
  return demo({ keys: [bottom, top], props, accent: ['arms', 'torso'] });
}

export function archerPullUp(): DemoDef {
  const bar = 1.24;
  const grip = 0.36;
  const hands = { armN: ik(grip, bar, -1), armF: ik(-grip, bar, 1) };
  const leg: Limb = { k: 'fk', a: -88, b: -93, s: 1, s2: 0.75, end: -55 };
  const at = (x: number, y: number): Pose => ({ hip: [x, y - L.torso], torso: 90, legN: leg, ...hands });
  return demo({ view: 'front', keys: [at(0, 0.91), at(0.21, 1.14), at(0, 0.91), at(-0.21, 1.14)], loop: 'cycle', duration: 4.8, still: 0.25, props: [{ k: 'bar', x: 0, y: bar }], accent: ['arms'] });
}

export function machineAssistedPullUp(): DemoDef {
  const legs = fk(-82, 180, { end: 195 });
  const make = (sx: number, sy: number, torso: number): Pose => hangPose(sx, sy, torso, legs);
  return demo({
    keys: [make(0, BAR_Y - ARM + 0.004, 90), make(-0.07, BAR_Y - 0.09, 99)],
    props: [BAR, { k: 'roller', at: 'kneeN', off: [-0.07, -0.05], r: 0.035 }, { k: 'line', pts: [0.17, 0.12, -0.15, 0.12] }],
    accent: ['arms', 'torso'],
  });
}

export function latPulldown(kind: 'wide' | 'neutral' | 'band' = 'wide'): DemoDef {
  const band = kind === 'band';
  const top = pts(0.05, 0.162, 0.1, 0.325);
  const bottom = kind === 'neutral' ? pts(0.0, -0.165, 0.11, -0.03) : pts(-0.045, -0.14, 0.085, 0.01);
  const anchor: [number, number] = [0.16, 1.3];
  const pose = (arm: Limb, torso: number): Pose =>
    band
      ? // Tall kneeling in front of a door anchor.
        { hip: [-0.02, 0.29], torso, armN: arm, legN: fk(-88, 180, { end: 195 }) }
      : seated({ torso, armN: arm });
  const props: Prop[] = band
    ? [{ k: 'band', from: anchor, to: 'handN' }, { k: 'wall', x: 0.36 }]
    : [SEAT, { k: 'roller', at: 'kneeN', off: [-0.04, 0.085], r: 0.035 }, { k: 'cable', from: anchor, to: 'handN' }];
  return demo({ keys: [pose(top, 91), pose(bottom, 101)], props, accent: ['arms', 'torso'] });
}

export function straightArmPulldown(): DemoDef {
  const pose = (a: number): Pose => ({ hip: [-0.06, 0.49], torso: 68, armN: fk(a, a + 3), legN: foot(0) });
  return demo({ keys: [pose(38), pose(-98)], props: [{ k: 'cable', from: [0.42, 1.18], to: 'handN' }], accent: ['arms', 'torso'] });
}

export function pullover(): DemoDef {
  const pose = (a: number, b: number): Pose => ({ hip: [0.06, 0.3], torso: 180, armN: fk(a, b), legN: foot(0.3) });
  return demo({ keys: [pose(92, 88), pose(174, 196)], duration: 3.2, props: [{ k: 'pad', x1: -0.44, y1: 0.245, x2: 0.14, y2: 0.245 }, { k: 'dumbbell', at: 'handN', rot: 'arm' }], accent: ['arms', 'torso'] });
}

/** Face down, the hands stay put and the body is dragged towards them. */
export function floorLatPull(): DemoDef {
  const hand = v(0.5, 0.02);
  const pose = (hx: number): Pose => ({ hip: [hx, 0.062], torso: 3, head: -8, armN: ik(hand.x, hand.y, 1, { s: 0.9, end: 0 }), legN: fk(180, 180, { end: 190 }) });
  return demo({ keys: [pose(-0.12), pose(0.13)], props: [{ k: 'pad', x1: hand.x - 0.1, y1: 0.012, x2: hand.x - 0.25, y2: 0.012, legs: false }], accent: ['arms', 'torso'] });
}

export function towelLatPull(): DemoDef {
  const pose = (arm: Limb, head: number): Pose => standing({ head, armN: arm });
  return demo({
    keys: [pose(pts(0.02, 0.168, 0.03, 0.34), 4), pose(pts(-0.035, -0.11, -0.055, 0.062), 16)],
    props: [{ k: 'band', from: 'handN', to: 'handF' }, { k: 'roller', at: 'handN', r: 0.016 }],
    accent: ['arms', 'torso'],
  });
}

// ───────────────────────────────────────────────────────────── rows

export function towelDoorRow(): DemoDef {
  const pivot = v(0.16, 0.038);
  const hand = v(0.24, 0.72);
  const pose = (theta: number): Pose => ({ hip: bodyLine(pivot, theta).hip, torso: theta, armN: ik(hand.x, hand.y, -1), legN: ik(pivot.x, pivot.y, 1, { end: -5 }) });
  return demo({ keys: [pose(112), pose(91)], props: [{ k: 'line', pts: [0.3, 0, 0.3, 1.2], strong: true }, { k: 'band', from: [0.3, 0.72], to: 'handN' }], accent: ['arms', 'torso'] });
}

/** Face-up row under rings, a bar or a table edge; heels (or knees) are the pivot. */
export function invertedRow(o: { kind: 'rings' | 'bar' | 'table'; elevated?: boolean }): DemoDef {
  const table = o.kind === 'table';
  const elevated = o.elevated ?? false;
  const pivot = table ? v(0.2, 0.27) : v(0.42, elevated ? 0.33 : 0.055);
  const len = table ? L.thigh : 0.48;
  const barY = elevated ? 0.66 : table ? 0.54 : 0.6;
  const thetaFor = (sy: number): number => 180 - (Math.asin((sy - pivot.y) / (len + L.torso)) * 180) / Math.PI;
  const bottom = thetaFor(barY - ARM + 0.008);
  const top = thetaFor(barY - 0.09);
  const hand = v(bodyLine(pivot, bottom, len).shoulder.x + 0.035, barY);
  const pose = (theta: number): Pose => ({
    hip: bodyLine(pivot, theta, len).hip,
    torso: theta,
    armN: ik(hand.x, hand.y, -1),
    legN: table ? ik(0.34, 0.038, 1, { end: -20 }) : fk(theta + 180, theta + 180, { end: 100 }),
  });
  const props: Prop[] =
    o.kind === 'rings'
      ? [{ k: 'rings', x: hand.x, y: 1.25, at: 'hands' }]
      : o.kind === 'bar'
        ? [{ k: 'bar', x: hand.x, y: barY }]
        : [{ k: 'line', pts: [hand.x - 0.3, barY + 0.012, hand.x + 0.04, barY + 0.012], strong: true }, { k: 'line', pts: [hand.x - 0.26, barY, hand.x - 0.26, 0] }];
  if (elevated) props.push({ k: 'box', x: pivot.x + 0.02, w: 0.18, h: 0.28 });
  return demo({ keys: [pose(bottom), pose(top)], props, accent: ['arms', 'torso'] });
}

export function bentOverRow(implement: 'barbell' | 'kettlebell'): DemoDef {
  const kb = implement === 'kettlebell';
  const pose = (arm: Limb): Pose => ({
    hip: [-0.1, 0.46],
    torso: 40,
    head: -12,
    armN: arm,
    armF: kb ? ik(0.17, 0.33, -1) : undefined,
    legN: foot(kb ? 0.14 : 0.02),
    legF: kb ? foot(-0.16) : undefined,
  });
  return demo({
    keys: [pose(fk(-90, -90)), pose(fk(-186, -83))],
    props: [kb ? { k: 'kettlebell', at: 'handN' } : { k: 'barbell', at: 'handN', r: 0.095 }],
    accent: kb ? ['armN', 'torso'] : ['arms', 'torso'],
  });
}

/** One hand and knee on a bench or chair, the other arm rows. */
export function oneArmRow(implement: 'dumbbell' | 'bag'): DemoDef {
  const pose = (arm: Limb): Pose => ({
    hip: [-0.14, 0.53],
    torso: 8,
    head: -8,
    armN: arm,
    armF: ik(0.19, 0.29, -1, { end: 0 }),
    legN: foot(-0.13),
    legF: fk(-90, 180, { end: 190 }),
  });
  return demo({
    keys: [pose(fk(-90, -90)), pose(fk(-190, -84))],
    props: [{ k: 'pad', x1: -0.42, y1: 0.25, x2: 0.28, y2: 0.25 }, implement === 'bag' ? { k: 'bag', at: 'handN', off: [0, -0.06] } : { k: 'dumbbell', at: 'handN', rot: 0 }],
    accent: ['armN', 'torso'],
  });
}

export function chestSupportedRow(): DemoDef {
  const pose = (arm: Limb): Pose => ({ hip: [-0.14, 0.41], torso: 38, head: -10, armN: arm, legN: toes(-0.42) });
  const toes = (x: number): Limb => ik(x, 0.105, 1, { end: -75 });
  return demo({
    keys: [pose(fk(-90, -90)), pose(fk(-188, -86))],
    props: [{ k: 'pad', x1: -0.1, y1: 0.37, x2: 0.14, y2: 0.558, legs: false }, { k: 'line', pts: [0.02, 0.43, 0.02, 0, -0.08, 0, 0.12, 0] }, { k: 'dumbbell', at: 'hands' }],
    accent: ['arms', 'torso'],
  });
}

export function seatedRow(kind: 'cable' | 'band'): DemoDef {
  const pose = (arm: Limb, torso: number): Pose => ({ hip: [-0.22, 0.24], torso, armN: arm, legN: ik(0.2, 0.21, 1, { end: 70 }) });
  const props: Prop[] = [
    { k: 'line', pts: [0.22, 0.1, 0.27, 0.32], strong: true },
    { k: 'pad', x1: -0.36, y1: 0.185, x2: -0.05, y2: 0.185 },
  ];
  props.push(kind === 'cable' ? { k: 'cable', from: [0.44, 0.4], to: 'handN' } : { k: 'band', from: [0.23, 0.2], to: 'handN' });
  return demo({ keys: [pose(fk(-18, -8), 82), pose(fk(-122, 4), 94)], props, accent: ['arms', 'torso'] });
}

export function machineRow(): DemoDef {
  const pose = (arm: Limb): Pose => seated({ torso: 86, armN: arm, legN: foot(0.22) });
  return demo({
    keys: [pose(fk(-12, -4)), pose(fk(-128, 2))],
    props: [SEAT, { k: 'pad', x1: 0.085, y1: 0.4, x2: 0.1, y2: 0.57, legs: false }, { k: 'line', pts: [0.12, 0.48, 0.45, 0.48, 0.45, 0] }, { k: 'band', from: [0.45, 0.5], to: 'handN' }],
    accent: ['arms', 'torso'],
  });
}

// ───────────────────────────────────────────────────────────── rear delts

export function pullApart(): DemoDef {
  const pose = (arm: Limb): Pose => frontStanding({ armN: arm });
  return demo({
    view: 'front',
    keys: [pose(pts(0.02, -0.035, -0.05, -0.03)), pose(pts(0.168, -0.012, 0.335, -0.012))],
    props: [{ k: 'band', from: 'handN', to: 'handF' }],
    accent: ['arms'],
  });
}

export function facePull(kind: 'cable' | 'band'): DemoDef {
  const pose = (arm: Limb): Pose => standing({ torso: 93, armN: arm, legN: foot(0.08), legF: foot(-0.08) });
  const anchor: [number, number] = [0.52, 0.93];
  return demo({
    keys: [pose(pts(0.17, 0.005, 0.338, 0.03)), pose(pts(-0.1, 0.035, 0.035, 0.11))],
    props: [kind === 'cable' ? { k: 'cable', from: anchor, to: 'handN' } : { k: 'band', from: anchor, to: 'handN' }],
    accent: ['arms'],
  });
}

/** Hinged forward and facing the camera: the arms sweep out from under the chest. */
export function reverseFly(): DemoDef {
  const pose = (arm: Limb): Pose => ({
    hip: [0, 0.47],
    torso: 90,
    ts: 0.55,
    head: 0,
    armN: arm,
    legN: ik(0.085, 0.038, 1, { end: -55 }),
  });
  return demo({ view: 'front', keys: [pose(pts(-0.005, -0.168, -0.035, -0.335)), pose(pts(0.165, -0.015, 0.325, -0.035))], props: [{ k: 'dumbbell', at: 'hands' }], accent: ['arms'] });
}

export function reversePecDeck(): DemoDef {
  const pose = (arm: Limb): Pose => frontSeated({ armN: arm });
  return demo({
    view: 'front',
    keys: [pose(pts(0.07, -0.05, -0.08, -0.02)), pose(pts(0.168, -0.01, 0.332, 0))],
    props: [{ k: 'pad', x1: -0.13, y1: 0.28, x2: 0.13, y2: 0.28 }, { k: 'line', pts: [-0.16, 0.3, -0.16, 0.9, 0.16, 0.9, 0.16, 0.3] }, { k: 'roller', at: 'handN', r: 0.028 }, { k: 'roller', at: 'handF', r: 0.028 }],
    accent: ['arms'],
  });
}

export function proneYRaise(): DemoDef {
  const pose = (a: number, curl: number): Pose => ({ hip: [-0.14, 0.062], torso: 2, curl, head: -4, armN: fk(a, a + 2), legN: fk(180, 180, { end: 190 }) });
  return demo({ keys: [pose(-3, 0), pose(22, -7)], duration: 3.2, hold: 0.4, accent: ['arms', 'torso'] });
}

export function reverseSnowAngel(): DemoDef {
  const pose = (arm: Limb): Pose => ({ hip: [-0.1, 0.062], torso: 3, curl: -7, head: -6, armN: arm, legN: fk(180, 180, { end: 190 }) });
  return demo({
    keys: [pose(pts(-0.165, 0.025, -0.335, 0.035)), pose(pts(0.01, 0.085, 0.015, 0.13)), pose(pts(0.168, 0.025, 0.338, 0.04))],
    duration: 4,
    hold: 0.05,
    accent: ['arms', 'torso'],
  });
}

// ───────────────────────────────────────────────────────────── curls, shrugs, carries

export type CurlKind = 'dumbbell' | 'hammer' | 'barbell' | 'cable' | 'band' | 'kettlebell' | 'bag' | 'towel';

export function curl(kind: CurlKind): DemoDef {
  const two = kind === 'kettlebell' || kind === 'bag';
  const down = two ? fk(-90, -68) : fk(-93, -86);
  const up = two ? fk(-88, 48) : fk(-86, 76);
  const pose = (arm: Limb): Pose => standing({ armN: arm });
  const props: Prop[] = [];
  if (kind === 'dumbbell') props.push({ k: 'dumbbell', at: 'hands' });
  if (kind === 'hammer') props.push({ k: 'dumbbell', at: 'hands', rot: 'arm' });
  if (kind === 'barbell') props.push({ k: 'barbell', at: 'handN', r: 0.085 });
  if (kind === 'cable') props.push({ k: 'cable', from: [0.38, 0.06], to: 'handN' });
  if (kind === 'band') props.push({ k: 'band', from: [0.02, 0.012], to: 'handN' });
  if (kind === 'kettlebell') props.push({ k: 'kettlebell', at: 'handN' });
  if (kind === 'bag') props.push({ k: 'bag', at: 'handN', off: [0.01, -0.06] });
  if (kind === 'towel') props.push({ k: 'band', from: [0.02, 0.012], to: 'handN' }, { k: 'line', pts: [-0.1, 0.008, 0.16, 0.008], strong: true });
  return demo({ keys: [pose(down), pose(up)], duration: kind === 'towel' ? 5 : 2.8, props, accent: ['arms'] });
}

export function inclineCurl(): DemoDef {
  const pose = (arm: Limb): Pose => ({ hip: [0.02, 0.31], torso: 122, head: 18, armN: arm, legN: foot(0.27) });
  return demo({
    keys: [pose(fk(-91, -88)), pose(fk(-91, 56))],
    props: [{ k: 'pad', x1: -0.2, y1: 0.55, x2: -0.02, y2: 0.265, legs: false }, { k: 'pad', x1: -0.05, y1: 0.265, x2: 0.12, y2: 0.265 }, { k: 'line', pts: [-0.09, 0.37, -0.2, 0] }, { k: 'dumbbell', at: 'hands' }],
    accent: ['arms'],
  });
}

export function preacherCurl(): DemoDef {
  const pose = (lower: number): Pose => seated({ hip: [-0.06, 0.32], torso: 78, armN: fk(-40, lower) });
  return demo({
    keys: [pose(-30), pose(88)],
    props: [{ k: 'pad', x1: -0.16, y1: 0.265, x2: 0.04, y2: 0.265 }, { k: 'pad', x1: 0.02, y1: 0.55, x2: 0.16, y2: 0.435, legs: false }, { k: 'line', pts: [0.09, 0.46, 0.09, 0, 0.0, 0, 0.18, 0] }, { k: 'roller', at: 'handN', r: 0.024 }],
    accent: ['arms'],
  });
}

export function shrug(implement: 'dumbbell' | 'barbell'): DemoDef {
  // The shoulders rise while the arms stay long.
  const pose = (lift: number): Pose => standing({ torso: 90, ts: 1 + lift / L.torso, head: lift > 0 ? -4 : 0, armN: fk(-90, -89) });
  const prop: Prop = implement === 'dumbbell' ? { k: 'dumbbell', at: 'hands' } : { k: 'barbell', at: 'handN', r: 0.095, off: [0.035, 0] };
  return demo({ keys: [pose(-0.01), pose(0.04)], duration: 2.4, hold: 0.3, props: [prop], accent: ['torso'] });
}

export interface GaitOpts {
  /** Half the stride length. */
  stride: number;
  lift: number;
  hip?: number;
  lean?: number;
  /** Fraction of the cycle each foot is on the ground. */
  stance?: number;
  bounce?: number;
}

/** Ankle path of one foot walking in place, facing +x. */
export function gaitFoot(phase: number, o: GaitOpts): Limb {
  const p = ((phase % 1) + 1) % 1;
  const stance = o.stance ?? 0.6;
  if (p < stance) return ik(o.stride - (2 * o.stride * p) / stance, 0.04, 1, { end: -20 });
  const u = (p - stance) / (1 - stance);
  const x = -o.stride + 2 * o.stride * ((1 - Math.cos(u * Math.PI)) / 2);
  const y = 0.04 + o.lift * Math.sin(u * Math.PI);
  return ik(x, y, 1, { end: -20 - 45 * Math.sin(u * Math.PI) });
}

export function carry(implement: 'dumbbell' | 'kettlebell', oneHand: boolean): DemoDef {
  const o: GaitOpts = { stride: 0.12, lift: 0.045 };
  const arm = fk(-91, -89);
  return cyclic(
    12,
    (p) => ({
      hip: [0, STAND_HIP - 0.02 + 0.008 * Math.cos(p * Math.PI * 4)],
      torso: 89,
      armN: arm,
      armF: oneHand ? fk(-90 + 14 * Math.cos(p * Math.PI * 2), -78 + 18 * Math.cos(p * Math.PI * 2)) : arm,
      legN: gaitFoot(p, o),
      legF: gaitFoot(p + 0.5, o),
    }),
    {
      duration: 1.5,
      travel: 0.4,
      props: [implement === 'dumbbell' ? { k: 'dumbbell', at: oneHand ? 'handN' : 'hands', rot: 0 } : { k: 'kettlebell', at: 'handN' }],
      accent: oneHand ? ['armN', 'torso'] : ['arms'],
    },
  );
}
