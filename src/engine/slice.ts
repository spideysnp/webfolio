/**
 * Long one-time work (the title's letter bake, the CPU title's first shade) cut into slices, so it
 * never blocks the page for long: a job is a generator that yields between steps, and `runSliced`
 * runs steps until the slice has used `budget` ms, then gives the browser back the main thread
 * (a MessageChannel message: no 4 ms timer clamp, and input and frames get in between) and goes on.
 */

/** A slice's length: well under a frame, so a slice never makes a long task, even on a slow CPU. */
export const SLICE_MS = 6;

type Job<T> = Generator<unknown, T, void>;

const now = () => performance.now();

/** Queue `fn` after whatever the browser has waiting; returns a cancel. */
function later(fn: () => void): () => void {
  if (typeof MessageChannel === 'function') {
    const ch = new MessageChannel();
    let live = true;
    ch.port1.onmessage = () => {
      ch.port1.close();
      if (live) fn();
    };
    ch.port2.postMessage(0);
    return () => {
      live = false;
      ch.port1.close();
    };
  }
  const id = setTimeout(fn, 0);
  return () => clearTimeout(id);
}

/**
 * Run `job` in slices of about `budget` ms, the first one now; `done` gets its result.
 * Returns a cancel: the job stops where it is and `done` is never called.
 */
export function runSliced<T>(job: Job<T>, done: (result: T) => void, budget = SLICE_MS): () => void {
  let cancelled = false;
  let cancelNext: (() => void) | null = null;
  const slice = () => {
    cancelNext = null;
    const end = now() + budget;
    for (;;) {
      const r = job.next();
      if (cancelled) return;
      if (r.done) {
        done(r.value);
        return;
      }
      if (now() >= end) break;
    }
    cancelNext = later(slice);
  };
  slice();
  return () => {
    cancelled = true;
    cancelNext?.();
    job.return(undefined as never);
  };
}

/** Run `job` to the end right now (for callers and tests that want the result at once). */
export function runNow<T>(job: Job<T>): T {
  for (;;) {
    const r = job.next();
    if (r.done) return r.value;
  }
}

/** How long `whenIdle` waits at most for an idle moment (and, without requestIdleCallback, at all). */
export const IDLE_TIMEOUT_MS = 500;
const NO_IDLE_DELAY_MS = 100;

/**
 * Run `fn` once the browser is idle (after the first paints settle), within `timeout` ms.
 * Without requestIdleCallback (Safari) a short timer stands in. Returns a cancel.
 */
export function whenIdle(fn: () => void, timeout = IDLE_TIMEOUT_MS): () => void {
  if (typeof requestIdleCallback === 'function') {
    const cancel = cancelIdleCallback;
    const id = requestIdleCallback(() => fn(), { timeout });
    return () => cancel(id);
  }
  const id = setTimeout(fn, Math.min(timeout, NO_IDLE_DELAY_MS));
  return () => clearTimeout(id);
}
