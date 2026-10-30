import { useCallback, useLayoutEffect, useRef } from 'react';
import { canvasDPR, sizeCanvas } from '../../../engine/canvas';

/**
 * A canvas filling its widget box: sized (DPR ≤ 1.5) on mount and whenever the box resizes,
 * repainted after a resize. The box's layout size is read (clientWidth/Height), which ignores the
 * HUD frame's scale transform. With no 2D context (jsdom), nothing paints.
 * Returns the refs to attach and `redraw()`, which calls `paint` with the context and CSS size.
 */
export function useCanvasBox(fallback: readonly [number, number], paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef<{ ctx: CanvasRenderingContext2D | null; w: number; h: number; dpr: number }>({ ctx: null, w: 0, h: 0, dpr: 0 });
  const paintRef = useRef(paint);
  useLayoutEffect(() => {
    paintRef.current = paint;
  });

  const redraw = useCallback(() => {
    const { ctx, w, h } = state.current;
    if (ctx) paintRef.current(ctx, w, h);
  }, []);

  useLayoutEffect(() => {
    const b = boxRef.current;
    const cv = canvasRef.current;
    if (!b || !cv) return;
    const fit = (thenDraw: boolean) => {
      const w = b.clientWidth || fallback[0];
      const h = b.clientHeight || fallback[1];
      const dpr = canvasDPR();
      const s = state.current;
      // a DPR change alone (a move between 1× and 2× screens) needs a new backing store too
      if (s.ctx && s.w === w && s.h === h && s.dpr === dpr) return;
      if (!cv.getContext('2d')) {
        state.current = { ctx: null, w, h, dpr };
        return;
      }
      state.current = { ctx: sizeCanvas(cv, w, h), w, h, dpr };
      if (thenDraw) redraw();
    };
    fit(false);
    const ro = new ResizeObserver(() => fit(true));
    ro.observe(b);
    return () => ro.disconnect();
  }, [fallback, redraw]);

  return { boxRef, canvasRef, redraw };
}
