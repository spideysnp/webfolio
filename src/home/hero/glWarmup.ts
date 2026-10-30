/**
 * The first WebGL context a page creates is slow: the browser sets up its GPU side for WebGL
 * (~55–80 ms measured in Chrome while the hero's first frames are drawing, ~5 ms on an idle page),
 * and getContext blocks the main thread until that is done — a visible hitch in the bubbles.
 * A throw-away worker creates a 1 × 1 WebGL2 context first, off the main thread; once it answers,
 * the title's own context takes ~3 ms. Without workers or OffscreenCanvas (older Safari) there is
 * nothing to warm and it resolves at once; it never takes longer than `timeout`.
 */
const WORKER_SRC =
  "try { postMessage(!!new OffscreenCanvas(1, 1).getContext('webgl2')); } catch (e) { postMessage(false); }";

let warm: Promise<void> | null = null;

export function warmWebGL(timeout = 2000): Promise<void> {
  if (warm) return warm;
  warm = new Promise<void>((resolve) => {
    if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || typeof URL.createObjectURL !== 'function') {
      resolve();
      return;
    }
    let worker: Worker | null = null;
    let url = '';
    const done = () => {
      clearTimeout(timer);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      resolve();
    };
    const timer = setTimeout(done, timeout);
    try {
      url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = done;
      worker.onerror = done;
    } catch {
      done();
    }
  });
  return warm;
}

/** Test hook: forget the warm-up. */
export function __resetForTests(): void {
  warm = null;
}
