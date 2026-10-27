import { useRef } from 'react';
import { n2, setAttr, useWidget, type WidgetProps } from './handle';
import { arcD, clamp01, ease, stage, AQUA, LIME, SKY } from './widgetModel';

const COLOURS = [AQUA, LIME, SKY];

/**
 * FORCE's dial: one concentric arc per reading (0..100 → its share of a turn), glossy,
 * with a white highlight. Boot: the arcs sweep in, outer first. Idle: they drift round.
 */
export function Dial({ values, t, ref }: WidgetProps & { values: readonly number[] }) {
  const root = useRef<SVGSVGElement>(null);
  const n = values.length;
  const ring = (i: number) => 40 - i * (30 / Math.max(1, n));

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    el.querySelectorAll('[data-ring]').forEach((g, i) => {
      const k = `${n2(ease(stage(v, i * 0.08, i * 0.08 + 0.6)))} 2`;
      g.querySelectorAll('[data-arc], [data-arc-hi]').forEach((p) => setAttr(p, 'stroke-dasharray', k));
    });
  };

  const idle = (ms: number) => {
    root.current?.querySelectorAll('[data-ring]').forEach((g, i) => {
      setAttr(g, 'transform', `rotate(${((ms * (i % 2 ? -0.01 : 0.014)) % 360).toFixed(1)})`);
    });
  };

  useWidget(ref, t, apply, idle);

  return (
    <div className="hud-widget hw-dial" data-widget="dial" aria-hidden="true">
      <svg ref={root} viewBox="-50 -50 100 100" focusable="false">
        <circle r="46" fill="#fff" fillOpacity="0.25" stroke={SKY} strokeOpacity="0.3" strokeWidth="0.6" />
        {values.map((val, i) => {
          const r = ring(i);
          const sweep = Math.max(0.15, clamp01(val / 100)) * Math.PI * 2;
          const a0 = -Math.PI / 2 + i * 0.9;
          return (
            <g key={i} data-ring="">
              <circle r={r} fill="none" stroke={SKY} strokeOpacity="0.15" strokeWidth="3" />
              <path data-arc="" d={arcD(r, a0, sweep)} pathLength={1} fill="none" stroke={COLOURS[i % 3]} strokeOpacity="0.85" strokeWidth="3.6" />
              <path data-arc-hi="" d={arcD(r - 0.7, a0 + sweep * 0.06, sweep * 0.3)} pathLength={1} fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.1" strokeLinecap="round" />
            </g>
          );
        })}
        <circle r="3" fill={AQUA} stroke="#fff" strokeWidth="0.8" />
      </svg>
    </div>
  );
}
