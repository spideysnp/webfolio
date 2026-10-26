/**
 * The hero title drawn as solid liquid metal on the GPU (WebGL2). The letters are
 * baked once into a soft field (white text, blurred); the shader thresholds that
 * field into the shape, so subtracting a round field under the pointer parts the
 * metal with rounded, gooey edges that flow back together as the gap shrinks.
 * The same field gives each letter a rounded bevel, and its normals reflect a
 * chrome environment (sky over a sharp horizon over grass, after metallic-render.jpg)
 * with a specular hot spot and a dark rim. Drawing happens only when asked, so an
 * idle title costs nothing.
 */

export type MetalFrame = {
  /** Gap centre and radius in canvas CSS px (r 0 = closed). */
  hole: { x: number; y: number; r: number };
  /** Reflection tilt from the pointer, about −1..1. */
  tilt: { x: number; y: number };
  /** Seconds, for the liquid wobble of the gap's edge. */
  t: number;
};

export type MetalRenderer = {
  /** Size the canvas to `w × h` CSS px and re-bake the letter field. */
  resize(w: number, h: number): void;
  draw(f: MetalFrame): void;
  dispose(): void;
};

/** Canvas resolution cap (same as every other canvas on the site). */
const MAX_DPR = 1.5;
/** Letter size as a fraction of the canvas width, and the field blur (both from the old SVG: 210 / 1000, 7 / 1000). */
export const FONT_FRAC = 0.21;
const BLUR_FRAC = 0.008;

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

// the gap: a soft round field, its edge rippling a little like water
float gap(vec2 px) {
  if (hole.z <= 0.0) return 0.0;
  vec2 d = px - hole.xy;
  float a = atan(d.y, d.x);
  float wob = 1.0 + 0.06 * sin(a * 3.0 + t * 2.3) + 0.04 * sin(a * 5.0 - t * 3.1);
  float r = length(d) / (hole.z * wob);
  return 1.25 * (1.0 - smoothstep(0.55, 1.35, r));
}
float F(vec2 px) {
  vec2 q = vec2(px.x, res.y - px.y) / res; // texture is stored y-up
  return texture(field, q).r - gap(px);
}
// height of the metal: a rounded tube rising from the edge (0.5) to the crest
float H(float f) { return smoothstep(0.5, 0.97, f); }

vec3 env(float y) {
  // y: 0 top .. 1 bottom. Sky, a bright haze, a sharp dark horizon, then the green ground.
  vec3 c;
  if (y < 0.47)      c = mix(vec3(0.46, 0.60, 0.82), vec3(0.95, 0.97, 1.00), smoothstep(0.0, 0.47, y));
  else if (y < 0.50) c = mix(vec3(0.97, 0.99, 1.00), vec3(1.0), (y - 0.47) / 0.03);
  else if (y < 0.53) c = mix(vec3(0.07, 0.13, 0.22), vec3(0.16, 0.26, 0.13), (y - 0.50) / 0.03);
  else               c = mix(vec3(0.24, 0.34, 0.18), vec3(0.80, 0.88, 0.70), smoothstep(0.53, 1.0, y));
  // metal, not paint: pull the colours toward silver
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  return mix(c, vec3(l), 0.45);
}

void main() {
  vec2 px = vec2(uv.x * res.x, (1.0 - uv.y) * res.y); // y down
  float f = F(px);
  float aa = max(fwidth(f), 1e-4);
  float a = smoothstep(0.5 - aa, 0.5 + aa, f);

  // a soft shadow under the letters, down and to the right
  float sh = smoothstep(0.08, 0.55, F(px - vec2(0.004, 0.012) * res.x)) * 0.28;

  if (a <= 0.0) { o = vec4(vec3(0.03, 0.12, 0.25) * sh, sh); return; }

  float e = 1.5;
  float hx = H(F(px + vec2(e, 0.0))) - H(F(px - vec2(e, 0.0)));
  float hy = H(F(px + vec2(0.0, e))) - H(F(px - vec2(0.0, e)));
  float s = res.x * 0.02;
  vec3 n = normalize(vec3(-hx * s, -hy * s, 1.0));

  // chrome: the horizon runs across the letters and bends over every bevel
  vec2 sc = px / res;
  float y = sc.y * 0.75 + 0.1 + n.y * 0.55 + tilt.y * 0.04;
  float x = n.x + tilt.x * 0.1;
  vec3 col = env(clamp(y + x * 0.06, 0.0, 1.0));

  // fresnel: steep sides go darker and bluer, like polished metal turning away
  float side = 1.0 - n.z;
  col = mix(col, col * vec3(0.38, 0.45, 0.58), smoothstep(0.1, 0.7, side));

  // specular hot spots from a light up and to the left, plus a soft sheen
  vec3 L = normalize(vec3(-0.45 + tilt.x * 0.2, -0.6, 0.65));
  vec3 R = reflect(-L, n);
  float sp = pow(max(R.z, 0.0), 48.0);
  col += vec3(1.0) * sp * 1.1 + vec3(0.9, 0.95, 1.0) * pow(max(R.z, 0.0), 6.0) * 0.12;

  // a crisp dark rim right at the edge
  float rim = 1.0 - smoothstep(0.5, 0.56, f);
  col = mix(col, vec3(0.05, 0.12, 0.24), rim * 0.85);

  col = clamp(col, 0.0, 1.0);
  // premultiplied: the metal over its own shadow
  o = vec4(col * a + vec3(0.03, 0.12, 0.25) * sh * (1.0 - a), a + sh * (1.0 - a));
}`;

function shader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
}

/** The letters as a soft field: `name` in white on black, blurred. */
function bakeField(name: string, font: string, W: number, H: number): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (!g) return null;
  const sharp = document.createElement('canvas');
  sharp.width = W;
  sharp.height = H;
  const sg = sharp.getContext('2d');
  if (!sg) return null;
  sg.fillStyle = '#fff';
  sg.textAlign = 'center';
  sg.textBaseline = 'middle';
  sg.font = `700 ${Math.round(W * FONT_FRAC)}px ${font}`;
  sg.fillText(name, W / 2, H / 2);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.filter = `blur(${Math.max(1, W * BLUR_FRAC)}px)`;
  g.drawImage(sharp, 0, 0);
  return c;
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
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u('res'), uHole = u('hole'), uTilt = u('tilt'), uT = u('t');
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
      if (f) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, f);
      gl.uniform2f(uRes, W, Hh);
    },
    draw({ hole, tilt, t }) {
      gl.uniform3f(uHole, hole.x * dpr, hole.y * dpr, hole.r * dpr);
      gl.uniform2f(uTilt, tilt.x, tilt.y);
      gl.uniform1f(uT, t);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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
