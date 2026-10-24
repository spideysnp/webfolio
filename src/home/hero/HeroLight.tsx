/**
 * The hero's sun, bokeh and light leak: one fixed full-window canvas drawn at
 * 0.6x (soft light needs no more). The sun sits still at the top; scrolling
 * swells it into a ring of light that washes the whole screen, then it clears
 * into About. Past the hero or off `/` the canvas is cleared once and hidden.
 * Calm: the still sun is drawn once (no growth, nothing turns) and redrawn
 * only when the scroll changes.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isCalm } from '../../engine/calm';
import { sprite } from '../../engine/canvas';
import { addFrameTask } from '../../engine/loop';
import { layout } from '../../engine/layout';
import { pageHidden } from '../../shell/shellState';
import { leakValues, makeOrbs, sunRadius, type Orb } from './lightModel';

const RES = 0.6;

const sunSprite = () =>
  sprite('sun', 256, (g, S) => {
    if (!g) return;
    const r = S / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.08, 'rgba(255,253,240,.95)');
    gr.addColorStop(0.22, 'rgba(255,245,215,.5)');
    gr.addColorStop(0.5, 'rgba(255,235,200,.14)');
    gr.addColorStop(1, 'rgba(255,230,200,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  });

/** A big soft ring with a warm-red rim and a cyan fringe, like a lens light leak. */
const leakSprite = () =>
  sprite('leak', 384, (g, S) => {
    if (!g) return;
    const r = S / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,.5)');
    gr.addColorStop(0.55, 'rgba(255,246,240,.32)');
    gr.addColorStop(0.74, 'rgba(255,170,170,.3)');
    gr.addColorStop(0.82, 'rgba(255,110,120,.38)');
    gr.addColorStop(0.88, 'rgba(255,215,230,.24)');
    gr.addColorStop(0.93, 'rgba(150,230,255,.26)');
    gr.addColorStop(1, 'rgba(150,230,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  });

/** Soft sun rays: uneven spokes, blurred, so the sun visibly turns. */
const raysSprite = () =>
  sprite('rays', 512, (g, S) => {
    if (!g) return;
    const r = S / 2;
    g.translate(r, r);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + (i % 3) * 0.09, len = r * (0.55 + ((i * 37) % 10) / 22), w = 0.05 + ((i * 13) % 5) * 0.012;
      const gr = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      gr.addColorStop(0, 'rgba(255,255,248,.55)');
      gr.addColorStop(1, 'rgba(255,250,235,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a - w) * len, Math.sin(a - w) * len);
      g.lineTo(Math.cos(a + w) * len, Math.sin(a + w) * len);
      g.closePath();
      g.fill();
    }
    const c2 = document.createElement('canvas');
    c2.width = c2.height = S;
    const g2 = c2.getContext('2d');
    if (!g2) return;
    g2.filter = 'blur(5px)';
    g2.drawImage(g.canvas, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'copy';
    g.drawImage(c2, 0, 0);
  });

const discSprite = (col: string) =>
  sprite(`disc${col}`, 128, (g, S) => {
    if (!g) return;
    const r = S / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, `rgba(${col},.8)`);
    gr.addColorStop(0.78, `rgba(${col},1)`);
    gr.addColorStop(0.9, `rgba(${col},1)`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  });

export default function HeroLight() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { pathname } = useLocation();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext('2d');
    let W = 0, H = 0;
    let orbs: Orb[] = [];
    let orbsW = 0;
    let drawn = false; // the canvas holds a picture (so it is visible and needs clearing)
    let lastSy = NaN;
    let frames = 0;
    let sunRot = 0, sunLastSy = 0;

    const size = () => {
      W = layout.vw || window.innerWidth;
      H = layout.box('hero').h || layout.vh || window.innerHeight;
      cv.width = Math.ceil(W * RES);
      cv.height = Math.ceil(H * RES);
      g?.setTransform(RES, 0, 0, RES, 0, 0);
      if (orbs.length) orbs.forEach((o) => o.dist *= W / orbsW);
      else orbs = makeOrbs(W);
      orbsW = W;
      lastSy = NaN; // redraw even when calm and the scroll hasn't moved
    };
    size();
    const offResize = layout.onResize(size);

    const offFrame = addFrameTask({
      write: (t) => {
        if (pageHidden() || !W) return;
        const calm = isCalm();
        const s = layout.sy / (layout.vh || H);
        if (s >= 1.05 || pathRef.current !== '/') {
          if (drawn || cv.style.display !== 'none') {
            g?.clearRect(0, 0, W, H);
            drawn = false;
            cv.style.display = 'none';
            lastSy = NaN;
          }
          return;
        }
        if (!g) return;
        if (!drawn) cv.style.display = '';
        frames++;
        // calm waits for the scroll; otherwise (only drifting) every other frame
        if (drawn && layout.sy === lastSy && (calm || frames & 1)) return;
        lastSy = layout.sy;
        g.clearRect(0, 0, W, H);
        drawn = true;
        const { grow, out, k } = leakValues(s, calm);
        const sx = W * 0.84, sy = H * 0.1; // stationary sun
        // it turns slowly all the time, and a little faster while you scroll
        if (!calm) sunRot += 0.0016 + Math.min(0.05, Math.abs(layout.sy - sunLastSy) * 0.0006);
        sunLastSy = layout.sy;
        const sr = sunRadius(W, grow);
        g.globalAlpha = out;
        g.drawImage(sunSprite(), sx - sr, sy - sr, sr * 2, sr * 2);
        const rr = sr * 1.05;
        g.save();
        g.translate(sx, sy);
        g.rotate(sunRot);
        g.globalAlpha = 0.6 * out;
        g.drawImage(raysSprite(), -rr, -rr, rr * 2, rr * 2);
        g.restore();
        // the leak ring opens out from the sun and circles round it as it sweeps across the frame
        if (k > 0.01) {
          const lr = W * (0.25 + 1.3 * grow), la = 2.3 + sunRot * 0.6, ld = Math.hypot(W * 0.35, H * 0.45) * grow;
          const lx = sx + Math.cos(la) * ld, ly = sy + Math.sin(la) * ld;
          g.globalAlpha = 0.9 * k;
          g.drawImage(leakSprite(), lx - lr, ly - lr, lr * 2, lr * 2);
          g.globalAlpha = 0.75 * k * k; // and the whole screen washes out bright
          g.fillStyle = 'rgb(255,250,244)';
          g.fillRect(0, 0, W, H);
        }
        const cx = W * 0.5, cy = H * 0.55, spread = 1 + grow * 2.2, big = 1 + grow * 1.8;
        const orbTurn = calm ? 0 : sunRot * 0.8 + s * 1.8; // circles orbit with the rays, and turn further the more you scroll
        for (const o of orbs) {
          let x: number, y: number;
          if (o.kind === 'sun') {
            if (!calm) o.ang += o.spin * 16;
            const a = o.ang + orbTurn;
            x = sx + Math.cos(a) * o.dist * spread;
            y = sy + Math.sin(a) * o.dist * 0.7 * spread;
          } else {
            const dx = (cx - sx) * o.t * spread + o.off, dy = (cy - sy) * o.t * spread - o.off * 0.5;
            const c = Math.cos(orbTurn * 0.5), sn = Math.sin(orbTurn * 0.5);
            x = sx + dx * c - dy * sn; // the lens-ghost line swings round the sun as well
            y = sy + dx * sn + dy * c;
          }
          const a = o.a * out * (1 + grow) * (calm ? 1 : 0.7 + 0.3 * Math.sin(t / 1100 + o.ph)), r = o.r * big;
          g.globalAlpha = Math.min(1, a);
          g.drawImage(discSprite(o.col), x - r, y - r, r * 2, r * 2);
        }
        g.globalAlpha = 1;
      },
    });

    return () => {
      offFrame();
      offResize();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 6 }}
    />
  );
}
