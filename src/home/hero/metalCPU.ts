/**
 * The liquid-metal title without WebGL (it can be switched off in the browser): the same
 * shading as metalGL's shader, done in JS on a 2D canvas at 1× resolution. After each bake the
 * title at rest is shaded once, in slices, with 2 × 2 samples per pixel (smooth edges and lines).
 * While the liquid moves, each frame warps that rest image through the flow and cuts the gap
 * in, at full resolution, over just the box that changed; when it settles the rest image is put
 * back exactly. So it is sharp both moving and at rest. No pointer tilt here.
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
  /** The title at rest, premultiplied RGBA floats (0–1), shaded once per bake with 2 × 2 samples. */
  let rest: Float32Array | null = null;
  /** The box the liquid changed last frame, and everything it changed since it was last at rest. */
  let last: Box | null = null, touched: Box | null = null;
  // the gap and the flow, for the pixels being shaded
  let hx = 0, hy = 0, hr = 0, ht = 0;
  let flow: Flow | null = null;


  /** The letters' field, bilinear (canvas px, clamped): 0 = outline, 1 = tube profile. */
  const fieldAt = (x: number, y: number, ch: 0 | 1) => {
    const fx = Math.min(W - 1.001, Math.max(0, x - 0.5)), fy = Math.min(H - 1.001, Math.max(0, y - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, f = field!;
    const at = (cx: number, cy: number) => f[(cy * W + cx) * 2 + ch];
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  /** The metal's height at rest: a round tube profile from the wide field. */
  const height = (x: number, y: number) => {
    const d = Math.min(1, Math.max(0, (fieldAt(x, y, 1) - 0.25) / 0.55));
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

  /** The 2 × 2 sample offsets within a pixel used for the rest image (smooth edges, no dotted lines). */
  const SS = [-0.25, 0.25];
  const acc = [0, 0, 0, 0];
  /**
   * Shade the pixels in `b` of the title at rest (no gap, no flow) into `rest`, premultiplied,
   * averaging 2 × 2 samples per pixel: thin lines (the rim, the reflected horizon) come out smooth.
   */
  const shadeRest = (b: Box) => {
    const d = rest!, e = 2, s = W * 0.02, shx = W * 0.004, shy = W * 0.012;
    for (let y = b.y0; y < b.y1; y++) {
      for (let x = b.x0; x < b.x1; x++) {
        acc[0] = acc[1] = acc[2] = acc[3] = 0;
        for (const oy of SS) {
          for (const ox of SS) {
            const px = x + 0.5 + ox, py = y + 0.5 + oy;
            const f = fieldAt(px, py, 0);
            const aa = Math.max(Math.abs(fieldAt(px + 1, py, 0) - f) + Math.abs(fieldAt(px, py + 1, 0) - f), 1e-4);
            const a = sstep(0.5 - aa, 0.5 + aa, f);
            const sh = sstep(0.08, 0.55, fieldAt(px - shx, py - shy, 0)) * 0.28;
            if (a <= 0) {
              for (let c = 0; c < 3; c++) acc[c] += SH[c] * sh;
              acc[3] += sh;
              continue;
            }
            const gx = height(px + e, py) - height(px - e, py), gy = height(px, py + e) - height(px, py - e);
            let nx = -gx * s, ny = gy * s, nz = 1;
            const nl = Math.hypot(nx, ny, nz);
            nx /= nl; ny /= nl; nz /= nl;
            // the view through this point, bounced off the surface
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
            const rim = (1 - sstep(0.5, 0.53, f)) * 0.5;
            for (let c = 0; c < 3; c++) {
              let v = Math.min(1, Math.max(0, (col[c] + hl) * away));
              v = mix(v, v * v * (3 - 2 * v), 0.6);
              v = mix(v, RIM[c], rim);
              // the metal over its own shadow, premultiplied
              acc[c] += v * a + SH[c] * sh * (1 - a);
            }
            acc[3] += a + sh * (1 - a);
          }
        }
        const i = (y * W + x) * 4;
        for (let c = 0; c < 4; c++) d[i + c] = acc[c] * 0.25;
      }
    }
  };

  /** Copy the rest image over `b` of the canvas picture (straight alpha for ImageData). */
  const restore = (b: Box) => {
    const d = img!.data, r = rest!;
    for (let y = b.y0; y < b.y1; y++) {
      for (let x = b.x0; x < b.x1; x++) {
        const i = (y * W + x) * 4, al = r[i + 3];
        const inv = al > 1e-4 ? 255 / al : 0;
        d[i] = r[i] * inv; d[i + 1] = r[i + 1] * inv; d[i + 2] = r[i + 2] * inv; d[i + 3] = al * 255;
      }
    }
  };

  /**
   * The moving liquid over `b`, at full resolution: every pixel shows the rest image from where the
   * flow says its metal came from (bilinear, premultiplied, so it stays sharp), and the gap cuts
   * the metal away with a soft, darkened lip. Much cheaper than shading, so it never drops resolution.
   */
  // the flow's displacement along the current row at each grid column (the flow is smooth, so a
  // pixel only interpolates between its two columns)
  let rowDx = new Float32Array(0), rowDy = new Float32Array(0);
  const warp = (b: Box) => {
    const d = img!.data, r = rest!, gap = makeGap(hx, hy, hr, ht), f = flow;
    if (f && rowDx.length < f.cols) {
      rowDx = new Float32Array(f.cols);
      rowDy = new Float32Array(f.cols);
    }
    const gapR = hr * 1.35 * WOB_MAX + 1;
    for (let y = b.y0; y < b.y1; y++) {
      const py = y + 0.5;
      if (f) {
        const gy = Math.min(f.rows - 1.001, Math.max(0, py / f.cell)), r0 = Math.floor(gy), ty = gy - r0;
        for (let c = 0; c < f.cols; c++) {
          const a = (r0 * f.cols + c) * 4, a2 = a + f.cols * 4;
          rowDx[c] = f.s[a] * (1 - ty) + f.s[a2] * ty;
          rowDy[c] = f.s[a + 1] * (1 - ty) + f.s[a2 + 1] * ty;
        }
      }
      const gapRow = hr > 0 && Math.abs(py - hy) < gapR;
      for (let x = b.x0; x < b.x1; x++) {
        const px = x + 0.5;
        let sx = px, sy = py;
        if (f) {
          const gx = Math.min(f.cols - 1.001, Math.max(0, px / f.cell)), c0 = Math.floor(gx), tx = gx - c0;
          sx -= rowDx[c0] * (1 - tx) + rowDx[c0 + 1] * tx;
          sy -= rowDy[c0] * (1 - tx) + rowDy[c0 + 1] * tx;
        }
        // the rest image at (sx, sy), bilinear
        const fx = Math.min(W - 1.001, Math.max(0, sx - 0.5)), fy = Math.min(H - 1.001, Math.max(0, sy - 0.5));
        const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const i00 = (y0 * W + x0) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4;
        const i = (y * W + x) * 4;
        // clear sky between the letters: nothing to blend
        if (r[i00 + 3] === 0 && r[i10 + 3] === 0 && r[i01 + 3] === 0 && r[i11 + 3] === 0) {
          d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
          continue;
        }
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        let pr = r[i00] * w00 + r[i10] * w10 + r[i01] * w01 + r[i11] * w11;
        let pg = r[i00 + 1] * w00 + r[i10 + 1] * w10 + r[i01 + 1] * w01 + r[i11 + 1] * w11;
        let pb2 = r[i00 + 2] * w00 + r[i10 + 2] * w10 + r[i01 + 2] * w01 + r[i11 + 2] * w11;
        let pa = r[i00 + 3] * w00 + r[i10 + 3] * w10 + r[i01 + 3] * w01 + r[i11 + 3] * w11;
        const gp = gapRow ? gap(px, py) : 0;
        if (gp > 0) {
          // the gap: the metal cut away, its lip darkened as it curls into the hole
          const keep = 1 - sstep(0.35, 0.75, gp), lip = 1 - 0.45 * sstep(0.08, 0.45, gp) * keep;
          pr *= keep * lip; pg *= keep * lip; pb2 *= keep * lip; pa *= keep;
        }
        const inv = pa > 1e-4 ? 255 / pa : 0;
        d[i] = pr * inv; d[i + 1] = pg * inv; d[i + 2] = pb2 * inv; d[i + 3] = pa * 255;
      }
    }
  };

  const union = (a: Box | null, b: Box | null): Box | null =>
    !a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
  /** A box around (x0..x1, y0..y1) grown by `reach` and a pixel of margin, clipped to the canvas. */
  const grown = (x0: number, y0: number, x1: number, y1: number, reach: number): Box => ({
    x0: Math.max(0, Math.floor(x0 - reach - 2)),
    y0: Math.max(0, Math.floor(y0 - reach - 2)),
    x1: Math.min(W, Math.ceil(x1 + reach + 2)),
    y1: Math.min(H, Math.ceil(y1 + reach + 2)),
  });
  /** Everything the gap and the flow can change this frame. */
  const liveBox = (): Box | null => {
    let b = hr > 0 ? grown(hx, hy, hx, hy, hr * 1.35 * WOB_MAX) : null;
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

  /** About this many pixels of the rest image shaded per slice (2 × 2 samples each: ~4 ms, under a slice's budget). */
  const REST_PER_SLICE = 3000;

  let cancelBake: (() => void) | null = null;
  /** The current bake is done and on the canvas: draws may touch it. */
  let shown = false;
  /** Bake the letters for W × H, then shade the rest image a band of rows at a time, yielding in between. */
  function* bakeAndShade(nW: number, nH: number): Generator<void, boolean, void> {
    const f = yield* bakeFieldSteps(name, font, nW, nH, false);
    if (!f) return false;
    W = nW;
    H = nH;
    field = f;
    hr = 0;
    flow = null;
    last = touched = null;
    rest = new Float32Array(W * H * 4);
    img = g!.createImageData(W, H);
    const rows = Math.max(1, Math.floor(REST_PER_SLICE / W));
    for (let y = 0; y < H; y += rows) {
      shadeRest({ x0: 0, y0: y, x1: W, y1: Math.min(H, y + rows) });
      yield;
    }
    restore({ x0: 0, y0: 0, x1: W, y1: H });
    return true;
  }

  return {
    resize(w, h) {
      const nW = Math.max(1, Math.round(w)), nH = Math.max(1, Math.round(h));
      cancelBake?.();
      // until the new field is baked and shaded the old picture stays and draws do nothing
      shown = false;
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
      if (!shown || !field || !img || !rest) return;
      hx = hole.x; hy = hole.y; hr = hole.r; ht = t;
      flow = fl?.active ? fl : null;
      const now = liveBox();
      if (now) {
        // what changed: where the liquid was last frame and where it is now
        const dirty = union(last, now)!;
        last = now;
        touched = union(touched, now);
        if (dirty.x1 <= dirty.x0 || dirty.y1 <= dirty.y0) return;
        warp(dirty);
        blit(dirty);
        return;
      }
      // at rest again: put back everything the liquid touched since it last rested (the moving box
      // shrinks as it settles, so last frame's box alone can leave a faint ring)
      const back = union(touched, last);
      last = touched = null;
      if (!back || back.x1 <= back.x0 || back.y1 <= back.y0) return;
      restore(back);
      blit(back);
    },
    dispose() {
      cancelBake?.();
      field = null;
      img = null;
      rest = null;
    },
  };
}
