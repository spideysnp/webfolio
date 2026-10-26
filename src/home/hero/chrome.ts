/**
 * The chrome title's reflection, painted once per page load after the title's
 * first render: a Bliss-like world (blue sky with soft clouds over a green hill)
 * under a faint dark wireframe grid, like the chrome spheres in metallic-render.jpg.
 */
const W = 1024;
const H = 512;
const HORIZON = 0.52;

/** Shared with the SVG's no-canvas fallback gradient. */
export const SKY_STOPS = [[0, '#2a64cf'], [0.35, '#6fa9ee'], [HORIZON, '#d6ebff']] as const;
export const HILL_STOPS = [[HORIZON, '#a6d84a'], [0.7, '#5aa524'], [1, '#2d6a12']] as const;

let url = '';
let baking: Promise<string> | undefined;

/** The baked image's object URL once a bake has finished, else ''. Synchronous, for a first render. */
export const chromeUrl = (): string => url;

/**
 * Paints the image and encodes it off the main thread with `toBlob`, resolving to an object URL,
 * or '' without canvas 2D / `toBlob` (jsdom). Baked once: later calls share the first bake.
 */
export function bakeChrome(): Promise<string> {
  baking ??= paint().then((u) => (url = u));
  return baking;
}

function paint(): Promise<string> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (!g || typeof c.toBlob !== 'function' || typeof URL.createObjectURL !== 'function') return Promise.resolve('');
  const hy = H * HORIZON;
  // sky
  const sky = g.createLinearGradient(0, 0, 0, hy);
  for (const [o, col] of SKY_STOPS) sky.addColorStop(o / HORIZON, col);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, hy);
  // soft white clouds
  for (const [x, y, rx, ry, a] of [
    [0.12, 0.12, 0.13, 0.045, 0.7],
    [0.38, 0.22, 0.17, 0.05, 0.6],
    [0.66, 0.1, 0.12, 0.04, 0.8],
    [0.86, 0.28, 0.15, 0.05, 0.55],
    [0.24, 0.38, 0.2, 0.04, 0.5],
    [0.58, 0.42, 0.16, 0.035, 0.65],
  ] as const) {
    g.save();
    g.translate(x * W, y * H);
    g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx * W);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.55, `rgba(255,255,255,${a * 0.6})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, rx * W, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // hill
  const hill = g.createLinearGradient(0, hy, 0, H);
  for (const [o, col] of HILL_STOPS) hill.addColorStop((o - HORIZON) / (1 - HORIZON), col);
  g.fillStyle = hill;
  g.fillRect(0, hy, W, H - hy);
  // one darker curved sweep across the hill
  g.fillStyle = 'rgba(20,60,10,.35)';
  g.beginPath();
  g.moveTo(0, H * 0.78);
  g.bezierCurveTo(W * 0.3, H * 0.62, W * 0.62, H * 0.7, W, H * 0.6);
  g.lineTo(W, H * 0.7);
  g.bezierCurveTo(W * 0.6, H * 0.8, W * 0.32, H * 0.74, 0, H * 0.92);
  g.closePath();
  g.fill();
  // horizon
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.fillRect(0, hy - 1, W, 2);
  // wireframe grid
  g.strokeStyle = 'rgba(15,35,70,.28)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = 0.5; x < W; x += 28) {
    g.moveTo(x, 0);
    g.lineTo(x, H);
  }
  for (let y = 0.5; y < H; y += 28) {
    g.moveTo(0, y);
    g.lineTo(W, y);
  }
  g.stroke();
  return new Promise((resolve) => c.toBlob((bl) => resolve(bl ? URL.createObjectURL(bl) : ''), 'image/png'));
}

/** Test hook: forget the baked image. */
export function __resetForTests(): void {
  url = '';
  baking = undefined;
}
