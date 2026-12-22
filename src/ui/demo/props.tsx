/**
 * Equipment in thin technical line style. Everything is drawn in SVG space (y flipped from the rig).
 * `back` sits behind the figure, `far` between the far limbs and the torso, `front` over the figure.
 */
import type { ReactNode } from 'react';
import { add, anchorPoint, polar, v, type Anchor, type Prop, type Skeleton, type Vec } from './rig';
import styles from './ExerciseDemo.module.css';

export interface PropLayers {
  back: ReactNode[];
  far: ReactNode[];
  front: ReactNode[];
}

const X = (p: Vec): number => p.x;
const Y = (p: Vec): number => -p.y;
const pt = (p: Vec): string => `${X(p).toFixed(4)},${Y(p).toFixed(4)}`;

function seg(a: Vec, b: Vec, cls: string | undefined, key: string): ReactNode {
  return <line key={key} className={cls} x1={X(a)} y1={Y(a)} x2={X(b)} y2={Y(b)} />;
}

function ring(c: Vec, r: number, cls: string | undefined, key: string): ReactNode {
  return <circle key={key} className={cls} cx={X(c)} cy={Y(c)} r={r} />;
}

function poly(points: Vec[], cls: string | undefined, key: string): ReactNode {
  return <polygon key={key} className={cls} points={points.map(pt).join(' ')} />;
}

/** A rectangle centred on c, long side along `deg`. */
function slab(c: Vec, deg: number, len: number, thick: number, cls: string | undefined, key: string): ReactNode {
  const a = polar(deg, len / 2);
  const n = polar(deg + 90, thick / 2);
  return poly(
    [add(add(c, a), n), add(add(c, a), v(-n.x, -n.y)), add(add(c, v(-a.x, -a.y)), v(-n.x, -n.y)), add(add(c, v(-a.x, -a.y)), n)],
    cls,
    key,
  );
}

function offset(p: Vec, off?: [number, number]): Vec {
  return off ? add(p, v(off[0], off[1])) : p;
}

/** 'hands' and 'ankles' mean one implement each side. */
function eachSide(sk: Skeleton, at: Anchor): { p: Vec; far: boolean; arm: number }[] {
  if (at === 'hands') {
    return [
      { p: sk.armF.end, far: sk.view === 'side', arm: sk.armF.angle },
      { p: sk.armN.end, far: false, arm: sk.armN.angle },
    ];
  }
  const arm = at === 'handF' ? sk.armF.angle : sk.armN.angle;
  return [{ p: anchorPoint(sk, at), far: at === 'handF' && sk.view === 'side', arm }];
}

export function renderProps(props: readonly Prop[], sk: Skeleton, t: number): PropLayers {
  const out: PropLayers = { back: [], far: [], front: [] };
  props.forEach((p, i) => {
    const key = `${p.k}-${i}`;
    switch (p.k) {
      case 'barbell': {
        const r = p.r ?? 0.11;
        if (sk.view === 'front') {
          const l = sk.armF.end;
          const rr = sk.armN.end;
          const anchored = p.at === 'hands' ? null : offset(anchorPoint(sk, p.at), p.off);
          const c = anchored ?? v((l.x + rr.x) / 2, (l.y + rr.y) / 2);
          const half = Math.max(0.3, Math.abs(rr.x - l.x) / 2 + 0.1);
          out.front.push(seg(v(c.x - half - 0.07, c.y), v(c.x + half + 0.07, c.y), styles.bar, key));
          for (const s of [-1, 1]) out.front.push(slab(v(c.x + s * half, c.y), 90, r * 2, 0.04, styles.plate, `${key}-${s}`));
        } else {
          const c = offset(anchorPoint(sk, p.at), p.off);
          out.front.push(ring(c, r, styles.plate, key), ring(c, r * 0.68, styles.thin, `${key}-i`), ring(c, 0.016, styles.solid, `${key}-h`));
        }
        break;
      }
      case 'dumbbell': {
        eachSide(sk, p.at).forEach((h, j) => {
          const layer = h.far ? out.far : out.front;
          const c = offset(h.p, p.off);
          const rot = p.rot === 'arm' ? h.arm + 90 : p.rot;
          if (rot === undefined) {
            // Seen end-on.
            layer.push(ring(c, 0.044, styles.weight, `${key}-${j}`), ring(c, 0.014, styles.solid, `${key}-${j}h`));
          } else {
            layer.push(seg(add(c, polar(rot, -0.05)), add(c, polar(rot, 0.05)), styles.bar, `${key}-${j}b`));
            for (const s of [-1, 1]) layer.push(slab(add(c, polar(rot, 0.052 * s)), rot + 90, 0.07, 0.028, styles.weight, `${key}-${j}${s}`));
          }
        });
        break;
      }
      case 'kettlebell': {
        eachSide(sk, p.at).forEach((h, j) => {
          const layer = h.far ? out.far : out.front;
          const dir = p.hang === 'arm' ? h.arm : (p.hang ?? -90);
          const c = offset(h.p, p.off);
          const body = add(c, polar(dir, 0.072));
          layer.push(
            <path
              key={`${key}-${j}h`}
              className={styles.bar}
              fill="none"
              d={`M${pt(add(body, polar(dir + 140, 0.045)))} Q${pt(add(c, polar(dir + 180, 0.035)))} ${pt(add(body, polar(dir - 140, 0.045)))}`}
            />,
            ring(body, 0.052, styles.weight, `${key}-${j}`),
          );
        });
        break;
      }
      case 'bottle': {
        eachSide(sk, p.at).forEach((h, j) => {
          const layer = h.far ? out.far : out.front;
          layer.push(slab(add(h.p, v(0, -0.02)), 90, 0.1, 0.042, styles.weight, `${key}-${j}`), slab(add(h.p, v(0, 0.04)), 90, 0.022, 0.02, styles.weight, `${key}-${j}c`));
        });
        break;
      }
      case 'bag': {
        let c = anchorPoint(sk, p.at);
        const off = p.off ?? [0, 0];
        c = p.body ? add(c, add(polar(sk.upperAngle - 90, off[0]), polar(sk.upperAngle, off[1]))) : offset(c, p.off);
        const deg = p.body ? sk.upperAngle : 90;
        (p.body && off[0] < 0 ? out.far : out.front).push(slab(c, deg, 0.17, 0.11, styles.weight, key), slab(c, deg, 0.09, 0.07, styles.thin, `${key}-i`));
        break;
      }
      case 'roller': {
        const c = offset(anchorPoint(sk, p.at), p.off);
        out.front.push(ring(c, p.r ?? 0.035, styles.weight, key), ring(c, 0.008, styles.solid, `${key}-h`));
        break;
      }
      case 'pad': {
        const a = v(p.x1, p.y1);
        const b = v(p.x2, p.y2);
        const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const mid = v((a.x + b.x) / 2, (a.y + b.y) / 2);
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const under = v(Math.sin((deg * Math.PI) / 180) * 0.017, -Math.cos((deg * Math.PI) / 180) * 0.017);
        const c = deg > 90 || deg < -90 ? add(mid, v(-under.x, -under.y)) : add(mid, under);
        out.back.push(slab(c, deg, len, 0.034, styles.pad, key));
        if (p.legs !== false) {
          for (const u of [0.15, 0.85]) {
            const x = p.x1 + (p.x2 - p.x1) * u;
            const y = p.y1 + (p.y2 - p.y1) * u - 0.034;
            out.back.push(seg(v(x, y), v(x, 0), styles.frame, `${key}-l${u}`), seg(v(x - 0.035, 0), v(x + 0.035, 0), styles.frame, `${key}-f${u}`));
          }
        }
        break;
      }
      case 'box':
        out.back.push(
          poly([v(p.x - p.w / 2, p.h), v(p.x + p.w / 2, p.h), v(p.x + p.w / 2, 0), v(p.x - p.w / 2, 0)], styles.pad, key),
          seg(v(p.x - p.w / 2, p.h - 0.035), v(p.x + p.w / 2, p.h - 0.035), styles.thin, `${key}-t`),
        );
        break;
      case 'wall': {
        const h = p.h ?? 1.3;
        out.back.push(seg(v(p.x, 0), v(p.x, h), styles.frame, key));
        // Hatching on the side away from the figure.
        const dir = p.x > 0 ? 1 : -1;
        for (let y = 0.06; y < h; y += 0.09) out.back.push(seg(v(p.x, y), v(p.x + dir * 0.04, y + 0.04), styles.thin, `${key}-${y.toFixed(2)}`));
        break;
      }
      case 'bar': {
        const c = v(p.x, p.y);
        if (sk.view === 'front') {
          out.back.push(seg(v(p.x - 0.42, p.y), v(p.x + 0.42, p.y), styles.bar, key));
          for (const s of [-1, 1]) out.back.push(seg(v(p.x + s * 0.42, p.y + 0.04), v(p.x + s * 0.42, 0), styles.frame, `${key}-${s}`));
        } else {
          out.back.push(seg(v(p.x + 0.17, 0), v(p.x + 0.17, p.y + 0.05), styles.frame, `${key}-p`), seg(v(p.x + 0.17, p.y), c, styles.frame, `${key}-a`));
          out.front.push(ring(c, 0.017, styles.weight, key));
        }
        break;
      }
      case 'dipbar':
        out.back.push(seg(v(p.x - 0.14, p.y), v(p.x + 0.14, p.y), styles.bar, key), seg(v(p.x + 0.12, p.y), v(p.x + 0.12, 0), styles.frame, `${key}-p`), seg(v(p.x + 0.05, 0), v(p.x + 0.19, 0), styles.frame, `${key}-f`));
        out.front.push(ring(v(p.x, p.y), 0.015, styles.weight, `${key}-g`));
        break;
      case 'rings':
        eachSide(sk, p.at).forEach((h, j) => {
          const layer = h.far ? out.far : out.front;
          out.back.push(seg(v(p.x + (h.far ? -0.03 : 0), p.y), add(h.p, v(0, 0.04)), styles.strap, `${key}-s${j}`));
          layer.push(ring(h.p, 0.04, styles.hoop, `${key}-${j}`));
        });
        out.back.push(seg(v(p.x - 0.12, p.y), v(p.x + 0.12, p.y), styles.frame, `${key}-top`));
        break;
      case 'cable': {
        const from = v(p.from[0], p.from[1]);
        const to = anchorPoint(sk, p.to);
        const away = from.x >= to.x ? 1 : -1;
        const sx = from.x + away * 0.07;
        out.back.push(seg(v(sx, 0), v(sx, Math.max(from.y, 0.5) + 0.04), styles.frame, `${key}-post`), seg(v(sx, from.y), from, styles.frame, `${key}-arm`));
        if (p.stack !== false) for (let k = 0; k < 5; k++) out.back.push(slab(v(sx, 0.07 + k * 0.038), 0, 0.09, 0.028, styles.pad, `${key}-st${k}`));
        out.front.push(seg(from, to, styles.cable, key), ring(from, 0.022, styles.weight, `${key}-pl`), ring(to, 0.014, styles.solid, `${key}-g`));
        break;
      }
      case 'band': {
        const a = anchorPoint(sk, p.from);
        const b = anchorPoint(sk, p.to);
        out.front.push(seg(a, b, styles.band, key));
        if (Array.isArray(p.from)) out.front.push(ring(a, 0.012, styles.solid, `${key}-a`));
        if (Array.isArray(p.to)) out.front.push(ring(b, 0.012, styles.solid, `${key}-b`));
        break;
      }
      case 'lever': {
        const from = v(p.from[0], p.from[1]);
        const to = anchorPoint(sk, p.to);
        out.back.push(seg(from, to, styles.frame, key), ring(from, 0.014, styles.weight, `${key}-p`));
        out.front.push(ring(to, 0.02, styles.weight, `${key}-h`));
        break;
      }
      case 'line': {
        const points: Vec[] = [];
        for (let k = 0; k + 1 < p.pts.length; k += 2) points.push(v(p.pts[k] ?? 0, p.pts[k + 1] ?? 0));
        out.back.push(<polyline key={key} className={p.strong ? styles.bar : styles.frame} fill="none" points={points.map(pt).join(' ')} />);
        break;
      }
      case 'wheel':
        out.back.push(ring(v(p.x, p.y), p.r, styles.wheel, key), ring(v(p.x, p.y), p.r * 0.82, styles.thin, `${key}-i`), ring(v(p.x, p.y), 0.015, styles.solid, `${key}-h`));
        break;
      case 'rope': {
        // The rope turns once per loop: overhead at t = 0, under the feet at t = 0.5.
        const a = t * Math.PI * 2;
        const apex = v(0.38 * Math.sin(a), 0.53 + 0.545 * Math.cos(a));
        for (const [j, hand, layer] of [
          [0, sk.armF.end, out.back],
          [1, sk.armN.end, out.front],
        ] as const) {
          const c = v(2 * apex.x - hand.x * 0.6, 2 * apex.y - hand.y);
          layer.push(<path key={`${key}-${j}`} className={styles.cable} fill="none" d={`M${pt(hand)} Q${pt(c)} ${pt(v(-hand.x * 0.4, hand.y))}`} />);
        }
        break;
      }
      case 'water': {
        let d = `M${pt(v(-1.2, p.y))}`;
        const phase = (t % 1) * 0.2;
        for (let x = -1.2 - phase; x < 1.4; x += 0.2) d += ` M${pt(v(x, p.y))} q0.05,-0.022 0.1,0 q0.05,0.022 0.1,0`;
        out.front.push(<path key={key} className={styles.water} fill="none" d={d} />);
        break;
      }
    }
  });
  return out;
}
