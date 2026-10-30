// Performance check for the production build (Home at 1440 × 900). Plain Node ESM, no dependencies:
// it drives a Chrome (or Chrome for Testing) over the DevTools Protocol with Node's built-in WebSocket.
//
//   npm run build && npx vite preview --port 4173      # in another shell
//   node scripts/perf-check.mjs                        # GPU path
//   node scripts/perf-check.mjs --no-webgl             # the CPU title (WebGL off, as in the owner's Firefox)
//   node scripts/perf-check.mjs --profile              # also print the busiest functions during load
//   node scripts/perf-check.mjs --sizes [dist dir]     # only the JS gzip sizes (initial vs lazy)
//
// Options: --url <page> (default http://localhost:4173/webfolio/), --cpu <throttle rate>, --dpr <n> (default 2),
// --runs <n> loads (default 3), --headed, --load-only, --shots <dir> (PNGs of the title). CHROME=<path> picks the browser.
//
// What it records (the budgets are in .superpowers/sdd/2026-10-26-hud/task-6-brief.md and
// docs/notes/performance-rules.md):
//   load    long tasks (PerformanceObserver 'longtask') in the first 5 s after navigation, no input;
//   scroll  frame intervals while the mouse wheel scrolls Home top to bottom (dropped = over 25 ms);
//   hud     script per frame with the booted HUD idle in view (rAF callbacks timed in the page);
//   title   script per frame while the pointer stirs the title, and with it moving over the hero
//           background only (the difference is the title's own cost);
//   input   Event Timing entries (event handlers' processing time over 16 ms).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const URL_ = opt('--url', 'http://localhost:4173/webfolio/');
const CPU = Number(opt('--cpu', 1));
const DPR = Number(opt('--dpr', 2));
const RUNS = Number(opt('--runs', 3));
const W = 1440, H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r1 = (v) => Math.round(v * 10) / 10;
const stats = (xs) => {
  if (!xs.length) return { n: 0, median: 0, p95: 0, max: 0 };
  const s = [...xs].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, median: r1(q(0.5)), p95: r1(q(0.95)), max: r1(s[s.length - 1]) };
};

// ---- JS sizes -------------------------------------------------------------------------------
function sizes(dist) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const initial = new Set([...html.matchAll(/(?:src|href)="[^"]*?\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]));
  const all = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js')).map((f) => `assets/${f}`);
  const gz = (f) => gzipSync(readFileSync(join(dist, f)), { level: 9 }).length;
  const kb = (b) => r1(b / 1024);
  const rows = all.map((f) => ({ file: f, gzipKB: kb(gz(f)), initial: initial.has(f) }));
  const total = (pred) => kb(rows.filter(pred).reduce((a, r) => a + r.gzipKB * 1024, 0));
  return { initialKB: total((r) => r.initial), lazyKB: total((r) => !r.initial), rows };
}
if (flag('--sizes')) {
  const dir = args[args.indexOf('--sizes') + 1];
  const dist = dir && !dir.startsWith('--') ? dir : fileURLToPath(new URL('../dist/', import.meta.url));
  console.log(JSON.stringify(sizes(dist), null, 2));
  process.exit(0);
}

// ---- Chrome over CDP ------------------------------------------------------------------------
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const fixed = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  for (const p of fixed) if (existsSync(p)) return p;
  // a Chrome for Testing that puppeteer or playwright left in the user's cache
  const cache = join(homedir(), '.cache/puppeteer/chrome');
  if (existsSync(cache)) {
    for (const v of readdirSync(cache).sort().reverse()) {
      const p = join(cache, v, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
      if (existsSync(p)) return p;
      const l = join(cache, v, 'chrome-linux64/chrome');
      if (existsSync(l)) return l;
    }
  }
  throw new Error('No Chrome found: set CHROME=/path/to/chrome');
}

async function launch() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), 'perf-check-'));
  const extra = flag('--no-webgl') ? ['--disable-webgl', '--disable-3d-apis'] : ['--use-angle=metal', '--enable-gpu'];
  const proc = spawn(findChrome(), [
    ...(flag('--headed') ? [] : ['--headless=new']),
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    // keep one renderer process across same-site navigations, so a CPU throttle stays applied
    '--disable-features=RenderDocument,ProactivelySwapBrowsingContextGroup,BackForwardCache',
    ...extra,
    'about:blank',
  ], { stdio: 'ignore' });
  const kill = () => {
    proc.kill('SIGKILL');
    rmSync(profile, { recursive: true, force: true });
  };
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return { ws: page.webSocketDebuggerUrl, kill };
    } catch {}
    await sleep(100);
  }
  kill();
  throw new Error('Chrome did not start');
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map(), handlers = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(m.error.message));
      else res(m.result);
    } else if (m.method && handlers.has(m.method)) handlers.get(m.method)(m.params);
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const on = (method, fn) => handlers.set(method, fn);
  return new Promise((res) => (ws.onopen = () => res({ send, on, close: () => ws.close() })));
}

// Injected before the page's own scripts: long tasks, slow events, and every rAF callback's script time per frame.
const PROBE = `(() => {
  const P = (window.__perf = { long: [], events: [], frames: [], rafT: [], recording: false });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.events.push({ type: e.name, t: e.startTime, delay: e.processingStart - e.startTime, proc: e.processingEnd - e.processingStart, d: e.duration }); }).observe({ type: 'event', durationThreshold: 16, buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) (P.loaf ||= []).push({ t: e.startTime, d: e.duration, scripts: e.scripts.map((s) => ({ fn: s.sourceFunctionName, src: (s.sourceURL || '').split('/').pop(), inv: s.invoker, d: Math.round(s.duration) })) }); }).observe({ type: 'long-animation-frame', buffered: true }); } catch {}
  // start-up: every frame in the first 3 s, and the first time a bubble moves (a transform replacing another)
  P.boot = [];
  P.firstMotion = null;
  new MutationObserver((ms) => {
    if (P.firstMotion !== null) return;
    for (const m of ms) {
      if (m.target.classList?.contains('rb') && /transform/.test(m.oldValue || '') && m.oldValue !== m.target.getAttribute('style')) {
        P.firstMotion = performance.now();
        return;
      }
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true });
  const raf = window.requestAnimationFrame.bind(window);
  let frameAt = -1, acc = 0;
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (t !== frameAt) {
      if (P.recording && frameAt >= 0) { P.frames.push(acc); P.rafT.push(t); }
      frameAt = t; acc = 0;
    }
    const s = performance.now();
    try { cb(t); } finally { acc += performance.now() - s; }
  });
  // a heartbeat so every frame is seen even when no page task asks for one
  const beat = (t) => { if (t !== undefined && t < 3000) P.boot.push(t); raf(beat); }; beat();
})();`;

async function openPage() {
  const chrome = await launch();
  const c = await connect(chrome.ws);
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  await c.send('Performance.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
  // the CPU throttle belongs to the renderer process: open a same-site file first and throttle that
  // process; the launch flags keep the real navigation in it (no process swap on navigation)
  if (CPU > 1) {
    const loaded = new Promise((r) => c.on('Page.loadEventFired', r));
    await c.send('Page.navigate', { url: new URL('media/windows_vista_desktop_480.webp', URL_).href });
    await loaded;
    await c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  }
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
  const evaluate = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const metrics = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  return { c, evaluate, metrics, close: () => { c.close(); chrome.kill(); } };
}

/** --shots <dir>: PNGs of the title (resting, mid-stir, settled), to check a change left the look alone. */
const shots = opt('--shots', null);
async function shot(p, name, box) {
  const clip = { x: box.x - 20, y: box.y - 20, width: box.w + 40, height: box.h + 40, scale: 1 };
  const { data } = await p.c.send('Page.captureScreenshot', { format: 'png', clip });
  writeFileSync(join(shots, `${name}${flag('--no-webgl') ? '-cpu' : '-gpu'}.png`), Buffer.from(data, 'base64'));
}

async function navigate(p) {
  const loaded = new Promise((r) => p.c.on('Page.loadEventFired', r));
  await p.c.send('Page.navigate', { url: URL_ });
  // Page.navigate answers once the navigation commits, before the page's module scripts have arrived:
  // throttle again here in case the navigation moved to a new renderer process
  if (CPU > 1) await p.c.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await loaded;
}

/** Aggregate a CPU profile into each function's total (inclusive) time within [t0, t1] ms of the profile. */
function topFunctions(profile, t0, t1, n = 25) {
  const nodes = new Map(profile.nodes.map((x) => [x.id, x]));
  const parent = new Map();
  for (const x of profile.nodes) for (const ch of x.children ?? []) parent.set(ch, x.id);
  const total = new Map(), self = new Map();
  let t = profile.startTime;
  for (let i = 0; i < profile.samples.length; i++) {
    t += profile.timeDeltas[i];
    const dt = (profile.timeDeltas[i + 1] ?? 0) / 1000;
    const ms = (t - profile.startTime) / 1000;
    if (ms < t0 || ms > t1) continue;
    let id = profile.samples[i];
    const seen = new Set();
    const leaf = nodes.get(id).callFrame;
    const lk = `${leaf.functionName || '(anon)'} ${leaf.url.split('/').pop()}:${leaf.lineNumber}`;
    self.set(lk, (self.get(lk) ?? 0) + dt);
    while (id !== undefined) {
      const cf = nodes.get(id).callFrame;
      const k = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber}`;
      if (!seen.has(k)) {
        seen.add(k);
        total.set(k, (total.get(k) ?? 0) + dt);
      }
      id = parent.get(id);
    }
  }
  const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${r1(v).toString().padStart(7)} ms  ${k}`);
  return { total: top(total), self: top(self) };
}

// ---- runs -----------------------------------------------------------------------------------
async function loadRun(profile) {
  const p = await openPage();
  try {
    if (profile) {
      await p.c.send('Profiler.enable');
      await p.c.send('Profiler.setSamplingInterval', { interval: 100 });
      await p.c.send('Profiler.start');
    }
    await navigate(p);
    await sleep(5000);
    const perf = await p.evaluate(`({ long: __perf.long, boot: __perf.boot, firstMotion: __perf.firstMotion, loaf: (__perf.loaf || []).filter((f) => f.t < 5000),
      renderer: (() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'no WebGL2'; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'WebGL2'; })(),
      title: document.querySelector('.lt-metal') ? 'canvas' : 'plain',
      calibMs: (() => { const t = performance.now(); let x = 0; for (let i = 0; i < 2e7; i++) x += i % 7; return Math.round(performance.now() - t) + (x < 0 ? 1 : 0); })(), hudMounted: !!document.querySelector('.hud'),
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      fp: performance.getEntriesByName('first-paint')[0]?.startTime ?? null })`);
    let prof = null;
    if (profile) {
      const { profile: cpu } = await p.c.send('Profiler.stop');
      const first = perf.long[0];
      prof = first ? { window: [first.t, first.t + first.d], ...topFunctions(cpu, 0, 5000) } : topFunctions(cpu, 0, 5000);
    }
    return { ...perf, prof };
  } finally {
    p.close();
  }
}

async function interactiveRun() {
  const p = await openPage();
  try {
    await navigate(p);
    await sleep(3000);
    const out = {};

    // scroll Home top to bottom with the mouse wheel
    await p.c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200, y: 450 });
    await p.evaluate('__perf.frames = []; __perf.rafT = []; __perf.recording = true');
    const bottom = await p.evaluate('document.documentElement.scrollHeight - innerHeight');
    for (let i = 0; i < 600; i++) {
      await p.c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 200, y: 450, deltaX: 0, deltaY: 40 });
      await sleep(16);
      if (i % 10 === 0 && (await p.evaluate('scrollY')) >= bottom - 2) break;
    }
    await sleep(300);
    const sc = await p.evaluate('__perf.recording = false; ({ t: __perf.rafT, f: __perf.frames, y: scrollY })');
    const iv = sc.t.slice(1).map((t, i) => t - sc.t[i]);
    out.scroll = {
      reachedBottom: sc.y >= bottom - 2,
      frames: iv.length,
      intervals: stats(iv),
      droppedPct: r1((100 * iv.filter((d) => d > 25).length) / Math.max(1, iv.length)),
      over50: iv.filter((d) => d > 50).length,
      script: stats(sc.f),
    };

    // the HUD, booted and idle in view
    await p.evaluate(`scrollTo({ top: document.getElementById('hud').offsetTop, behavior: 'instant' })`);
    for (let i = 0; i < 50 && !(await p.evaluate(`!!document.querySelector('.hud:not(.is-booting)')`)); i++) await sleep(200);
    await sleep(1500);
    const m0 = await p.metrics();
    await p.evaluate('__perf.frames = []; __perf.rafT = []; __perf.recording = true');
    await sleep(4000);
    const m1 = await p.metrics();
    const hud = await p.evaluate('__perf.recording = false; ({ t: __perf.rafT, f: __perf.frames })');
    const n = Math.max(1, hud.f.length);
    out.hudIdle = {
      booted: await p.evaluate(`!!document.querySelector('.hud:not(.is-booting)')`),
      frames: hud.f.length,
      rafScript: stats(hud.f),
      scriptPerFrame: r1(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / n),
      mainThreadPerFrame: r1(((m1.TaskDuration - m0.TaskDuration) * 1000) / n),
      stylePerFrame: r1(((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000) / n),
    };

    // the title: the pointer over the hero background only, then stirring the letters
    await p.evaluate(`scrollTo({ top: 0, behavior: 'instant' })`);
    await sleep(1500);
    const box = await p.evaluate(`(() => { const r = (document.querySelector('.lt-metal') || document.getElementById('hero-title')).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    let shotName = 'hero-pointer';
    const stir = async (path) => {
      const m0 = await p.metrics();
      await p.evaluate('__perf.frames = []; __perf.rafT = []; __perf.recording = true; __perf.events = []');
      const t0 = Date.now();
      for (let i = 0; Date.now() - t0 < 4000; i++) {
        const [x, y] = path(i);
        await p.c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await sleep(12);
        if (shots && i === 120) await shot(p, `${shotName}-moving`, box);
      }
      await sleep(1500); // let the liquid settle (and the CPU path sharpen)
      if (shots) await shot(p, `${shotName}-settled`, box);
      const m1 = await p.metrics();
      const r = await p.evaluate('__perf.recording = false; ({ f: __perf.frames, ev: __perf.events })');
      // Event Timing (entries of 16 ms and over): the handlers' own time, the wait before them, and the whole
      // event to the next paint (in headless Chrome that last part carries ~3 frames of presentation latency)
      const ev = { count: r.ev.length, maxHandlerMs: r1(Math.max(0, ...r.ev.map((e) => e.proc))), maxInputDelayMs: r1(Math.max(0, ...r.ev.map((e) => e.delay))), maxToPaintMs: r1(Math.max(0, ...r.ev.map((e) => e.d))) };
      return { frames: r.f.length, rafScript: stats(r.f), scriptPerFrame: r1(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / Math.max(1, r.f.length)), slowEvents: ev };
    };
    // a figure eight across the letters, about one sweep a second
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    if (shots) await shot(p, 'title-rest', box);
    out.heroPointer = await stir((i) => [80 + ((i * 9) % 300), H - 120 + Math.sin(i / 8) * 40]);
    if (flag('--profile')) {
      await p.c.send('Profiler.enable');
      await p.c.send('Profiler.setSamplingInterval', { interval: 100 });
      await p.c.send('Profiler.start');
    }
    shotName = 'title';
    out.title = await stir((i) => [cx + Math.sin(i / 12) * box.w * 0.45, cy + Math.sin(i / 6) * box.h * 0.35]);
    if (flag('--profile')) out.titleProfile = topFunctions((await p.c.send('Profiler.stop')).profile, 0, 1e9, 15).self;
    out.titleOwn = r1(out.title.rafScript.median - out.heroPointer.rafScript.median);

    // pop three bubbles: the press handlers (Event Timing lists only events of 16 ms or more, to the next paint)
    await p.evaluate('__perf.events = []; __perf.frames = []; __perf.recording = true');
    let popped = 0;
    for (let i = 0; i < 3; i++) {
      const at = await p.evaluate(`(() => { const b = [...document.querySelectorAll('#hero .rb')].map((e) => e.getBoundingClientRect()).find((r) => r.top > 80 && r.bottom < innerHeight - 20 && r.width > 30); return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; })()`);
      if (!at) continue;
      await p.c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
      await p.c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
      await p.c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
      popped++;
      await sleep(600);
    }
    const pe = await p.evaluate('__perf.recording = false; ({ ev: __perf.events.filter((e) => /down|up|click/.test(e.type)), f: __perf.frames })');
    out.pop = { events: flag("--events") ? pe.ev : undefined, popped, frameScript: stats(pe.f), slowPressEvents: pe.ev.length, maxHandlerMs: r1(Math.max(0, ...pe.ev.map((e) => e.proc))), maxToPaintMs: r1(Math.max(0, ...pe.ev.map((e) => e.d))) };
    out.loaf = await p.evaluate('(__perf.loaf || []).filter((f) => f.t > 5000)');
    return out;
  } finally {
    p.close();
  }
}

/** From the first paint (first-paint, else FCP): when the bubbles first move, and the longest gap between frames in the next 2 s. */
function startup(l) {
  const f = l.fp ?? l.fcp ?? 0;
  // the first paint itself starts the series, so a task holding up the frame after it counts
  const ts = [f, ...l.boot.filter((t) => t > f && t <= f + 2000)];
  const gaps = ts.slice(1).map((t, i) => t - ts[i]);
  // a long task that runs across the first paint freezes the picture just the same
  const held = l.long.filter((t) => t.t + t.d > f && t.t < f + 2000).map((t) => t.t + t.d - Math.max(f, t.t));
  return { longTaskAfterFp: r1(Math.max(0, ...held)), firstMotionAfterFp: l.firstMotion === null ? null : r1(l.firstMotion - f), maxFrameGap2s: r1(Math.max(0, ...gaps)), framesOver50: gaps.filter((g) => g > 50).length };
}

const result = { url: URL_, cpuThrottle: CPU, dpr: DPR, webgl: !flag('--no-webgl'), loads: [] };
for (let i = 0; i < RUNS; i++) result.loads.push(await loadRun(flag('--profile') && i === 0));
const longs = result.loads.map((l) => l.long.map((t) => r1(t.d)));
result.loadSummary = {
  renderer: result.loads[0].renderer,
  title: result.loads[0].title,
  hudMountedAtLoad: result.loads[0].hudMounted,
  calibMs: result.loads.map((l) => l.calibMs), // a fixed loop per run: shows the CPU throttle took
  fp: result.loads.map((l) => r1(l.fp)),
  fcp: result.loads.map((l) => r1(l.fcp)),
  longTasksPerRun: longs,
  worstLongTask: Math.max(0, ...longs.flat()),
  startup: result.loads.map(startup),
};
if (!flag('--load-only')) result.interactive = await interactiveRun();
const { loads, ...rest } = result;
const titleProfile = rest.interactive?.titleProfile;
if (rest.interactive) delete rest.interactive.titleProfile;
console.log(JSON.stringify(rest, null, 2));
if (flag('--profile') && loads[0].prof) {
  console.log('\n-- busiest functions in the first 5 s (inclusive) --\n' + loads[0].prof.total.join('\n'));
  console.log('\n-- self time --\n' + loads[0].prof.self.join('\n'));
  if (loads[0].prof.window) console.log('first long task window (ms):', loads[0].prof.window.map(r1));
}
if (titleProfile) console.log('\n-- title stir, self time --\n' + titleProfile.join('\n'));
if (flag('--loaf')) console.log(JSON.stringify(loads.map((l) => l.loaf), null, 1));
