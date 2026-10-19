/**
 * The bubble flood model: a rush of soap bubbles and a band of water rise up
 * the screen, the page swaps underneath while the water covers it, then they
 * rise away. Pure timing and placement (makeFlood, floodFrame, bubbleY,
 * bubbleX) plus the bubble sprite and the painter used by PageTransition.
 * Every value is the mockup's (aero-page-v44.html, bubbleWipe/drawBubbleWipe).
 */
import { sprite } from '../engine/canvas';

export type Bubble = {
  x: number;
  y0: number;
  r: number;
  /** Sprite variant 0–5. */
  v: number;
  ph: number;
  sp: number;
  sway: number;
  wob: number;
  wf: number;
};

export const FLOOD_COUNT = 340;
/** ms for the water to cross; the flood ends at TOTAL + 80. */
export const TOTAL = 1050;
/** Water band height, in screen heights. */
export const BAND = 1.8;
export const VARIANTS = 6;

/** A dense flood: lots of small bubbles, a good number of mid ones, a few big ones, sorted so the big ones draw last (in front). */
export function makeFlood(W: number, H: number, rand: () => number = Math.random): Bubble[] {
  const bubs: Bubble[] = [];
  for (let i = 0; i < FLOOD_COUNT; i++) {
    const r = 5 + rand() ** 2.2 * 140;
    const x = rand() * W;
    const y0 = H + r + rand() * H * 1.5;
    const ph = rand() * 6;
    const sp = 0.85 + rand() * 0.5 + (r < 20 ? 0.25 : 0);
    const sway = 2 + rand() * 9;
    const wob = 0.03 + rand() * 0.04;
    const wf = 90 + rand() * 80;
    bubs.push({ x, y0, r, v: i % VARIANTS, ph, sp, sway, wob, wf });
  }
  return bubs.sort((a, b) => a.r - b.r);
}

/**
 * The flood at `e` ms. `top` is the water band's top edge (the band is BAND·H tall);
 * `covered` turns on once the top is a tenth of the screen above the window (the swap
 * moment) and stays on; `hides` is true only while the band fills the whole window.
 */
export function floodFrame(e: number, H: number): { k: number; top: number; covered: boolean; hides: boolean; done: boolean } {
  const k = Math.min(1, e / TOTAL);
  const top = H * (1.05 - k * 3);
  const covered = top + H * 0.1 <= 0;
  return { k, top, covered, hides: covered && top + H * BAND * 0.9 >= H, done: e > TOTAL + 80 };
}

export const bubbleY = (b: Bubble, k: number, H: number): number => b.y0 - k * H * 3.1 * b.sp;
export const bubbleX = (b: Bubble, e: number): number => b.x + Math.sin(e / 160 + b.ph) * b.sway;

/**
 * A realistic soap bubble, the hero recipe: almost clear inside, a bright thin rim, a
 * rainbow film swirling near the edge, a soft window highlight top-left and a faint
 * reflection bottom-right. Six variants (the film turned to a different angle).
 */
export const wipeBubble = (v: number): HTMLCanvasElement =>
  sprite('wipeBub' + v, 160, (g, S) => {
    const r = S / 2;
    const film = document.createElement('canvas');
    film.width = film.height = S;
    const f = film.getContext('2d') as CanvasRenderingContext2D;
    // rainbow film: a conic sweep, kept only in a ring near the rim
    const cg = f.createConicGradient(v * 1.05, r, r);
    (
      [
        [0, '255,60,180'],
        [0.2, '255,210,60'],
        [0.4, '60,255,170'],
        [0.6, '60,160,255'],
        [0.8, '190,80,255'],
        [1, '255,60,180'],
      ] as const
    ).forEach(([o, c]) => cg.addColorStop(o, `rgba(${c},1)`));
    f.fillStyle = cg;
    f.fillRect(0, 0, S, S);
    const ring = f.createRadialGradient(r, r, 0, r, r, r);
    ring.addColorStop(0, 'rgba(0,0,0,0)');
    ring.addColorStop(0.5, 'rgba(0,0,0,0)');
    ring.addColorStop(0.74, 'rgba(0,0,0,.22)');
    ring.addColorStop(0.92, 'rgba(0,0,0,.5)');
    ring.addColorStop(1, 'rgba(0,0,0,0)');
    f.globalCompositeOperation = 'destination-in';
    f.fillStyle = ring;
    f.fillRect(0, 0, S, S);
    // body: clear middle, a cool tint toward the edge, then the bright rim
    const body = g.createRadialGradient(r, r, 0, r, r, r);
    body.addColorStop(0, 'rgba(255,255,255,0)');
    body.addColorStop(0.62, 'rgba(210,240,255,.05)');
    body.addColorStop(0.8, 'rgba(210,240,255,.16)');
    body.addColorStop(0.92, 'rgba(255,255,255,.42)');
    body.addColorStop(0.975, 'rgba(255,255,255,.9)');
    body.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = body;
    g.fillRect(0, 0, S, S);
    g.globalAlpha = 0.45;
    g.drawImage(film, 0, 0);
    g.globalAlpha = 1;
    // window highlight
    g.save();
    g.translate(r * 0.68, r * 0.5);
    g.rotate(-0.5);
    g.scale(1, 0.55);
    const hl = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.36);
    hl.addColorStop(0, 'rgba(255,255,255,.55)');
    hl.addColorStop(0.6, 'rgba(255,255,255,.16)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl;
    g.beginPath();
    g.arc(0, 0, r * 0.36, 0, 6.283);
    g.fill();
    g.restore();
    // soft blooming hot spots where the sun reflects (no star shapes)
    const spot = (x: number, y: number, R: number, a: number) => {
      const sg = g.createRadialGradient(x, y, 0, x, y, R);
      sg.addColorStop(0, `rgba(255,255,255,${a})`);
      sg.addColorStop(0.12, `rgba(255,255,255,${a * 0.6})`);
      sg.addColorStop(0.45, `rgba(255,255,255,${a * 0.15})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.beginPath();
      g.arc(x, y, R, 0, 6.283);
      g.fill();
    };
    spot(r * 0.62, r * 0.52, r * 0.3, 0.95);
    spot(r * 1.42, r * 1.5, r * 0.12, 0.7);
    // faint reflection low on the opposite side
    g.save();
    g.translate(r * 1.36, r * 1.62);
    g.rotate(-0.6);
    g.scale(1, 0.35);
    const rf = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.26);
    rf.addColorStop(0, 'rgba(255,255,255,.5)');
    rf.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rf;
    g.beginPath();
    g.arc(0, 0, r * 0.26, 0, 6.283);
    g.fill();
    g.restore();
  });

/** Paint every variant now, so the first flood doesn't stall building them. */
export function prepaintWipeBubbles(): void {
  for (let v = 0; v < VARIANTS; v++) wipeBubble(v);
}

/** Draw the flood at `e` ms into `g` (a W × H CSS-px context). */
export function paintFlood(g: CanvasRenderingContext2D, bubs: readonly Bubble[], e: number, W: number, H: number): void {
  const { k, top } = floodFrame(e, H);
  g.clearRect(0, 0, W, H);
  // a wash of water rises with the flood; it is tall enough to hide the page for a moment while the swap happens
  const bot = top + H * BAND;
  if (bot > 0 && top < H) {
    const wash = g.createLinearGradient(0, top, 0, bot);
    wash.addColorStop(0, 'rgba(190,232,255,0)');
    wash.addColorStop(0.1, 'rgba(170,224,252,.96)');
    wash.addColorStop(0.5, 'rgba(120,196,244,1)');
    wash.addColorStop(0.9, 'rgba(95,175,238,.96)');
    wash.addColorStop(1, 'rgba(95,175,238,0)');
    g.fillStyle = wash;
    g.fillRect(0, Math.max(0, top), W, Math.min(H, bot) - Math.max(0, top));
  }
  for (const b of bubs) {
    const y = bubbleY(b, k, H);
    if (y < -b.r * 1.2 || y > H + b.r * 1.2) continue;
    const x = bubbleX(b, e);
    // each one wobbles a little as it rises, like a real bubble
    const w = Math.sin(e / b.wf + b.ph) * b.wob;
    const rx = b.r * (1 + w), ry = b.r * (1 - w);
    g.drawImage(wipeBubble(b.v), x - rx, y - ry, rx * 2, ry * 2);
  }
}
