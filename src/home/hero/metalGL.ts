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

export type MetalFrame = {
  /** Gap centre and radius in canvas CSS px (r 0 = closed). */
  hole: { x: number; y: number; r: number };
  /** The droplets the gap pushed aside (centre and visible radius, canvas CSS px). */
  drops: readonly { x: number; y: number; r: number }[];
  /** Reflection tilt from the pointer, about −1..1. */
  tilt: { x: number; y: number };
  /** Seconds, for the liquid wobble of the gap's edge. */
  t: number;
};

export type MetalRenderer = {
  /** Size the canvas to `w × h` CSS px and re-bake the letter field. */
  resize(w: number, h: number): void;
  draw(f: MetalFrame): void;
  /** How much metal is at a point (canvas CSS px): the outline field, metal above 0.5. */
  metalAt(x: number, y: number): number;
  dispose(): void;
};

/** Most droplets drawn at once (the shader's array size). */
export const DROP_SLOTS = 16;
/** A droplet's field reaches this far past its visible radius (its blob is 0.5 at r × this). */
export const DROP_REACH = 1 / 0.54;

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
uniform vec3 drops[16]; // x, y, reach in backing px
uniform int nDrops;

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
  vec2 q = vec2(px.x, res.y - px.y) / res; // texture is stored y-up
  vec4 t = texture(field, q);
  float gp = gap(px);
  // each droplet's outline is a soft round blob; blobs add up, so they melt together like liquid
  float dsum = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= nDrops) break;
    vec2 d = px - drops[i].xy;
    float q2 = dot(d, d) / (drops[i].z * drops[i].z);
    if (q2 < 1.0) { float k = 1.0 - q2; dsum += k * k; }
  }
  return vec2(t.r - gp + dsum, t.g - gp * 0.8);
}
float F(vec2 px) { return Fv(px).x; }
// a smooth max, so a droplet meeting the letter (or another droplet) flows into it
float smax(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}
// height of the metal: each stroke a round tube (a quarter circle from edge to crest) and each
// droplet a true ball (a hemisphere, in the same units the normals are taken in), blended smoothly
float H(vec2 px) {
  float d = clamp((Fv(px).y - 0.25) / 0.55, 0.0, 1.0);
  float h = sqrt(1.0 - (1.0 - d) * (1.0 - d));
  float unit = 2.0 * 3.0 * res.x * 0.02; // 2e × s: a height step this big tilts the normal 45°
  for (int i = 0; i < 16; i++) {
    if (i >= nDrops) break;
    float rv = drops[i].z * 0.54; // the visible radius (the blob crosses 0.5 there)
    vec2 dd = px - drops[i].xy;
    float b = rv * rv - dot(dd, dd);
    if (b > 0.0) h = smax(h, 1.3 * sqrt(b) / unit, 0.06);
  }
  return h;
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

function shader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
}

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

/** A Gaussian blur (σ px) of a W × H float image, as three box passes each way. */
export function blurField(src: Float32Array, W: number, H: number, sigma: number): Float32Array {
  const out = Float32Array.from(src), tmp = new Float32Array(src.length);
  // box radius whose three passes match the Gaussian's spread
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  for (let k = 0; k < 3; k++) {
    boxPass(out, tmp, W, H, r, true);
    boxPass(out, tmp, W, H, r, false);
  }
  return out;
}

/**
 * The letters as a float field (y-up rows unless `yUp` is false, two channels per texel): r = the outline, lightly
 * blurred; g = a wide blur for the tube profile. Floats, not 8-bit: the wide blur changes
 * so little per pixel that 8-bit steps showed as ripples in the reflections.
 */
export function bakeField(name: string, font: string, W: number, H: number, yUp = true): Float32Array | null {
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
  const edge = blurField(mask, W, H, Math.max(1, W * EDGE_BLUR));
  const tube = blurField(mask, W, H, Math.max(1, W * TUBE_BLUR));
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

/** A renderer for `canvas`, or null where WebGL2 isn't available (the page then shows plain text). */
export function createMetal(canvas: HTMLCanvasElement, name: string, font: string): MetalRenderer | null {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const vs = shader(gl, gl.VERTEX_SHADER, VERT), fs = shader(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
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
  const uRes = u('res'), uHole = u('hole'), uTilt = u('tilt'), uT = u('t'), uDrops = u('drops'), uN = u('nDrops');
  const dropBuf = new Float32Array(DROP_SLOTS * 3);
  // the outline field (y-up rows) for metalAt
  let edge: Float32Array | null = null, FW = 1, FH = 1;
  gl.uniform1i(u('field'), 0);

  let dpr = 1;
  return {
    resize(w, h) {
      dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(w * dpr)), Hh = Math.max(1, Math.round(h * dpr));
      canvas.width = W;
      canvas.height = Hh;
      gl.viewport(0, 0, W, Hh);
      const f = bakeField(name, font, W, Hh);
      if (f) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, W, Hh, 0, gl.RG, gl.FLOAT, f);
      edge = f;
      FW = W;
      FH = Hh;
      gl.uniform2f(uRes, W, Hh);
    },
    draw({ hole, drops, tilt, t }) {
      gl.uniform3f(uHole, hole.x * dpr, hole.y * dpr, hole.r * dpr);
      const n = Math.min(DROP_SLOTS, drops.length);
      for (let i = 0; i < n; i++) {
        dropBuf[i * 3] = drops[i].x * dpr;
        dropBuf[i * 3 + 1] = drops[i].y * dpr;
        dropBuf[i * 3 + 2] = drops[i].r * DROP_REACH * dpr;
      }
      gl.uniform3fv(uDrops, dropBuf);
      gl.uniform1i(uN, n);
      gl.uniform2f(uTilt, tilt.x, tilt.y);
      gl.uniform1f(uT, t);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    metalAt(x, y) {
      if (!edge) return 0;
      const cx = Math.round(x * dpr), cy = Math.round(y * dpr);
      if (cx < 0 || cy < 0 || cx >= FW || cy >= FH) return 0;
      return edge[((FH - 1 - cy) * FW + cx) * 2];
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
