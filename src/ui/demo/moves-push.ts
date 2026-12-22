/** Pushing families: push-ups, dips, presses, flyes, raises and triceps work. */
import { angleForReach, bodyLine, demo, foot, frontSeated, frontStanding, handUnderShoulder, holdPose, reachFrom, SEAT, seated, standing, supine } from './archetypes';
import { ARM, fk, ik, L, LEG, pts, v, type DemoDef, type Limb, type Pose, type Prop, type Vec } from './rig';

export interface PushUpOpts {
  /** Height of the surface under the hands / feet. */
  handY?: number;
  footY?: number;
  knees?: boolean;
  /** Move the hands towards the feet (pseudo planche, diamond). */
  dx?: number;
  /** Foreshortening of the arms (elbows out / wide hands). */
  s?: number;
  band?: boolean;
  /** Shoulder-to-hand distance at the bottom. */
  depth?: number;
}

export function pushUp(o: PushUpOpts = {}): DemoDef {
  const { handY = 0, footY = 0, knees = false, dx = 0, s = 0.93, band = false, depth = 0.13 } = o;
  const len = knees ? L.thigh : LEG;
  const pivot: Vec = knees ? v(-0.3, 0.05) : v(-0.5, footY + 0.105);
  const reach = ARM * s - 0.006;
  const base = handUnderShoulder(pivot, len, handY + 0.022, reach);
  const hand = v(base.x + dx, base.y);
  const pose = (theta: number): Pose => ({
    hip: bodyLine(pivot, theta, len).hip,
    torso: theta,
    armN: ik(hand.x, hand.y, -1, { s, end: 0 }),
    legN: knees ? fk(theta + 180, 158, { end: 175 }) : fk(theta + 180, theta + 180, { end: -78 }),
  });
  const props: Prop[] = [];
  if (handY > 0) props.push({ k: 'box', x: hand.x + 0.06, w: 0.2, h: handY });
  if (footY > 0) props.push({ k: 'box', x: pivot.x - 0.02, w: 0.16, h: footY });
  if (band) props.push({ k: 'band', from: 'shoulder', to: 'handN' });
  return demo({ keys: [pose(angleForReach(pivot, len, hand, reach)), pose(angleForReach(pivot, len, hand, depth))], props, accent: ['arms', 'torso'] });
}

export function wallPushUp(): DemoDef {
  const pivot = v(-0.24, 0.038);
  const top = 72;
  const s = bodyLine(pivot, top).shoulder;
  const rad = (top * Math.PI) / 180;
  const hand = v(s.x + (ARM - 0.006) * Math.sin(rad), s.y - (ARM - 0.006) * Math.cos(rad));
  const pose = (theta: number): Pose => ({
    hip: bodyLine(pivot, theta).hip,
    torso: theta,
    armN: ik(hand.x, hand.y, -1, { end: 80 }),
    legN: ik(pivot.x, pivot.y, 1, { end: -20 }),
  });
  return demo({ keys: [pose(top), pose(angleForReach(pivot, LEG, hand, 0.13))], props: [{ k: 'wall', x: hand.x + 0.02 }], accent: ['arms', 'torso'] });
}

/** Front-on: the hips are behind (drawn higher), the head in front; the weight shifts hand to hand. */
export function archerPushUp(): DemoDef {
  // The torso points at the camera (downwards on screen), so the figure's right hand is on -x.
  const hands = { armN: ik(-0.43, 0.02, -1, { end: 180 }), armF: ik(0.43, 0.02, 1, { end: 0 }) };
  const at = (x: number, y: number): Pose => {
    const hipY = y + 0.11;
    const leg = (s: 1 | -1): Limb => ({ k: 'pts', ex: s * 0.04, ey: -0.02 - hipY * 0.3, hx: s * 0.1, hy: 0.04 - hipY, body: false, end: s === 1 ? -60 : -120 });
    return { hip: [x * 0.7, hipY], torso: -90, ts: 0.38, head: 180, legN: leg(-1), legF: leg(1), ...hands };
  };
  return demo({ view: 'front', keys: [at(0.17, 0.14), at(0, 0.27), at(-0.17, 0.14), at(0, 0.27)], loop: 'cycle', duration: 4.4, still: 0, accent: ['arms'] });
}

export function dip(kind: 'bar' | 'band' | 'ring' = 'bar'): DemoDef {
  const hand = v(0.02, 0.6);
  const pose = (sx: number, sy: number, torso: number): Pose => {
    const hip = reachFrom(v(sx, sy), torso + 180, L.torso);
    return { hip: [hip.x, hip.y], torso, armN: ik(hand.x, hand.y, -1), legN: fk(-95, -168, { end: -120 }) };
  };
  const props: Prop[] = kind === 'ring' ? [{ k: 'rings', x: 0.02, y: 1.34, at: 'hands' }] : [{ k: 'dipbar', x: hand.x, y: hand.y }];
  if (kind === 'band') props.push({ k: 'band', from: [hand.x, hand.y], to: 'kneeN' });
  return demo({ keys: [pose(0.01, 0.938, 80), pose(0.07, 0.76, 62)], props, accent: ['arms', 'torso'] });
}

export function benchDip(): DemoDef {
  const hand = v(-0.06, 0.3);
  const pose = (sy: number): Pose => ({ hip: [0.01, sy - 0.29], torso: 92, armN: ik(hand.x, hand.y, -1, { end: -10 }), legN: ik(0.43, 0.045, 1, { end: 70 }) });
  return demo({ keys: [pose(0.635), pose(0.47)], props: [{ k: 'box', x: -0.17, w: 0.24, h: 0.28 }], accent: ['arms'] });
}

/** Elbows-only press from a rigid plank against a chair edge. */
export function bodyweightTricepsExtension(): DemoDef {
  const pivot = v(-0.42, 0.105);
  const hand = v(0.53, 0.3);
  const pose = (reach: number): Pose => {
    const theta = angleForReach(pivot, LEG, hand, reach);
    return { hip: bodyLine(pivot, theta).hip, torso: theta, head: 8, armN: ik(hand.x, hand.y, -1, { end: 0 }), legN: fk(theta + 180, theta + 180, { end: -78 }) };
  };
  return demo({ keys: [pose(ARM - 0.006), pose(0.15)], props: [{ k: 'box', x: 0.62, w: 0.2, h: 0.28 }], accent: ['arms'] });
}

export type Implement = 'barbell' | 'dumbbell' | 'kettlebell' | 'bag' | 'machine' | 'band' | 'none';

function held(implement: Implement): Prop[] {
  switch (implement) {
    case 'barbell':
      return [{ k: 'barbell', at: 'handN', r: 0.095 }];
    case 'dumbbell':
      return [{ k: 'dumbbell', at: 'hands' }];
    case 'kettlebell':
      return [{ k: 'kettlebell', at: 'handN', hang: 200 }];
    case 'bag':
      return [{ k: 'bag', at: 'handN', off: [0, 0.03] }];
    default:
      return [];
  }
}

export function benchPress(o: { incline?: boolean; implement?: 'barbell' | 'dumbbell'; close?: boolean } = {}): DemoDef {
  const { incline = false, implement = 'barbell', close = false } = o;
  const hip = v(0.06, 0.3);
  const torso = incline ? 148 : 180;
  const props: Prop[] = incline
    ? [
        { k: 'pad', x1: -0.3, y1: 0.43, x2: 0.04, y2: 0.22, legs: false },
        { k: 'pad', x1: 0.02, y1: 0.24, x2: 0.17, y2: 0.24 },
        { k: 'line', pts: [-0.18, 0.33, -0.18, 0, -0.24, 0, -0.1, 0] },
      ]
    : [{ k: 'pad', x1: -0.44, y1: 0.245, x2: 0.14, y2: 0.245 }];
  const pose = (arm: Limb): Pose => ({ hip: [hip.x, hip.y], torso, head: incline ? 6 : 0, armN: arm, legN: foot(0.3) });
  const top = incline ? fk(91, 91) : fk(93, 90);
  const bottom = close ? fk(-18, 100, { s: 0.95 }) : incline ? fk(-52, 93, { s: 0.75, s2: 0.95 }) : fk(-30, 94, { s: 0.75, s2: 0.95 });
  return demo({ keys: [pose(top), pose(bottom)], props: [...props, ...held(implement)], accent: ['arms', 'torso'] });
}

export function floorPress(implement: 'dumbbell' | 'kettlebell'): DemoDef {
  const pose = (arm: Limb, armF?: Limb): Pose => supine({ armN: arm, armF, legN: foot(0.32) });
  const top = fk(92, 90);
  const bottom = fk(1, 92, { s: 0.8, s2: 1 });
  // The kettlebell press is one-handed: the free arm rests on the floor.
  const rest = implement === 'kettlebell' ? fk(-2, 0, { s: 0.9 }) : undefined;
  return demo({ keys: [pose(top, rest), pose(bottom, rest)], props: held(implement), accent: rest ? ['armN'] : ['arms'] });
}

export function machineChestPress(): DemoDef {
  const sit = (arm: Limb): Pose => seated({ torso: 94, armN: arm });
  return demo({
    keys: [sit(fk(-125, 8, { s: 0.85, s2: 1 })), sit(fk(-8, 2))],
    props: [SEAT, { k: 'pad', x1: -0.085, y1: 0.3, x2: -0.11, y2: 0.66, legs: false }, { k: 'line', pts: [-0.2, 0, -0.2, 0.9, 0.06, 0.9] }, { k: 'lever', from: [0.06, 0.9], to: 'handN' }],
    accent: ['arms', 'torso'],
  });
}

export function cableChestPress(): DemoDef {
  const pose = (arm: Limb): Pose => ({ hip: [0, 0.48], torso: 78, armN: arm, legN: foot(0.2), legF: foot(-0.22) });
  return demo({
    keys: [pose(fk(-160, 5, { s: 0.85, s2: 1 })), pose(fk(-18, -6))],
    props: [{ k: 'cable', from: [-0.45, 0.72], to: 'handN' }],
    accent: ['arms', 'torso'],
  });
}

export function overheadPress(o: { implement: Implement; seated?: boolean; rotate?: boolean; single?: boolean }): DemoDef {
  const { implement } = o;
  const sitting = o.seated ?? false;
  const bar = implement === 'barbell';
  const rest: Limb = bar || implement === 'bag' ? fk(-68, 102) : implement === 'kettlebell' ? fk(-82, 92) : fk(-34, 96, { s: 0.9, s2: 1 });
  const bottom = o.rotate ? fk(-70, 88) : rest;
  const top = bar ? fk(91, 94) : fk(88, 90);
  const pose = (arm: Limb, head: number): Pose => {
    const base = sitting ? seated({ torso: 92 }) : standing();
    return { ...base, head, armN: arm, armF: o.single ? fk(-100, -70) : undefined };
  };
  const props = held(implement);
  if (implement === 'band') props.push({ k: 'band', from: [0.02, 0.01], to: 'handN' });
  if (sitting) {
    props.push(SEAT, { k: 'pad', x1: -0.075, y1: 0.3, x2: -0.085, y2: 0.66, legs: false }, { k: 'line', pts: [-0.2, 0, -0.2, 0.55, -0.1, 0.55] });
    props.push({ k: 'lever', from: [-0.2, 0.55], to: 'handN' });
  }
  return demo({ keys: [pose(bottom, bar ? -10 : 0), pose(top, bar ? 8 : 0)], props, accent: o.single ? ['armN'] : ['arms'], still: 0.5 });
}

export function pikePushUp(footY = 0): DemoDef {
  const hand = v(0.3, footY > 0 ? 0.02 : 0.022);
  const ankle = v(-0.3, footY + 0.105);
  const pose = (hip: [number, number], torso: number): Pose => ({ hip, torso, head: -4, armN: ik(hand.x, hand.y, -1, { end: 0 }), legN: ik(ankle.x, ankle.y, 1, { end: -78 }) });
  const keys = footY > 0 ? [pose([-0.01, 0.66], -52), pose([0.05, 0.52], -68)] : [pose([-0.02, 0.485], -30), pose([0.02, 0.42], -58)];
  return demo({ keys, props: footY > 0 ? [{ k: 'box', x: -0.36, w: 0.18, h: footY }] : [], accent: ['arms'] });
}

export function handstand(reps: boolean): DemoDef {
  const hand = v(0, 0.022);
  const pose = (shoulder: number): Pose => ({ hip: [0, shoulder + L.torso], torso: -90, armN: ik(hand.x, hand.y, -1, { s: reps ? 0.98 : 1, end: 0 }), legN: fk(89, 89, { end: 80 }) });
  const wall: Prop = { k: 'wall', x: reps ? 0.11 : -0.11 };
  if (!reps) return holdPose(pose(0.355), { hip: [0.006, 0.642] }, { props: [wall], accent: ['arms'] });
  return demo({ keys: [pose(0.35), pose(0.19)], props: [wall, { k: 'pad', x1: -0.02, y1: 0.028, x2: -0.1, y2: 0.028, legs: false }], accent: ['arms'] });
}

/** Lying fly seen from the head end of the bench, so the wide arc is visible. */
export function lyingFly(): DemoDef {
  const legs = pts(0.13, 0.01, 0.15, -0.23, { end: -50 });
  const pose = (arm: Limb): Pose => ({ hip: [0, 0.27], torso: 90, ts: 0.25, head: 0, armN: arm, legN: legs });
  return demo({
    view: 'front',
    keys: [pose(pts(0.02, 0.17, -0.055, 0.33)), pose(pts(0.17, -0.02, 0.295, 0.085))],
    duration: 3.2,
    props: [{ k: 'pad', x1: -0.11, y1: 0.22, x2: 0.11, y2: 0.22 }, { k: 'dumbbell', at: 'hands' }],
    accent: ['arms', 'torso'],
  });
}

/** Chest flyes standing or seated, facing the camera. */
export function standingFly(kind: 'cable' | 'band' | 'machine'): DemoDef {
  const open = pts(0.168, -0.015, 0.335, 0.0);
  const closed = pts(0.075, -0.075, -0.083, -0.05);
  const sit = kind === 'machine';
  const pose = (arm: Limb): Pose => (sit ? frontSeated({ armN: arm }) : frontStanding({ armN: arm, legN: frontLeg2 }));
  const frontLeg2: Limb = ik(0.085, 0.038, 1, { end: -55 });
  const y = kind === 'cable' ? 1.02 : 0.78;
  const props: Prop[] = [];
  if (kind === 'machine') {
    props.push({ k: 'pad', x1: -0.13, y1: 0.28, x2: 0.13, y2: 0.28 }, { k: 'line', pts: [-0.16, 0.3, -0.16, 0.9, 0.16, 0.9, 0.16, 0.3] });
    props.push({ k: 'roller', at: 'handN', r: 0.028 }, { k: 'roller', at: 'handF', r: 0.028 });
  } else {
    props.push({ k: 'cable', from: [0.52, y], to: 'handN', stack: kind === 'cable' }, { k: 'cable', from: [-0.52, y], to: 'handF', stack: kind === 'cable' });
  }
  return demo({ view: 'front', keys: [pose(open), pose(closed)], props, accent: ['arms', 'torso'] });
}

export function lateralRaise(kind: 'dumbbell' | 'cable' | 'band' | 'machine' | 'bottle'): DemoDef {
  const down = kind === 'machine' ? fk(-70, -70, { s2: 0.5 }) : fk(-80, -84);
  const up = kind === 'machine' ? fk(0, -15, { s2: 0.5 }) : fk(2, -4);
  const single = kind === 'cable';
  const make = (arm: Limb): Pose => {
    const base = kind === 'machine' ? frontSeated({ armN: arm }) : frontStanding({ armN: arm });
    return single ? { ...base, armF: fk(-100, -85) } : base;
  };
  const props: Prop[] = [];
  if (kind === 'dumbbell') props.push({ k: 'dumbbell', at: 'hands' });
  if (kind === 'bottle') props.push({ k: 'bottle', at: 'hands' });
  if (kind === 'band') props.push({ k: 'band', from: [-0.07, 0.015], to: 'handN' }, { k: 'band', from: [0.07, 0.015], to: 'handF' });
  if (kind === 'cable') props.push({ k: 'cable', from: [-0.45, 0.05], to: 'handN' });
  if (kind === 'machine') {
    props.push({ k: 'pad', x1: -0.13, y1: 0.28, x2: 0.13, y2: 0.28 }, { k: 'roller', at: 'elbowN', r: 0.032 }, { k: 'line', pts: [-0.14, 0.3, -0.14, 0.72, 0.14, 0.72, 0.14, 0.3] });
  }
  return demo({ view: 'front', keys: [make(down), make(up)], duration: 3, props, accent: single ? ['armN'] : ['arms'] });
}

export function pushdown(kind: 'cable' | 'band'): DemoDef {
  const pose = (arm: Limb): Pose => ({ hip: [-0.02, 0.51], torso: 82, armN: arm, legN: foot(0) });
  const anchor: [number, number] = [0.27, 1.2];
  return demo({
    keys: [pose(fk(-97, 28)), pose(fk(-97, -86))],
    props: [kind === 'cable' ? { k: 'cable', from: anchor, to: 'handN' } : { k: 'band', from: anchor, to: 'handN' }],
    accent: ['arms'],
  });
}

export function overheadExtension(implement: 'dumbbell' | 'kettlebell' | 'bag'): DemoDef {
  const pose = (lower: number): Pose => standing({ head: 6, armN: fk(97, lower) });
  const prop: Prop =
    implement === 'dumbbell' ? { k: 'dumbbell', at: 'handN', rot: 'arm' } : implement === 'kettlebell' ? { k: 'kettlebell', at: 'handN', hang: 'arm' } : { k: 'bag', at: 'handN' };
  return demo({ keys: [pose(92), pose(248)], props: [prop], accent: ['arms'] });
}

export function skullCrusher(): DemoDef {
  const pose = (lower: number): Pose => ({ hip: [0.06, 0.3], torso: 180, armN: fk(101, lower), legN: foot(0.3) });
  return demo({ keys: [pose(100), pose(203)], props: [{ k: 'pad', x1: -0.44, y1: 0.245, x2: 0.14, y2: 0.245 }, { k: 'dumbbell', at: 'hands' }], accent: ['arms'] });
}
