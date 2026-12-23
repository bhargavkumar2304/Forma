/**
 * Small hand-written SVG charts. The viewBox follows the measured width of the box the chart sits in,
 * so type and hairlines keep their real size on a phone and on a desktop alike.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import s from './charts.module.css';

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  points: Array<{ x: number; y: number }>;
  style?: 'line' | 'dots' | 'dashed' | 'area';
}

/** Width of one mono micro character, for gutters and collision checks. */
const CHAR = 6.8;

function useWidth(fallback = 320): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => {
      // clientWidth ignores transforms (a sheet animating in), which is what we want.
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Round-numbered gridlines: the finest step that draws no more than four of them. */
function niceTicks(min: number, max: number): { ticks: number[]; decimals: number } {
  const power = 10 ** Math.floor(Math.log10((max - min) / 4));
  const count = (step: number): number => Math.floor(max / step + 1e-6) - Math.ceil(min / step - 1e-6) + 1;
  const step = ([1, 2, 2.5, 5, 10, 20, 25].find((m) => count(m * power) <= 4) ?? 50) * power;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step - 1e-6) * step; v <= max + step * 1e-6; v += step) ticks.push(Number(v.toFixed(6)));
  const whole = (n: number): boolean => Math.abs(n - Math.round(n)) < 1e-6;
  return { ticks, decimals: whole(step) ? 0 : whole(step * 10) ? 1 : 2 };
}

const fmt = (v: number): string => String(Math.round(v * 10) / 10);

export function LineChart({ series, height = 180, yUnit, xLabels = [], markers = [], ariaLabel }: { series: LineSeries[]; height?: number; yUnit?: string; xLabels?: Array<{ x: number; label: string }>; markers?: Array<{ y: number; label: string; color?: string }>; ariaLabel: string }) {
  const [ref, width] = useWidth();
  const points = series.flatMap((l) => l.points);

  let body = null;
  if (points.length > 0) {
    const xs = points.map((p) => p.x);
    const ys = [...points.map((p) => p.y), ...markers.map((m) => m.y)];
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = hi > lo ? (hi - lo) * 0.12 : Math.max(1, Math.abs(hi) * 0.05);
    const y0 = lo >= 0 ? Math.max(0, lo - pad) : lo - pad;
    const y1 = hi + pad;
    const { ticks, decimals } = niceTicks(y0, y1);
    const tickText = ticks.map((t) => t.toFixed(decimals));
    const left = Math.ceil(Math.max(2, ...tickText.map((t) => t.length)) * CHAR) + 6;
    const right = 8;
    const top = 20;
    const bottom = xLabels.length > 0 ? 20 : 6;
    const plotW = Math.max(10, width - left - right);
    const plotH = Math.max(10, height - top - bottom);
    const px = (x: number): number => left + (x1 === x0 ? plotW / 2 : ((x - x0) / (x1 - x0)) * plotW);
    const py = (y: number): number => top + (1 - (y - y0) / (y1 - y0)) * plotH;
    const path = (pts: LineSeries['points']): string => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(' ');

    const main = series.find((l) => (l.style ?? 'line') === 'line' && l.points.length > 0);
    const end = main?.points.at(-1);
    const endText = end ? `${fmt(end.y)}${yUnit ? ` ${yUnit}` : ''}` : '';
    const endW = endText.length * CHAR;

    // Keep only the x labels that fit without touching each other.
    let used = -Infinity;
    const labels = xLabels
      .filter((l) => l.x >= x0 && l.x <= x1)
      .flatMap((l) => {
        const w = l.label.length * CHAR;
        const at = Math.min(width - w, Math.max(0, px(l.x) - w / 2));
        if (at < used + 8) return [];
        used = at + w;
        return [{ ...l, at }];
      });

    body = (
      <>
        {ticks.map((t, i) => (
          <g key={t}>
            <line className={s.grid} x1={left} x2={width - right} y1={py(t)} y2={py(t)} />
            <text className={s.tick} x={left - 6} y={py(t) + 3.5} textAnchor="end">
              {tickText[i]}
            </text>
          </g>
        ))}
        {yUnit && (
          <text className={s.tick} x={0} y={9}>
            {yUnit}
          </text>
        )}
        {markers.map((m) => (
          <g key={m.label} style={{ color: m.color ?? 'var(--volt)' }}>
            <line className={s.marker} x1={left} x2={width - right} y1={py(m.y)} y2={py(m.y)} />
            <text className={s.markerText} x={left + 4} y={py(m.y) - 5}>
              {m.label}
            </text>
          </g>
        ))}
        {series.map((l) => {
          if (l.points.length === 0) return null;
          const style = l.style ?? 'line';
          const first = l.points[0]!;
          const last = l.points[l.points.length - 1]!;
          if (style === 'dots' || l.points.length === 1) {
            const r = l.points.length === 1 ? 3.5 : l.points.length > 90 ? 1.4 : 2.2;
            return (
              <g key={l.id} style={{ fill: l.color }}>
                {l.points.map((p, i) => (
                  <circle key={i} cx={px(p.x)} cy={py(p.y)} r={r} />
                ))}
              </g>
            );
          }
          return (
            <g key={l.id}>
              {style === 'area' && <path d={`${path(l.points)} L${px(last.x)} ${top + plotH} L${px(first.x)} ${top + plotH} Z`} style={{ fill: l.color }} fillOpacity={0.12} />}
              <path className={style === 'dashed' ? s.dashed : s.line} d={path(l.points)} style={{ stroke: l.color }} />
            </g>
          );
        })}
        {main && end && (
          <g>
            <circle className={s.endDot} cx={px(end.x)} cy={py(end.y)} r={4} style={{ fill: main.color }} />
            <text className={s.endText} x={Math.min(width - endW / 2 - 2, Math.max(left + endW / 2, px(end.x)))} y={Math.max(11, py(end.y) - 10)} textAnchor="middle">
              {endText}
            </text>
          </g>
        )}
        {labels.map((l) => (
          <text key={l.x} className={s.tick} x={l.at} y={height - 5}>
            {l.label}
          </text>
        ))}
      </>
    );
  }

  return (
    <div ref={ref} className={s.box}>
      <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={ariaLabel}>
        {body ?? (
          <text className={s.tick} x={width / 2} y={height / 2} textAnchor="middle">
            No data yet
          </text>
        )}
      </svg>
    </div>
  );
}

export function BarChart({ bars, height = 150, target, ariaLabel }: { bars: Array<{ label: string; value: number; color?: string; highlight?: boolean }>; height?: number; target?: number; ariaLabel: string }) {
  const [ref, width] = useWidth();
  const top = 18;
  const bottom = 20;
  const plotH = height - top - bottom;
  const max = Math.max(1, target ?? 0, ...bars.map((b) => b.value)) * 1.08;
  const slot = width / Math.max(1, bars.length);
  const barW = Math.min(28, slot * 0.64);
  const widest = Math.max(0, ...bars.map((b) => b.label.length)) * CHAR + 6;
  const every = Math.max(1, Math.ceil(widest / slot));
  const py = (v: number): number => top + plotH - (v / max) * plotH;

  return (
    <div ref={ref} className={s.box}>
      <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={ariaLabel}>
        <line className={s.grid} x1={0} x2={width} y1={top + plotH + 0.5} y2={top + plotH + 0.5} />
        {bars.map((b, i) => {
          const cx = slot * i + slot / 2;
          const h = b.value > 0 ? Math.max(2, (b.value / max) * plotH) : 0;
          // Labels are thinned from the newest bar backwards, so the current one is always named.
          const named = (bars.length - 1 - i) % every === 0;
          return (
            <g key={i}>
              <rect x={cx - barW / 2} y={top + plotH - h} width={barW} height={h} rx={Math.min(3, h / 2)} style={{ fill: b.color ?? (b.highlight ? 'var(--volt)' : 'var(--line-2)') }} />
              {b.value > 0 && (
                <text className={b.highlight ? s.endText : s.tick} x={cx} y={top + plotH - h - 5} textAnchor="middle">
                  {fmt(b.value)}
                </text>
              )}
              {named && (
                <text className={b.highlight ? s.endText : s.tick} x={Math.min(width - (b.label.length * CHAR) / 2, Math.max((b.label.length * CHAR) / 2, cx))} y={height - 5} textAnchor="middle">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
        {target !== undefined && target > 0 && <line className={s.marker} x1={0} x2={width} y1={py(target)} y2={py(target)} style={{ color: 'var(--ink-dim)' }} />}
      </svg>
    </div>
  );
}

export function Radar({ axes, size = 240, ariaLabel }: { axes: Array<{ label: string; value: number }>; size?: number; ariaLabel: string }) {
  const [ref, width] = useWidth();
  const n = Math.max(3, axes.length);
  const cx = width / 2;
  const cy = size / 2;
  // Room for the longest label beside the widest spoke, and for two label lines above and below.
  const longest = Math.max(0, ...axes.map((a) => a.label.length)) * CHAR;
  const r = Math.max(30, Math.min(size / 2 - 38, (width / 2 - longest - 10) / 0.87));
  const angle = (i: number): number => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i: number, radius: number): [number, number] => [cx + Math.cos(angle(i)) * radius, cy + Math.sin(angle(i)) * radius];
  const polygon = (radius: (i: number) => number): string => axes.map((_, i) => at(i, radius(i)).map((v) => v.toFixed(1)).join(',')).join(' ');
  const reach = (i: number): number => (Math.max(0, Math.min(100, axes[i]?.value ?? 0)) / 100) * r;

  return (
    <div ref={ref} className={s.box}>
      <svg className={s.svg} viewBox={`0 0 ${width} ${size}`} height={size} role="img" aria-label={ariaLabel}>
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <polygon key={k} className={s.ring} points={polygon(() => r * k)} />
        ))}
        {axes.map((a, i) => {
          const [x, y] = at(i, r);
          return <line key={a.label} className={s.grid} x1={cx} y1={cy} x2={x} y2={y} />;
        })}
        <polygon className={s.shape} points={polygon(reach)} />
        {axes.map((a, i) => {
          const [x, y] = at(i, reach(i));
          return <circle key={a.label} cx={x} cy={y} r={2.5} style={{ fill: 'var(--volt)' }} />;
        })}
        {axes.map((a, i) => {
          const [x, y] = at(i, r + 12);
          const cos = Math.cos(angle(i));
          const sin = Math.sin(angle(i));
          const anchor = cos > 0.2 ? 'start' : cos < -0.2 ? 'end' : 'middle';
          const base = sin < -0.9 ? y - 13 : sin > 0.9 ? y + 8 : y - 2;
          return (
            <g key={a.label} textAnchor={anchor}>
              <text className={s.axis} x={x} y={base}>
                {a.label}
              </text>
              <text className={s.endText} x={x} y={base + 14}>
                {Math.round(a.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Sparkline({ values, color = 'var(--volt)', width = 72, height = 24 }: { values: number[]; color?: string; width?: number; height?: number }) {
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo;
  const px = (i: number): number => (values.length < 2 ? width / 2 : 3 + (i / (values.length - 1)) * (width - 6));
  const py = (v: number): number => (span > 0 ? height - 3 - ((v - lo) / span) * (height - 6) : height / 2);
  const last = values.at(-1);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      {values.length > 1 && <polyline className={s.line} points={values.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')} style={{ stroke: color }} />}
      {last !== undefined && <circle cx={px(values.length - 1)} cy={py(last)} r={2.5} style={{ fill: color }} />}
    </svg>
  );
}
