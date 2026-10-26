/**
 * The aurora ribbons: one fixed canvas down the right 30vw of every page, below
 * the content. They drift on their own, flow faster while the user scrolls, and
 * hold still from Say hi on. Calm: drawn once (again only if the page or size
 * changes). The redraw is skipped when the phase and offset haven't changed.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isCalm } from '../engine/calm';
import { canvasDPR } from '../engine/canvas';
import { layout } from '../engine/layout';
import { addFrameTask } from '../engine/loop';
import { glideTarget } from './scroll';
import { pageHidden } from './shellState';
import { phaseStep, RIBBONS, ribbonEdges, ribbonOffset } from './ribbonModel';

const N = 64;

export default function Ribbons() {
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
    let phase = 0;
    let lastSy: number | null = null;
    let lastKey = '';
    let calmPage = '';
    let calmDrawn = false;

    const size = () => {
      W = layout.vw * 0.3;
      H = layout.vh;
      const dpr = canvasDPR();
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g?.setTransform(dpr, 0, 0, dpr, 0, 0);
      calmDrawn = false;
      lastKey = '';
    };
    size();
    const offResize = layout.onResize(size);

    const offFrame = addFrameTask({
      write: () => {
        if (pageHidden() || !g || !W) return;
        const page = pathRef.current;
        const talk = layout.box('talk');
        const talkTop = talk.h > 0 ? talk.top : Infinity;
        if (isCalm()) {
          if (calmDrawn && calmPage === page) return;
          calmDrawn = true;
          calmPage = page;
        } else {
          const dy = layout.sy - (lastSy ?? layout.sy);
          const inTalk = page === '/' && layout.sy >= talkTop - 2;
          phase += phaseStep(dy, inTalk, glideTarget() === null);
        }
        lastSy = layout.sy;
        const off = ribbonOffset(page, layout.sy, talkTop);
        const key = `${phase}|${off}`;
        if (key === lastKey) return;
        lastKey = key;
        draw(g, W, H, phase, off);
      },
    });

    return () => {
      offFrame();
      offResize();
    };
  }, []);

  return <canvas id="spiral" ref={ref} aria-hidden="true" />;
}

function draw(g: CanvasRenderingContext2D, W: number, H: number, ph: number, off: number) {
  g.clearRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  RIBBONS.forEach((rb, i) => {
    const { A, B } = ribbonEdges(rb, i, W, H, ph, off, N);
    const shape = (k: number) => {
      g.beginPath();
      for (let j = 0; j < A.length; j += 2) {
        const mx = (A[j] + B[j]) / 2, my = (A[j + 1] + B[j + 1]) / 2;
        const ax = mx + (A[j] - mx) * k, ay = my + (A[j + 1] - my) * k;
        if (j) g.lineTo(ax, ay);
        else g.moveTo(ax, ay);
      }
      for (let j = B.length - 2; j >= 0; j -= 2) {
        const mx = (A[j] + B[j]) / 2, my = (A[j + 1] + B[j + 1]) / 2;
        g.lineTo(mx + (B[j] - mx) * k, my + (B[j + 1] - my) * k);
      }
      g.closePath();
    };
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgba(${rb.c1},.12)`);
    grad.addColorStop(0.3, `rgba(${rb.c1},.42)`);
    grad.addColorStop(0.62, `rgba(${rb.c2},.36)`);
    grad.addColorStop(1, `rgba(${rb.c2},.14)`);
    g.globalAlpha = 0.22;
    g.fillStyle = grad;
    shape(2.2);
    g.fill(); // soft glow around it
    g.globalAlpha = 1;
    shape(1);
    g.fill(); // the ribbon
    const edge = (P: number[], col: string, lw: number) => {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      for (let j = 0; j < P.length; j += 2) {
        if (j) g.lineTo(P[j], P[j + 1]);
        else g.moveTo(P[j], P[j + 1]);
      }
      g.stroke();
    };
    edge(A, 'rgba(255,255,255,.5)', 1.3); // glossy highlight edge
    edge(B, `rgba(${rb.c2},.45)`, 1);
  });
  g.globalCompositeOperation = 'source-over';
  // a darker hint of the light on pale sections: a faint teal line along each main ribbon
  g.globalAlpha = 0.18;
  g.strokeStyle = 'rgb(20,140,150)';
  g.lineWidth = 1;
  RIBBONS.slice(0, 2).forEach((rb, i) => {
    const { B } = ribbonEdges(rb, i, W, H, ph, off, N);
    g.beginPath();
    for (let j = 0; j < B.length; j += 2) {
      if (j) g.lineTo(B[j], B[j + 1]);
      else g.moveTo(B[j], B[j + 1]);
    }
    g.stroke();
  });
  g.globalAlpha = 1;
}
