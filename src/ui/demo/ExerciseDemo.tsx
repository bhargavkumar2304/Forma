/** The animated mannequin that demonstrates an exercise. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { findExercise } from '@/engine/exercises';
import { renderProps } from './props';
import { demoFor } from './registry';
import { add, angleOf, dist, frameDemo, L, polar, sampleDemo, sub, v, type DemoDef, type LimbJoints, type Skeleton, type Vec } from './rig';
import styles from './ExerciseDemo.module.css';

// ───────────────────────────────────────────────────────────── shapes

const f = (n: number): string => n.toFixed(4);
const at = (p: Vec): string => `${f(p.x)} ${f(-p.y)}`;

/** A tapered capsule from a (radius ra) to b (radius rb). */
function capsule(a: Vec, b: Vec, ra: number, rb: number): string {
  const d = dist(a, b);
  if (d <= Math.abs(ra - rb) + 1e-4) {
    const [c, r] = ra > rb ? [a, ra] : [b, rb];
    return `M${at(add(c, v(-r, 0)))} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`;
  }
  const dir = angleOf(sub(b, a));
  const spread = (Math.acos((ra - rb) / d) * 180) / Math.PI;
  const a1 = add(a, polar(dir + spread, ra));
  const a2 = add(a, polar(dir - spread, ra));
  const b1 = add(b, polar(dir + spread, rb));
  const b2 = add(b, polar(dir - spread, rb));
  const largeB = spread > 90 ? 1 : 0;
  const largeA = spread > 90 ? 0 : 1;
  // SVG y is flipped, so the counter-clockwise world arc is a sweep of 1 on screen.
  return `M${at(a1)} L${at(b1)} A${f(rb)} ${f(rb)} 0 ${largeB} 1 ${at(b2)} L${at(a2)} A${f(ra)} ${f(ra)} 0 ${largeA} 1 ${at(a1)} Z`;
}

/** A smooth closed outline through the points. */
function smooth(points: Vec[]): string {
  const n = points.length;
  const get = (i: number): Vec => points[((i % n) + n) % n] as Vec;
  let d = `M${at(get(0))}`;
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const c1 = v(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6);
    const c2 = v(p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6);
    d += ` C${at(c1)} ${at(c2)} ${at(p2)}`;
  }
  return `${d} Z`;
}

function torsoPaths(sk: Skeleton): { body: string; seam: string } {
  const front = sk.view === 'front';
  const { hip, waist, chest, lowerAngle: lo, upperAngle: up } = sk;
  const mid = (lo + up) / 2;
  const rib = add(waist, polar(up, dist(waist, chest) * 0.55));
  const low = add(hip, polar(lo, -0.015));
  const top = add(chest, polar(up, 0.012));
  // [centre, spine angle, front half-width, back half-width]
  const rows: [Vec, number, number, number][] = front
    ? [
        [low, lo, 0.072, 0.072],
        [add(hip, polar(lo, 0.045)), lo, 0.076, 0.076],
        [waist, mid, 0.058, 0.058],
        [rib, up, 0.088, 0.088],
        [add(chest, polar(up, -0.012)), up, 0.102, 0.102],
        [top, up, 0.06, 0.06],
      ]
    : [
        [low, lo, 0.046, 0.05],
        [add(hip, polar(lo, 0.045)), lo, 0.047, 0.06],
        [waist, mid, 0.043, 0.04],
        [rib, up, 0.07, 0.058],
        [add(chest, polar(up, -0.012)), up, 0.05, 0.053],
        [top, up, 0.028, 0.03],
      ];
  const frontSide = rows.map(([c, a, w]) => add(c, polar(a - 90, w)));
  const backSide = rows.map(([c, a, , w]) => add(c, polar(a + 90, w)));
  const body = smooth([add(hip, polar(lo, -0.04)), ...frontSide, add(chest, polar(up, 0.03)), ...backSide.reverse()]);
  const seamA = add(waist, polar(up - 90, front ? 0.055 : 0.04));
  const seamB = add(waist, polar(up + 90, front ? 0.055 : 0.038));
  const seamC = add(waist, polar(up, 0.022));
  return { body, seam: `M${at(seamA)} Q${at(seamC)} ${at(seamB)}` };
}

function headShape(sk: Skeleton, cls: string): ReactNode {
  const { head, headAngle, chest } = sk;
  const front = sk.view === 'front';
  const forward = headAngle - 90;
  const deg = 90 - headAngle;
  const neck = <path key="neck" className={cls} d={capsule(add(chest, polar(headAngle, -0.005)), add(head, polar(headAngle, -0.025)), 0.028, 0.024)} />;
  const skull = <ellipse key="skull" className={cls} cx={f(head.x)} cy={f(-head.y)} rx={L.head * (front ? 0.82 : 0.86)} ry={L.head} transform={`rotate(${f(deg)} ${f(head.x)} ${f(-head.y)})`} />;
  if (front) return [neck, skull];
  // A jaw and a short sight line give the head a facing direction.
  const jaw = <path key="jaw" className={cls} d={capsule(add(head, polar(headAngle, -0.015)), add(add(head, polar(forward, 0.034)), polar(headAngle, -0.034)), 0.038, 0.017)} />;
  const eye = add(add(head, polar(forward, 0.022)), polar(headAngle, 0.006));
  const visor = <path key="visor" className={styles.seam} style={{ strokeWidth: '1.6px', opacity: 0.8 }} d={`M${at(eye)} L${at(add(eye, polar(forward, 0.026)))}`} />;
  return [neck, jaw, skull, visor];
}

function armShape(limb: LimbJoints, cls: string, accent: string | undefined, key: string): ReactNode {
  const { root, mid, end, angle } = limb;
  const wrist = add(end, polar(angle, -0.022));
  const tip = add(end, polar(angle, 0.016));
  const c = accent ? `${cls} ${accent}` : cls;
  // The forearm stops at the wrist; the hand is its own small shape around the grip.
  const short = dist(mid, wrist) < 0.02 ? end : wrist;
  return (
    <g key={key}>
      <path className={c} d={capsule(root, mid, 0.04, 0.026)} />
      <path className={c} d={capsule(mid, short, 0.029, 0.017)} />
      <path className={cls} d={capsule(short, tip, 0.019, 0.022)} />
    </g>
  );
}

function legShape(limb: LimbJoints, cls: string, accent: string | undefined, key: string): ReactNode {
  const { root, mid, end, angle } = limb;
  const c = accent ? `${cls} ${accent}` : cls;
  const heel = add(end, polar(angle + 180, 0.02));
  const toe = add(end, polar(angle, L.foot - 0.012));
  return (
    <g key={key}>
      <path className={c} d={capsule(root, mid, 0.058, 0.034)} />
      <path className={c} d={capsule(mid, end, 0.038, 0.02)} />
      <path className={cls} d={capsule(heel, toe, 0.025, 0.014)} />
    </g>
  );
}

// ───────────────────────────────────────────────────────────── a still picture

function Floor({ x, size, travel, t }: { x: number; size: number; travel: number; t: number }): ReactNode {
  // Whole tick periods per loop, and even ticks while moving, so the wrap is invisible.
  const shift = (Math.round(travel * 10) / 10) * t;
  const ticks: ReactNode[] = [];
  const step = 0.1;
  for (let n = Math.floor((x + shift) / step); n * step - shift < x + size; n++) {
    const tx = n * step - shift;
    const long = travel === 0 && ((n % 5) + 5) % 5 === 0;
    ticks.push(<line key={n} className={styles.tick} x1={f(tx)} y1={0} x2={f(tx - 0.012)} y2={long ? 0.034 : 0.018} />);
  }
  return (
    <g>
      <line className={styles.floor} x1={f(x)} y1={0} x2={f(x + size)} y2={0} />
      {ticks}
    </g>
  );
}

interface SceneProps {
  def: DemoDef;
  t: number;
  size: number;
  label: string;
  className?: string;
  svgRef?: Ref<SVGSVGElement>;
}

function Scene({ def, t, size, label, className, svgRef }: SceneProps): ReactNode {
  const box = useMemo(() => frameDemo(def), [def]);
  const sk = sampleDemo(def, t);
  const props = renderProps(def.props, sk, t);
  const front = sk.view === 'front';
  const has = (...names: string[]): boolean => def.accent.some((a) => names.includes(a));
  const armNear = has('arms', 'armN') ? styles.working : undefined;
  const armFar = has('arms') ? (front ? styles.working : styles.workingFar) : undefined;
  const legNear = has('legs', 'legN') ? styles.working : undefined;
  const legFar = has('legs') ? (front ? styles.working : styles.workingFar) : undefined;
  const near = styles.near ?? '';
  const far = front ? near : (styles.far ?? '');
  // Side view: nudge the far side so it peeks out without lifting it off the floor.
  const farShift = front ? undefined : 'translate(0.022 0)';
  const torso = torsoPaths(sk);
  const dots: Vec[] = [];
  if (has('arms', 'armN')) dots.push(sk.armN.mid);
  if (has('legs', 'legN')) dots.push(sk.legN.mid);
  if (has('torso')) dots.push(sk.waist);
  if (front && has('arms')) dots.push(sk.armF.mid);
  if (front && has('legs')) dots.push(sk.legF.mid);

  const torsoNode = (
    <g>
      <path className={has('torso') ? `${near} ${def.accent.length > 1 ? styles.workingCore : styles.working}` : near} d={torso.body} />
      <path className={styles.seam} d={torso.seam} />
    </g>
  );
  // Hands pressed over the head (handstand, skull crusher) read best with the near arm on top.
  return (
    <svg ref={svgRef} className={className ? `${styles.figure} ${className}` : styles.figure} width={size} height={size} viewBox={`${f(box.x)} ${f(-box.y - box.size)} ${f(box.size)} ${f(box.size)}`} role="img" aria-label={label}>
      <g transform={def.slope ? `rotate(${-def.slope} 0 0)` : undefined}>
        {def.floor === false ? null : <Floor x={box.x - 0.2} size={box.size + 0.4} travel={def.travel ?? 0} t={t} />}
        {props.back}
        <g transform={farShift}>
          {legShape(sk.legF, far, legFar, 'legF')}
          {front ? null : armShape(sk.armF, far, armFar, 'armF')}
          {props.far}
        </g>
        {front ? legShape(sk.legN, near, legNear, 'legN') : null}
        {torsoNode}
        {headShape(sk, near)}
        {front ? armShape(sk.armF, far, armFar, 'armF') : legShape(sk.legN, near, legNear, 'legN')}
        {armShape(sk.armN, near, armNear, 'armN')}
        {props.front}
        {dots.map((d, i) => (
          <circle key={i} className={styles.joint} cx={f(d.x)} cy={f(-d.y)} r={0.011} />
        ))}
      </g>
    </svg>
  );
}

// ───────────────────────────────────────────────────────────── public components

function subscribeMotion(onChange: () => void): () => void {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-reduced-motion'] });
  return () => {
    query.removeEventListener('change', onChange);
    observer.disconnect();
  };
}

const readMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reducedMotion === 'true';

function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, readMotion, () => false);
}

const describe = (id: string): string => `Demonstration of ${findExercise(id)?.name ?? id.replace(/-/g, ' ')}`;

export interface ExerciseDemoProps {
  /** Exercise id. Unknown ids show a neutral standing figure. */
  id: string;
  size?: number;
  playing?: boolean;
  speed?: number;
  className?: string;
  /** Accessible name; defaults to one built from the id. */
  label?: string;
}

export function ExerciseDemo({ id, size = 220, playing = true, speed = 1, className, label }: ExerciseDemoProps): ReactNode {
  const def = demoFor(id);
  const reduced = useReducedMotion();
  const ref = useRef<SVGSVGElement>(null);
  const [visible, setVisible] = useState(true);
  const [clock, setClock] = useState({ id, t: 0 });
  const t = clock.id === id ? clock.t : 0;

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const running = playing && visible && !reduced && def.keys.length > 1;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number): void => {
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      setClock((c) => ({ id, t: ((c.id === id ? c.t : 0) + (dt * speed) / def.duration) % 1 }));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running, speed, def, id]);

  return <Scene svgRef={ref} def={def} t={reduced ? def.still : t} size={size} label={label ?? describe(id)} className={className} />;
}

export interface DemoFrameProps {
  id?: string;
  def?: DemoDef;
  /** Loop position 0..1; omitted = the most informative pose. */
  t?: number;
  size?: number;
  className?: string;
  label?: string;
}

/** One still frame. */
export function DemoFrame({ id = '', def, t, size = 220, className, label }: DemoFrameProps): ReactNode {
  const demo = def ?? demoFor(id);
  return <Scene def={demo} t={t ?? demo.still} size={size} label={label ?? describe(id || 'exercise')} className={className} />;
}
