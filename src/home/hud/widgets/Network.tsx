import { useMemo, useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { arcD, ease, networkLinks, stage, AQUA, LIME, SKY, type NetNode } from './widgetModel';

const W = 320;
const H = 170;
/** the two orbit rings round each node: radius, start, sweep, width, colour, idle turn (deg/ms) */
const ORBITS = [
  { r: 19, a0: -1.2, sweep: 5.2, w: 2.2, colour: AQUA, spin: 0.012 },
  { r: 27, a0: 0.9, sweep: 3.7, w: 3.4, colour: LIME, spin: -0.007 },
] as const;

/**
 * DIAGNOSTIC_DATA: the mainframe nodes, each a glass bead with two glossy orbit rings,
 * linked to the hub by lines, with name and address labels from the data.
 * Boot: orbits sweep in, then the links draw, then the labels fade in. Idle: orbits turn.
 */
export function Network({ nodes, t, ref }: WidgetProps & { nodes: readonly NetNode[] }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const links = useMemo(() => networkLinks(nodes), [nodes]);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    const orbit = `${n2(ease(stage(v, 0, 0.55)))} 2`;
    el.querySelectorAll('[data-orbit], [data-orbit-hi]').forEach((p) => setAttr(p, 'stroke-dasharray', orbit));
    el.querySelectorAll('[data-node]').forEach((g) => setAttr(g, 'opacity', n2(ease(stage(v, 0, 0.3)))));
    const link = `${n2(ease(stage(v, 0.45, 0.85)))} 2`;
    el.querySelectorAll('[data-link]').forEach((p) => setAttr(p, 'stroke-dasharray', link));
    setAttr(el.querySelector('[data-labels]'), 'opacity', n2(ease(stage(v, 0.65, 1))));
  };

  const idle = (ms: number) => {
    root.current?.querySelectorAll('[data-spin]').forEach((g) => {
      const i = Number(g.getAttribute('data-spin'));
      setAttr(g, 'transform', `rotate(${((ms * ORBITS[i].spin) % 360).toFixed(1)})`);
    });
  };

  useWidget(ref, t, apply, idle);

  return (
    <div className="hud-widget hw-net" data-widget="network" aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} focusable="false">
        <defs>
          <radialGradient id={`${id}-bead`} cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.35" stopColor="#c9f2ff" />
            <stop offset="1" stopColor={SKY} />
          </radialGradient>
        </defs>
        {links.map((l, i) => (
          <path
            key={i}
            data-link=""
            d={`M${n2(l.x1 * W)} ${n2(l.y1 * H)} L${n2(l.x2 * W)} ${n2(l.y2 * H)}`}
            pathLength={1}
            stroke={SKY}
            strokeOpacity="0.75"
            strokeWidth="1.4"
          />
        ))}
        {nodes.map((n) => (
          <g key={n.name} data-node="" transform={`translate(${n2(n.x * W)} ${n2(n.y * H)})`}>
            <circle r={ORBITS[1].r + 5} fill="#fff" fillOpacity="0.18" stroke={SKY} strokeOpacity="0.2" />
            {ORBITS.map((o, i) => (
              <g key={i} data-spin={i}>
                <path data-orbit="" d={arcD(o.r, o.a0, o.sweep)} pathLength={1} fill="none" stroke={o.colour} strokeOpacity="0.85" strokeWidth={o.w} />
                <path data-orbit-hi="" d={arcD(o.r - o.w * 0.2, o.a0 + 0.2, o.sweep * 0.25)} pathLength={1} fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth={o.w * 0.35} strokeLinecap="round" />
              </g>
            ))}
            <circle r="5.5" fill={`url(#${id}-bead)`} stroke="#fff" strokeOpacity="0.9" strokeWidth="0.8" />
          </g>
        ))}
        <g data-labels="" className="hw-text">
          {nodes.map((n) => (
            <text key={n.name} x={n2(n.x * W + 33)} y={n2(n.y * H - 3)}>
              <tspan className="hw-text-name">{n.name}</tspan>
              <tspan x={n2(n.x * W + 33)} dy="12">
                {n.ip}
              </tspan>
            </text>
          ))}
        </g>
      </svg>
    </div>
  );
}
