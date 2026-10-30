/**
 * The bubbles' rainbow film, painted once: a conic rainbow kept to a ring near the rim,
 * plus soft swirls across the body (the mockup's `filmImage`). The picture goes to the
 * `--filmImg` custom property on <html>, where every `.rb::before` picks it up.
 */
const S = 256;
let baking = false;

/** Paints the film image and sets `--filmImg`. A no-op if already set or baking, or without canvas 2D / `toBlob` (jsdom). */
export function bakeFilm(): void {
  const root = document.documentElement;
  if (baking || root.style.getPropertyValue('--filmImg')) return;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  // a CPU canvas: it is painted once and read back by toBlob, and a GPU one costs a blocking GPU set-up (~35 ms at load)
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g || typeof c.toBlob !== 'function' || typeof g.createConicGradient !== 'function') return;
  const r = S / 2;
  const cg = g.createConicGradient(0, r, r);
  for (const [o, col] of [[0, '255,70,190,.6'], [0.2, '255,215,80,.5'], [0.4, '80,255,170,.55'], [0.6, '70,170,255,.6'], [0.8, '200,90,255,.55'], [1, '255,70,190,.6']] as const) {
    cg.addColorStop(o, `rgba(${col})`);
  }
  g.fillStyle = cg;
  g.fillRect(0, 0, S, S);
  // keep only a ring near the rim
  const ring = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [o, col] of [[0, 'rgba(0,0,0,0)'], [0.59, 'rgba(0,0,0,0)'], [0.78, 'rgba(0,0,0,.22)'], [0.93, 'rgba(0,0,0,.85)'], [0.98, '#000'], [1, 'rgba(0,0,0,0)']] as const) {
    ring.addColorStop(o, col);
  }
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = ring;
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  const swirl = (cx: number, cy: number, rx: number, ry: number, col: string, a: number) => {
    g.save();
    g.translate(cx * S, cy * S);
    g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx * S * 0.7);
    gr.addColorStop(0, `rgba(${col},${a})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, rx * S * 0.7, 0, 6.283);
    g.fill();
    g.restore();
  };
  g.save();
  g.beginPath();
  g.arc(r, r, r * 0.93, 0, 6.283);
  g.clip();
  swirl(0.28, 0.7, 0.46, 0.26, '255,90,200', 0.2);
  swirl(0.74, 0.36, 0.38, 0.24, '90,255,190', 0.16);
  swirl(0.58, 0.16, 0.34, 0.2, '255,220,90', 0.16);
  swirl(0.2, 0.34, 0.4, 0.28, '110,170,255', 0.17);
  swirl(0.7, 0.82, 0.3, 0.22, '190,110,255', 0.15);
  g.restore();
  baking = true;
  c.toBlob((bl) => {
    baking = false;
    if (bl) root.style.setProperty('--filmImg', `url(${URL.createObjectURL(bl)})`);
  });
}

/** Test hook: forget an interrupted bake. */
export function __resetForTests(): void {
  baking = false;
}
