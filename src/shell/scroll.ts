/**
 * Scroll controller: eased glides between scroll positions (keyboard stops,
 * the section nudge) driven from a frame task, plus the pure stop math.
 * Every glide writes `window.scrollTo({ top, behavior: 'instant' })`; jumps,
 * and every kind while calm, are a single immediate scrollTo.
 * Section positions always come from `layout.box(id)`, never `#id` anchors.
 */
import { isCalm } from '../engine/calm';
import { layout, type SectionBox } from '../engine/layout';
import { addFrameTask } from '../engine/loop';
import { clamp, ease, lerp } from '../engine/math';
import { getShell } from './shellState';

export type HomeBoxes = Record<'hero' | 'hud' | 'about' | 'pipeline' | 'talk', SectionBox>;
export type GlideKind = 'key' | 'nudge' | 'jump';

const AT_STOP = 4; // px: within this of a stop counts as "at" it
const GAP_EDGE = 2; // px: margin inside the in-between gap before a nudge applies
const NUDGE_IDLE_MS = 240;
const HOME_ORDER = ['hero', 'hud', 'about', 'pipeline', 'talk'] as const;

/** Where a section's hold ends: it stays pinned from its top until its extra height has scrolled by. */
const holdEnd = (s: SectionBox, vh: number) => s.top + Math.max(0, s.h - vh);

const uniqSorted = (ys: number[]) => [...new Set(ys)].sort((a, b) => a - b);

/** Home's keyboard stops: section tops (the HUD is one window: its top, no hold), About's and Say hi's hold ends, and the pipeline's four stages. */
export function homeStops(b: HomeBoxes, vh: number): number[] {
  const aT = b.about.top, aE = holdEnd(b.about, vh);
  const pT = b.pipeline.top, pE = holdEnd(b.pipeline, vh);
  const tT = b.talk.top, tE = holdEnd(b.talk, vh);
  return uniqSorted([0, b.hud.top, aT, aE, pT, pT + (pE - pT) / 3, pT + (2 * (pE - pT)) / 3, pE, tT, tE]);
}

/** Contact's stops: the links at the top, then the music. A missing section (top 0) is no stop. */
export function contactStops(listenTop: number): number[] {
  return uniqSorted([0, Math.max(0, listenTop)]);
}

/** The first stop beyond `from ± 4` in direction `dir`, or null when there is none. */
export function nextStop(stops: number[], from: number, dir: 1 | -1): number | null {
  if (dir === 1) return stops.find((y) => y > from + AT_STOP) ?? null;
  for (let i = stops.length - 1; i >= 0; i--) if (stops[i] < from - AT_STOP) return stops[i];
  return null;
}

/** Stopped in the gap between one section's hold end and the next section's top? Carry on the way you were going. */
export function nudgeTarget(b: HomeBoxes, sy: number, vh: number, dir: 1 | -1): number | null {
  for (let i = 0; i < HOME_ORDER.length - 1; i++) {
    const end = holdEnd(b[HOME_ORDER[i]], vh), nextTop = b[HOME_ORDER[i + 1]].top;
    if (sy > end + GAP_EDGE && sy < nextTop - GAP_EDGE) return dir === 1 ? nextTop : end;
  }
  return null;
}

/** Home's section boxes from the layout store. */
export const homeBoxes = (): HomeBoxes => ({
  hero: layout.box('hero'),
  hud: layout.box('hud'),
  about: layout.box('about'),
  pipeline: layout.box('pipeline'),
  talk: layout.box('talk'),
});

/** The window height, from the layout store once measured. */
export const viewportH = (): number => layout.vh || window.innerHeight;

// ---------------------------------------------------------------- glides

/** Ease-out: moves the moment a key is pressed. */
const easeKey = (x: number) => 1 - (1 - x) ** 3.2;

type Glide = { from: number; to: number; t0: number; dur: number; ease: (x: number) => number };

let glide: Glide | null = null;
let removeTask: (() => void) | null = null;

const jumpTo = (top: number) => window.scrollTo({ top, behavior: 'instant' });

function stopTask() {
  removeTask?.();
  removeTask = null;
}

function frameWrite(t: number) {
  const g = glide;
  if (!g) return stopTask();
  // Calm switched on mid-glide: finish at once.
  const k = isCalm() ? 1 : g.ease(clamp((t - g.t0) / g.dur, 0, 1));
  jumpTo(k >= 1 ? g.to : lerp(g.from, g.to, k));
  if (k >= 1) {
    glide = null;
    stopTask();
  }
}

/** Scroll to `y`: an eased glide for key and nudge, a single immediate scrollTo for jumps and whenever calm. */
export function glideTo(y: number, kind: GlideKind): void {
  if (kind === 'jump' || isCalm()) {
    cancelGlide();
    jumpTo(y);
    return;
  }
  const from = window.scrollY, d = Math.abs(y - from);
  const dur = kind === 'key' ? Math.min(1450, 780 + d * 0.26) : 950 + d * 0.75;
  glide = { from, to: y, t0: performance.now(), dur, ease: kind === 'key' ? easeKey : ease };
  if (!removeTask) removeTask = addFrameTask({ write: frameWrite });
}

/** Where a running glide is headed, or null. */
export const glideTarget = (): number | null => glide?.to ?? null;

export function cancelGlide(): void {
  glide = null;
  stopTask();
}

// ---------------------------------------------------------------- nudge watcher

let scrollbarHeld = false;
/** Called by the scrollbar while a pointer holds it; the nudge stays off meanwhile. */
export function setScrollbarHeld(held: boolean): void {
  scrollbarHeld = held;
}

let lastY = -1;
let lastDir: 1 | -1 = 1;
let pointerHeld = false;
let touchHeld = false;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let stopWatcher: (() => void) | null = null;

// Capture phase: cancel before any element handler runs, so a glide an element starts on pointerdown survives.
const CAPTURE: AddEventListenerOptions = { capture: true, passive: true };

/**
 * Glides, the Home section nudge (240 ms after scrolling stops) and the
 * wheel/pointerdown/resize cancel. `getPage` returns the current pathname.
 */
export function startScroll(getPage: () => string): () => void {
  stopWatcher?.();
  lastY = window.scrollY;

  const tryNudge = () => {
    idleTimer = undefined;
    const s = getShell();
    if (glide || getPage() !== '/' || isCalm() || s.menuOpen || s.covered) return;
    if (scrollbarHeld || pointerHeld || touchHeld) return;
    const to = nudgeTarget(homeBoxes(), window.scrollY, viewportH(), lastDir);
    if (to !== null) glideTo(to, 'nudge');
  };
  const arm = () => {
    clearTimeout(idleTimer);
    idleTimer = undefined;
    // Our own glide's scroll events don't arm the nudge.
    if (!glide) idleTimer = setTimeout(tryNudge, NUDGE_IDLE_MS);
  };
  const onScroll = () => {
    const y = window.scrollY;
    if (y !== lastY) lastDir = y > lastY ? 1 : -1;
    lastY = y;
    arm();
  };
  const onWheel = () => cancelGlide();
  const onPointerDown = (e: Event) => {
    pointerHeld = true;
    // A press on the scrollbar's arrows builds on the running glide instead of stopping it.
    if (!(e.target instanceof Element && e.target.closest('#sarrows'))) cancelGlide();
  };
  const onPointerUp = () => {
    pointerHeld = false;
    arm();
  };
  const onTouchStart = () => {
    touchHeld = true;
  };
  const onTouchEnd = (e: Event) => {
    touchHeld = ((e as TouchEvent).touches?.length ?? 0) > 0;
    if (!touchHeld) arm();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('wheel', onWheel, CAPTURE);
  window.addEventListener('pointerdown', onPointerDown, CAPTURE);
  window.addEventListener('pointerup', onPointerUp, CAPTURE);
  window.addEventListener('pointercancel', onPointerUp, CAPTURE);
  window.addEventListener('touchstart', onTouchStart, CAPTURE);
  window.addEventListener('touchend', onTouchEnd, CAPTURE);
  window.addEventListener('touchcancel', onTouchEnd, CAPTURE);
  const offResize = layout.onResize(() => cancelGlide());

  const stop = () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('pointerdown', onPointerDown, { capture: true });
    window.removeEventListener('pointerup', onPointerUp, { capture: true });
    window.removeEventListener('pointercancel', onPointerUp, { capture: true });
    window.removeEventListener('touchstart', onTouchStart, { capture: true });
    window.removeEventListener('touchend', onTouchEnd, { capture: true });
    window.removeEventListener('touchcancel', onTouchEnd, { capture: true });
    offResize();
    clearTimeout(idleTimer);
    idleTimer = undefined;
    pointerHeld = false;
    touchHeld = false;
    cancelGlide();
    if (stopWatcher === stop) stopWatcher = null;
  };
  stopWatcher = stop;
  return stop;
}

/** Test hook: stop any glide and the watcher, back to defaults. */
export function __resetForTests(): void {
  stopWatcher?.();
  stopWatcher = null;
  cancelGlide();
  clearTimeout(idleTimer);
  idleTimer = undefined;
  scrollbarHeld = false;
  pointerHeld = false;
  touchHeld = false;
  lastY = -1;
  lastDir = 1;
}
