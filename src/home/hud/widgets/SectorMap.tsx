import { useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { arcD, ease, stage, LAND_MASK, MASK_COLS, AQUA, LIME, SKY } from './widgetModel';

/** the map shows the mask down to 60°S (no Antarctica, like the reference's thumbnail) */
export const MAP_ROWS = 15;
const X0 = 4;
const Y0 = 4;
const CELL = 152 / MASK_COLS;
const MAP_H = CELL * MAP_ROWS;
const RC = { x: 80, y: 82 + 50, r: 38 };
/** degrees per ms: one turn every 4 s */
const SWEEP = 0.09;

/**
 * SECTOR_SCAN: a pale world-map silhouette (the globe's land mask) under a dot grid,
 * with a glossy radar ring beneath. Boot: the map fades in west to east, the radar ring
 * sweeps round. Idle: the radar line turns.
 */
export function SectorMap({ t, ref }: WidgetProps) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    setAttr(el.querySelector('[data-map]'), 'opacity', n2(ease(stage(v, 0, 0.5))));
    setAttr(el.querySelector('[data-reveal]'), 'width', n2(152 * ease(stage(v, 0, 0.6))));
    const ring = `${n2(ease(stage(v, 0.35, 0.85)))} 2`;
    el.querySelectorAll('[data-radar], [data-radar-hi]').forEach((p) => setAttr(p, 'stroke-dasharray', ring));
    setAttr(el.querySelector('[data-sweep]'), 'opacity', n2(ease(stage(v, 0.75, 1))));
  };

  const idle = (ms: number) => {
    setAttr(root.current?.querySelector('[data-sweep-rot]'), 'transform', `rotate(${((ms * SWEEP) % 360).toFixed(1)})`);
  };

  useWidget(ref, t, apply, idle);

  return (
    <div className="hud-widget hw-sector" data-widget="sector" aria-hidden="true">
      <svg ref={root} viewBox="0 0 160 180" focusable="false">
        <defs>
          <pattern id={`${id}-dots`} x={X0} y={Y0} width={CELL / 2} height={CELL / 2} patternUnits="userSpaceOnUse">
            <circle cx={CELL / 4} cy={CELL / 4} r="0.35" fill={SKY} fillOpacity="0.55" />
          </pattern>
          <clipPath id={`${id}-clip`}>
            <rect data-reveal="" x={X0} y={Y0} width="0" height={MAP_H} />
          </clipPath>
          <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={AQUA} stopOpacity="0" />
            <stop offset="1" stopColor={AQUA} stopOpacity="0.4" />
          </linearGradient>
        </defs>
        <rect x={X0 - 2} y={Y0 - 2} width={156} height={MAP_H + 4} rx="4" fill="#fff" fillOpacity="0.35" stroke={SKY} strokeOpacity="0.4" strokeWidth="0.6" />
        <g data-map="" clipPath={`url(#${id}-clip)`}>
          {LAND_MASK.slice(0, MAP_ROWS).flatMap((row, r) =>
            [...row].map((ch, c) =>
              ch === '#' ? <rect key={`${r}-${c}`} data-land="" x={n2(X0 + c * CELL)} y={n2(Y0 + r * CELL)} width={n2(CELL + 0.3)} height={n2(CELL + 0.3)} fill="#b4daf5" /> : null,
            ),
          )}
          <rect x={X0} y={Y0} width="152" height={MAP_H} fill={`url(#${id}-dots)`} />
        </g>

        <g transform={`translate(${RC.x} ${RC.y})`}>
          <circle r={RC.r + 4} fill="#fff" fillOpacity="0.25" />
          <circle r={RC.r * 0.62} fill="none" stroke={SKY} strokeOpacity="0.4" strokeWidth="0.6" />
          <circle r={RC.r * 0.3} fill="none" stroke={SKY} strokeOpacity="0.3" strokeWidth="0.6" />
          <path data-radar="" d={arcD(RC.r, -Math.PI / 2, Math.PI * 2)} pathLength={1} fill="none" stroke={AQUA} strokeOpacity="0.85" strokeWidth="3.2" />
          <path data-radar-hi="" d={arcD(RC.r - 0.7, -2.7, 1.2)} pathLength={1} fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.1" strokeLinecap="round" />
          <g data-sweep="">
            <g data-sweep-rot="">
              <path d={`M0 0 L${RC.r} 0 A${RC.r} ${RC.r} 0 0 0 ${n2(Math.cos(-0.7) * RC.r)} ${n2(Math.sin(-0.7) * RC.r)} Z`} fill={`url(#${id}-sweep)`} />
              <line x1="0" y1="0" x2={RC.r} y2="0" stroke="#fff" strokeWidth="1" />
            </g>
            <circle cx={RC.r * 0.4} cy={-RC.r * 0.25} r="1.8" fill={LIME} />
          </g>
        </g>
      </svg>
    </div>
  );
}
