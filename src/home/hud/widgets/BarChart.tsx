import { useMemo, useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { barRects, ease, stage } from './widgetModel';

const W = 200;
const H = 150;
const GAP = 2;
/** the white gloss over the top of each bar */
const HI = 0.3;

/** Gel colours per series: lime, then sky. */
const GELS = [
  ['#8fe04a', '#45b417'],
  ['#7cc7ff', '#2a8fe6'],
] as const;

/**
 * Gel bars (vertical gradient plus a white top highlight 30% tall). Several series are
 * interleaved into groups. Boot: the bars grow from 0, left to right.
 */
export function BarChart({ series, name = 'flow', t, ref }: WidgetProps & { series: readonly (readonly number[])[]; name?: string }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const values = useMemo(() => {
    const len = Math.max(0, ...series.map((s) => s.length));
    return Array.from({ length: len }, (_, i) => series.map((s) => s[i] ?? 0)).flat();
  }, [series]);
  const full = useMemo(() => barRects(values, W, H, GAP), [values]);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    const bars = el.querySelectorAll('[data-bar]');
    const his = el.querySelectorAll('[data-hi]');
    const n = full.length;
    full.forEach((r, i) => {
      const k = ease(stage(v, (i / n) * 0.4, (i / n) * 0.4 + 0.6));
      const h = r.h * k;
      setAttr(bars[i], 'y', n2(H - h));
      setAttr(bars[i], 'height', n2(h));
      setAttr(his[i], 'y', n2(H - h));
      setAttr(his[i], 'height', n2(h * HI));
    });
  };

  useWidget(ref, t, apply);

  return (
    <div className="hud-widget hw-bars" data-widget={name} aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          {GELS.map(([a, b], i) => (
            <linearGradient key={i} id={`${id}-g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={a} />
              <stop offset="1" stopColor={b} />
            </linearGradient>
          ))}
          <linearGradient id={`${id}-hi`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        {[0.2, 0.4, 0.6, 0.8].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="#2a8fe6" strokeOpacity="0.18" vectorEffect="non-scaling-stroke" />
        ))}
        {full.map((r, i) => (
          <g key={i}>
            <rect data-bar="" x={n2(r.x)} width={n2(r.w)} y={H} height="0" rx="0.8" fill={`url(#${id}-g${i % series.length % GELS.length})`} />
            <rect data-hi="" x={n2(r.x + r.w * 0.12)} width={n2(r.w * 0.76)} y={H} height="0" rx="0.6" fill={`url(#${id}-hi)`} />
          </g>
        ))}
      </svg>
    </div>
  );
}
