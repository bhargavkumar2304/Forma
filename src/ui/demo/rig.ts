/**
 * The demo rig: pure maths, no React, no DOM.
 *
 * World: the figure is about 1 unit tall, floor at y = 0, +y up, +x is where the figure faces (side
 * view). Angles are absolute world degrees: 0 = +x, 90 = up, -90 = down, 180 = -x. Angles are never
 * wrapped, so an author chooses which way round a limb travels (-190 and 170 are different paths).
 */

export interface Vec {
  x: number;
  y: number;
}

/** Segment lengths of the mannequin. */
export const L = {
  torso: 0.29,
  neck: 0.042,
  head: 0.062,
  upperArm: 0.17,
  foreArm: 0.175,
  thigh: 0.245,
  shin: 0.235,
  foot: 0.11,
  ankle: 0.038,
  /** Front view: half the shoulder and hip widths. */
  shoulderHalf: 0.098,
  hipHalf: 0.058,
} as const;

/** Arm length shoulder-to-grip, and leg length hip-to-ankle. */
export const ARM = L.upperArm + L.foreArm;
export const LEG = L.thigh + L.shin;

interface LimbCommon {
  /** Absolute angle of the hand or foot. Default: hand follows the forearm, foot is natural. */
  end?: number;
}

/** Forward kinematics: absolute angles of the two segments, optionally foreshortened. */
export interface FkLimb extends LimbCommon {
  k: 'fk';
  a: number;
  b: number;
  s: number;
  s2: number;
}

/** Two-bone IK towards a target. `bend` picks the side of the root-to-target line the joint sits on. */
export interface IkLimb extends LimbCommon {
  k: 'ik';
  x: number;
  y: number;
  bend: 1 | -1;
  /** 'world' coordinates, or an (forward, up-the-torso) offset from a body point. */
  from: 'world' | 'shoulder' | 'hip' | 'head';
  s: number;
  s2: number;
}

/** Joint and end placed directly, as offsets from the limb root: for moves that leave the drawing plane. */
export interface PtsLimb extends LimbCommon {
  k: 'pts';
  ex: number;
  ey: number;
  hx: number;
  hy: number;
  /** Offsets are (forward, up-the-torso) instead of world (x, y). */
  body: boolean;
}

export type Limb = FkLimb | IkLimb | PtsLimb;

export interface LimbOpts {
  end?: number;
  s?: number;
  s2?: number;
}

export function fk(a: number, b: number = a, o: LimbOpts = {}): FkLimb {
  return { k: 'fk', a, b, s: o.s ?? 1, s2: o.s2 ?? o.s ?? 1, end: o.end };
}

export function ik(x: number, y: number, bend: 1 | -1, o: LimbOpts & { from?: IkLimb['from'] } = {}): IkLimb {
  return { k: 'ik', x, y, bend, from: o.from ?? 'world', s: o.s ?? 1, s2: o.s2 ?? o.s ?? 1, end: o.end };
}

export function pts(ex: number, ey: number, hx: number, hy: number, o: { body?: boolean; end?: number } = {}): PtsLimb {
  return { k: 'pts', ex, ey, hx, hy, body: o.body ?? false, end: o.end };
}

export interface Pose {
  hip: [number, number];
  /** Direction pelvis -> chest. 90 = upright, 0 = prone head forward, 180 = lying head back. */
  torso: number;
  /** Spine flexion in degrees: the upper torso bends towards the front. Negative = extension. */
  curl?: number;
  /** Extra neck flexion in degrees (chin towards chest). */
  head?: number;
  /** Torso length scale, for foreshortening. */
  ts?: number;
  armN: Limb;
  armF?: Limb;
  legN: Limb;
  legF?: Limb;
  /** Relative duration of the move INTO this pose (default 1). */
  w?: number;
}

export type Anchor =
  | [number, number]
  | 'handN'
  | 'handF'
  | 'hands'
  | 'footN'
  | 'footF'
  | 'ankles'
  | 'toeN'
  | 'hip'
  | 'waist'
  | 'shoulder'
  | 'head'
  | 'kneeN'
  | 'kneeF'
  | 'elbowN';

export type Prop =
  | { k: 'barbell'; at: Anchor; off?: [number, number]; r?: number; body?: boolean }
  | { k: 'dumbbell'; at: Anchor; rot?: number | 'arm'; off?: [number, number] }
  | { k: 'kettlebell'; at: Anchor; hang?: number | 'arm'; off?: [number, number] }
  | { k: 'pad'; x1: number; y1: number; x2: number; y2: number; legs?: boolean }
  | { k: 'box'; x: number; w: number; h: number }
  | { k: 'wall'; x: number; h?: number }
  | { k: 'bar'; x: number; y: number }
  | { k: 'dipbar'; x: number; y: number }
  | { k: 'rings'; x: number; y: number; at: Anchor }
  | { k: 'cable'; from: [number, number]; to: Anchor; stack?: boolean }
  | { k: 'band'; from: Anchor; to: Anchor }
  /** A machine's swinging arm with a handle. */
  | { k: 'lever'; from: [number, number]; to: Anchor }
  | { k: 'line'; pts: number[]; strong?: boolean }
  | { k: 'wheel'; x: number; y: number; r: number }
  | { k: 'roller'; at: Anchor; off?: [number, number]; r?: number }
  | { k: 'bag'; at: Anchor; off?: [number, number]; body?: boolean }
  | { k: 'bottle'; at: Anchor }
  | { k: 'rope' }
  | { k: 'water'; y: number };

export type Accent = 'arms' | 'armN' | 'legs' | 'legN' | 'torso';

export interface DemoDef {
  view: 'side' | 'front';
  keys: Pose[];
  loop: 'pingpong' | 'cycle';
  /** Seconds for one full loop. */
  duration: number;
  /** Fraction of every segment spent resting at its ends (0..0.8). */
  hold?: number;
  ease?: 'smooth' | 'linear';
  props: Prop[];
  accent: Accent[];
  /** Loop position of the most informative still. */
  still: number;
  floor?: boolean;
  /** Degrees the whole scene is tilted (hill walking). */
  slope?: number;
  /** Floor ticks travel backwards this many world units per loop (gait). */
  travel?: number;
}

export interface LimbJoints {
  root: Vec;
  mid: Vec;
  end: Vec;
  /** Hand or foot direction, degrees. */
  angle: number;
}

export interface Skeleton {
  view: 'side' | 'front';
  hip: Vec;
  waist: Vec;
  chest: Vec;
  head: Vec;
  /** Neck direction, degrees. */
  headAngle: number;
  upperAngle: number;
  lowerAngle: number;
  armN: LimbJoints;
  armF: LimbJoints;
  legN: LimbJoints;
  legF: LimbJoints;
}

// ───────────────────────────────────────────────────────────── vector maths

const RAD = Math.PI / 180;

export const v = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const polar = (deg: number, len: number): Vec => ({ x: Math.cos(deg * RAD) * len, y: Math.sin(deg * RAD) * len });
export const angleOf = (d: Vec): number => Math.atan2(d.y, d.x) / RAD;
export const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const lerpVec = (a: Vec, b: Vec, u: number): Vec => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) });
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/**
 * Two-bone IK. Returns the middle joint and the reachable end. Out-of-reach targets straighten the
 * limb towards them; too-close targets fold it as far as it goes. Never NaN.
 */
export function solveIk(root: Vec, target: Vec, l1: number, l2: number, bend: 1 | -1): { mid: Vec; end: Vec } {
  const delta = sub(target, root);
  const raw = Math.hypot(delta.x, delta.y);
  const dir = raw < 1e-9 ? -90 : angleOf(delta);
  const lo = Math.abs(l1 - l2) + 1e-5;
  const d = clamp(raw, lo, Math.max(lo, l1 + l2 - 1e-6));
  const cos = l1 > 1e-9 ? clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1) : 1;
  const mid = add(root, polar(dir + (bend * Math.acos(cos)) / RAD, l1));
  return { mid, end: add(root, polar(dir, d)) };
}

// ───────────────────────────────────────────────────────────── forward kinematics

interface Body {
  view: 'side' | 'front';
  hip: Vec;
  waist: Vec;
  chest: Vec;
  head: Vec;
  headAngle: number;
  lowerAngle: number;
  upperAngle: number;
}

interface BodyParams {
  hip: Vec;
  torso: number;
  curl: number;
  head: number;
  ts: number;
}

const params = (p: Pose): BodyParams => ({ hip: v(p.hip[0], p.hip[1]), torso: p.torso, curl: p.curl ?? 0, head: p.head ?? 0, ts: p.ts ?? 1 });

function buildBody(view: 'side' | 'front', b: BodyParams): Body {
  const half = (L.torso * b.ts) / 2;
  const lowerAngle = b.torso;
  const upperAngle = b.torso - b.curl;
  const waist = add(b.hip, polar(lowerAngle, half));
  const chest = add(waist, polar(upperAngle, half));
  const headAngle = upperAngle - b.head;
  const head = add(chest, polar(headAngle, L.neck + L.head));
  return { view, hip: b.hip, waist, chest, head, headAngle, lowerAngle, upperAngle };
}

/** Body frame (forward, up-the-torso) -> world offset. */
function bodyOffset(upper: number, f: number, u: number): Vec {
  return add(polar(upper - 90, f), polar(upper, u));
}

type Side = 'N' | 'F';
type Kind = 'arm' | 'leg';

function rootOf(body: Body, kind: Kind, side: Side): Vec {
  const base = kind === 'arm' ? body.chest : body.hip;
  if (body.view === 'side') return base;
  const sign = side === 'N' ? 1 : -1;
  const half = kind === 'arm' ? L.shoulderHalf : L.hipHalf;
  const angle = kind === 'arm' ? body.upperAngle : body.lowerAngle;
  const p = add(base, polar(angle - 90, half * sign));
  return kind === 'arm' ? add(p, polar(angle, -0.012)) : p;
}

function naturalEnd(kind: Kind, lowerSeg: number, limb: Limb, view: 'side' | 'front', side: Side): number {
  if (kind === 'arm') return lowerSeg;
  // Front view: feet point down and a little outwards.
  if (view === 'front') return side === 'N' ? -50 : -130;
  return limb.k === 'fk' ? lowerSeg + 70 : -20;
}

function solveLimb(body: Body, limb: Limb, kind: Kind, side: Side): LimbJoints {
  const root = rootOf(body, kind, side);
  const l1 = kind === 'arm' ? L.upperArm : L.thigh;
  const l2 = kind === 'arm' ? L.foreArm : L.shin;
  let mid: Vec;
  let end: Vec;
  if (limb.k === 'fk') {
    mid = add(root, polar(limb.a, l1 * limb.s));
    end = add(mid, polar(limb.b, l2 * limb.s2));
  } else if (limb.k === 'ik') {
    let target = v(limb.x, limb.y);
    if (limb.from !== 'world') {
      const base = limb.from === 'shoulder' ? root : limb.from === 'hip' ? body.hip : body.head;
      target = add(base, bodyOffset(body.upperAngle, limb.x, limb.y));
    }
    ({ mid, end } = solveIk(root, target, l1 * limb.s, l2 * limb.s2, limb.bend));
  } else {
    const e = limb.body ? bodyOffset(body.upperAngle, limb.ex, limb.ey) : v(limb.ex, limb.ey);
    const h = limb.body ? bodyOffset(body.upperAngle, limb.hx, limb.hy) : v(limb.hx, limb.hy);
    mid = add(root, e);
    end = add(root, h);
  }
  const lowerSeg = dist(mid, end) < 1e-6 ? -90 : angleOf(sub(end, mid));
  return { root, mid, end, angle: limb.end ?? naturalEnd(kind, lowerSeg, limb, body.view, side) };
}

/** Mirror a near-side limb into the far side of a front view. */
export function mirrorLimb(limb: Limb): Limb {
  const end = limb.end === undefined ? undefined : 180 - limb.end;
  if (limb.k === 'fk') return { ...limb, a: 180 - limb.a, b: 180 - limb.b, end };
  if (limb.k === 'ik') return { ...limb, x: -limb.x, bend: limb.bend === 1 ? -1 : 1, end };
  return { ...limb, ex: -limb.ex, hx: -limb.hx, end };
}

function limbOf(view: 'side' | 'front', pose: Pose, kind: Kind, side: Side): Limb {
  const near = kind === 'arm' ? pose.armN : pose.legN;
  if (side === 'N') return near;
  const far = kind === 'arm' ? pose.armF : pose.legF;
  return far ?? (view === 'front' ? mirrorLimb(near) : near);
}

/** Interpolate two limb descriptions in authored space, or in solved space when they differ in kind. */
function mixLimb(view: 'side' | 'front', a: Pose, b: Pose, u: number, body: Body, kind: Kind, side: Side): LimbJoints {
  const la = limbOf(view, a, kind, side);
  const lb = limbOf(view, b, kind, side);
  const endBoth = la.end !== undefined && lb.end !== undefined ? lerp(la.end, lb.end, u) : undefined;
  const sameEnd = endBoth !== undefined || (la.end === undefined && lb.end === undefined);
  let mixed: Limb | null = null;
  if (la.k === 'fk' && lb.k === 'fk') {
    mixed = { k: 'fk', a: lerp(la.a, lb.a, u), b: lerp(la.b, lb.b, u), s: lerp(la.s, lb.s, u), s2: lerp(la.s2, lb.s2, u), end: endBoth };
  } else if (la.k === 'ik' && lb.k === 'ik' && la.from === lb.from) {
    mixed = {
      k: 'ik',
      x: lerp(la.x, lb.x, u),
      y: lerp(la.y, lb.y, u),
      bend: u < 0.5 ? la.bend : lb.bend,
      from: la.from,
      s: lerp(la.s, lb.s, u),
      s2: lerp(la.s2, lb.s2, u),
      end: endBoth,
    };
  } else if (la.k === 'pts' && lb.k === 'pts' && la.body === lb.body) {
    mixed = { k: 'pts', ex: lerp(la.ex, lb.ex, u), ey: lerp(la.ey, lb.ey, u), hx: lerp(la.hx, lb.hx, u), hy: lerp(la.hy, lb.hy, u), body: la.body, end: endBoth };
  }
  if (mixed && sameEnd) return solveLimb(body, mixed, kind, side);

  const ja = solveLimb(buildBody(view, params(a)), la, kind, side);
  const jb = solveLimb(buildBody(view, params(b)), lb, kind, side);
  const angle = lerp(ja.angle, ja.angle + shortest(jb.angle - ja.angle), u);
  if (mixed) return { ...solveLimb(body, mixed, kind, side), angle };
  const root = rootOf(body, kind, side);
  return {
    root,
    mid: add(root, lerpVec(sub(ja.mid, ja.root), sub(jb.mid, jb.root), u)),
    end: add(root, lerpVec(sub(ja.end, ja.root), sub(jb.end, jb.root), u)),
    angle,
  };
}

const shortest = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;

/** The skeleton between two key poses, u in 0..1. */
export function solveBetween(view: 'side' | 'front', a: Pose, b: Pose, u: number): Skeleton {
  const pa = params(a);
  const pb = params(b);
  const body = buildBody(view, {
    hip: lerpVec(pa.hip, pb.hip, u),
    torso: lerp(pa.torso, pb.torso, u),
    curl: lerp(pa.curl, pb.curl, u),
    head: lerp(pa.head, pb.head, u),
    ts: lerp(pa.ts, pb.ts, u),
  });
  return {
    ...body,
    armN: mixLimb(view, a, b, u, body, 'arm', 'N'),
    armF: mixLimb(view, a, b, u, body, 'arm', 'F'),
    legN: mixLimb(view, a, b, u, body, 'leg', 'N'),
    legF: mixLimb(view, a, b, u, body, 'leg', 'F'),
  };
}

export const solvePose = (view: 'side' | 'front', pose: Pose): Skeleton => solveBetween(view, pose, pose, 0);

/** Where a loop position t (wraps) falls: the two key poses and the eased blend between them. */
export function timeline(def: DemoDef, t: number): { from: number; to: number; u: number } {
  const n = def.keys.length;
  if (n < 2) return { from: 0, to: 0, u: 0 };
  const seq: number[] = [];
  for (let i = 0; i < n; i++) seq.push(i);
  if (def.loop === 'pingpong') for (let i = n - 2; i >= 0; i--) seq.push(i);
  else seq.push(0);
  const weights: number[] = [];
  for (let i = 1; i < seq.length; i++) {
    // On the way back a segment keeps the weight it had on the way out.
    weights.push(def.keys[Math.max(seq[i] ?? 0, def.loop === 'pingpong' ? (seq[i - 1] ?? 0) : 0)]?.w ?? 1);
  }
  const total = weights.reduce((s, w) => s + w, 0);
  const safe = Number.isFinite(t) ? t : 0;
  let pos = (((safe % 1) + 1) % 1) * total;
  let i = 0;
  while (i < weights.length - 1 && pos >= (weights[i] ?? 1)) {
    pos -= weights[i] ?? 1;
    i++;
  }
  let u = clamp(pos / (weights[i] ?? 1), 0, 1);
  const hold = def.hold ?? 0;
  if (hold > 0) u = clamp((u - hold / 2) / (1 - hold), 0, 1);
  if ((def.ease ?? 'smooth') === 'smooth') u = u * u * (3 - 2 * u);
  return { from: seq[i] ?? 0, to: seq[i + 1] ?? 0, u };
}

export function sampleDemo(def: DemoDef, t: number): Skeleton {
  const { from, to, u } = timeline(def, t);
  const a = def.keys[from] ?? def.keys[0];
  const b = def.keys[to] ?? a;
  if (!a || !b) throw new Error('A demo needs at least one pose');
  return solveBetween(def.view, a, b, u);
}

export function anchorPoint(sk: Skeleton, at: Anchor): Vec {
  if (Array.isArray(at)) return v(at[0], at[1]);
  switch (at) {
    case 'handN':
      return sk.armN.end;
    case 'handF':
      return sk.armF.end;
    case 'hands':
      return lerpVec(sk.armN.end, sk.armF.end, 0.5);
    case 'footN':
      return sk.legN.end;
    case 'footF':
      return sk.legF.end;
    case 'ankles':
      return lerpVec(sk.legN.end, sk.legF.end, 0.5);
    case 'toeN':
      return add(sk.legN.end, polar(sk.legN.angle, L.foot));
    case 'hip':
      return sk.hip;
    case 'waist':
      return sk.waist;
    case 'shoulder':
      return sk.chest;
    case 'head':
      return sk.head;
    case 'kneeN':
      return sk.legN.mid;
    case 'kneeF':
      return sk.legF.mid;
    case 'elbowN':
      return sk.armN.mid;
  }
}

export interface Box {
  x: number;
  y: number;
  size: number;
}

/** A square world window (x = left, y = bottom) that holds the whole movement and its equipment. */
export function frameDemo(def: DemoDef): Box {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = def.floor === false ? Infinity : -0.03;
  let maxY = -Infinity;
  const take = (p: Vec, r = 0.04): void => {
    minX = Math.min(minX, p.x - r);
    maxX = Math.max(maxX, p.x + r);
    minY = Math.min(minY, p.y - r);
    maxY = Math.max(maxY, p.y + r);
  };
  for (let i = 0; i < 24; i++) {
    const sk = sampleDemo(def, i / 24);
    for (const p of [sk.hip, sk.chest]) take(p, 0.08);
    take(sk.head, L.head + 0.01);
    for (const limb of [sk.armN, sk.armF, sk.legN, sk.legF]) {
      take(limb.mid);
      take(limb.end, 0.05);
    }
    take(anchorPoint(sk, 'toeN'), 0.02);
    for (const p of def.props) {
      if (p.k === 'barbell') take(add(anchorPoint(sk, p.at), v(p.off?.[0] ?? 0, p.off?.[1] ?? 0)), p.r ?? 0.11);
    }
  }
  for (const p of def.props) {
    if (p.k === 'pad') {
      take(v(p.x1, p.y1), 0.02);
      take(v(p.x2, p.y2), 0.02);
    } else if (p.k === 'box') take(v(p.x, p.h), p.w / 2);
    else if (p.k === 'bar' || p.k === 'dipbar') take(v(p.x, p.y), 0.05);
    else if (p.k === 'wheel') take(v(p.x, p.y), p.r);
    else if (p.k === 'cable' || p.k === 'lever') take(v(p.from[0], p.from[1]), 0.06);
    else if (p.k === 'rope') {
      take(v(-0.38, 0.55));
      take(v(0.38, 1.07));
    } else if (p.k === 'wall') take(v(p.x, 0.5), 0.05);
    else if (p.k === 'band') {
      if (Array.isArray(p.from)) take(v(p.from[0], p.from[1]), 0.02);
      if (Array.isArray(p.to)) take(v(p.to[0], p.to[1]), 0.02);
    }
  }
  const size = Math.max(1.14, maxX - minX + 0.08, maxY - minY + 0.08);
  const x = (minX + maxX) / 2 - size / 2;
  // Short (lying) moves sit a little below centre so the floor stays grounded.
  const slack = size - (maxY - minY);
  const y = minY - slack * (def.floor === false ? 0.5 : 0.28);
  return { x, y, size };
}
