import { useMemo, useRef } from 'react';
import { sprite } from '../../../engine/canvas';
import { useCanvasBox } from './canvasBox';
import { useWidget, type WidgetProps } from './handle';
import { ease, globePoints, rng, stage, AQUA } from './widgetModel';

const POINTS = 1400;
const SEED = 51;
/** radians per ms the globe turns while idle: 0.15 rad/s, a turn in about 42 s */
const TURN = 0.00015;
/** idle turns in steps of this (≈ 0.6 px at the rim, 30 repaints a second) and skips frames in between */
const ROT_STEP = 0.005;
const FALLBACK = [320, 260] as const;

/** A soft round dot, painted once: white core into `colour`, fading out. */
const dot = (key: string, inner: string, colour: string) =>
  sprite(key, 16, (g, s) => {
    const r = s / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, inner);
    gr.addColorStop(0.3, colour);
    gr.addColorStop(0.65, colour);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });

/** The glossy Earth bubble's body: deep blue sea with light from the upper left. */
const body = () =>
  sprite('hud-globe-body', 256, (g, s) => {
    const r = s / 2;
    const gr = g.createRadialGradient(s * 0.38, s * 0.32, 0, r, r, r);
    gr.addColorStop(0, 'rgba(200,236,255,0.95)');
    gr.addColorStop(0.45, 'rgba(90,170,235,0.85)');
    gr.addColorStop(0.92, 'rgba(25,95,190,0.9)');
    gr.addColorStop(1, 'rgba(25,95,190,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(r, r, r, 0, Math.PI * 2);
    g.fill();
  });

/** The glass over it: a rim highlight and a specular cap, upper left. */
const gloss = () =>
  sprite('hud-globe-gloss', 256, (g, s) => {
    const r = s / 2;
    const rim = g.createRadialGradient(r, r, 0, r, r, r);
    rim.addColorStop(0, 'rgba(255,255,255,0)');
    rim.addColorStop(0.84, 'rgba(255,255,255,0)');
    rim.addColorStop(0.96, 'rgba(255,255,255,0.7)');
    rim.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rim;
    g.fillRect(0, 0, s, s);
    const cap = g.createRadialGradient(s * 0.36, s * 0.24, 0, s * 0.36, s * 0.24, s * 0.3);
    cap.addColorStop(0, 'rgba(255,255,255,0.85)');
    cap.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    cap.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cap;
    g.fillRect(0, 0, s, s);
  });

/**
 * LOCATION: a glossy Earth bubble, about 1400 points with land green and sea pale blue,
 * under a specular cap and rim highlight, plus the reference's small ring to its right.
 * Boot: scattered points converge onto the sphere. Idle: it turns slowly.
 */
export function Globe({ t, ref }: WidgetProps) {
  const pts = useMemo(() => globePoints(POINTS, SEED), []);
  const scatter = useMemo(() => {
    const rand = rng(SEED + 1);
    return pts.map(() => ({ x: (rand() - 0.5) * 3, y: (rand() - 0.5) * 2.4, d: rand() }));
  }, [pts]);
  const st = useRef({ t: 1, rot: 0 });

  const { boxRef, canvasRef, redraw } = useCanvasBox(FALLBACK, (g, w, h) => {
    const { t: v, rot } = st.current;
    g.clearRect(0, 0, w, h);
    const R = Math.min(h * 0.44, w * 0.34);
    const cx = w * 0.4;
    const cy = h * 0.5;
    const appear = stage(v, 0, 0.2);
    if (appear <= 0) return;

    const bodyA = ease(stage(v, 0.45, 0.9)) * 0.7;
    if (bodyA > 0) {
      g.globalAlpha = bodyA;
      g.drawImage(body(), cx - R, cy - R, R * 2, R * 2);
    }

    const land = dot('hud-dot-land', '#f2ffe0', '#6fd62c');
    const sea = dot('hud-dot-sea', '#ffffff', '#cdeeff');
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    pts.forEach((p, i) => {
      const x = p.x * cos - p.z * sin;
      const z = p.x * sin + p.z * cos;
      const s = scatter[i];
      const k = ease(stage(v, s.d * 0.35, s.d * 0.35 + 0.6));
      const px = cx + (s.x + (x - s.x) * k) * R;
      const py = cy + (s.y + (-p.y - s.y) * k) * R;
      // behind the sphere: dim; in front: brighter and larger towards the viewer
      const front = z >= 0;
      // settled sea points behind the sphere are culled; land behind stays as a faint ghost
      if (k === 1 && !front && !p.land) return;
      const depthA = front ? (p.land ? 0.75 + 0.25 * z : 0.35 + 0.35 * z) : p.land ? 0.25 : 0.12;
      g.globalAlpha = appear * (1 - k + k * depthA);
      const size = (p.land ? 5 : 3) * (front ? 0.75 + 0.35 * z : 0.6) * (1 + (1 - k) * 0.4);
      g.drawImage(p.land ? land : sea, px - size / 2, py - size / 2, size, size);
    });

    const glossA = ease(stage(v, 0.6, 1));
    if (glossA > 0) {
      g.globalAlpha = glossA;
      g.drawImage(gloss(), cx - R, cy - R, R * 2, R * 2);
      // the small ring at the right
      const r2 = Math.min(w, h) * 0.13;
      const x2 = w * 0.86;
      const y2 = h * 0.7;
      const a0 = -rot * 4;
      g.lineCap = 'round';
      g.strokeStyle = AQUA;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x2, y2, r2, a0, a0 + Math.PI * 1.6 * glossA);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(x2, y2, r2 - 0.6, a0 + 0.15, a0 + 0.15 + 0.5 * glossA);
      g.stroke();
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
      const rot = Math.floor((ms * TURN) / ROT_STEP) * ROT_STEP;
      if (rot === st.current.rot) return;
      st.current.rot = rot;
      redraw();
    },
  );

  return (
    <div ref={boxRef} className="hud-widget hw-canvas" data-widget="globe" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
