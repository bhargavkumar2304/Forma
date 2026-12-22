/**
 * Shared building blocks for authoring demos: the demo wrapper, common base poses and a few
 * geometric solvers. The families built on them live in the `moves-*.ts` files.
 */
import { add, ARM, dist, fk, ik, L, LEG, polar, v, type DemoDef, type Limb, type Pose, type Prop, type Vec } from './rig';

export type DemoInput = Partial<DemoDef> & Pick<DemoDef, 'keys'>;

export function demo(d: DemoInput): DemoDef {
  return { view: 'side', loop: 'pingpong', duration: 2.8, hold: 0.14, accent: [], still: 0.5, ...d, props: d.props ?? [] };
}

/** A held position: two nearly identical poses, so the figure only breathes. */
export function holdPose(a: Pose, b: Partial<Pose>, rest: Omit<DemoInput, 'keys'>): DemoDef {
  return demo({ duration: 4, hold: 0.05, still: 0, ...rest, keys: [a, { ...a, ...b }] });
}

/** A continuous motion sampled from a phase function (gait, pedalling, strokes). */
export function cyclic(steps: number, pose: (phase: number) => Pose, rest: Omit<DemoInput, 'keys'>): DemoDef {
  const keys: Pose[] = [];
  for (let i = 0; i < steps; i++) keys.push(pose(i / steps));
  return demo({ loop: 'cycle', ease: 'linear', hold: 0, still: 0, ...rest, keys });
}

/** Ankle height and foot angle for the two ways a foot meets the floor. */
export const FLAT = L.ankle;
export const STAND_HIP = 0.515;

/** Foot planted flat at x (on a surface of height y). */
export const foot = (x: number, y = 0, bend: 1 | -1 = 1): Limb => ik(x, y + FLAT, bend, { end: -20 });
/** Balls of the feet on the floor, heel up. */
export const toes = (x: number, y = 0, bend: 1 | -1 = 1): Limb => ik(x, y + 0.105, bend, { end: -75 });

export const HANG: Limb = fk(-93, -86);

export function standing(p: Partial<Pose> = {}): Pose {
  return { hip: [0, STAND_HIP], torso: 90, armN: HANG, legN: foot(0), ...p };
}

/** Front view: the right-hand limb is described, the left mirrors it. */
export const FRONT_ARM: Limb = fk(-81, -87);
export const frontLeg = (x = 0.072, y = 0): Limb => ik(x, y + FLAT, 1, { end: -55 });

export function frontStanding(p: Partial<Pose> = {}): Pose {
  return { hip: [0, STAND_HIP], torso: 90, armN: FRONT_ARM, legN: frontLeg(), ...p };
}

/** Seated facing the camera: thighs come forward, so they are foreshortened. */
export const FRONT_SEAT_LEG: Limb = { k: 'pts', ex: 0.045, ey: -0.035, hx: 0.06, hy: -0.29, body: false, end: -60 };

export function frontSeated(p: Partial<Pose> = {}): Pose {
  return { hip: [0, 0.33], torso: 90, armN: FRONT_ARM, legN: FRONT_SEAT_LEG, ...p };
}

export const SEAT: Prop = { k: 'pad', x1: -0.1, y1: 0.265, x2: 0.12, y2: 0.265 };
/** Side view, sitting on a seat with the feet on the floor. */
export function seated(p: Partial<Pose> = {}): Pose {
  return { hip: [0, 0.315], torso: 90, armN: HANG, legN: foot(0.25), ...p };
}

/** Lying on the back, head towards -x, knees bent with the feet planted. */
export const SUPINE_Y = 0.062;
export function supine(p: Partial<Pose> = {}): Pose {
  return { hip: [0.05, SUPINE_Y], torso: 180, armN: fk(0, 0), legN: foot(0.33), ...p };
}

/** Lying face down, head towards +x, legs straight behind. */
export function prone(p: Partial<Pose> = {}): Pose {
  return { hip: [-0.1, SUPINE_Y], torso: 0, armN: fk(0, 0), legN: fk(180, 180, { end: 190 }), ...p };
}

/** On hands and knees. */
export const QUAD_HIP: [number, number] = [-0.14, 0.285];
export function quadruped(p: Partial<Pose> = {}): Pose {
  return { hip: QUAD_HIP, torso: 14, head: -6, armN: fk(-90, -90, { end: 0 }), legN: fk(-90, 180, { end: 195 }), ...p };
}

// ───────────────────────────────────────────────────────────── straight-body lines

/** A rigid body from a pivot (ankle or knee) at angle theta: where the hip and shoulder are. */
export function bodyLine(pivot: Vec, theta: number, legLen: number = LEG): { hip: [number, number]; shoulder: Vec } {
  const hip = add(pivot, polar(theta, legLen));
  return { hip: [hip.x, hip.y], shoulder: add(hip, polar(theta, L.torso)) };
}

/** The body angle at which the shoulder is `reach` away from the hands (above the pivot-hand line). */
export function angleForReach(pivot: Vec, legLen: number, hand: Vec, reach: number): number {
  let lo = (Math.atan2(hand.y - pivot.y, hand.x - pivot.x) * 180) / Math.PI;
  let hi = lo + 100;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (dist(bodyLine(pivot, mid, legLen).shoulder, hand) > reach) hi = mid;
    else lo = mid;
  }
  return lo;
}

/** Where the hand must be on a surface at height y so the arms are vertical to the body at the top. */
export function handUnderShoulder(pivot: Vec, legLen: number, y: number, reach: number = ARM): Vec {
  const d = legLen + L.torso;
  const sin = Math.max(-1, Math.min(1, (y - pivot.y) / Math.hypot(d, reach)));
  const theta = ((Math.asin(sin) + Math.atan2(reach, d)) * 180) / Math.PI;
  const s = bodyLine(pivot, theta, legLen).shoulder;
  const t = (theta * Math.PI) / 180;
  return v(s.x + reach * Math.sin(t), y);
}

/** A grip point, `len` from a root at `deg`. */
export const reachFrom = (root: Vec, deg: number, len: number): Vec => add(root, polar(deg, len));
