/** Lower-body families: squats, lunges, hinges, bridges, curls, extensions, calves and hips. */
import { demo, foot, FRONT_ARM, frontLeg, frontSeated, frontStanding, holdPose, quadruped, reachFrom, standing, STAND_HIP, toes } from './archetypes';
import { fk, ik, L, pts, v, type DemoDef, type Limb, type Pose, type Prop } from './rig';

// ───────────────────────────────────────────────────────────── squats

export type SquatLoad = 'none' | 'goblet' | 'kettlebell' | 'backBar' | 'frontBar' | 'band' | 'bag';

/** Hip path and torso angle per squat style at the bottom. */
function squatArms(load: SquatLoad, down: boolean): Limb {
  switch (load) {
    case 'backBar':
      return pts(-0.02, -0.14, -0.05, -0.005, { body: true });
    case 'frontBar':
      return pts(0.15, -0.055, 0.052, 0.012, { body: true });
    case 'goblet':
    case 'kettlebell':
    case 'bag':
      return pts(0.05, -0.155, 0.125, -0.06, { body: true });
    case 'band':
      return pts(0.02, -0.165, 0.09, -0.01, { body: true });
    default:
      return down ? fk(-12, -2) : fk(-92, -86);
  }
}

function squatProps(load: SquatLoad): Prop[] {
  switch (load) {
    case 'backBar':
    case 'frontBar':
      return [{ k: 'barbell', at: 'handN', r: 0.11 }];
    case 'goblet':
      return [{ k: 'dumbbell', at: 'handN', rot: 90, off: [0.012, -0.01] }];
    case 'kettlebell':
      return [{ k: 'kettlebell', at: 'handN', hang: -90, off: [0.01, 0.02] }];
    case 'bag':
      return [{ k: 'bag', at: 'handN', off: [0.02, -0.01] }];
    case 'band':
      return [{ k: 'band', from: [0.03, 0.012], to: 'handN' }];
    default:
      return [];
  }
}

export function squat(o: { load?: SquatLoad; pause?: boolean } = {}): DemoDef {
  const load = o.load ?? 'none';
  const torso = load === 'backBar' ? 52 : load === 'frontBar' ? 70 : load === 'none' ? 54 : 66;
  const hipX = load === 'backBar' ? -0.125 : load === 'frontBar' ? -0.095 : -0.115;
  const top: Pose = standing({ armN: squatArms(load, false) });
  const bottom: Pose = { hip: [hipX, 0.262], torso, head: -10, armN: squatArms(load, true), legN: foot(0) };
  return demo({ keys: [top, bottom], duration: o.pause ? 4.6 : 2.8, hold: o.pause ? 0.45 : 0.14, props: squatProps(load), accent: ['legs'] });
}

export function assistedSquat(): DemoDef {
  const hand = v(0.34, 0.6);
  const pose = (hip: [number, number], torso: number): Pose => ({ hip, torso, armN: ik(hand.x, hand.y, -1), legN: foot(0.04) });
  return demo({ keys: [pose([0.02, 0.515], 90), pose([-0.12, 0.25], 74)], props: [{ k: 'line', pts: [0.38, 0, 0.38, 1.05], strong: true }, { k: 'roller', at: [0.36, 0.6], r: 0.02 }], accent: ['legs'] });
}

export function boxSquat(): DemoDef {
  const top = standing({ armN: fk(-92, -86) });
  const bottom: Pose = { hip: [-0.17, 0.33], torso: 58, head: -10, armN: fk(-8, 0), legN: foot(0) };
  return demo({ keys: [top, bottom], props: [{ k: 'box', x: -0.21, w: 0.2, h: 0.265 }], accent: ['legs'] });
}

export function jumpSquat(): DemoDef {
  const dip: Pose = { hip: [-0.07, 0.38], torso: 62, head: -8, armN: fk(-130, -110), legN: foot(0) };
  const air: Pose = { hip: [0, 0.68], torso: 91, armN: fk(72, 84), legN: fk(-92, -94, { end: -68 }), w: 0.55 };
  const land: Pose = { hip: [-0.05, 0.43], torso: 70, armN: fk(-60, -30), legN: foot(0), w: 0.55 };
  return demo({ loop: 'cycle', keys: [{ ...dip, w: 0.8 }, air, land], duration: 1.9, hold: 0.05, still: 0.34, accent: ['legs'] });
}

export function wallSit(): DemoDef {
  const a: Pose = { hip: [-0.215, 0.282], torso: 90, armN: fk(-78, -20), legN: foot(0.03) };
  return holdPose(a, { head: 4 }, { props: [{ k: 'wall', x: -0.275 }], accent: ['legs'] });
}

export function legPress(): DemoDef {
  const hip = v(-0.2, 0.2);
  const pose = (len: number): Pose => {
    const a = reachFrom(hip, 34, len);
    return { hip: [hip.x, hip.y], torso: 142, head: 30, armN: ik(-0.19, 0.19, -1), legN: ik(a.x, a.y, 1, { end: 108 }) };
  };
  return demo({
    keys: [pose(0.468), pose(0.29)],
    props: [
      { k: 'pad', x1: -0.47, y1: 0.36, x2: -0.21, y2: 0.155, legs: false },
      { k: 'pad', x1: -0.24, y1: 0.145, x2: -0.1, y2: 0.145 },
      { k: 'line', pts: [-0.32, 0.22, -0.32, 0, -0.18, 0.12, -0.18, 0] },
      { k: 'line', pts: [-0.04, 0.0, 0.33, 0.44] },
      { k: 'roller', at: 'footN', off: [0.035, 0.0], r: 0.028 },
    ],
    accent: ['legs'],
  });
}

export function hackSquat(): DemoDef {
  const ankle = v(0.14, 0.14);
  const pose = (x: number, y: number): Pose => ({ hip: [x, y], torso: 112, head: 8, armN: pts(0.02, -0.15, 0.03, 0.0, { body: true }), legN: ik(ankle.x, ankle.y, 1, { end: 0 }) });
  return demo({
    keys: [pose(-0.04, 0.6), pose(-0.1, 0.34)],
    props: [
      { k: 'line', pts: [0.06, 0.082, 0.28, 0.082], strong: true },
      { k: 'line', pts: [0.09, 0.0, -0.45, 1.16] },
      { k: 'roller', at: 'shoulder', off: [-0.02, 0.055], r: 0.033 },
    ],
    accent: ['legs'],
  });
}

export function spanishSquat(): DemoDef {
  const top = standing({ armN: fk(-20, -5) });
  const bottom: Pose = { hip: [-0.245, 0.29], torso: 84, armN: fk(-6, 2), legN: ik(0, 0.055, 1, { end: -20 }) };
  return demo({ keys: [top, bottom], duration: 3.6, hold: 0.3, props: [{ k: 'band', from: [0.42, 0.26], to: 'kneeN' }, { k: 'line', pts: [0.43, 0, 0.43, 0.4], strong: true }], accent: ['legs'] });
}

export function sissySquat(): DemoDef {
  const top: Pose = { hip: [0.03, 0.555], torso: 90, armN: ik(0.24, 0.62, -1), legN: toes(0.02) };
  const bottom: Pose = { hip: [-0.08, 0.36], torso: 124, head: 20, armN: ik(0.24, 0.62, -1), legN: ik(0.02, 0.105, 1, { end: -75 }) };
  return demo({ keys: [top, bottom], props: [{ k: 'line', pts: [0.28, 0, 0.28, 1.0], strong: true }], accent: ['legs'] });
}

export function reverseNordic(): DemoDef {
  const pose = (angle: number): Pose => {
    const hip = reachFrom(v(0, 0.048), angle, L.thigh);
    return { hip: [hip.x, hip.y], torso: angle, armN: pts(0.13, -0.075, 0.03, -0.055, { body: true }), legN: ik(-0.232, 0.045, 1, { end: 188 }) };
  };
  return demo({ keys: [pose(90), pose(133)], duration: 3.6, props: [{ k: 'pad', x1: -0.08, y1: 0.016, x2: 0.08, y2: 0.016, legs: false }], accent: ['legs'] });
}

// ───────────────────────────────────────────────────────────── lunges and single leg

export type LungeLoad = 'none' | 'dumbbell' | 'kettlebell' | 'barbell';

function lungeArms(load: LungeLoad): Limb {
  if (load === 'kettlebell') return pts(0.05, -0.155, 0.125, -0.06, { body: true });
  if (load === 'barbell') return pts(-0.02, -0.14, -0.05, -0.005, { body: true });
  return fk(-92, -88);
}

function lungeProps(load: LungeLoad): Prop[] {
  if (load === 'dumbbell') return [{ k: 'dumbbell', at: 'hands', rot: 0 }];
  if (load === 'kettlebell') return [{ k: 'kettlebell', at: 'handN', hang: -90, off: [0.01, 0.02] }];
  if (load === 'barbell') return [{ k: 'barbell', at: 'handN', r: 0.11 }];
  return [];
}

/** The back foot on its toes. */
const backFoot = (x: number): Limb => ik(x, 0.102, 1, { end: -72 });

export function splitSquat(): DemoDef {
  const pose = (y: number): Pose => ({ hip: [-0.04, y], torso: 89, armN: fk(-92, -88), legN: foot(0.17), legF: backFoot(-0.31) });
  return demo({ keys: [pose(0.45), pose(0.285)], accent: ['legs'] });
}

export function reverseLunge(load: LungeLoad = 'none'): DemoDef {
  const arm = lungeArms(load);
  const stand: Pose = standing({ armN: arm, legN: foot(0.08), legF: foot(0.04) });
  const step: Pose = { hip: [-0.02, 0.47], torso: 87, armN: arm, legN: foot(0.08), legF: ik(-0.18, 0.16, 1, { end: -60 }), w: 0.55 };
  const down: Pose = { hip: [-0.11, 0.285], torso: 86, armN: arm, legN: foot(0.08), legF: backFoot(-0.38) };
  return demo({ keys: [stand, step, down], duration: 3, hold: 0.08, props: lungeProps(load), accent: ['legs'] });
}

export function walkingLunge(): DemoDef {
  const arm = fk(-92, -88);
  const lungeN: Pose = { hip: [-0.02, 0.29], torso: 88, armN: arm, legN: foot(0.22), legF: backFoot(-0.26) };
  const passF: Pose = { hip: [0, 0.505], torso: 90, armN: arm, legN: foot(-0.02), legF: ik(0.01, 0.16, 1, { end: -55 }) };
  const lungeF: Pose = { ...lungeN, legN: lungeN.legF ?? arm, legF: lungeN.legN };
  const passN: Pose = { ...passF, legN: passF.legF ?? arm, legF: passF.legN };
  return demo({ loop: 'cycle', keys: [lungeN, passF, lungeF, passN], duration: 4, hold: 0.08, still: 0, travel: 1, accent: ['legs'] });
}

export function bulgarian(load: LungeLoad = 'none'): DemoDef {
  const pose = (x: number, y: number, torso: number): Pose => ({ hip: [x, y], torso, armN: lungeArms(load), legN: foot(0.13), legF: ik(-0.34, 0.305, 1, { end: 195 }) });
  return demo({
    keys: [pose(-0.04, 0.485, 88), pose(-0.1, 0.29, 80)],
    props: [{ k: 'pad', x1: -0.46, y1: 0.265, x2: -0.29, y2: 0.265 }, ...lungeProps(load)],
    accent: ['legN'],
  });
}

export function stepUp(load: LungeLoad = 'none'): DemoDef {
  const arm = fk(-92, -88);
  const h = 0.25;
  const bottom: Pose = { hip: [-0.02, 0.48], torso: 76, armN: arm, legN: foot(0.19, h), legF: foot(-0.08) };
  const top: Pose = { hip: [0.18, STAND_HIP + h - 0.004], torso: 90, armN: arm, legN: foot(0.19, h), legF: foot(0.15, h) };
  return demo({ keys: [bottom, { ...top }], duration: 3.2, props: [{ k: 'box', x: 0.25, w: 0.26, h }, ...lungeProps(load)], accent: ['legN'] });
}

export function pistol(assisted: boolean): DemoDef {
  const hand = v(0.3, 0.62);
  const free = (a: number): Limb => fk(a, a, { end: a + 50 });
  const top: Pose = { hip: [0, STAND_HIP], torso: 90, armN: assisted ? ik(hand.x, hand.y, -1) : fk(-20, -8), legN: free(-62), legF: foot(0) };
  const bottom: Pose = { hip: [-0.13, 0.19], torso: assisted ? 70 : 52, head: -10, armN: assisted ? ik(hand.x, hand.y, -1) : fk(2, 4), legN: free(4), legF: foot(0) };
  const props: Prop[] = assisted ? [{ k: 'line', pts: [0.32, 0, 0.32, 1.05], strong: true }] : [];
  return demo({ keys: [top, bottom], duration: 3.2, props, accent: ['legs'] });
}

/** Front view: step wide, sit over one leg while the other stays long. */
export function lateralLunge(): DemoDef {
  const arm = pts(0.03, -0.16, -0.075, -0.07);
  const stand = frontStanding({ armN: arm });
  const down = (s: 1 | -1): Pose => {
    const bent: Limb = ik(s * 0.3, 0.038, s, { end: s === 1 ? -55 : -125 });
    const long: Limb = ik(-s * 0.2, 0.038, s === 1 ? -1 : 1, { end: s === 1 ? -125 : -55 });
    return { hip: [s * 0.16, 0.33], torso: 90 + s * 8, ts: 0.92, armN: arm, legN: s === 1 ? bent : long, legF: s === 1 ? long : bent };
  };
  const mid: Pose = { ...stand, legN: frontLeg(0.072), legF: ik(-0.072, 0.038, -1, { end: -125 }) };
  return demo({ view: 'front', loop: 'cycle', keys: [mid, down(1), mid, down(-1)], duration: 5, hold: 0.12, still: 0.25, accent: ['legs'] });
}

export function cossackSquat(): DemoDef {
  const arm = pts(0.03, -0.16, -0.075, -0.07);
  const feet = { n: ik(0.36, 0.038, 1, { end: -55 }), f: ik(-0.36, 0.038, -1, { end: -125 }) };
  const at = (x: number, y: number): Pose => ({ hip: [x, y], torso: 90 + x * 30, ts: 0.93, armN: arm, legN: feet.n, legF: feet.f });
  return demo({ view: 'front', loop: 'cycle', keys: [at(0, 0.37), at(0.21, 0.23), at(0, 0.37), at(-0.21, 0.23)], duration: 5.5, hold: 0.12, still: 0.25, accent: ['legs'] });
}

// ───────────────────────────────────────────────────────────── hinges

export type HingeLoad = 'none' | 'barbell' | 'dumbbell' | 'kettlebell' | 'band' | 'bag';

function hingeProps(load: HingeLoad): Prop[] {
  switch (load) {
    case 'barbell':
      return [{ k: 'barbell', at: 'handN', r: 0.1 }];
    case 'dumbbell':
      return [{ k: 'dumbbell', at: 'hands' }];
    case 'kettlebell':
      return [{ k: 'kettlebell', at: 'handN' }];
    case 'bag':
      return [{ k: 'bag', at: 'handN', off: [0, -0.07] }];
    default:
      return [];
  }
}

export function romanianDeadlift(load: HingeLoad): DemoDef {
  const top = standing({ armN: fk(-88, -90) });
  const bottom: Pose = { hip: [-0.155, 0.488], torso: 16, head: -12, armN: fk(-93, -94), legN: foot(0) };
  return demo({ keys: [top, bottom], duration: 3.4, props: hingeProps(load), accent: ['legs', 'torso'] });
}

export function deadlift(load: 'barbell' | 'kettlebell'): DemoDef {
  const kb = load === 'kettlebell';
  const bottom: Pose = { hip: [-0.14, kb ? 0.31 : 0.33], torso: kb ? 38 : 33, head: -12, armN: fk(kb ? -93 : -97), legN: foot(kb ? -0.02 : 0) };
  const top = standing({ armN: fk(-88, -90), legN: foot(kb ? -0.02 : 0) });
  return demo({ keys: [bottom, top], duration: 3, props: hingeProps(load), accent: ['legs', 'torso'] });
}

export function goodMorning(band: boolean): DemoDef {
  const arm = band ? pts(0.075, -0.14, 0.04, 0.0, { body: true }) : pts(0.02, 0.11, -0.055, 0.105, { body: true });
  const top = standing({ armN: arm });
  const bottom: Pose = { hip: [-0.145, 0.482], torso: 18, head: -8, armN: arm, legN: foot(0) };
  return demo({ keys: [top, bottom], duration: 3.2, props: band ? [{ k: 'band', from: [0.02, 0.012], to: 'shoulder' }] : [], accent: ['legs', 'torso'] });
}

/** Stand on the far leg; torso and the near leg tip together like a see-saw. */
export function singleLegRdl(load: 'none' | 'dumbbell'): DemoDef {
  const arm = fk(-90, -90);
  const top: Pose = { hip: [0, STAND_HIP], torso: 89, armN: arm, legN: fk(-96, -108), legF: foot(0) };
  const bottom: Pose = { hip: [-0.08, 0.5], torso: 6, head: -6, armN: arm, legN: fk(-176, -178, { end: -100 }), legF: foot(0) };
  return demo({ keys: [top, bottom], duration: 3.4, props: load === 'dumbbell' ? [{ k: 'dumbbell', at: 'handN' }] : [], accent: ['legs'] });
}

export function swing(): DemoDef {
  const hike: Pose = { hip: [-0.14, 0.43], torso: 34, head: -14, armN: fk(-112, -112), legN: foot(0) };
  const float: Pose = { hip: [0.0, STAND_HIP], torso: 93, armN: fk(-4, -2), legN: foot(0) };
  return demo({ keys: [hike, float], duration: 1.8, hold: 0.08, props: [{ k: 'kettlebell', at: 'handN', hang: 'arm' }], accent: ['legs', 'torso'] });
}

export function pullThrough(): DemoDef {
  const low: Pose = { hip: [-0.17, 0.46], torso: 26, head: -10, armN: fk(-112, -114), legN: foot(0) };
  const high: Pose = { hip: [0.01, STAND_HIP], torso: 93, armN: fk(-90, -86), legN: foot(0) };
  return demo({ keys: [low, high], props: [{ k: 'cable', from: [-0.52, 0.12], to: 'handN' }], accent: ['legs', 'torso'] });
}

/** Hip extension on a Roman chair: `flat` is the horizontal (GHD style) version. */
export function backExtension(flat: boolean): DemoDef {
  const hip = v(0, flat ? 0.52 : 0.5);
  const legAngle = flat ? 186 : 228;
  const line = legAngle - 180;
  const ankle = reachFrom(hip, legAngle, 0.478);
  const pose = (torso: number, curl: number): Pose => ({
    hip: [hip.x, hip.y],
    torso,
    curl,
    armN: pts(0.12, -0.11, 0.035, -0.055, { body: true }),
    legN: fk(legAngle, legAngle, { end: legAngle + 80 }),
  });
  return demo({
    keys: [pose(flat ? -48 : -26, flat ? 16 : 0), pose(line, 0)],
    duration: 3,
    props: [
      { k: 'roller', at: [hip.x - 0.015, hip.y - 0.095], r: 0.042 },
      { k: 'roller', at: [ankle.x + 0.02, ankle.y + 0.05], r: 0.028 },
      { k: 'line', pts: [ankle.x + 0.02, ankle.y + 0.05, ankle.x, 0, hip.x, hip.y - 0.13, hip.x + 0.06, 0] },
    ],
    accent: flat ? ['torso'] : ['legs', 'torso'],
  });
}

// ───────────────────────────────────────────────────────────── bridges and hip thrusts

export type BridgeLoad = 'none' | 'band' | 'barbell' | 'dumbbell' | 'kettlebell' | 'bag';

export function bridge(o: { bench?: boolean; single?: boolean; load?: BridgeLoad } = {}): DemoDef {
  const { bench = false, single = false, load = 'none' } = o;
  const shoulder = v(-0.22, bench ? 0.33 : 0.062);
  const pose = (angle: number, head: number): Pose => {
    // `angle` is the slope of the pelvis-to-shoulder line, seen from the shoulder.
    const hip = reachFrom(shoulder, angle, L.torso);
    return {
      hip: [hip.x, hip.y],
      torso: 180 + angle,
      head,
      armN: bench ? (load === 'none' || load === 'band' ? fk(188, 192, { s: 0.6 }) : ik(hip.x - 0.01, hip.y + 0.06, 1)) : fk(0, 0, { s: 0.98 }),
      legN: foot(bench ? 0.3 : 0.24),
      legF: single ? fk(45 + angle * 0.4, 8 + angle * 0.4) : undefined,
    };
  };
  const keys = bench ? [pose(-48, 22), pose(0, 28)] : [pose(0, 0), pose(32, 34)];
  const props: Prop[] = bench ? [{ k: 'pad', x1: -0.42, y1: 0.282, x2: -0.2, y2: 0.282 }] : [];
  if (load === 'band') props.push({ k: 'band', from: 'hip', to: 'handN' });
  if (load === 'barbell') props.push({ k: 'barbell', at: 'hip', off: [0.0, 0.075], r: 0.1 });
  if (load === 'dumbbell') props.push({ k: 'dumbbell', at: 'hip', rot: 0, off: [0.01, 0.07] });
  if (load === 'kettlebell') props.push({ k: 'kettlebell', at: 'hip', hang: 90, off: [0.01, 0.045] });
  if (load === 'bag') props.push({ k: 'bag', at: 'hip', off: [0.02, 0.085] });
  return demo({ keys, duration: 2.8, hold: 0.28, props, accent: single ? ['legN', 'torso'] : ['legs', 'torso'] });
}

export function gluteKickback(): DemoDef {
  const hand = v(0.3, 0.62);
  const pose = (leg: Limb): Pose => ({ hip: [-0.04, 0.5], torso: 66, head: -8, armN: ik(hand.x, hand.y, -1), legN: leg, legF: foot(0) });
  return demo({
    keys: [pose(fk(-82, -98)), pose(fk(-142, -146, { end: -100 }))],
    props: [{ k: 'line', pts: [0.34, 0, 0.34, 0.9], strong: true }, { k: 'cable', from: [0.3, 0.07], to: 'footN', stack: false }],
    accent: ['legN'],
  });
}

// ───────────────────────────────────────────────────────────── knee flexion

export function slidingLegCurl(single: boolean): DemoDef {
  const shoulder = v(-0.3, 0.062);
  const pose = (angle: number, ankleX: number): Pose => {
    const hip = reachFrom(shoulder, angle, L.torso);
    return {
      hip: [hip.x, hip.y],
      torso: 180 + angle,
      head: angle + 4,
      armN: fk(0, 0, { s: 0.98 }),
      legN: ik(ankleX, 0.042, 1, { end: 80 }),
      legF: single ? fk(angle + 45, angle + 30) : undefined,
    };
  };
  return demo({
    keys: [pose(27, 0.2), pose(10, 0.455)],
    duration: 3.4,
    props: [{ k: 'roller', at: 'footN', off: [-0.005, -0.028], r: 0.012 }],
    accent: single ? ['legN'] : ['legs'],
  });
}

export function nordic(negative: boolean): DemoDef {
  const knee = v(-0.1, 0.05);
  const pose = (angle: number, arm: Limb): Pose => {
    const hip = reachFrom(knee, angle, L.thigh);
    return { hip: [hip.x, hip.y], torso: angle, armN: arm, legN: ik(-0.335, 0.05, 1, { end: 188 }) };
  };
  const top = pose(90, fk(-80, 35));
  const mid = pose(48, fk(-72, 12));
  const low = pose(20, ik(0.45, 0.025, -1, { end: 0 }));
  const props: Prop[] = [
    { k: 'roller', at: [-0.33, 0.1], r: 0.028 },
    { k: 'line', pts: [-0.33, 0.13, -0.42, 0.13, -0.42, 0], strong: true },
    { k: 'pad', x1: -0.17, y1: 0.015, x2: -0.02, y2: 0.015, legs: false },
  ];
  return demo({ keys: negative ? [{ ...top, w: 0.6 }, { ...mid, w: 1.5 }, low] : [top, mid], duration: negative ? 5 : 3.6, props, accent: ['legs'] });
}

export function legCurlMachine(): DemoDef {
  const pose = (shin: number): Pose => ({ hip: [-0.02, 0.33], torso: 4, head: -8, armN: fk(-78, -40), legN: fk(182, shin, { end: shin + 85 }) });
  return demo({
    keys: [pose(178), pose(70)],
    props: [{ k: 'pad', x1: -0.2, y1: 0.268, x2: 0.36, y2: 0.268 }, { k: 'roller', at: 'footN', off: [0.0, 0.05], r: 0.033 }],
    accent: ['legs'],
  });
}

export function bandLegCurl(): DemoDef {
  const pose = (shin: number): Pose => ({ hip: [-0.02, 0.062], torso: 2, head: -8, armN: fk(-20, 10, { s: 0.7 }), legN: fk(181, shin, { end: shin + 85 }) });
  return demo({ keys: [pose(179), pose(56)], props: [{ k: 'band', from: [-0.72, 0.03], to: 'footN' }], accent: ['legs'] });
}

export function legExtension(): DemoDef {
  const pose = (shin: number): Pose => ({ hip: [-0.1, 0.36], torso: 98, armN: ik(-0.09, 0.3, -1), legN: fk(0, shin, { end: shin + 85 }) });
  return demo({
    keys: [pose(-96), pose(-4)],
    props: [
      { k: 'pad', x1: -0.18, y1: 0.305, x2: 0.08, y2: 0.305 },
      { k: 'pad', x1: -0.165, y1: 0.33, x2: -0.21, y2: 0.66, legs: false },
      { k: 'roller', at: 'footN', off: [0.035, 0.035], r: 0.033 },
    ],
    accent: ['legs'],
  });
}

// ───────────────────────────────────────────────────────────── calves

export function calfRaise(o: { single?: boolean; step?: boolean; load?: 'none' | 'dumbbell' | 'bag' | 'machine' } = {}): DemoDef {
  const { single = false, step = false, load = 'none' } = o;
  const h = step ? 0.11 : 0;
  // The ball of the foot stays put; the ankle swings around it.
  const at = (deg: number): { ankle: { x: number; y: number }; leg: Limb } => {
    const ankle = reachFrom(v(0.11, h), deg + 180, 0.11);
    return { ankle, leg: ik(ankle.x, ankle.y, 1, { end: deg }) };
  };
  const pose = (deg: number): Pose => {
    const { ankle, leg } = at(deg);
    const hip: [number, number] = [ankle.x, ankle.y + 0.478];
    const wallHand = ik(0.3, 0.78 + h, -1);
    return {
      hip,
      torso: 90,
      armN: load === 'dumbbell' ? fk(-92, -88) : load === 'machine' ? pts(0.03, -0.14, 0.05, 0.03, { body: true }) : wallHand,
      armF: load === 'dumbbell' ? wallHand : undefined,
      legN: leg,
      legF: single ? fk(-84, -150) : undefined,
    };
  };
  const props: Prop[] = [];
  if (load !== 'machine') props.push({ k: 'wall', x: 0.33 });
  if (step) props.push({ k: 'box', x: 0.17, w: 0.14, h });
  if (load === 'dumbbell') props.push({ k: 'dumbbell', at: 'handN' });
  if (load === 'bag') props.push({ k: 'bag', at: 'shoulder', off: [-0.1, -0.09], body: true });
  if (load === 'machine') {
    props.push({ k: 'box', x: 0.16, w: 0.14, h }, { k: 'roller', at: 'shoulder', off: [-0.005, 0.05], r: 0.035 }, { k: 'line', pts: [-0.25, 0, -0.25, 1.05] });
  }
  return demo({
    keys: [pose(step ? 8 : -20), pose(-62)],
    duration: 2.8,
    hold: 0.24,
    props,
    accent: single ? ['legN'] : ['legs'],
  });
}

// ───────────────────────────────────────────────────────────── hips

const SIDE_LIE_ARM = pts(0.02, -0.02, 0.17, -0.035);

/** Lying on one side facing the camera: head on the floor arm. */
function sideLie(legN: Limb, legF: Limb): Pose {
  return { hip: [0, 0.075], torso: 176, head: 2, armN: fk(-10, 5, { s: 0.85 }), armF: SIDE_LIE_ARM, legN, legF };
}

export function sideLegRaise(): DemoDef {
  const lower = fk(-6, -14, { end: 40 });
  return demo({ keys: [sideLie(fk(2, 0, { end: -10 }), lower), sideLie(fk(34, 33, { end: 20 }), lower)], accent: ['legN'] });
}

export function clamshell(): DemoDef {
  const closed = pts(0.19, 0.0, 0.33, -0.05, { end: -40 });
  const open = pts(0.15, 0.17, 0.33, -0.05, { end: -40 });
  const base = (leg: Limb): Pose => sideLie(leg, pts(0.19, -0.03, 0.33, -0.055, { end: -40 }));
  return demo({ keys: [base(closed), base(open)], hold: 0.25, accent: ['legN'] });
}

export function fireHydrant(): DemoDef {
  const down = pts(0, -0.24, -0.23, -0.245, { end: 195 });
  const up = pts(0.05, 0.03, -0.16, 0.075, { end: 195 });
  return demo({ keys: [quadruped({ legN: down, legF: down }), quadruped({ legN: up, legF: down })], hold: 0.25, accent: ['legN'] });
}

export function lateralWalk(): DemoDef {
  const arm = pts(0.03, -0.16, -0.07, -0.08);
  const at = (hip: number, left: number, right: number, ly = 0, ry = 0): Pose => ({
    hip: [hip, 0.45],
    torso: 90,
    armN: arm,
    legN: ik(right, 0.038 + ry, 1, { end: -55 }),
    legF: ik(left, 0.038 + ly, -1, { end: -125 }),
  });
  return demo({
    view: 'front',
    loop: 'cycle',
    keys: [at(-0.07, -0.19, 0.05), at(-0.02, -0.18, 0.16, 0, 0.05), at(0.07, -0.08, 0.22), at(0.02, -0.14, 0.18, 0.045), at(-0.07, -0.19, 0.05), at(-0.09, -0.2, 0.03)],
    duration: 2.8,
    hold: 0,
    still: 0.33,
    props: [{ k: 'band', from: 'kneeN', to: 'kneeF' }],
    accent: ['legs'],
  });
}

export function copenhagen(): DemoDef {
  const pose = (hipY: number): Pose => ({
    hip: [-0.03, hipY],
    torso: (Math.atan2(0.2 - hipY, 0.28) * 180) / Math.PI + 4,
    armN: fk(90, 90),
    armF: pts(0.01, -0.165, 0.18, -0.17),
    legN: ik(-0.5, 0.325, 1, { end: 250 }),
    legF: fk(196, 196, { end: 250 }),
  });
  return holdPose(pose(0.3), { hip: [-0.03, 0.308] }, { props: [{ k: 'box', x: -0.52, w: 0.18, h: 0.29 }], accent: ['legs', 'torso'] });
}

export function hipMachine(kind: 'abduction' | 'adduction'): DemoDef {
  const narrow = pts(0.04, -0.03, 0.05, -0.29, { end: -60 });
  const wide = pts(0.17, -0.01, 0.21, -0.28, { end: -40 });
  const pose = (leg: Limb): Pose => frontSeated({ armN: fk(-78, -96), legN: leg });
  const open = pose(wide);
  const shut = pose(narrow);
  return demo({
    view: 'front',
    keys: kind === 'abduction' ? [shut, open] : [open, shut],
    props: [{ k: 'pad', x1: -0.13, y1: 0.28, x2: 0.13, y2: 0.28 }, { k: 'roller', at: 'kneeN', off: [kind === 'abduction' ? 0.055 : -0.052, 0], r: 0.026 }, { k: 'roller', at: 'kneeF', off: [kind === 'abduction' ? -0.055 : 0.052, 0], r: 0.026 }],
    accent: ['legs'],
  });
}

export function cableHipAbduction(): DemoDef {
  const pose = (leg: Limb): Pose => ({ hip: [0, 0.515], torso: 93, armN: FRONT_ARM, armF: ik(-0.3, 0.64, 1), legN: leg, legF: ik(-0.06, 0.038, -1, { end: -125 }) });
  return demo({
    view: 'front',
    keys: [pose(fk(-104, -100, { end: -60 })), pose(fk(-48, -50, { end: -20 }))],
    props: [{ k: 'line', pts: [-0.34, 0, -0.34, 0.9], strong: true }, { k: 'cable', from: [-0.32, 0.07], to: 'footN', stack: false }],
    accent: ['legN'],
  });
}
