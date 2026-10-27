import { useMemo, useRef } from 'react';
import { n2, setAttr, useSvgId, useWidget, type WidgetProps } from './handle';
import { ease, segmentRects, stage } from './widgetModel';

const W = 100;
const H = 12;
const GAP = 1;

/** PACKET_LOSS's segmented gel bar, one segment per share. Boot: it fills left to right. */
export function LossBar({ segments, t, ref }: WidgetProps & { segments: readonly number[] }) {
  const id = useSvgId();
  const root = useRef<SVGSVGElement>(null);
  const segs = useMemo(() => segmentRects(segments, W, GAP), [segments]);

  const apply = (v: number) => {
    const el = root.current;
    if (!el) return;
    const edge = W * ease(stage(v, 0, 0.9));
    el.querySelectorAll('[data-seg]').forEach((r, i) => {
      const s = segs[i];
      setAttr(r, 'width', n2(Math.max(0, Math.min(s.w, edge - s.x))));
    });
  };

  useWidget(ref, t, apply);

  return (
    <div className="hud-widget hw-loss" data-widget="loss-bar" aria-hidden="true">
      <svg ref={root} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          {[
            ['#e2fac6', '#8fe04a', '#45b417'],
            ['#d6f1ff', '#7cc7ff', '#2a8fe6'],
          ].map(([a, b, c], i) => (
            <linearGradient key={i} id={`${id}-g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={a} />
              <stop offset="0.48" stopColor={b} />
              <stop offset="1" stopColor={c} />
            </linearGradient>
          ))}
        </defs>
        {segs.map((s, i) => (
          <rect key={i} data-seg="" x={n2(s.x)} y="0" width="0" height={H} rx="1.5" fill={`url(#${id}-g${i % 2})`} />
        ))}
      </svg>
    </div>
  );
}
