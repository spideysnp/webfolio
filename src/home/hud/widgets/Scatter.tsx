import { useMemo, useRef } from 'react';
import { sprite } from '../../../engine/canvas';
import { useCanvasBox } from './canvasBox';
import { useWidget, type WidgetProps } from './handle';
import { scatterPoints, stage } from './widgetModel';

const POINTS = 500;
const SEED = 9;
const FALLBACK = [120, 160] as const;
/** the twinkle moves in steps of this many ms (10 repaints a second); idle frames in between do nothing */
const TWINKLE_STEP = 100;

const aqua = () =>
  sprite('hud-dot-aqua', 16, (g, s) => {
    const r = s / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.4, '#5fd8ff');
    gr.addColorStop(1, 'rgba(42,143,230,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

/**
 * VISUAL_ANALYSIS: a point-cloud ring of about 500 aqua points.
 * Boot: the points fill in, in a scattered order. Idle: they twinkle.
 */
export function Scatter({ t, ref }: WidgetProps) {
  const pts = useMemo(() => scatterPoints(POINTS, SEED), []);
  const st = useRef({ t: 1, ms: 0 });

  const { boxRef, canvasRef, redraw } = useCanvasBox(FALLBACK, (g, w, h) => {
    const { t: v, ms } = st.current;
    g.clearRect(0, 0, w, h);
    const shown = Math.floor(stage(v, 0, 0.9) * pts.length);
    if (!shown) return;
    const R = Math.min(w, h) / 2 / 0.92;
    const cx = w / 2;
    const cy = h / 2;
    const img = aqua();
    for (let i = 0; i < shown; i++) {
      const p = pts[i];
      const tw = ms ? 0.6 + 0.4 * Math.sin(ms * 0.003 + p.phase) : 1;
      g.globalAlpha = p.alpha * tw;
      const s = 3.2 * p.size;
      g.drawImage(img, cx + p.x * R - s / 2, cy + p.y * R - s / 2, s, s);
    }
    g.globalAlpha = 1;
  });

  useWidget(
    ref,
    t,
    (v) => {
      st.current.t = v;
      redraw();
    },
    (ms) => {
      const step = Math.floor(ms / TWINKLE_STEP) * TWINKLE_STEP;
      if (step === st.current.ms) return;
      st.current.ms = step;
      redraw();
    },
  );

  return (
    <div ref={boxRef} className="hud-widget hw-canvas" data-widget="scatter" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
