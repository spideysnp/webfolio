/**
 * The hero title as solid liquid metal (drawn by metalGL on the GPU). The pointer
 * parts a round gap in the metal and stirs the liquid: dragging through the letters
 * pushes and smears them along like water, thin parts pinch off into drops, and when
 * it leaves the metal sloshes back and settles into the letters, like gallium. The reflection tilts a little
 * with the pointer. One frame task draws only while the gap or the tilt is moving,
 * so an idle title costs nothing. Calm: no gap, no tilt, no bob.
 * Without WebGL2 metalCPU draws the same look on a 2D canvas; with no canvas at all
 * the title is plain text with a metallic gradient.
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isCalm } from '../../engine/calm';
import { addFrameTask } from '../../engine/loop';
import { layout } from '../../engine/layout';
import { clamp, vscale } from '../../engine/math';
import { pageHidden } from '../../shell/shellState';
import { HOLE_R, holeActive, newFlow, stepFlow, stepHole, type Flow, type Hole } from './liquidModel';
import { createMetalCPU } from './metalCPU';
import { createMetal, type MetalRenderer } from './metalGL';

/** The title box's shape (width : height), as the old SVG's viewBox. */
export const ASPECT = 260 / 1000;
/** How fast the reflection's tilt catches up with the pointer, per 16.7 ms. */
const GLIDE = 0.12;

const displayFont = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'Fredoka, sans-serif';

export default function LiquidTitle({ name, subtitle }: { name: string; subtitle: string }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [gl, setGl] = useState(true);
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const font = displayFont();
    // the GPU when it's there; where WebGL2 is switched off, the same look drawn on the CPU
    const metal: MetalRenderer | null = createMetal(cv, name, font) ?? createMetalCPU(cv, name, font);
    if (!metal) {
      setGl(false);
      return;
    }

    // the canvas's box in document coordinates: re-read on resize or a layout change, and every frame
    // while a pointer is about (the bob and re-wraps move it without either event)
    let box = { left: 0, top: 0, w: 1, h: 1 };
    const measure = () => {
      const rc = cv.getBoundingClientRect();
      box = { left: rc.left, top: rc.top + window.scrollY, w: rc.width || 1, h: rc.height || 1 };
    };
    let dirty = true;
    // the liquid's flow under the letters, a grid over the canvas
    let flow: Flow = newFlow(1, 1);
    const rebuild = () => {
      measure();
      metal.resize(box.w, box.h);
      flow = newFlow(box.w, box.h);
      dirty = true;
    };
    // the letters are baked from the web font, which canvas text doesn't wait for. The bake costs
    // ~20 ms, so do it once: now if the font is ready, else now (fallback face) and again once it loads.
    let gone = false;
    const face = `700 40px ${font}`;
    rebuild();
    if (document.fonts && !document.fonts.check(face)) {
      void document.fonts.load(face).then(() => {
        if (!gone) rebuild();
      }, () => {});
    }
    const offResize = layout.onResize((live) => {
      if (!live) rebuild();
      else measure();
    });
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
    // where the pointer was last frame (canvas px), for how far it moved
    let prev: { x: number; y: number } | null = null;
    let wasMoving = false;
    let tx = 0, ty = 0;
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
        const R = HOLE_R * vscale(layout.vw || window.innerWidth, layout.vh || window.innerHeight);
        let target: { x: number; y: number } | null = null;
        let px = 0, py = 0;
        if (client && tracking()) {
          const x = client.x - box.left, y = client.y + layout.sy - box.top;
          if (x > -R && x < box.w + R && y > -R && y < box.h + R) {
            target = { x, y };
            px = clamp((x / box.w) * 2 - 1, -1, 1);
            py = clamp((y / box.h) * 2 - 1, -1, 1);
          }
        }
        const moving = !calm && (target !== null || holeActive(hole) || flow.active || tx !== 0 || ty !== 0);
        if (calm) {
          if (hole.r || tx || ty || flow.active) dirty = true;
          hole = { ...hole, r: 0 };
          stepFlow(flow, null, { x: 0, y: 0 }, R, dt, true);
          prev = null;
          tx = ty = 0;
        } else if (moving) {
          hole = stepHole(hole, target, R, dt);
          const move = target && prev ? { x: target.x - prev.x, y: target.y - prev.y } : { x: 0, y: 0 };
          prev = target;
          stepFlow(flow, target, move, R, dt, false);
          const g = 1 - (1 - GLIDE) ** (dt / 16.7);
          tx = glide(tx, px, g);
          ty = glide(ty, py, g);
        }
        // one more frame after the motion stops, so a renderer can finish (the CPU one sharpens)
        if (!moving && !dirty && !wasMoving) return;
        wasMoving = moving;
        dirty = false;
        metal.draw({ hole, flow, tilt: { x: tx, y: ty }, t: t / 1000 });
      },
    });

    return () => {
      gone = true;
      offFrame();
      offResize();
      offChange();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onLeave);
      window.removeEventListener('pointercancel', onLeave);
      metal.dispose();
    };
  }, [name]);

  return (
    <div className="h-title">
      <div className="h-float">
        <h1 id="hero-title">
          {gl ? (
            <canvas ref={cvRef} className="lt-metal" aria-hidden="true" />
          ) : (
            <span className="lt-plain font-display" aria-hidden="true">
              {name}
            </span>
          )}
          <span className="sr-only">{name}</span>
        </h1>
        <p>{subtitle}</p>
      </div>
    </div>
  );
}
