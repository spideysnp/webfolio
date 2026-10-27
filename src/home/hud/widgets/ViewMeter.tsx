import { useRef } from 'react';
import { n2, setAttr, useWidget, type WidgetProps } from './handle';
import { clamp01, ease, stage, LIME, SKY } from './widgetModel';

const W = 120;
const ROW = 12;

/**
 * VIEW: the reference's ruled strip, a thin rule per level with a gel marker at its value,
 * and the readout at the top right. Boot: the markers slide in along their rules.
 */
export function ViewMeter({ value, levels, t, ref }: WidgetProps & { value: string; levels: readonly number[] }) {
  const root = useRef<SVGSVGElement>(null);
  const H = levels.length * ROW;

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    el.querySelectorAll('[data-mark]').forEach((m, i) => {
      const k = ease(stage(v, i * 0.08, i * 0.08 + 0.6));
      setAttr(m, 'x', n2(4 + (W - 22) * clamp01(levels[i]) * k));
      setAttr(m, 'opacity', n2(k));
    });
  };

  useWidget(ref, t, apply);

  return (
    <div className="hud-widget hw-view" data-widget="view" aria-hidden="true">
      <span className="hw-readout num">{value}</span>
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        {levels.map((_, i) => {
          const y = ROW * i + ROW * 0.6;
          return (
            <g key={i}>
              <line x1="0" x2={W} y1={y} y2={y} stroke={SKY} strokeOpacity="0.45" strokeWidth="0.6" />
              <line x1="0" x2={W * 0.25} y1={y} y2={y} stroke={SKY} strokeOpacity="0.8" strokeWidth="1.2" />
              <rect data-mark="" x="4" y={y - 2.5} width={i % 3 === 1 ? 14 : 8} height="5" rx="1.5" fill={i % 2 ? SKY : LIME} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
