import { useMemo, useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { ease, pathD, stage, wavePath, LIME, SKY } from './widgetModel';

const W = 100;
const H = 40;

/** SIGNAL_STRENGTH's sparkline: a sky line over a soft lime gel fill. Boot: the line draws in. */
export function Sparkline({ values, t, ref }: WidgetProps & { values: readonly number[] }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const d = useMemo(() => pathD(wavePath(values, W, H - 6).map(([x, y]) => [x, y + 3] as [number, number])), [values]);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    setAttr(el.querySelector('[data-line]'), 'stroke-dasharray', `${n2(ease(stage(v, 0, 0.8)))} 2`);
    setAttr(el.querySelector('[data-area]'), 'opacity', n2(ease(stage(v, 0.4, 1))));
  };

  useWidget(ref, t, apply);

  return (
    <div className="hud-widget hw-spark" data-widget="sparkline" aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={LIME} stopOpacity="0.55" />
            <stop offset="1" stopColor={LIME} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path data-area="" d={`${d} L${W} ${H} L0 ${H} Z`} fill={`url(#${id}-g)`} />
        <path data-line="" d={d} pathLength={1} fill="none" stroke={SKY} strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
