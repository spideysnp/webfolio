/**
 * The hero title drawn as solid liquid metal on the GPU (WebGL2). The letters are
 * baked once into a soft field (white text, blurred); the shader thresholds that
 * field into the shape, so subtracting a round field under the pointer parts the
 * metal with rounded, gooey edges that flow back together as the gap shrinks.
 * The same field gives each stroke a round, tube-like profile whose normals act
 * as a mirror (polished silver chrome, after the owner's chrome-spheres reference):
 * a pale cloudy sky, a bright horizon, warm grey ground, and sharp white highlights.
 * Drawing happens only when asked, so an idle title costs nothing. Where WebGL2 is
 * off, metalCPU draws the same look on a 2D canvas (see createTitleRenderer).
 */

import { runNow, runSliced } from '../../engine/slice';
import type { Flow } from './liquidModel';

export type MetalFrame = {
  /** Gap centre and radius in canvas CSS px (r 0 = closed). */
  hole: { x: number; y: number; r: number };
  /** The liquid's flow under the letters (displacements in canvas CSS px), or null at rest. */
  flow: Flow | null;
  /** Reflection tilt from the pointer, about −1..1. */
  tilt: { x: number; y: number };
  /** Seconds, for the liquid wobble of the gap's edge. */
  t: number;
};

export type MetalRenderer = {
  /**
   * Re-bake the letter field for `w × h` CSS px. The bake runs in slices over the next few frames;
   * the canvas keeps its old picture (or stays empty) until it is done, then takes the new size
   * and calls `ready`. Draws before that do nothing.
   */
  resize(w: number, h: number): void;
  draw(f: MetalFrame): void;
  dispose(): void;
};


/** What a renderer tells the title: its first bake is done (draw now), or it can't draw at all. */
export type MetalEvents = { ready?: () => void; lost?: () => void };

/** Canvas resolution cap (same as every other canvas on the site). */
const MAX_DPR = 1.5;
/** Letter size as a fraction of the canvas width (the old SVG's 210 / 1000). */
export const FONT_FRAC = 0.21;
/** The outline's blur (how liquid the gap's edges are) and the tube profile's blur, as fractions of the width. */
const EDGE_BLUR = 0.011;
const TUBE_BLUR = 0.02;
/** Extra space between letters, as a fraction of the letter size. */
const LETTER_GAP = 0.1;

const VERT = `#version 300 es
in vec2 p;
out vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform sampler2D field;
uniform vec2 res;      // backing px
uniform vec3 hole;     // x, y, r in backing px (y down)
uniform vec2 tilt;
uniform float t;
uniform sampler2D flow;  // the liquid's displacement per grid point, in backing px
uniform vec3 flowGrid;   // cols, rows, cell size in backing px

// the gap: a soft round field, its edge rippling a little like water
float gap(vec2 px) {
  if (hole.z <= 0.0) return 0.0;
  vec2 d = px - hole.xy;
  float a = atan(d.y, d.x);
  float wob = 1.0 + 0.06 * sin(a * 3.0 + t * 2.3) + 0.04 * sin(a * 5.0 - t * 3.1);
  float r = length(d) / (hole.z * wob);
  return 1.25 * (1.0 - smoothstep(0.55, 1.35, r));
}
// the field: r = the outline (lightly blurred, so the gap's edges round off like liquid),
// g = a wide blur that gives each stroke its tube profile. The gap is taken out of both.
vec2 Fv(vec2 px) {
  // the metal here has flowed in from upstream: read the letters where it came from
  vec2 fq = (px / flowGrid.z + 0.5) / flowGrid.xy;
  vec2 from = px - texture(flow, fq).xy;
  vec2 q = vec2(from.x, res.y - from.y) / res; // the field is stored y-up
  vec4 t = texture(field, q);
  float gp = gap(px);
  return vec2(t.r - gp, t.g - gp * 0.8);
}
float F(vec2 px) { return Fv(px).x; }
// height of the metal: a round tube, a quarter circle rising from the edge to the crest
float H(vec2 px) {
  float d = clamp((Fv(px).y - 0.25) / 0.55, 0.0, 1.0);
  return sqrt(1.0 - (1.0 - d) * (1.0 - d));
}

// the world the mirror reflects (after the chrome-spheres reference): r.y > 0 looks up.
// A pale blue-grey sky with soft cloud streaks, a bright haze at the horizon, a sharp darker
// line, then warm grey ground that lightens toward the viewer.
vec3 env(vec3 r) {
  float y = r.y;
  vec3 c;
  if (y > 0.03) {
    // a lavender-blue sky, nearly white at the horizon, with bright cloud streaks low down
    float k = smoothstep(0.03, 0.55, y);
    c = mix(vec3(0.86, 0.87, 0.94), vec3(0.42, 0.46, 0.68), pow(k, 0.7));
    float cl = sin(r.x * 5.0 + y * 17.0 + sin(r.x * 11.0) * 0.8) * 0.5 + 0.5;
    c = mix(c, vec3(0.97, 0.97, 1.0), smoothstep(0.45, 1.0, cl) * (1.0 - k * 0.6) * 0.5);
  } else if (y > -0.015) {
    // the bright haze sitting on a thin dark horizon line
    c = mix(vec3(0.06, 0.08, 0.16), vec3(0.98, 0.98, 1.0), smoothstep(-0.015, 0.03, y));
  } else {
    // sandy ground, pale far off and darker near, with dark rocks
    float k = smoothstep(-0.015, -0.7, y);
    c = mix(vec3(0.78, 0.72, 0.63), vec3(0.32, 0.28, 0.25), k);
    float rk = sin(r.x * 4.0 + 1.3) * sin(y * 6.0 - 0.7) * 0.5 + 0.5;
    c = mix(c, vec3(0.16, 0.14, 0.13), smoothstep(0.6, 0.9, rk) * smoothstep(0.15, 0.5, -y) * 0.6);
  }
  return c;
}

void main() {
  vec2 px = vec2(uv.x * res.x, (1.0 - uv.y) * res.y); // y down
  float f = F(px);
  float aa = max(fwidth(f), 1e-4);
  float a = smoothstep(0.5 - aa, 0.5 + aa, f);

  // a soft shadow under the letters, down and to the right
  float sh = smoothstep(0.08, 0.55, F(px - vec2(0.004, 0.012) * res.x)) * 0.28;

  if (a <= 0.0) { o = vec4(vec3(0.05, 0.08, 0.14) * sh, sh); return; }

  // central differences over a few pixels: smoother normals than a 1 px step
  float e = 3.0;
  float hx = H(px + vec2(e, 0.0)) - H(px - vec2(e, 0.0));
  float hy = H(px + vec2(0.0, e)) - H(px - vec2(0.0, e));
  float s = res.x * 0.02;
  // normal with y up (the pixel y runs down)
  vec3 n = normalize(vec3(-hx * s, hy * s, 1.0));

  // a mirror: what the viewer sees bounced off the surface. The whole title also leans back a
  // little, so the horizon crosses the letters (higher up the screen = more sky), and the pointer tilts it.
  vec2 sc = px / res;
  vec3 view = normalize(vec3((sc.x - 0.5) * 0.5 + tilt.x * 0.15, (0.5 - sc.y) * 0.9 - tilt.y * 0.12, -1.0));
  vec3 r = reflect(view, n);
  r.y += 0.06;
  vec3 col = env(normalize(r));

  // polished highlights: a sharp white hot spot and a broad soft sheen from a light up-left
  vec3 L = normalize(vec3(-0.5 + tilt.x * 0.2, 0.65, 0.6));
  float sp = max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0);
  col += vec3(1.0) * (pow(sp, 140.0) * 1.6 + pow(sp, 24.0) * 0.35 + pow(sp, 6.0) * 0.08);

  // where the tube turns fully away it catches less light
  col *= mix(1.0, 0.8, smoothstep(0.6, 0.98, 1.0 - n.z));
  // polished chrome is contrasty: push the darks down and the lights up
  col = clamp(col, 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.6);

  // a thin dark line right at the edge, so the letters hold against a pale sky
  float rim = 1.0 - smoothstep(0.5, 0.53, f);
  col = mix(col, vec3(0.10, 0.11, 0.14), rim * 0.5);

  col = clamp(col, 0.0, 1.0);
  // premultiplied: the metal over its own shadow
  o = vec4(col * a + vec3(0.05, 0.08, 0.14) * sh * (1.0 - a), a + sh * (1.0 - a));
}`;

/** One box-blur pass of radius `r` along rows (step 1) or columns (step W), in place via `tmp`. */
function boxPass(src: Float32Array, tmp: Float32Array, W: number, H: number, r: number, horizontal: boolean): void {
  const n = horizontal ? W : H, lines = horizontal ? H : W, step = horizontal ? 1 : W;
  const inv = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * W : l;
    let acc = 0;
    for (let i = -r; i <= r; i++) acc += src[base + Math.min(n - 1, Math.max(0, i)) * step];
    for (let i = 0; i < n; i++) {
      tmp[base + i * step] = acc * inv;
      const add = Math.min(n - 1, i + r + 1), sub = Math.max(0, i - r);
      acc += src[base + add * step] - src[base + sub * step];
    }
  }
  src.set(tmp);
}

/** A Gaussian blur (σ px) of a W × H float image, as three box passes each way; yields after each pass. */
export function* blurFieldSteps(src: Float32Array, W: number, H: number, sigma: number): Generator<void, Float32Array, void> {
  const out = Float32Array.from(src), tmp = new Float32Array(src.length);
  // box radius whose three passes match the Gaussian's spread
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  for (let k = 0; k < 3; k++) {
    boxPass(out, tmp, W, H, r, true);
    yield;
    boxPass(out, tmp, W, H, r, false);
    yield;
  }
  return out;
}

/** A Gaussian blur (σ px) of a W × H float image, all at once. */
export const blurField = (src: Float32Array, W: number, H: number, sigma: number): Float32Array =>
  runNow(blurFieldSteps(src, W, H, sigma));

/**
 * The letters as a float field (y-up rows unless `yUp` is false, two channels per texel): r = the outline, lightly
 * blurred; g = a wide blur for the tube profile. Floats, not 8-bit: the wide blur changes
 * so little per pixel that 8-bit steps showed as ripples in the reflections. ~20–75 ms in all
 * (more on a Retina screen), so it yields after each blur pass: run it with runSliced.
 */
export function* bakeFieldSteps(name: string, font: string, W: number, H: number, yUp = true): Generator<void, Float32Array | null, void> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.font = `700 ${Math.round(W * FONT_FRAC)}px ${font}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  // letter by letter with some air between them, so neighbours never melt into one another
  const gap = W * FONT_FRAC * LETTER_GAP;
  const widths = [...name].map((ch) => g.measureText(ch).width);
  let x = (W - widths.reduce((a, b) => a + b, 0) - gap * (widths.length - 1)) / 2;
  [...name].forEach((ch, i) => {
    g.fillText(ch, x, H / 2);
    x += widths[i] + gap;
  });
  const px = g.getImageData(0, 0, W, H).data;
  const mask = new Float32Array(W * H);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3] / 255;
  yield;
  const edge = yield* blurFieldSteps(mask, W, H, Math.max(1, W * EDGE_BLUR));
  const tube = yield* blurFieldSteps(mask, W, H, Math.max(1, W * TUBE_BLUR));
  const out = new Float32Array(W * H * 2);
  for (let y = 0; y < H; y++) {
    const from = y * W, to = (yUp ? H - 1 - y : y) * W;
    for (let i = 0; i < W; i++) {
      out[(to + i) * 2] = edge[from + i];
      out[(to + i) * 2 + 1] = tube[from + i];
    }
  }
  return out;
}

/** The letter field, baked all at once (see bakeFieldSteps). */
export const bakeField = (name: string, font: string, W: number, H: number, yUp = true): Float32Array | null =>
  runNow(bakeFieldSteps(name, font, W, H, yUp));

/** KHR_parallel_shader_compile's query: true once the link has finished, without waiting for it. */
const COMPLETION_STATUS_KHR = 0x91b1;

/**
 * A renderer for `canvas`, or null where WebGL2 isn't available (the title then tries metalCPU).
 * The shader compiles and links in the background where the browser can (KHR_parallel_shader_compile),
 * so creating the renderer never waits on the GPU; a link that fails later calls `lost`.
 */
export function createMetal(canvas: HTMLCanvasElement, name: string, font: string, events: MetalEvents = {}): MetalRenderer | null {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const vs = gl.createShader(gl.VERTEX_SHADER), fs = gl.createShader(gl.FRAGMENT_SHADER);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  for (const [sh, src] of [[vs, VERT], [fs, FRAG]] as const) {
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  const parallel = !!gl.getExtension('KHR_parallel_shader_compile');

  let disposed = false;
  // set once the program has linked: the uniforms and textures it draws with
  let live: {
    tex: WebGLTexture | null;
    flowTex: WebGLTexture | null;
    buf: WebGLBuffer | null;
    u: { res: WebGLUniformLocation | null; hole: WebGLUniformLocation | null; tilt: WebGLUniformLocation | null; t: WebGLUniformLocation | null; grid: WebGLUniformLocation | null };
  } | null = null;

  const setup = () => {
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    gl.uniform1i(u('flow'), 1);
    // the flow texture: a 1 × 1 zero until the liquid moves
    const flowTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, flowTex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2));
    gl.activeTexture(gl.TEXTURE0);
    const grid = u('flowGrid');
    gl.uniform3f(grid, 1, 1, 1e6);
    gl.uniform1i(u('field'), 0);
    live = { tex, flowTex, buf, u: { res: u('res'), hole: u('hole'), tilt: u('tilt'), t: u('t'), grid } };
  };

  // the baked field waiting for the program (or the program waiting for its first field)
  let baked: { W: number; H: number; f: Float32Array; dpr: number } | null = null;
  let hasField = false;
  const upload = () => {
    if (!live || !baked) return;
    const { W, H: Hh, f } = baked;
    // the DPR this field was baked for applies from the frame it lands, not from the resize call
    dpr = baked.dpr;
    baked = null;
    canvas.width = W;
    canvas.height = Hh;
    gl.viewport(0, 0, W, Hh);
    gl.bindTexture(gl.TEXTURE_2D, live.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, W, Hh, 0, gl.RG, gl.FLOAT, f);
    gl.uniform2f(live.u.res, W, Hh);
    hasField = true;
    events.ready?.();
  };

  // wait for the link a frame at a time, then check it once (only that check can wait on the GPU)
  let linkRaf = 0;
  const linked = () => {
    linkRaf = 0;
    if (disposed) return;
    if (parallel && !gl.getProgramParameter(prog, COMPLETION_STATUS_KHR)) {
      linkRaf = requestAnimationFrame(linked);
      return;
    }
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      events.lost?.();
      return;
    }
    setup();
    upload();
  };
  linkRaf = requestAnimationFrame(linked);

  let dpr = 1;
  let cancelBake: (() => void) | null = null;
  let flowBuf = new Float32Array(0), flowAtRest = true;
  return {
    resize(w, h) {
      const d = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(w * d)), Hh = Math.max(1, Math.round(h * d));
      cancelBake?.();
      cancelBake = runSliced(bakeFieldSteps(name, font, W, Hh), (f) => {
        cancelBake = null;
        if (!f || disposed) return;
        baked = { W, H: Hh, f, dpr: d };
        upload();
      });
    },
    draw({ hole, flow, tilt, t }) {
      if (!live || !hasField) return;
      const u = live.u;
      gl.uniform3f(u.hole, hole.x * dpr, hole.y * dpr, hole.r * dpr);
      gl.activeTexture(gl.TEXTURE1);
      if (flow?.active) {
        const n = flow.cols * flow.rows;
        if (flowBuf.length !== n * 2) flowBuf = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
          flowBuf[i * 2] = flow.s[i * 4] * dpr;
          flowBuf[i * 2 + 1] = flow.s[i * 4 + 1] * dpr;
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, flow.cols, flow.rows, 0, gl.RG, gl.FLOAT, flowBuf);
        gl.uniform3f(u.grid, flow.cols, flow.rows, flow.cell * dpr);
        flowAtRest = false;
      } else if (!flowAtRest) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2));
        gl.uniform3f(u.grid, 1, 1, 1e6);
        flowAtRest = true;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u.tilt, tilt.x, tilt.y);
      gl.uniform1f(u.t, t);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      disposed = true;
      cancelBake?.();
      if (linkRaf) cancelAnimationFrame(linkRaf);
      if (live) {
        gl.deleteTexture(live.tex);
        gl.deleteTexture(live.flowTex);
        gl.deleteBuffer(live.buf);
      }
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
