/**
 * The liquid-metal title without WebGL (it can be switched off in the browser):
 * the same shading as metalGL's shader, done in JS on a 2D canvas at 1× resolution.
 * The whole title is shaded once after each bake. After that each frame re-shades only
 * the box the gap and the liquid's flow are changing, at the finest resolution that fits a
 * per-frame budget (full for a resting cursor's gap; ½–¼ for a big slosh, scaled up smoothly),
 * and once it settles, once more at full
 * resolution a band of rows per frame, so even a drag across the whole title stays smooth. No pointer tilt here.
 */
import type { Flow } from './liquidModel';
import { runSliced } from '../../engine/slice';
import { bakeFieldSteps, type MetalEvents, type MetalFrame, type MetalRenderer } from './metalGL';

const sstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

type Box = { x0: number; y0: number; x1: number; y1: number };

/** The gap's edge wobbles by at most this factor (1 + 0.06 + 0.04). */
const WOB_MAX = 1.1;

/**
 * The gap's field at a pixel, for a gap at (hx, hy) of radius r at time t: metalGL's `gap()`,
 * 1.25 × (1 − smoothstep(0.55, 1.35, |d| / (r · wob))) with wob = 1 + 0.06 sin(3a + 2.3t) + 0.04 sin(5a − 3.1t).
 * This runs for every pixel of a moving area, so it takes no trig per pixel: sin(3a) and sin(5a) come
 * from the direction's sine and cosine (multiple-angle formulas), and pixels beyond the widest
 * wobble return 0 straight away.
 */
export function makeGap(hx: number, hy: number, r: number, t: number): (x: number, y: number) => number {
  if (r <= 0) return () => 0;
  const reach2 = (r * 1.35 * WOB_MAX) ** 2;
  const cp = Math.cos(t * 2.3), sp = Math.sin(t * 2.3), cq = Math.cos(t * 3.1), sq = Math.sin(t * 3.1);
  return (x, y) => {
    const dx = x - hx, dy = y - hy, d2 = dx * dx + dy * dy;
    if (d2 >= reach2) return 0;
    const d = Math.sqrt(d2);
    // the direction's sine and cosine (atan2(0, 0) is 0: straight right)
    const s = d > 0 ? dy / d : 0, c = d > 0 ? dx / d : 1;
    const s2 = s * s, c2 = c * c;
    const sin3 = s * (3 - 4 * s2), cos3 = c * (4 * c2 - 3);
    const sin5 = s * (16 * s2 * s2 - 20 * s2 + 5), cos5 = c * (16 * c2 * c2 - 20 * c2 + 5);
    const wob = 1 + 0.06 * (sin3 * cp + cos3 * sp) + 0.04 * (sin5 * cq - cos5 * sq);
    return 1.25 * (1 - sstep(0.55, 1.35, d / (r * wob)));
  };
}

/** A renderer drawing on `canvas` with a 2D context, or null without one. */
export function createMetalCPU(canvas: HTMLCanvasElement, name: string, font: string, events: MetalEvents = {}): MetalRenderer | null {
  const g = canvas.getContext('2d');
  if (!g) return null;
  let W = 1, H = 1;
  let field: Float32Array | null = null;
  let img: ImageData | null = null;
  // the box changed last frame, and everything changed since the last sharp pass
  let last: Box | null = null, touched: Box | null = null;
  // the gap and the flow, for the pixels being shaded
  let hx = 0, hy = 0, hr = 0, ht = 0;
  let flow: Flow | null = null;


  // over the box being shaded (and the margin its samples reach): where the metal came from and
  // what the gap takes out, each computed once. At full resolution (q 1) per pixel, as the source
  // position; for a coarse shade (q = its step) on a q-px grid, as the displacement, which fv
  // interpolates: both fields are smooth, and a full-resolution grid cost more than the shade itself.
  let pb: Float32Array = new Float32Array(0), px0 = 0, py0 = 0, pw = 0, ph = 0, pq = 1;
  const fillPixels = (b: Box, q = 1) => {
    const gap = makeGap(hx, hy, hr, ht);
    const m = 3;
    px0 = b.x0 - Math.ceil(W * 0.004) - m;
    py0 = b.y0 - Math.ceil(W * 0.012) - m;
    pq = q;
    pw = Math.ceil((b.x1 + m - px0) / q) + (q > 1 ? 1 : 0);
    ph = Math.ceil((b.y1 + m - py0) / q) + (q > 1 ? 1 : 0);
    if (pb.length < pw * ph * 3) pb = new Float32Array(pw * ph * 3);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const i = (y * pw + x) * 3, px = px0 + x * q + 0.5, py = py0 + y * q + 0.5;
        let sx = px, sy = py;
        if (flow) {
          // the flow's displacement here, bilinear between grid points (inline: this runs per pixel)
          const f = flow, gx = Math.min(f.cols - 1.001, Math.max(0, px / f.cell)), gy = Math.min(f.rows - 1.001, Math.max(0, py / f.cell));
          const c0 = Math.floor(gx), r0 = Math.floor(gy), tx = gx - c0, ty = gy - r0;
          const a = (r0 * f.cols + c0) * 4, b2 = a + 4, c = a + f.cols * 4, d2 = c + 4;
          sx -= (f.s[a] * (1 - tx) + f.s[b2] * tx) * (1 - ty) + (f.s[c] * (1 - tx) + f.s[d2] * tx) * ty;
          sy -= (f.s[a + 1] * (1 - tx) + f.s[b2 + 1] * tx) * (1 - ty) + (f.s[c + 1] * (1 - tx) + f.s[d2 + 1] * tx) * ty;
        }
        pb[i] = q > 1 ? sx - px : sx;
        pb[i + 1] = q > 1 ? sy - py : sy;
        pb[i + 2] = gap(px, py);
      }
    }
  };
  /** The letters' field, bilinear (canvas px, clamped): 0 = outline, 1 = tube profile. */
  const fieldAt = (x: number, y: number, ch: 0 | 1) => {
    const fx = Math.min(W - 1.001, Math.max(0, x - 0.5)), fy = Math.min(H - 1.001, Math.max(0, y - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, f = field!;
    const at = (cx: number, cy: number) => f[(cy * W + cx) * 2 + ch];
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  /** The field at a pixel with the flow and the gap applied. */
  const fv = (x: number, y: number, ch: 0 | 1) => {
    let sx = x, sy = y, gp = 0;
    if (pq > 1) {
      const gx = (x - 0.5 - px0) / pq, gy = (y - 0.5 - py0) / pq;
      if (gx >= 0 && gy >= 0 && gx < pw - 1 && gy < ph - 1) {
        const c0 = Math.floor(gx), r0 = Math.floor(gy), tx = gx - c0, ty = gy - r0;
        const a = (r0 * pw + c0) * 3, b = a + 3, c = a + pw * 3, d = c + 3;
        const w0 = (1 - tx) * (1 - ty), w1 = tx * (1 - ty), w2 = (1 - tx) * ty, w3 = tx * ty;
        sx += pb[a] * w0 + pb[b] * w1 + pb[c] * w2 + pb[d] * w3;
        sy += pb[a + 1] * w0 + pb[b + 1] * w1 + pb[c + 1] * w2 + pb[d + 1] * w3;
        gp = pb[a + 2] * w0 + pb[b + 2] * w1 + pb[c + 2] * w2 + pb[d + 2] * w3;
      }
      return fieldAt(sx, sy, ch) - (ch === 0 ? gp : gp * 0.8);
    }
    const cx = Math.floor(x) - px0, cy = Math.floor(y) - py0;
    if (cx >= 0 && cy >= 0 && cx < pw && cy < ph) {
      const i = (cy * pw + cx) * 3;
      sx = pb[i];
      sy = pb[i + 1];
      gp = pb[i + 2];
    }
    return fieldAt(sx, sy, ch) - (ch === 0 ? gp : gp * 0.8);
  };
  const height = (x: number, y: number) => {
    const d = Math.min(1, Math.max(0, (fv(x, y, 1) - 0.25) / 0.55));
    return Math.sqrt(1 - (1 - d) * (1 - d));
  };

  const env = (rx: number, ry: number, out: number[]) => {
    const y = ry;
    if (y > 0.03) {
      const k = sstep(0.03, 0.55, y), kk = Math.pow(k, 0.7);
      let r = mix(0.86, 0.42, kk), gg = mix(0.87, 0.46, kk), b = mix(0.94, 0.68, kk);
      const cl = Math.sin(rx * 5 + y * 17 + Math.sin(rx * 11) * 0.8) * 0.5 + 0.5;
      const m = sstep(0.45, 1, cl) * (1 - k * 0.6) * 0.5;
      r = mix(r, 0.97, m); gg = mix(gg, 0.97, m); b = mix(b, 1, m);
      out[0] = r; out[1] = gg; out[2] = b;
    } else if (y > -0.015) {
      const k = sstep(-0.015, 0.03, y);
      out[0] = mix(0.06, 0.98, k); out[1] = mix(0.08, 0.98, k); out[2] = mix(0.16, 1, k);
    } else {
      const k = sstep(-0.015, -0.7, y);
      let r = mix(0.78, 0.32, k), gg = mix(0.72, 0.28, k), b = mix(0.63, 0.25, k);
      const rk = Math.sin(rx * 4 + 1.3) * Math.sin(y * 6 - 0.7) * 0.5 + 0.5;
      const m = sstep(0.6, 0.9, rk) * sstep(0.15, 0.5, -y) * 0.6;
      r = mix(r, 0.16, m); gg = mix(gg, 0.14, m); b = mix(b, 0.13, m);
      out[0] = r; out[1] = gg; out[2] = b;
    }
  };

  const col = [0, 0, 0];
  // the light, up and to the left (no tilt on the CPU)
  const Ll = Math.hypot(-0.5, 0.65, 0.6), Lx = -0.5 / Ll, Ly = 0.65 / Ll, Lz = 0.6 / Ll;
  const SH = [0.05, 0.08, 0.14], RIM = [0.1, 0.11, 0.14];
  const rgb = [0, 0, 0];

  // the low-resolution copy of a moving area, scaled up smoothly onto the canvas
  const low = document.createElement('canvas');
  const lg = low.getContext('2d');
  /**
   * Shade the pixels in `b`. `step` 1: into `img` at full resolution. `step` n > 1: one pixel in
   * n × n, into a small image that `paintLow` scales up with smoothing (soft, never blocky).
   */
  const shade = (b: Box, step = 1): ImageData => {
    fillPixels(b, step);
    const lw = Math.ceil((b.x1 - b.x0) / step), lh = Math.ceil((b.y1 - b.y0) / step);
    const out = step === 1 ? img! : g.createImageData(lw, lh);
    const d = out.data, e = 2, s = W * 0.02, shx = W * 0.004, shy = W * 0.012;
    const put = (x: number, y: number, r: number, gg: number, bb: number, al: number) => {
      const i = step === 1 ? (y * W + x) * 4 : (((y - b.y0) / step) * lw + (x - b.x0) / step) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = al;
    };
    for (let y = b.y0; y < b.y1; y += step) {
      for (let x = b.x0; x < b.x1; x += step) {
        const px = x + 0.5, py = y + 0.5;
        const f = fv(px, py, 0);
        // the edge's softness: one output pixel wide (wider when each sample stands for step × step pixels)
        const aa = Math.max(Math.abs(fv(px + 1, py, 0) - f) + Math.abs(fv(px, py + 1, 0) - f), 1e-4) * step;
        const a = sstep(0.5 - aa, 0.5 + aa, f);
        const sh = sstep(0.08, 0.55, fv(px - shx, py - shy, 0)) * 0.28;
        if (a <= 0) {
          // straight alpha in ImageData: the shadow's colour at its own opacity
          put(x, y, SH[0] * 255, SH[1] * 255, SH[2] * 255, sh * 255);
          continue;
        }
        const gx = height(px + e, py) - height(px - e, py), gy = height(px, py + e) - height(px, py - e);
        let nx = -gx * s, ny = gy * s, nz = 1;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        // the view through this pixel, bounced off the surface
        let vx = (px / W - 0.5) * 0.5, vy = (0.5 - py / H) * 0.9, vz = -1;
        const vl = Math.hypot(vx, vy, vz);
        vx /= vl; vy /= vl; vz /= vl;
        const dn = vx * nx + vy * ny + vz * nz;
        const rx = vx - 2 * dn * nx, ry = vy - 2 * dn * ny + 0.06, rz = vz - 2 * dn * nz;
        const rl = Math.hypot(rx, ry, rz);
        env(rx / rl, ry / rl, col);
        // highlights: reflect(-L, n).z
        const ln = -Lx * nx - Ly * ny - Lz * nz;
        const sp = Math.max(-Lz - 2 * ln * nz, 0);
        const hl = Math.pow(sp, 140) * 1.6 + Math.pow(sp, 24) * 0.35 + Math.pow(sp, 6) * 0.08;
        const away = mix(1, 0.8, sstep(0.6, 0.98, 1 - nz));
        // the thin dark edge line only at full resolution: coarse samples catch it in dots
        const rim = step === 1 ? (1 - sstep(0.5, 0.53, f)) * 0.5 : 0;
        const alpha = a + sh * (1 - a);
        for (let c = 0; c < 3; c++) {
          let v = Math.min(1, Math.max(0, (col[c] + hl) * away));
          v = mix(v, v * v * (3 - 2 * v), 0.6);
          v = mix(v, RIM[c], rim);
          // the metal over its own shadow, then back to straight alpha
          rgb[c] = ((v * a + SH[c] * sh * (1 - a)) / alpha) * 255;
        }
        put(x, y, rgb[0], rgb[1], rgb[2], alpha * 255);
      }
    }
    return out;
  };
  /** Draw a low-resolution shade of `b` (from `shade(b, step)`) over it, scaled up smoothly. */
  const paintLow = (b: Box, lo: ImageData) => {
    if (!lg) return;
    low.width = lo.width;
    low.height = lo.height;
    lg.putImageData(lo, 0, 0);
    g.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(low, 0, 0, lo.width, lo.height, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  };

  const union = (a: Box | null, b: Box | null): Box | null =>
    !a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
  /** A box around (x0..x1, y0..y1) grown by `reach`, the normal step and the shadow's offset, clipped to the canvas. */
  const grown = (x0: number, y0: number, x1: number, y1: number, reach: number): Box => ({
    x0: Math.max(0, Math.floor(x0 - reach - 3)),
    y0: Math.max(0, Math.floor(y0 - reach - 3)),
    x1: Math.min(W, Math.ceil(x1 + reach + 3 + W * 0.004)),
    y1: Math.min(H, Math.ceil(y1 + reach + 3 + W * 0.012)),
  });
  /** Everything the gap and the flow can change this frame. */
  const liveBox = (): Box | null => {
    let b = hr > 0 ? grown(hx, hy, hx, hy, hr * 1.35 * 1.1) : null;
    if (flow?.active) {
      const f = flow;
      let c0 = f.cols, c1 = -1, r0 = f.rows, r1 = -1, most = 0;
      for (let r = 0; r < f.rows; r++) {
        for (let c = 0; c < f.cols; c++) {
          const i = (r * f.cols + c) * 4, m = Math.hypot(f.s[i], f.s[i + 1]);
          if (m < 0.25) continue; // under a quarter pixel: nothing to see
          most = Math.max(most, m);
          c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r);
        }
      }
      if (c1 >= 0) b = union(b, grown((c0 - 1) * f.cell, (r0 - 1) * f.cell, (c1 + 1) * f.cell, (r1 + 1) * f.cell, most));
    }
    return b;
  };
  const blit = (b: Box) => g.putImageData(img!, 0, 0, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);

  /** About this many pixels shaded per frame while the liquid moves (~5 ms). */
  const PIXELS_PER_FRAME = 30000;
  /** About this many pixels re-shaded sharp per frame once the liquid has settled. */
  const SHARP_PER_FRAME = 24000;
  let sharpJob = 0;
  /** What a sharp pass still has to cover (rows from `pending.y0` down); kept if a new move interrupts it. */
  let pending: Box | null = null;
  const sharpen = (b: Box) => {
    const job = ++sharpJob, rows = Math.max(4, Math.floor(SHARP_PER_FRAME / Math.max(1, b.x1 - b.x0)));
    pending = { ...b };
    const band = () => {
      // a newer move or bake took over (it keeps `pending` to finish later)
      if (job !== sharpJob || !img || !field || !pending) return;
      const part = { x0: pending.x0, x1: pending.x1, y0: pending.y0, y1: Math.min(pending.y1, pending.y0 + rows) };
      shade(part);
      blit(part);
      pending = part.y1 < pending.y1 ? { ...pending, y0: part.y1 } : null;
      if (pending) requestAnimationFrame(band);
    };
    band();
  };

  let cancelBake: (() => void) | null = null;
  /** The current bake is done and on the canvas: draws may touch it. */
  let shown = false;
  /** Bake the letters for W × H, then shade the whole title a band of rows at a time (~45 ms in all), yielding in between. */
  function* bakeAndShade(nW: number, nH: number): Generator<void, boolean, void> {
    const f = yield* bakeFieldSteps(name, font, nW, nH, false);
    if (!f) return false;
    W = nW;
    H = nH;
    field = f;
    hr = 0;
    flow = null;
    last = touched = pending = null;
    pw = ph = 0;
    img = g!.createImageData(W, H);
    const rows = Math.max(4, Math.floor(SHARP_PER_FRAME / W));
    for (let y = 0; y < H; y += rows) {
      shade({ x0: 0, y0: y, x1: W, y1: Math.min(H, y + rows) });
      yield;
    }
    return true;
  }

  return {
    resize(w, h) {
      const nW = Math.max(1, Math.round(w)), nH = Math.max(1, Math.round(h));
      cancelBake?.();
      // until the new field is baked and shaded the old picture stays and draws do nothing
      shown = false;
      sharpJob++;
      cancelBake = runSliced(bakeAndShade(nW, nH), (ok) => {
        cancelBake = null;
        if (!ok || !img) return;
        shown = true;
        canvas.width = W;
        canvas.height = H;
        g.putImageData(img, 0, 0);
        events.ready?.();
      });
    },
    draw({ hole, flow: fl, t }: MetalFrame) {
      if (!shown || !field || !img) return;
      hx = hole.x; hy = hole.y; hr = hole.r; ht = t;
      flow = fl?.active ? fl : null;
      const now = liveBox();
      if (now) {
        // moving: half resolution over what changed (where it was last frame and where it is now)
        sharpJob++; // moving again: pause any sharp pass, and keep what it hadn't reached
        const dirty = union(last, now)!;
        last = now;
        touched = union(union(touched, pending), now);
        pending = null;
        if (dirty.x1 > dirty.x0 && dirty.y1 > dirty.y0) {
          // coarser while a big area is moving: nobody sees fine detail in liquid on the move
          // the finest resolution that fits the frame's budget: a resting cursor's small gap is
          // drawn sharp; only a big slosh drops to ½–¼ resolution, and only while it moves
          const area = (dirty.x1 - dirty.x0) * (dirty.y1 - dirty.y0);
          const step = Math.min(4, Math.ceil(Math.sqrt(area / PIXELS_PER_FRAME)));
          if (step === 1) {
            shade(dirty);
            blit(dirty);
          } else paintLow(dirty, shade(dirty, step));
        }
      } else if (touched) {
        // settled: everything it touched, once more and sharp, a band of rows a frame so it never stutters
        sharpen(union(touched, last)!);
        last = touched = null;
      }
    },
    dispose() {
      sharpJob++;
      cancelBake?.();
      field = null;
      img = null;
    },
  };
}
