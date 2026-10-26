/**
 * The liquid-metal title without WebGL (it can be switched off in the browser):
 * the same shading as metalGL's shader, done in JS on a 2D canvas at 1× resolution.
 * The whole title is shaded once after each bake; after that each frame re-shades
 * only the box around the gap and the droplets (where they were and where they
 * are), so hovering stays cheap. The pointer's tilt is left out here: it would
 * mean re-shading the whole title every frame.
 */
import { bakeField, DROP_REACH, DROP_SLOTS, type MetalFrame, type MetalRenderer } from './metalGL';

const sstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

type Box = { x0: number; y0: number; x1: number; y1: number };

/** A renderer drawing on `canvas` with a 2D context, or null without one. */
export function createMetalCPU(canvas: HTMLCanvasElement, name: string, font: string): MetalRenderer | null {
  const g = canvas.getContext('2d');
  if (!g) return null;
  let W = 1, H = 1;
  let field: Float32Array | null = null;
  let img: ImageData | null = null;
  let last: Box | null = null;
  // the gap and the droplets, in canvas px, for the pixels being shaded
  let hx = 0, hy = 0, hr = 0, ht = 0;
  let drops: { x: number; y: number; reach: number }[] = [];
  const live = () => hr > 0 || drops.length > 0;

  // what the gap takes out and the droplets add, over the box being shaded (and the margin its
  // samples reach), each computed once: [0] for the outline, [1] for the tube profile
  let gb: Float32Array = new Float32Array(0), gx0 = 0, gy0 = 0, gw = 0, gh = 0;
  const deltaOf = (x: number, y: number, ch: 0 | 1) => {
    let sum = 0;
    for (const d of drops) {
      const q2 = ((x - d.x) ** 2 + (y - d.y) ** 2) / (d.reach * d.reach);
      if (q2 < 1) sum += (1 - q2) * (1 - q2);
    }
    const gp = gap(x, y);
    return ch === 0 ? sum - gp : -gp * 0.8;
  };
  const deltaAt = (x: number, y: number, ch: 0 | 1) => {
    const cx = Math.round(x) - gx0, cy = Math.round(y) - gy0;
    return cx >= 0 && cy >= 0 && cx < gw && cy < gh ? gb[(cy * gw + cx) * 2 + ch] : deltaOf(x, y, ch);
  };
  const fillDelta = (b: Box) => {
    if (!live()) {
      gw = gh = 0;
      return;
    }
    const m = 3;
    gx0 = b.x0 - Math.ceil(W * 0.004) - m;
    gy0 = b.y0 - Math.ceil(W * 0.012) - m;
    gw = b.x1 + m - gx0;
    gh = b.y1 + m - gy0;
    if (gb.length < gw * gh * 2) gb = new Float32Array(gw * gh * 2);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = (y * gw + x) * 2, px = gx0 + x + 0.5, py = gy0 + y + 0.5;
        let sum = 0;
        for (const d of drops) {
          const dx = px - d.x, dy = py - d.y;
          if (dx > d.reach || dx < -d.reach || dy > d.reach || dy < -d.reach) continue;
          const q2 = (dx * dx + dy * dy) / (d.reach * d.reach);
          if (q2 < 1) sum += (1 - q2) * (1 - q2);
        }
        const gp = gap(px, py);
        gb[i] = sum - gp;
        gb[i + 1] = -gp * 0.8;
      }
    }
  };
  const gap = (x: number, y: number) => {
    if (hr <= 0) return 0;
    const dx = x - hx, dy = y - hy, a = Math.atan2(dy, dx);
    const wob = 1 + 0.06 * Math.sin(a * 3 + ht * 2.3) + 0.04 * Math.sin(a * 5 - ht * 3.1);
    return 1.25 * (1 - sstep(0.55, 1.35, Math.hypot(dx, dy) / (hr * wob)));
  };
  /** The field at a pixel (clamped to the canvas): 0 = outline, 1 = tube profile; gap out, droplets in. */
  const fv = (x: number, y: number, ch: 0 | 1) => {
    const cx = Math.min(W - 1, Math.max(0, Math.round(x))), cy = Math.min(H - 1, Math.max(0, Math.round(y)));
    return field![(cy * W + cx) * 2 + ch] + (live() ? deltaAt(x, y, ch) : 0);
  };
  const smax = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  };
  /** Each stroke a round tube, each droplet a true ball, blended smoothly (as metalGL's H). */
  const height = (x: number, y: number) => {
    const d = Math.min(1, Math.max(0, (fv(x, y, 1) - 0.25) / 0.55));
    let h = Math.sqrt(1 - (1 - d) * (1 - d));
    const unit = 2 * 2 * W * 0.02;
    for (const dr of drops) {
      const rv = dr.reach * 0.54, b = rv * rv - (x - dr.x) ** 2 - (y - dr.y) ** 2;
      if (b > 0) h = smax(h, (1.3 * Math.sqrt(b)) / unit, 0.06);
    }
    return h;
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

  /** Shade the pixels in `b` into `img`. */
  const shade = (b: Box) => {
    fillDelta(b);
    const d = img!.data, e = 2, s = W * 0.02, shx = W * 0.004, shy = W * 0.012;
    for (let y = b.y0; y < b.y1; y++) {
      for (let x = b.x0; x < b.x1; x++) {
        const px = x + 0.5, py = y + 0.5, i = (y * W + x) * 4;
        const f = fv(px, py, 0);
        const aa = Math.max(Math.abs(fv(px + 1, py, 0) - f) + Math.abs(fv(px, py + 1, 0) - f), 1e-4);
        const a = sstep(0.5 - aa, 0.5 + aa, f);
        const sh = sstep(0.08, 0.55, fv(px - shx, py - shy, 0)) * 0.28;
        if (a <= 0) {
          // straight alpha in ImageData: the shadow's colour at its own opacity
          d[i] = SH[0] * 255; d[i + 1] = SH[1] * 255; d[i + 2] = SH[2] * 255; d[i + 3] = sh * 255;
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
        const rim = (1 - sstep(0.5, 0.53, f)) * 0.5;
        const alpha = a + sh * (1 - a);
        for (let c = 0; c < 3; c++) {
          let v = Math.min(1, Math.max(0, (col[c] + hl) * away));
          v = mix(v, v * v * (3 - 2 * v), 0.6);
          v = mix(v, RIM[c], rim);
          // the metal over its own shadow, then back to straight alpha
          const pm = v * a + SH[c] * sh * (1 - a);
          d[i + c] = (pm / alpha) * 255;
        }
        d[i + 3] = alpha * 255;
      }
    }
  };

  const union = (a: Box | null, b: Box | null): Box | null =>
    !a ? b : !b ? a : { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
  /** A round thing's box, grown by the normal step and the shadow's offset, clipped to the canvas. */
  const around = (x: number, y: number, reach: number): Box => ({
    x0: Math.max(0, Math.floor(x - reach - 3)),
    y0: Math.max(0, Math.floor(y - reach - 3)),
    x1: Math.min(W, Math.ceil(x + reach + 3 + W * 0.004)),
    y1: Math.min(H, Math.ceil(y + reach + 3 + W * 0.012)),
  });
  /** Everything the gap and the droplets can change this frame. */
  const liveBox = (): Box | null => {
    let b = hr > 0 ? around(hx, hy, hr * 1.35 * 1.1) : null;
    for (const d of drops) b = union(b, around(d.x, d.y, d.reach));
    return b;
  };

  return {
    resize(w, h) {
      W = Math.max(1, Math.round(w));
      H = Math.max(1, Math.round(h));
      canvas.width = W;
      canvas.height = H;
      field = bakeField(name, font, W, H, false);
      img = g.createImageData(W, H);
      hr = 0;
      drops = [];
      last = null;
      if (field) shade({ x0: 0, y0: 0, x1: W, y1: H });
      g.putImageData(img, 0, 0);
    },
    draw({ hole, drops: ds, t }: MetalFrame) {
      if (!field || !img) return;
      hx = hole.x; hy = hole.y; hr = hole.r; ht = t;
      drops = ds.slice(0, DROP_SLOTS).map((d) => ({ x: d.x, y: d.y, reach: d.r * DROP_REACH }));
      const now = liveBox(), dirty = union(last, now);
      last = now;
      if (!dirty || dirty.x1 <= dirty.x0 || dirty.y1 <= dirty.y0) return;
      shade(dirty);
      g.putImageData(img, 0, 0, dirty.x0, dirty.y0, dirty.x1 - dirty.x0, dirty.y1 - dirty.y0);
    },
    metalAt(x, y) {
      if (!field) return 0;
      const cx = Math.round(x), cy = Math.round(y);
      return cx < 0 || cy < 0 || cx >= W || cy >= H ? 0 : field[(cy * W + cx) * 2];
    },
    dispose() {
      field = null;
      img = null;
    },
  };
}
