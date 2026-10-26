/**
 * The hero title as liquid chrome (metallic-render.jpg): the letters reflect a
 * baked Bliss-like sky and hill under a faint wireframe, with a specular sheen
 * and a crisp dark rim. A gooey filter makes them behave like gallium: the
 * pointer parts a round gap in the metal, and when it leaves the gap flows shut
 * and the letters reconnect. The reflection slides a little with the pointer.
 * One frame task writes SVG attributes only when a rounded value changes, and the
 * reflection only moves while the pointer is near the title or the gap is open, so
 * an idle title costs nothing. Calm: no gap, no slide, no bob.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isCalm } from '../../engine/calm';
import { addFrameTask } from '../../engine/loop';
import { layout } from '../../engine/layout';
import { clamp, vscale } from '../../engine/math';
import { pageHidden } from '../../shell/shellState';
import { bakeChrome, chromeUrl, HILL_STOPS, SKY_STOPS } from './chrome';
import { HOLE_R, holeActive, reflectOffset, stepHole, type Hole } from './liquidModel';

const VB_W = 1000;
const VB_H = 260;
/** The reflection overhangs the viewBox by this fraction each side, so its slide never shows an edge. */
const OVER = 0.05;
const IMG = { x: -VB_W * OVER, y: -VB_H * OVER, w: VB_W * (1 + 2 * OVER), h: VB_H * (1 + 2 * OVER) };
/** How fast the reflection's pointer position catches up, per 16.7 ms. */
const GLIDE = 0.12;

const r1 = (v: number) => (Math.round(v * 10) / 10).toString();
/** Quarter-unit steps: the slow drift then rewrites the image every few frames, not every frame. */
const rq = (v: number) => (Math.round(v * 4) / 4).toString();

export default function LiquidTitle({ name, subtitle }: { name: string; subtitle: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const holeRef = useRef<SVGCircleElement>(null);
  const fillRef = useRef<SVGImageElement & SVGRectElement>(null);
  // the gradient fallback renders first; the baked reflection swaps in once it is encoded
  const [chrome, setChrome] = useState(chromeUrl);
  const uid = useId().replace(/[^\w-]/g, '');
  const id = (s: string) => `lt-${s}-${uid}`;
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (chrome) return;
    let live = true;
    void bakeChrome().then((u) => {
      if (live && u) setChrome(u);
    });
    return () => {
      live = false;
    };
  }, [chrome]);

  useEffect(() => {
    const svg = svgRef.current, circle = holeRef.current;
    if (!svg || !circle) return;

    // the SVG's box in document coordinates: re-read on resize or a layout change (late fonts), and
    // every frame while a pointer is about (the bob and re-wraps move it without either event)
    let box = { left: 0, top: 0, w: 1 };
    const measure = () => {
      const rc = svg.getBoundingClientRect();
      box = { left: rc.left, top: rc.top + window.scrollY, w: rc.width || 1 };
    };
    measure();
    const offResize = layout.onResize(measure);
    const offChange = layout.onLayoutChange(measure);

    let client: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => {
      client = { x: e.clientX, y: e.clientY };
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') client = null;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onLeave, { passive: true });
    window.addEventListener('pointercancel', onLeave, { passive: true });

    let hole: Hole = { x: 0, y: 0, r: 0 };
    // the reflection's pointer position and drift amount, gliding toward their targets; all 0 at rest
    let px = 0, py = 0, lv = 0;
    const written = { cx: '0', cy: '0', r: '0', x: rq(IMG.x), y: rq(IMG.y) };
    const put = (el: Element, k: keyof typeof written, v: string) => {
      if (written[k] === v) return;
      written[k] = v;
      el.setAttribute(k, v);
    };
    // the fill swaps from the gradient <rect> to the baked <image>; the new one starts at rest
    let fillEl: Element | null = fillRef.current;
    const glide = (v: number, to: number, g: number) => (Math.abs(to - v) < 1e-3 ? to : v + (to - v) * g);

    const active = () => !pageHidden() && layout.inView('hero') && pathRef.current === '/';
    const tracking = () => client !== null && !isCalm() && !document.documentElement.classList.contains('cur-off');

    const offFrame = addFrameTask({
      read: () => {
        if (active() && tracking()) measure();
      },
      write: (t, dt) => {
        if (!active()) return;
        const calm = isCalm();
        const k = VB_W / box.w; // px → viewBox units
        const R = HOLE_R * vscale(layout.vw || window.innerWidth, layout.vh || window.innerHeight); // px
        let target: { x: number; y: number } | null = null;
        let tx = 0, ty = 0;
        if (client && tracking()) {
          const x = client.x - box.left, y = client.y + layout.sy - box.top, h = (VB_H / VB_W) * box.w;
          if (x > -R && x < box.w + R && y > -R && y < h + R) {
            target = { x: x * k, y: y * k };
            tx = clamp((x / box.w) * 2 - 1, -1, 1);
            ty = clamp((y / h) * 2 - 1, -1, 1);
          }
        }
        if (calm) hole = { ...hole, r: 0 };
        else if (target || holeActive(hole)) {
          hole = stepHole(hole, target, R * k, dt);
        }
        put(circle, 'r', r1(hole.r));
        if (hole.r) {
          put(circle, 'cx', r1(hole.x));
          put(circle, 'cy', r1(hole.y));
        }

        const fill = fillRef.current;
        if (fill !== fillEl) {
          fillEl = fill;
          written.x = rq(IMG.x);
          written.y = rq(IMG.y);
        }
        const live = target !== null || holeActive(hole);
        if (calm) px = py = lv = 0;
        else if (live || px || py || lv) {
          const g = 1 - (1 - GLIDE) ** (dt / 16.7);
          px = glide(px, tx, g);
          py = glide(py, ty, g);
          lv = glide(lv, live ? 1 : 0, g);
        }
        if (!fill) return;
        const { dx, dy } = reflectOffset(px, py, lv, t, calm);
        put(fill, 'x', rq(IMG.x + dx * IMG.w));
        put(fill, 'y', rq(IMG.y + dy * IMG.h));
      },
    });

    return () => {
      offFrame();
      offResize();
      offChange();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onLeave);
      window.removeEventListener('pointercancel', onLeave);
    };
  }, []);

  const fillProps = { ref: fillRef, 'data-chrome': '', x: IMG.x, y: IMG.y, width: IMG.w, height: IMG.h };

  return (
    <div className="h-title">
      <div className="h-float">
        <h1 id="hero-title">
          <svg ref={svgRef} viewBox={`0 0 ${VB_W} ${VB_H}`} aria-hidden="true" role="presentation">
            <defs>
              <linearGradient id={id('grad')} x1="0" y1="0" x2="0" y2="1">
                {[...SKY_STOPS, ...HILL_STOPS].map(([o, c], i) => (
                  <stop key={i} offset={o} stopColor={c} />
                ))}
              </linearGradient>
              {/* the gap: everything but the circle */}
              <mask id={id('cut')} maskUnits="userSpaceOnUse" x="0" y="0" width={VB_W} height={VB_H}>
                <rect width={VB_W} height={VB_H} fill="#fff" />
                <circle ref={holeRef} cx="0" cy="0" r="0" fill="#000" />
              </mask>
              {/* blur then sharpen the alpha: edges round off and parted metal flows back together */}
              <filter id={id('goo')}>
                <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b" />
                <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" />
              </filter>
              <g id={id('shape')} filter={`url(#${id('goo')})`}>
                <text
                  x={VB_W / 2}
                  y={VB_H / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="font-display"
                  fontSize="210"
                  fontWeight="700"
                  fill="#fff"
                  mask={`url(#${id('cut')})`}
                >
                  {name}
                </text>
              </g>
              <mask id={id('mask')} maskUnits="userSpaceOnUse" x={IMG.x} y={IMG.y} width={IMG.w} height={IMG.h}>
                <use href={`#${id('shape')}`} />
              </mask>
              <filter id={id('sheen')}>
                <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="a" />
                <feSpecularLighting in="a" surfaceScale="5" specularExponent="24" lightingColor="#fff" result="s">
                  <fePointLight x="200" y="-200" z="300" />
                </feSpecularLighting>
                <feComposite in="s" in2="SourceAlpha" operator="in" />
              </filter>
              <filter id={id('rim')}>
                <feMorphology in="SourceAlpha" operator="erode" radius="2" result="e" />
                <feComposite in="SourceAlpha" in2="e" operator="out" result="edge" />
                <feFlood floodColor="rgb(12,40,90)" floodOpacity="0.6" />
                <feComposite in2="edge" operator="in" />
              </filter>
            </defs>
            <g mask={`url(#${id('mask')})`}>
              {chrome ? (
                <image {...fillProps} href={chrome} preserveAspectRatio="none" />
              ) : (
                <rect {...fillProps} fill={`url(#${id('grad')})`} />
              )}
              <use href={`#${id('shape')}`} filter={`url(#${id('sheen')})`} style={{ mixBlendMode: 'screen' }} />
            </g>
            <use href={`#${id('shape')}`} filter={`url(#${id('rim')})`} />
          </svg>
          <span className="sr-only">{name}</span>
        </h1>
        <p>{subtitle}</p>
      </div>
    </div>
  );
}
