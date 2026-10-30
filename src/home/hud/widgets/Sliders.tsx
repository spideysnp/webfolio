import { useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { clamp01, ease, SLIDER_TRACK, stage, SKY } from './widgetModel';

const W = 120;
const ROW = 9;
const TRACK = SLIDER_TRACK;

/**
 * SLIDERS: glossy gel tracks with glass-bead knobs at the data's positions.
 * Boot: each knob slides out from the left, the lime fill following it.
 */
export function Sliders({ values, t, ref }: WidgetProps & { values: readonly number[] }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const H = values.length * ROW;

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    const knobs = el.querySelectorAll('[data-knob]');
    const fills = el.querySelectorAll('[data-fill]');
    values.forEach((val, i) => {
      const k = ease(stage(v, i * 0.1, i * 0.1 + 0.7));
      const x = TRACK.len * clamp01(val) * k;
      setAttr(knobs[i], 'cx', n2(TRACK.x0 + x));
      setAttr(knobs[i], 'opacity', n2(stage(v, i * 0.1, i * 0.1 + 0.15)));
      setAttr(fills[i], 'width', n2(x));
    });
  };

  useWidget(ref, t, apply);

  return (
    <div className="hud-widget hw-sliders" data-widget="sliders" aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} focusable="false">
        <defs>
          <linearGradient id={`${id}-track`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#bfe3fb" />
          </linearGradient>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d6f7b0" />
            <stop offset="0.5" stopColor="#8fe04a" />
            <stop offset="1" stopColor="#45b417" />
          </linearGradient>
          <radialGradient id={`${id}-knob`} cx="0.38" cy="0.3" r="0.75">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.4" stopColor="#cdeeff" />
            <stop offset="1" stopColor={SKY} />
          </radialGradient>
        </defs>
        {values.map((_, i) => {
          const cy = ROW * i + ROW / 2;
          return (
            <g key={i}>
              <rect x={TRACK.x0} y={cy - 1.7} width={TRACK.len} height="3.4" rx="1.7" fill={`url(#${id}-track)`} stroke={SKY} strokeOpacity="0.45" strokeWidth="0.5" />
              <rect data-fill="" x={TRACK.x0} y={cy - 1.7} width="0" height="3.4" rx="1.7" fill={`url(#${id}-fill)`} />
              <circle data-knob="" cx={TRACK.x0} cy={cy} r="3.4" fill={`url(#${id}-knob)`} stroke="#fff" strokeWidth="0.6" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
