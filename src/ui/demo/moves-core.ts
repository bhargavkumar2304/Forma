/** Trunk families: planks, hollows, rollouts, leg raises, crunches, rotation and back extension. */
import { bodyLine, demo, foot, frontStanding, holdPose, prone, quadruped, standing, supine } from './archetypes';
import { BAR_Y, hangPose } from './moves-pull';
import { ARM, fk, ik, L, LEG, pts, v, type DemoDef, type Limb, type Pose, type Prop, type Vec } from './rig';

// ───────────────────────────────────────────────────────────── planks

/** Elbow on the floor at E, forearm along the floor: the upper arm follows the shoulder. */
function onForearm(shoulder: Vec, elbow: Vec): Limb {
  return pts(elbow.x - shoulder.x, elbow.y - shoulder.y, elbow.x - shoulder.x + L.foreArm, elbow.y - shoulder.y - 0.004, { end: 0 });
}

function forearmPlank(o: { knees?: boolean; lead?: number; slide?: number } = {}): Pose {
  const { knees = false, lead = 0, slide = 0 } = o;
  const len = knees ? L.thigh : LEG;
  const pivot = knees ? v(-0.3 + slide, 0.05) : v(-0.5 + slide, 0.105);
  const theta = (Math.asin((0.2 - pivot.y) / (len + L.torso)) * 180) / Math.PI;
  const { hip, shoulder } = bodyLine(pivot, theta, len);
  // With a long lever or a body saw the elbow stays put relative to the floor.
  const elbow = v(shoulder.x + lead - slide, 0.032);
  return {
    hip,
    torso: theta,
    armN: onForearm(shoulder, elbow),
    legN: knees ? fk(theta + 180, 160, { end: 180 }) : fk(theta + 180, theta + 180, { end: -78 }),
  };
}

export function plank(kind: 'knees' | 'full' | 'long'): DemoDef {
  const a = forearmPlank({ knees: kind === 'knees', lead: kind === 'long' ? 0.09 : 0 });
  return holdPose(a, { hip: [a.hip[0], a.hip[1] + 0.006] }, { accent: ['torso'] });
}

export function bodySaw(): DemoDef {
  return demo({
    keys: [forearmPlank({ slide: 0.05, lead: 0 }), forearmPlank({ slide: -0.09, lead: 0 })],
    duration: 3,
    props: [{ k: 'roller', at: 'toeN', off: [0, -0.012], r: 0.012 }],
    accent: ['torso'],
  });
}

/** Straight-arm plank over hands fixed on the floor. */
export function highPlank(p: Partial<Pose> = {}): Pose {
  const pivot = v(-0.5, 0.105);
  const theta = (Math.asin((0.36 - pivot.y) / (LEG + L.torso)) * 180) / Math.PI;
  const { hip, shoulder } = bodyLine(pivot, theta);
  return { hip, torso: theta, armN: ik(shoulder.x, 0.022, -1, { end: 0 }), legN: fk(theta + 180, theta + 180, { end: -78 }), ...p };
}

export function shoulderTap(): DemoDef {
  const base = highPlank();
  const down = base.armN;
  const tap = pts(0.04, -0.12, -0.02, -0.02);
  return demo({
    loop: 'cycle',
    keys: [base, { ...base, armN: tap, armF: down }, base, { ...base, armN: down, armF: tap }],
    duration: 3.6,
    hold: 0.2,
    still: 0.25,
    accent: ['torso', 'arms'],
  });
}

export function scapularPushUp(): DemoDef {
  const a = highPlank();
  const sink: Pose = { ...a, hip: [a.hip[0], a.hip[1] - 0.012], curl: -16, head: -6, armN: ik(a.hip[0] + Math.cos((a.torso * Math.PI) / 180) * L.torso, 0.022, -1, { end: 0, s: 0.89 }) };
  const push: Pose = { ...a, curl: 14, head: 8 };
  return demo({ keys: [sink, push], duration: 2.6, accent: ['torso'] });
}

export function bearHold(): DemoDef {
  const pose = (y: number): Pose => ({ hip: [-0.15, y], torso: 8, head: -6, armN: ik(0.135, 0.022, -1, { end: 0 }), legN: ik(-0.4, 0.105, 1, { end: -75 }) });
  return holdPose(pose(0.325), { hip: [-0.15, 0.332] }, { accent: ['torso', 'legs'] });
}

export function rollout(kind: 'towel' | 'barbell'): DemoDef {
  const knee = v(-0.28, 0.05);
  const y = kind === 'barbell' ? 0.1 : 0.022;
  const pose = (thigh: number, torso: number, handX: number): Pose => ({
    hip: [knee.x + Math.cos((thigh * Math.PI) / 180) * L.thigh, knee.y + Math.sin((thigh * Math.PI) / 180) * L.thigh],
    torso,
    armN: ik(handX, y, -1, { end: 0 }),
    legN: fk(thigh + 180, 180, { end: 192 }),
  });
  return demo({
    keys: [pose(86, 16, 0.14), pose(34, 6, 0.56)],
    duration: 3.6,
    props: [
      { k: 'pad', x1: -0.34, y1: 0.015, x2: -0.2, y2: 0.015, legs: false },
      kind === 'barbell' ? { k: 'barbell', at: 'handN', r: 0.098 } : { k: 'roller', at: 'handN', off: [0.01, -0.012], r: 0.01 },
    ],
    accent: ['torso', 'arms'],
  });
}

// ───────────────────────────────────────────────────────────── supine trunk

export function deadBug(): DemoDef {
  const up = fk(90, 90);
  const back = fk(170, 176);
  const tableLeg = fk(92, 2, { end: 60 });
  const long = fk(12, 8, { end: 40 });
  const base = supine({ armN: up, legN: tableLeg });
  return demo({
    loop: 'cycle',
    keys: [base, { ...base, armN: back, armF: up, legN: tableLeg, legF: long }, base, { ...base, armN: up, armF: back, legN: long, legF: tableLeg }],
    duration: 6,
    hold: 0.12,
    still: 0.25,
    accent: ['torso', 'arms', 'legs'],
  });
}

export function hollow(kind: 'tuck' | 'hold' | 'rock'): DemoDef {
  if (kind === 'tuck') {
    const a = supine({ curl: 34, armN: fk(8, 6), legN: fk(98, 4, { end: 40 }) });
    return holdPose(a, { curl: 37 }, { accent: ['torso'] });
  }
  const shape = (tilt: number): Pose => ({ hip: [0.02 - tilt * 0.0025, 0.07], torso: 180 - 2 - tilt, curl: 24, armN: fk(155 - tilt, 160 - tilt), legN: fk(17 - tilt, 17 - tilt, { end: 30 - tilt }) });
  if (kind === 'hold') return holdPose(shape(0), { curl: 27 }, { accent: ['torso'] });
  return demo({ keys: [shape(-10), shape(10)], duration: 2, hold: 0, still: 0.25, accent: ['torso'] });
}

export function lyingKneeRaise(kind: 'knee' | 'reverse'): DemoDef {
  const arm = fk(0, 0, { s: 0.98 });
  const low = kind === 'knee' ? fk(28, -38, { end: 10 }) : fk(92, 0, { end: 40 });
  const start: Pose = { hip: [0.05, 0.062], torso: 180, armN: arm, legN: low };
  const top: Pose = { hip: [0.02, 0.14], torso: 196, head: 14, armN: ik(0.02 - 0.0, 0.03, -1), legN: fk(134, 18, { end: 60 }) };
  return demo({ keys: [start, { ...top, armN: fk(0, 0, { s: 0.98 }) }], duration: 2.8, accent: ['torso', 'legs'] });
}

export function lyingLegRaise(): DemoDef {
  const pose = (a: number): Pose => supine({ armN: fk(0, 0, { s: 0.98 }), legN: fk(a, a, { end: a + 50 }) });
  return demo({ keys: [pose(8), pose(90)], duration: 3.2, accent: ['torso', 'legs'] });
}

export function crunch(o: { weighted?: boolean } = {}): DemoDef {
  const arm = o.weighted ? pts(0.075, -0.12, 0.085, -0.02, { body: true }) : pts(0.12, 0.03, 0.01, 0.1, { body: true });
  const pose = (curl: number, head: number): Pose => supine({ curl, head, armN: arm, legN: foot(0.3) });
  return demo({ keys: [pose(0, 0), pose(46, 14)], duration: 2.6, hold: 0.2, props: o.weighted ? [{ k: 'dumbbell', at: 'handN', rot: 90, off: [0, 0.02] }] : [], accent: ['torso'] });
}

export function bicycleCrunch(): DemoDef {
  const tucked = fk(112, -4, { end: 40 });
  const long = fk(20, 18, { end: 30 });
  const elbowIn = pts(0.16, -0.01, 0.02, 0.09, { body: true });
  const elbowOut = pts(0.05, 0.1, -0.01, 0.1, { body: true });
  const pose = (n: Limb, f: Limb, an: Limb, af: Limb): Pose => supine({ curl: 40, head: 12, armN: an, armF: af, legN: n, legF: f });
  return demo({ keys: [pose(long, tucked, elbowIn, elbowOut), pose(tucked, long, elbowOut, elbowIn)], duration: 2.6, hold: 0.08, still: 0, accent: ['torso', 'legs'] });
}

export function vUp(): DemoDef {
  const flat: Pose = { hip: [0.02, 0.07], torso: 180, armN: fk(178, 178), legN: fk(3, 3, { end: 30 }) };
  const top: Pose = { hip: [0.02, 0.075], torso: 128, curl: 10, armN: fk(34, 34), legN: fk(54, 54, { end: 80 }) };
  return demo({ keys: [flat, top], duration: 2.8, accent: ['torso', 'legs', 'arms'] });
}

export function cableCrunch(): DemoDef {
  const arm = pts(0.11, 0.0, 0.035, 0.085, { body: true });
  const pose = (torso: number, curl: number): Pose => ({ hip: [-0.1, 0.29], torso, curl, head: curl * 0.3, armN: arm, legN: fk(-90, 180, { end: 192 }) });
  return demo({ keys: [pose(76, 0), pose(50, 62)], duration: 2.8, props: [{ k: 'cable', from: [0.3, 1.16], to: 'handN' }], accent: ['torso'] });
}

// ───────────────────────────────────────────────────────────── hanging

export function hangingRaise(kind: 'knee' | 'leg' | 'toes'): DemoDef {
  const hang = hangPose(0, BAR_Y - ARM + 0.004, 90, fk(-90, -92, { end: -40 }));
  const props: Prop[] = [{ k: 'bar', x: 0, y: BAR_Y }];
  const top =
    kind === 'knee'
      ? hangPose(-0.06, 0.885, 100, fk(28, -84, { end: -40 }))
      : kind === 'leg'
        ? hangPose(-0.09, 0.9, 104, fk(6, 6, { end: 40 }))
        : hangPose(-0.21, 0.97, 148, fk(68, 72, { end: 120 }));
  return demo({ keys: [hang, top], duration: kind === 'knee' ? 2.8 : 3.4, props, accent: ['torso', 'legs'] });
}

export function captainsChair(): DemoDef {
  const pose = (leg: Limb, torso: number): Pose => ({ hip: [-0.02, 0.5], torso, armN: pts(0.0, -0.17, 0.17, -0.17, { end: 0 }), legN: leg });
  return demo({
    keys: [pose(fk(-86, -94, { end: -40 }), 90), pose(fk(34, -76, { end: -40 }), 94)],
    props: [{ k: 'pad', x1: -0.03, y1: 0.6, x2: 0.16, y2: 0.6, legs: false }, { k: 'pad', x1: -0.075, y1: 0.55, x2: -0.085, y2: 0.85, legs: false }, { k: 'line', pts: [0.17, 0.66, 0.17, 0.57, -0.1, 0.57, -0.12, 0.85, -0.12, 0] }],
    accent: ['torso', 'legs'],
  });
}

// ───────────────────────────────────────────────────────────── lateral and rotation

export function sidePlank(kind: 'knee' | 'full' | 'dip'): DemoDef {
  const knee = kind === 'knee';
  const len = knee ? L.thigh : LEG;
  const pivot = knee ? v(-0.3, 0.055) : v(-0.5, 0.06);
  const topArm = knee ? pts(-0.13, -0.05, -0.24, -0.16, { body: true }) : fk(90, 90);
  const pose = (sy: number): Pose => {
    const theta = (Math.asin((sy - pivot.y) / (len + L.torso)) * 180) / Math.PI;
    const { hip, shoulder } = bodyLine(pivot, theta, len);
    return {
      hip,
      torso: theta,
      armN: topArm,
      armF: onForearm(shoulder, v(shoulder.x - 0.005, 0.032)),
      legN: knee ? fk(theta + 180, 178, { end: 190 }) : fk(theta + 180, theta + 180, { end: theta + 100 }),
    };
  };
  if (kind === 'dip') return demo({ keys: [pose(0.225), pose(0.11)], duration: 2.6, accent: ['torso'] });
  return holdPose(pose(0.2), { hip: [pose(0.2).hip[0], pose(0.2).hip[1] + 0.008] }, { accent: ['torso'] });
}

export function russianTwist(): DemoDef {
  const leg: Limb = { k: 'pts', ex: 0.06, ey: 0.09, hx: 0.085, hy: -0.09, body: false, end: -55 };
  // Hands travel from beside one hip to beside the other; the elbows and shoulders follow.
  const at = (s: -1 | 0 | 1): Pose => ({
    hip: [0, 0.11],
    torso: 90 - s * 10,
    ts: 0.85,
    armN: { k: 'pts', ex: s === 1 ? 0.11 : s === -1 ? -0.08 : 0.04, ey: s === 1 ? -0.13 : -0.11, hx: s === 1 ? 0.17 : s === -1 ? -0.3 : -0.085, hy: s === 0 ? -0.11 : -0.2, body: false },
    armF: { k: 'pts', ex: s === -1 ? -0.11 : s === 1 ? 0.08 : -0.04, ey: s === -1 ? -0.13 : -0.11, hx: s === -1 ? -0.17 : s === 1 ? 0.3 : 0.085, hy: s === 0 ? -0.11 : -0.2, body: false },
    legN: leg,
  });
  return demo({ view: 'front', loop: 'cycle', keys: [at(1), at(0), at(-1), at(0)], duration: 2.8, hold: 0.04, still: 0, accent: ['torso', 'arms'] });
}

export function pallofPress(kind: 'band' | 'cable'): DemoDef {
  const pose = (arm: Limb): Pose => standing({ hip: [0, 0.49], armN: arm, legN: foot(0.03) });
  const anchor: [number, number] = [-0.34, 0.76];
  return demo({
    keys: [pose(pts(0.01, -0.165, 0.12, -0.055)), pose(pts(0.17, -0.03, 0.34, -0.035))],
    duration: 3.6,
    hold: 0.35,
    props: [kind === 'cable' ? { k: 'cable', from: anchor, to: 'handN' } : { k: 'band', from: anchor, to: 'handN' }, { k: 'line', pts: [-0.36, 0, -0.36, 0.9], strong: true }],
    accent: ['torso', 'arms'],
  });
}

export function woodchop(kind: 'band' | 'cable'): DemoDef {
  const high: Pose = frontStanding({
    torso: 97,
    armN: pts(-0.09, 0.08, -0.25, 0.19),
    armF: pts(-0.08, 0.105, -0.11, 0.245),
    legN: ik(0.14, 0.038, 1, { end: -40 }),
    legF: ik(-0.14, 0.038, -1, { end: -140 }),
  });
  const low: Pose = {
    ...high,
    hip: [0.04, 0.44],
    torso: 76,
    armN: pts(0.09, -0.14, 0.13, -0.3),
    armF: pts(0.12, -0.1, 0.3, -0.23),
  };
  const anchor: [number, number] = [-0.52, 1.14];
  return demo({
    view: 'front',
    keys: [high, low],
    duration: 2.8,
    props: [kind === 'cable' ? { k: 'cable', from: anchor, to: 'hands' } : { k: 'band', from: anchor, to: 'hands' }],
    accent: ['torso', 'arms'],
  });
}

// ───────────────────────────────────────────────────────────── quadruped and prone

export function birdDog(): DemoDef {
  const base = quadruped();
  const armOut = fk(8, 8);
  const legOut = fk(182, 182, { end: 200 });
  return demo({
    loop: 'cycle',
    keys: [base, { ...base, armN: armOut, armF: base.armN, legN: base.legN, legF: legOut }, base, { ...base, armN: base.armN, armF: armOut, legN: legOut, legF: base.legN }],
    duration: 6,
    hold: 0.25,
    still: 0.25,
    accent: ['torso', 'arms', 'legs'],
  });
}

export function superman(): DemoDef {
  const down = prone({ armN: fk(-2, 0) });
  const up = prone({ curl: -20, head: -6, armN: fk(22, 24), legN: fk(163, 163, { end: 172 }) });
  return demo({ keys: [down, up], duration: 3.4, hold: 0.45, accent: ['torso'] });
}

export function swimmer(): DemoDef {
  const pose = (n: boolean): Pose =>
    prone({
      curl: -16,
      head: -6,
      armN: n ? fk(30, 32) : fk(6, 8),
      armF: n ? fk(6, 8) : fk(30, 32),
      legN: n ? fk(176, 176, { end: 185 }) : fk(158, 158, { end: 168 }),
      legF: n ? fk(158, 158, { end: 168 }) : fk(176, 176, { end: 185 }),
    });
  return demo({ keys: [pose(true), pose(false)], duration: 1.4, hold: 0, still: 0, accent: ['torso', 'arms', 'legs'] });
}

export function proneCobra(): DemoDef {
  const down = prone({ armN: fk(182, 182), head: 0 });
  const up = prone({ curl: -24, head: 6, armN: fk(166, 170) });
  return demo({ keys: [down, up], duration: 4, hold: 0.55, accent: ['torso'] });
}
