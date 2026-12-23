/**
 * A front-view mannequin whose proportions follow body fat and muscle. It is a drawing aid, not a
 * prediction of how a specific person will look: it shows direction and scale of change.
 */
import { useId, useMemo } from 'react';
import type { Sex } from '@/engine';
import styles from './BodyFigure.module.css';

export interface FigureInput {
  sex: Sex;
  bodyFatPct: number;
  /** Normalised fat-free mass index. */
  ffmi: number;
}

interface Shape {
  torso: string;
  legs: string[];
  arms: string[];
  head: string;
  /** Half-widths, for annotations. */
  shoulder: number;
  waist: number;
  hip: number;
  waistY: number;
  /** 0 (soft) – 1 (very lean): how visible muscle definition is. */
  definition: number;
  muscle: number;
  female: boolean;
  chest: number;
}

const CX = 100;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const n = (v: number): string => v.toFixed(2);

type P = [number, number];

/** Closed Catmull-Rom spline through the points. */
function smooth(points: P[], tension = 6): string {
  const len = points.length;
  const at = (i: number): P => points[((i % len) + len) % len] as P;
  let d = `M${n(at(0)[0])} ${n(at(0)[1])}`;
  for (let i = 0; i < len; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += ` C${n(p1[0] + (p2[0] - p0[0]) / tension)} ${n(p1[1] + (p2[1] - p0[1]) / tension)} ${n(p2[0] - (p3[0] - p1[0]) / tension)} ${n(p2[1] - (p3[1] - p1[1]) / tension)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return `${d} Z`;
}

/** A limb as a smooth outline around a centre line with a half-width at each station. */
function limb(stations: Array<[number, number, number]>, side: 1 | -1): string {
  const outer: P[] = stations.map(([y, c, hw]) => [CX + side * (c + hw), y]);
  const inner: P[] = stations.map(([y, c, hw]) => [CX + side * Math.max(0.5, c - hw), y]).reverse() as P[];
  return smooth([...outer, ...inner], 5);
}

const ellipse = (cx: number, cy: number, rx: number, ry: number): string => `M${n(cx - rx)} ${n(cy)} a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0 a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0 Z`;

export function figureShape({ sex, bodyFatPct, ffmi }: FigureInput): Shape {
  const female = sex === 'female';
  // m: 0 = untrained frame, 1 = near the natural ceiling. f: 0 = very lean, 1 = high body fat.
  const m = clamp((ffmi - (female ? 14 : 17.5)) / 7.5, -0.1, 1.05);
  const f = clamp((bodyFatPct - (female ? 15 : 7)) / 28, 0, 1.35);
  const soft = f * f * 0.5 + f * 0.5;

  const neck = 8.2 + 2.6 * m + 1.8 * soft;
  const shoulder = (female ? 35.5 : 40.5) + (female ? 6 : 9.5) * m + 3.5 * soft;
  const chest = (female ? 28.5 : 31.5) + (female ? 3.5 : 6.5) * m + 6.5 * soft;
  const waistY = female ? 163 : 171;
  const waist = (female ? 20.5 : 24.5) + 2.2 * m + (female ? 15 : 19) * soft;
  const hip = (female ? 31.5 : 27.5) + 2 * m + (female ? 12 : 10.5) * soft;
  const belly = Math.max(0, soft - 0.45) * (female ? 5 : 8);

  const torsoRight: P[] = [
    [neck, 58],
    [neck + 0.8, 70],
    [neck + (shoulder - neck) * 0.5, 77 - 2.5 * m],
    [shoulder - 6, 83],
    [chest + 3.5, 100],
    [chest, 118],
    [(chest + waist) / 2 + 0.5 + belly * 0.4, 143],
    [waist + belly * 0.5, waistY],
    [(waist + hip) / 2 + (female ? 2 : 0.8) + belly, 188],
    [hip, 207],
    [hip - 1.5, 222],
    [hip * 0.45, 233],
  ];
  const torso = smooth([...torsoRight.map(([w, y]): P => [CX + w, y]), [CX, 236], ...torsoRight.map(([w, y]): P => [CX - w, y]).reverse()], 6);

  const thigh = (female ? 15.2 : 14.2) + 3.4 * m + (female ? 5.5 : 4.8) * soft;
  const knee = 8.6 + 0.9 * m + 1.8 * soft;
  const calf = 9.4 + 2.3 * m + 1.8 * soft;
  const ankle = 5.3 + 0.6 * soft;
  const hipC = hip / 2 + 0.6;
  const legStations: Array<[number, number, number]> = [
    [208, hipC, hip / 2],
    [226, hipC + 0.4, Math.max(thigh, hip / 2 - 0.6)],
    [252, hipC * 0.86 + 2.6, thigh],
    [288, 17.2 + soft, thigh * 0.78],
    [318, 15.8 + soft * 0.6, knee],
    [344, 15.4 + soft * 0.5, calf],
    [378, 14.3, (calf + ankle) / 2 - 0.6],
    [408, 13.6, ankle],
    [416, 13.6, ankle - 0.4],
  ];
  const legs = [1, -1].flatMap((side) => [limb(legStations, side as 1 | -1), ellipse(CX + side * 15.4, 424, 8.4, 5.4)]);

  const upper = 6.9 + 3.9 * m + 2.6 * soft;
  const fore = 5.6 + 2.3 * m + 1.4 * soft;
  const armC = shoulder - upper * 0.35 + 1.5;
  const flare = 2 + 2.5 * m + 3.5 * soft;
  const armStations: Array<[number, number, number]> = [
    [83, armC - 3, upper * 0.95],
    [96, armC - 0.5, upper + 1.6 + 1.4 * m],
    [124, armC + flare * 0.5, upper],
    [154, armC + flare, upper * 0.78],
    [164, armC + flare + 0.6, fore * 1.04],
    [184, armC + flare + 2.2, fore],
    [214, armC + flare + 3.4, 4.3 + 0.5 * soft],
    [222, armC + flare + 3.6, 4.1 + 0.4 * soft],
  ];
  const arms = [1, -1].flatMap((side) => [limb(armStations, side as 1 | -1), ellipse(CX + side * (armC + flare + 4.4), 234, 5.2, 9.5)]);

  const head = ellipse(CX, 37, 16.2 + 0.9 * soft, 21);
  return { torso, legs, arms, head, shoulder, waist, hip, waistY, chest, definition: clamp(1 - f * 1.9, 0, 1), muscle: clamp(m, 0, 1), female };
}

function Definition({ shape }: { shape: Shape }) {
  const { definition: d, muscle: m, female, chest, waist, waistY, hip } = shape;
  const strong = d * (0.35 + 0.65 * m);
  const line = (opacity: number) => ({ fill: 'none', stroke: 'var(--figure-ink)', strokeLinecap: 'round' as const, strokeWidth: 1.15, opacity: clamp(opacity, 0, 0.85) });
  const absTop = 124;
  const absBottom = waistY + 18;
  const absW = Math.min(9.5, waist * 0.36);
  const rows = [0.3, 0.55, 0.8].map((t) => absTop + (absBottom - absTop) * t - 4);
  return (
    <g aria-hidden>
      {/* collarbones */}
      <path d={`M${CX - 4} 79 Q${CX - 14} 80 ${CX - 24} 76 M${CX + 4} 79 Q${CX + 14} 80 ${CX + 24} 76`} {...line(0.2 + d * 0.5)} />
      {/* chest */}
      {female ? (
        <path d={`M${CX - chest * 0.78} 112 Q${CX - chest * 0.45} 124 ${CX - 2.5} 114 M${CX + chest * 0.78} 112 Q${CX + chest * 0.45} 124 ${CX + 2.5} 114`} {...line(0.32)} />
      ) : (
        <path d={`M${CX - chest * 0.86} 106 Q${CX - chest * 0.5} ${117 + m * 3} ${CX - 1.5} 113 M${CX + chest * 0.86} 106 Q${CX + chest * 0.5} ${117 + m * 3} ${CX + 1.5} 113`} {...line(0.22 + m * 0.45 + d * 0.15)} />
      )}
      <path d={`M${CX} 88 V${113}`} {...line(0.1 + strong * 0.4)} />
      {/* abdominals */}
      <path d={`M${CX} ${absTop} V${absBottom}`} {...line(strong * 0.8)} />
      {rows.map((y) => (
        <path key={y} d={`M${CX - absW} ${y} Q${CX} ${y + 1.6} ${CX + absW} ${y}`} {...line(strong * 0.75)} />
      ))}
      <path d={`M${CX - absW - 1} ${absTop + 2} Q${CX - absW - 3} ${waistY} ${CX - absW + 2} ${absBottom} M${CX + absW + 1} ${absTop + 2} Q${CX + absW + 3} ${waistY} ${CX + absW - 2} ${absBottom}`} {...line(strong * 0.45)} />
      {/* soft belly line when definition is gone */}
      <path d={`M${CX - waist * 0.55} ${waistY + 20} Q${CX} ${waistY + 27} ${CX + waist * 0.55} ${waistY + 20}`} {...line((1 - d) * 0.38 - 0.12)} />
      <circle cx={CX} cy={waistY + 10} r={1.1} fill="var(--figure-ink)" opacity={0.45} />
      {/* hip lines */}
      <path d={`M${CX - hip * 0.82} 200 Q${CX - hip * 0.4} 222 ${CX - 4} 231 M${CX + hip * 0.82} 200 Q${CX + hip * 0.4} 222 ${CX + 4} 231`} {...line(0.14 + d * 0.5)} />
      {/* quads and knees */}
      <path d={`M${CX - 19} 250 Q${CX - 15.5} 284 ${CX - 15} 304 M${CX + 19} 250 Q${CX + 15.5} 284 ${CX + 15} 304`} {...line(strong * 0.55)} />
      <path d={`M${CX - 20} 316 Q${CX - 15.5} 322 ${CX - 11} 316 M${CX + 20} 316 Q${CX + 15.5} 322 ${CX + 11} 316`} {...line(0.3)} />
      {/* shoulders and arms */}
      <path d={`M${CX - shape.shoulder + 4} 100 Q${CX - shape.shoulder + 9} 108 ${CX - shape.shoulder + 13} 100 M${CX + shape.shoulder - 4} 100 Q${CX + shape.shoulder - 9} 108 ${CX + shape.shoulder - 13} 100`} {...line(0.12 + strong * 0.5)} />
    </g>
  );
}

function Body({ shape, className }: { shape: Shape; className?: string }) {
  return (
    <g className={className}>
      {shape.legs.map((d, i) => (
        <path key={`l${i}`} d={d} />
      ))}
      {shape.arms.map((d, i) => (
        <path key={`a${i}`} d={d} />
      ))}
      <path d={shape.torso} />
      <path d={shape.head} />
    </g>
  );
}

export interface BodyFigureProps {
  current: FigureInput;
  /** Drawn as a volt outline over the current body. */
  target?: FigureInput;
  /** Rendered height in px; width follows the 5:11 drawing. */
  height?: number;
  /** Show measurement ticks at shoulders, waist and hips. */
  annotate?: boolean;
  /** Use the goal colours for the body itself (a "goal" figure shown on its own). */
  tone?: 'bone' | 'volt';
  label?: string;
  className?: string;
}

export function BodyFigure({ current, target, height = 300, annotate, tone = 'bone', label, className }: BodyFigureProps) {
  const id = useId().replace(/:/g, '');
  const shape = useMemo(() => figureShape(current), [current.sex, current.bodyFatPct, current.ffmi]);
  const goal = useMemo(() => (target ? figureShape(target) : null), [target?.sex, target?.bodyFatPct, target?.ffmi]);
  const marks: Array<[string, number, number]> = [
    ['SHOULDERS', 86, shape.shoulder + 6],
    ['WAIST', shape.waistY, shape.waist],
    ['HIPS', 207, shape.hip],
  ];
  return (
    <svg className={[styles.figure, tone === 'volt' ? styles.volt : '', className ?? ''].join(' ')} viewBox="0 0 200 440" height={height} width={(height * 200) / 440} role="img" aria-label={label ?? 'Body figure'}>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--figure-top)" />
          <stop offset="1" stopColor="var(--figure-bottom)" />
        </linearGradient>
        {/* Turns a filled silhouette into its outline, so overlapping parts read as one body. */}
        <filter id={`${id}-outline`} x="-10%" y="-5%" width="120%" height="110%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="halo" />
          <feMorphology in="SourceAlpha" operator="dilate" radius="1.5" result="wide" />
          <feComposite in="halo" in2="SourceAlpha" operator="out" result="haloRing" />
          <feFlood floodColor="var(--bg)" floodOpacity="0.75" />
          <feComposite in2="haloRing" operator="in" result="haloPaint" />
          <feComposite in="wide" in2="SourceAlpha" operator="out" result="ring" />
          <feFlood floodColor="var(--volt)" />
          <feComposite in2="ring" operator="in" result="ringPaint" />
          <feMerge>
            <feMergeNode in="haloPaint" />
            <feMergeNode in="ringPaint" />
          </feMerge>
        </filter>
      </defs>
      {/* ground line with ticks */}
      <g className={styles.ground} aria-hidden>
        <path d="M22 431.5 H178" />
        {[40, 70, 100, 130, 160].map((x) => (
          <path key={x} d={`M${x} 431.5 v4`} />
        ))}
      </g>
      <g fill={`url(#${id}-fill)`}>
        <Body shape={shape} className={styles.body} />
      </g>
      <Definition shape={shape} />
      {goal && (
        <g filter={`url(#${id}-outline)`} className={styles.goal}>
          <Body shape={goal} />
        </g>
      )}
      {annotate && (
        <g className={styles.marks} aria-hidden>
          {marks.map(([name, y, half]) => (
            <g key={name}>
              <path d={`M${CX + half + 3} ${y} H186 M186 ${y - 3} v6`} />
              <text x={186} y={y - 6} textAnchor="end">
                {name}
              </text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
