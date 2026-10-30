import { useMemo, useRef } from 'react';
import { n2, setAttr, setDash, useSvgId, useWidget, type WidgetProps } from './handle';
import { arcD, ease, ringArcs, rng, stage, AQUA, LIME, SKY } from './widgetModel';

const RINGS = 7;
const SEED = 672;
/** core radius in viewBox units (the viewBox is -100..100) */
const R = 96;
const BUBBLE = 0.22;
const SPECKLES = 240;

/** The outermost ring's idle turn, rad/s; each ring inwards turns 25% faster, in alternating directions. */
const OUTER_RAD_S = 0.02;
/** Degrees per ms for ring i (0 = innermost). */
const spinRate = (i: number) => {
  const out = RINGS - 1 - i;
  return (out % 2 ? -1 : 1) * OUTER_RAD_S * (1 + out * 0.25) * (180 / Math.PI) / 1000;
};

/**
 * The centre ring cluster: 7 translucent glossy rings (aqua / sky / lime) with white highlight
 * arcs, tick rings on two of them, gel blocks, a speckle cloud, and a soap-bubble core.
 * Boot: rings scale 0.6 → 1 out of the speckle cloud while each arc sweeps from 0 to full.
 */
export function RingCore({ t, ref }: WidgetProps) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const arcs = useMemo(() => ringArcs(RINGS, SEED), []);
  const speckles = useMemo(() => {
    const rand = rng(SEED + 1);
    return Array.from({ length: SPECKLES }, () => {
      const a = rand() * Math.PI * 2;
      const r = (0.78 + rand() * 0.2) * R;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r, s: 0.35 + rand() * 0.6, o: 0.3 + rand() * 0.6 };
    });
  }, []);
  // gel blocks on the 4th ring, in pairs (the reference's yellow blocks)
  const blocks = useMemo(() => {
    const rand = rng(SEED + 2);
    return Array.from({ length: 4 }, (_, i) => (i / 4) * Math.PI * 2 + rand() * 0.6);
  }, []);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    const grow = ease(stage(v, 0, 0.6));
    setAttr(el.querySelector('[data-rings]'), 'transform', `scale(${n2(0.6 + 0.4 * grow)})`);
    setAttr(el.querySelector('[data-rings]'), 'opacity', n2(ease(stage(v, 0.05, 0.35))));
    el.querySelectorAll('[data-ring]').forEach((g, i) => {
      const k = ease(stage(v, 0.1 + i * 0.05, 0.6 + i * 0.05));
      g.querySelectorAll('[data-arc], [data-hilite], [data-glow]').forEach((p) => setDash(p, k));
    });
    const sp = stage(v, 0, 0.15) * (1 - 0.55 * ease(stage(v, 0.3, 0.85)));
    setAttr(el.querySelector('[data-speckles]'), 'opacity', n2(sp));
    setAttr(el.querySelector('[data-speckles]'), 'transform', `scale(${n2(1.25 - 0.25 * ease(stage(v, 0, 0.7)))})`);
    setAttr(el.querySelector('[data-blocks]'), 'opacity', n2(ease(stage(v, 0.55, 0.85))));
    const outer = ease(stage(v, 0.3, 0.9));
    el.querySelectorAll('[data-outer]').forEach((p) => setDash(p, outer));
    const b = ease(stage(v, 0.45, 0.85));
    setAttr(el.querySelector('[data-bubble]'), 'opacity', n2(b));
    setAttr(el.querySelector('[data-bubble]'), 'transform', `scale(${n2(0.4 + 0.6 * b)})`);
  };

  const idle = (ms: number) => {
    root.current?.querySelectorAll('[data-spin]').forEach((g, i) => {
      setAttr(g, 'transform', `rotate(${((ms * spinRate(i)) % 360).toFixed(1)})`);
    });
  };

  useWidget(ref, t, apply, idle);

  return (
    <div className="hud-widget hw-ring" data-widget="ring" aria-hidden="true">
      <svg ref={root} viewBox="-100 -100 200 200" focusable="false">
        <defs>
          <radialGradient id={`${id}-rim`}>
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.66" stopColor="#d7f0ff" stopOpacity="0.12" />
            <stop offset="0.82" stopColor="#fff" stopOpacity="0.32" />
            <stop offset="0.93" stopColor="#fff" stopOpacity="0.8" />
            <stop offset="0.975" stopColor="#aad2ff" stopOpacity="0.6" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}-tint`} cx="0.52" cy="0.68" r="0.6">
            <stop offset="0" stopColor={AQUA} stopOpacity="0.28" />
            <stop offset="1" stopColor={SKY} stopOpacity="0.04" />
          </radialGradient>
          <radialGradient id={`${id}-spec`}>
            <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
            <stop offset="0.3" stopColor="#fff" stopOpacity="0.45" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g data-speckles="">
          {speckles.map((s, i) => (
            <circle key={i} cx={s.x.toFixed(1)} cy={s.y.toFixed(1)} r={s.s} fill={i % 3 ? AQUA : SKY} opacity={s.o} />
          ))}
        </g>

        {/* the reference's outer bracket arcs */}
        <g>
          <path d={arcD(R * 0.995, -2.6, 1.5)} pathLength={1} data-outer="" fill="none" stroke={SKY} strokeOpacity="0.45" strokeWidth="0.8" />
          <path d={arcD(R * 0.995, 0.5, 1.2)} pathLength={1} data-outer="" fill="none" stroke={SKY} strokeOpacity="0.35" strokeWidth="0.8" />
        </g>

        <g data-rings="">
          {arcs.map((a, i) => {
            const r = a.r * R;
            const w = a.width * R;
            const d = arcD(r, a.start, a.sweep);
            // the highlight rides the inner edge of the tube over the first quarter of the arc
            const hd = arcD(r - w * 0.18, a.start + a.sweep * 0.08, a.sweep * 0.28);
            return (
              <g key={i} data-spin="">
                <g data-ring="">
                  <path d={d} pathLength={1} data-glow="" fill="none" stroke={a.colour} strokeOpacity={a.alpha * 0.22} strokeWidth={w * 2.6} />
                  <path d={d} pathLength={1} data-arc="" fill="none" stroke={a.colour} strokeOpacity={a.alpha} strokeWidth={w} />
                  <path d={hd} pathLength={1} data-hilite="" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth={Math.max(0.5, w * 0.32)} strokeLinecap="round" />
                </g>
                {a.ticks && (
                  <circle
                    data-ticks=""
                    r={r + w * 1.6}
                    fill="none"
                    stroke={a.colour}
                    strokeOpacity={a.alpha * 0.8}
                    strokeWidth={w * 1.4}
                    strokeDasharray="0.6 2.2"
                  />
                )}
              </g>
            );
          })}
          <g data-blocks="">
            {blocks.map((a0, i) => (
              <g key={i}>
                {[0, 0.09].map((off) => (
                  <path
                    key={off}
                    d={arcD(arcs[3].r * R, a0 + off, 0.06)}
                    fill="none"
                    stroke={LIME}
                    strokeOpacity="0.85"
                    strokeWidth="5"
                  />
                ))}
              </g>
            ))}
          </g>
        </g>

        {/* the glass bubble core: the hero's .rb soap bubble, tinted aqua */}
        <g data-bubble="">
          <circle r={BUBBLE * R} fill={`url(#${id}-tint)`} />
          <circle r={BUBBLE * R} fill={`url(#${id}-rim)`} />
          <ellipse cx={-0.3 * BUBBLE * R} cy={-0.4 * BUBBLE * R} rx={0.34 * BUBBLE * R} ry={0.22 * BUBBLE * R} fill={`url(#${id}-spec)`} />
          <circle cx={0.42 * BUBBLE * R} cy={0.56 * BUBBLE * R} r={0.09 * BUBBLE * R} fill={`url(#${id}-spec)`} opacity="0.7" />
          <circle r="1.6" fill={SKY} />
        </g>
      </svg>
    </div>
  );
}
