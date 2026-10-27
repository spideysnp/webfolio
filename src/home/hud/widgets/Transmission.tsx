import { useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { clamp01, ease, stage } from './widgetModel';

const W = 100;
const H = 120;
const HALF = 22;

/**
 * Two mirrored stacks of short gel bars, each bar centred on its stack's spine
 * (the reference's twin bottle shapes). Boot: bars widen from the spine, top to bottom.
 * Idle: a slow ripple runs down the stacks.
 */
export function Transmission({ a, b, t, ref }: WidgetProps & { a: readonly number[]; b: readonly number[] }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const state = useRef({ t: 1, ms: 0 });
  const stacks = [
    { cx: W * 0.27, values: a, gel: 0 },
    { cx: W * 0.73, values: b, gel: 1 },
  ];
  const rows = Math.max(a.length, b.length);
  const pitch = H / Math.max(1, rows);

  const draw = () => {
    const el = root.current;
    if (!el) return;
    const { t: v, ms } = state.current;
    const bars = el.querySelectorAll('[data-bar]');
    let k = 0;
    stacks.forEach((s) => {
      s.values.forEach((val, j) => {
        const grow = ease(stage(v, (j / rows) * 0.5, (j / rows) * 0.5 + 0.5));
        const ripple = ms ? 1 + 0.07 * Math.sin(ms * 0.002 - j * 0.6) : 1;
        const half = clamp01(val) * HALF * grow * ripple;
        setAttr(bars[k], 'x', n2(s.cx - half));
        setAttr(bars[k], 'width', n2(half * 2));
        k++;
      });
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
      state.current.ms = ms;
      draw();
    },
  );

  return (
    <div className="hud-widget hw-trans" data-widget="transmission" aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          {[
            ['#bfe9ff', '#2a8fe6'],
            ['#d6f7ff', '#5fd8ff'],
          ].map(([c0, c1], i) => (
            <linearGradient key={i} id={`${id}-g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c0} />
              <stop offset="0.45" stopColor={c1} />
              <stop offset="1" stopColor={c1} stopOpacity="0.75" />
            </linearGradient>
          ))}
        </defs>
        {stacks.map((s) => (
          <line key={s.cx} x1={s.cx} x2={s.cx} y1="0" y2={H} stroke="#2a8fe6" strokeOpacity="0.4" strokeDasharray="1 2" vectorEffect="non-scaling-stroke" />
        ))}
        {stacks.map((s) =>
          s.values.map((_, j) => (
            <rect key={`${s.cx}-${j}`} data-bar="" x={s.cx} width="0" y={n2(j * pitch + pitch * 0.2)} height={n2(pitch * 0.6)} rx="1" fill={`url(#${id}-g${s.gel})`} />
          )),
        )}
      </svg>
    </div>
  );
}
