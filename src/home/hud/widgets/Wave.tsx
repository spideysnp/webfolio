import { useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { clamp01, ease, sampleLoop, stage } from './widgetModel';

const W = 1000;
const H = 50;
const MID = H / 2;
/** samples per ms the idle wave scrolls by, and the step it moves in (fewer writes) */
const SPEED = 0.004;
const STEP = 0.25;

/**
 * The footer waveform: thin aqua bars mirrored around a centre line.
 * Boot: rolls in from the left. Idle: scrolls slowly to the left.
 */
export function Wave({ values, t, ref }: WidgetProps & { values: readonly number[] }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const state = useRef({ t: 1, phase: 0 });
  const n = values.length;
  const slot = n ? W / n : 0;

  const draw = () => {
    const el = root.current;
    if (!el) return;
    const { t: v, phase } = state.current;
    el.querySelectorAll('[data-bar]').forEach((b, i) => {
      const k = ease(stage(v, (i / n) * 0.7, (i / n) * 0.7 + 0.3));
      const h = clamp01(sampleLoop(values, i + phase)) * (MID - 1) * k;
      setAttr(b, 'y', n2(MID - h));
      setAttr(b, 'height', n2(h * 2));
    });
  };

  useWidget(
    ref,
    t,
    (v) => {
      state.current.t = v;
      draw();
    },
    (ms) => {
      const phase = Math.floor((ms * SPEED) / STEP) * STEP;
      if (phase === state.current.phase) return;
      state.current.phase = phase;
      draw();
    },
  );

  return (
    <div className="hud-widget hw-wave" data-widget="wave" aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2={H} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#bff0ff" />
            <stop offset="0.5" stopColor="#2a8fe6" />
            <stop offset="1" stopColor="#bff0ff" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={MID} y2={MID} stroke="#5fd8ff" strokeOpacity="0.8" vectorEffect="non-scaling-stroke" />
        {values.map((_, i) => (
          <rect key={i} data-bar="" x={n2(i * slot + slot * 0.3)} width={n2(slot * 0.4)} y={MID} height="0" fill={`url(#${id}-g)`} />
        ))}
      </svg>
    </div>
  );
}
