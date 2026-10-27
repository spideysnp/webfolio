import { useMemo, useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { arcD, ease, rng, stage, AQUA, LIME, SKY } from './widgetModel';

const R = 32;
/** degrees per ms: one turn every 6 s */
const SWEEP = 0.06;

/**
 * 12-AT: a small glossy ring with a radar sweep, over faint vertical data streaks.
 * Boot: streaks drop in, the ring sweeps round, then the sweep line appears. Idle: it turns.
 */
export function Scope({ t, ref }: WidgetProps) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const streaks = useMemo(() => {
    const rand = rng(1212);
    return Array.from({ length: 26 }, () => ({ x: -46 + rand() * 92, y: -46 + rand() * 40, h: 20 + rand() * 50, o: 0.15 + rand() * 0.35 }));
  }, []);
  const blips = useMemo(() => {
    const rand = rng(1213);
    return Array.from({ length: 5 }, () => {
      const a = rand() * Math.PI * 2;
      const r = 8 + rand() * 20;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  }, []);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    setAttr(el.querySelector('[data-streaks]'), 'transform', `scale(1 ${n2(ease(stage(v, 0, 0.5)))})`);
    const ring = `${n2(ease(stage(v, 0.2, 0.75)))} 2`;
    el.querySelectorAll('[data-arc], [data-arc-hi]').forEach((p) => setAttr(p, 'stroke-dasharray', ring));
    setAttr(el.querySelector('[data-sweep]'), 'opacity', n2(ease(stage(v, 0.7, 1))));
  };

  const idle = (ms: number) => {
    setAttr(root.current?.querySelector('[data-sweep-rot]'), 'transform', `rotate(${((ms * SWEEP) % 360).toFixed(1)})`);
  };

  useWidget(ref, t, apply, idle);

  return (
    <div className="hud-widget hw-scope" data-widget="scope" aria-hidden="true">
      <svg ref={root} viewBox="-50 -50 100 100" focusable="false">
        <defs>
          <linearGradient id={`${id}-wedge`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={AQUA} stopOpacity="0" />
            <stop offset="1" stopColor={AQUA} stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <g data-streaks="" transform="scale(1 0)">
          {streaks.map((s, i) => (
            <line key={i} x1={n2(s.x)} x2={n2(s.x)} y1={n2(s.y)} y2={n2(s.y + s.h)} stroke={i % 3 ? SKY : LIME} strokeOpacity={n2(s.o)} strokeWidth="0.6" />
          ))}
        </g>
        <circle r={R + 6} fill="#fff" fillOpacity="0.2" />
        <circle r={R - 9} fill="none" stroke={SKY} strokeOpacity="0.5" strokeWidth="0.6" strokeDasharray="1.5 1.5" />
        <path d="M-40 0H40M0 -40V40" stroke={SKY} strokeOpacity="0.25" strokeWidth="0.5" />
        <path data-arc="" d={arcD(R, -Math.PI / 2, Math.PI * 2)} pathLength={1} fill="none" stroke={AQUA} strokeOpacity="0.85" strokeWidth="3" />
        <path data-arc-hi="" d={arcD(R - 0.6, -2.6, 1.3)} pathLength={1} fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1" strokeLinecap="round" />
        <g data-sweep="">
          <g data-sweep-rot="">
            <path d={`M0 0 L${R} 0 A${R} ${R} 0 0 0 ${n2(Math.cos(-0.6) * R)} ${n2(Math.sin(-0.6) * R)} Z`} fill={`url(#${id}-wedge)`} />
            <line x1="0" y1="0" x2={R} y2="0" stroke="#fff" strokeWidth="1" />
          </g>
          {blips.map((b, i) => (
            <circle key={i} cx={n2(b.x)} cy={n2(b.y)} r="1.3" fill={LIME} />
          ))}
        </g>
      </svg>
    </div>
  );
}
