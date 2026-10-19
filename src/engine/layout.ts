/**
 * Cached layout store. Sections are measured once on register and again on
 * resize, never per frame; per-frame code only reads `layout.sy` (written by
 * the frame loop's read phase) and the cached boxes.
 */
import { clamp } from './math';

export type SectionBox = { top: number; h: number };

const EMPTY: SectionBox = Object.freeze({ top: 0, h: 0 });

/** 0 when the section is no taller than the window or the window has no height; never NaN. */
export function pinProgressOf(box: SectionBox, sy: number, vh: number): number {
  if (vh <= 0 || box.h <= vh) return 0;
  return clamp((sy - box.top) / (box.h - vh), 0, 1);
}

/** How far the section's top has entered the window from below: 0 at the bottom edge, 1 at the top. */
export function enterProgressOf(box: SectionBox, sy: number, vh: number): number {
  if (vh <= 0) return 0;
  return clamp((sy + vh - box.top) / vh, 0, 1);
}

/** Whether any part of the section is within the window grown by `margin` px. Zero-height boxes (hidden pages) are never in view. */
export function inViewOf(box: SectionBox, sy: number, vh: number, margin = 0): boolean {
  if (box.h === 0) return false;
  return box.top + box.h > sy - margin && box.top < sy + vh + margin;
}

const elements = new Map<string, HTMLElement>();
const boxes = new Map<string, SectionBox>();
const resizeSubs = new Set<(live: boolean) => void>();
const changeSubs = new Set<() => void>();

const RESIZE_SETTLE_MS = 200;
let liveFrame = 0;
let liveFramePending = false;
let settleTimer: ReturnType<typeof setTimeout> | undefined;
let listening = false;
let bodyObserver: ResizeObserver | undefined;
let changeFrame = 0;
let changeFramePending = false;

/** Document-relative top, summed up the offsetParent chain. */
function docTop(el: HTMLElement): number {
  let top = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
  return top;
}

function measureOne(id: string, el: HTMLElement) {
  boxes.set(id, { top: docTop(el), h: el.offsetHeight });
}

export function measure(): void {
  layout.sy = window.scrollY;
  layout.vw = window.innerWidth;
  layout.vh = window.innerHeight;
  layout.docH = document.documentElement.scrollHeight;
  for (const [id, el] of elements) measureOne(id, el);
}

/** Coalesce layout-change notifications into one call on the next frame. */
function scheduleChange() {
  if (changeFramePending || changeSubs.size === 0) return;
  changeFramePending = true;
  changeFrame = requestAnimationFrame(() => {
    changeFramePending = false;
    for (const cb of [...changeSubs]) cb();
  });
}

function emit(live: boolean) {
  measure();
  for (const cb of [...resizeSubs]) cb(live);
}

function handleResize() {
  if (!liveFramePending) {
    liveFramePending = true;
    liveFrame = requestAnimationFrame(() => {
      liveFramePending = false;
      emit(true);
    });
  }
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    settleTimer = undefined;
    // A live frame still pending (e.g. a background tab) must not land after live=false.
    if (liveFramePending) cancelAnimationFrame(liveFrame);
    liveFramePending = false;
    emit(false);
    scheduleChange();
  }, RESIZE_SETTLE_MS);
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('resize', handleResize, { passive: true });
  // Sections can change height without a window resize (font swap, images loading).
  if (typeof ResizeObserver === 'function') {
    bodyObserver = new ResizeObserver(() => {
      measure();
      scheduleChange();
    });
    bodyObserver.observe(document.body);
  }
  measure();
}

export function register(id: string, el: HTMLElement): () => void {
  listen();
  elements.set(id, el);
  measureOne(id, el);
  return () => {
    if (elements.get(id) !== el) return;
    elements.delete(id);
    boxes.delete(id);
  };
}

export function box(id: string): SectionBox {
  return boxes.get(id) ?? EMPTY;
}
export function pinProgress(id: string): number {
  return pinProgressOf(box(id), layout.sy, layout.vh);
}
export function enterProgress(id: string): number {
  return enterProgressOf(box(id), layout.sy, layout.vh);
}
export function inView(id: string, margin = 0): boolean {
  return inViewOf(box(id), layout.sy, layout.vh, margin);
}

/** `cb(true)` on the next frame while resizing, then `cb(false)` once, 200 ms after resizing stops. Layout is re-measured before each call. */
export function onResize(cb: (live: boolean) => void): () => void {
  listen();
  resizeSubs.add(cb);
  return () => {
    resizeSubs.delete(cb);
  };
}

/** `cb()` once on the next frame after the body observer re-measures, and after the 200 ms resize settle. */
export function onLayoutChange(cb: () => void): () => void {
  listen();
  changeSubs.add(cb);
  return () => {
    changeSubs.delete(cb);
  };
}

/** The store: cached viewport values (sy is written each frame by the loop) plus its methods. */
export const layout = {
  sy: 0,
  vw: 0,
  vh: 0,
  docH: 0,
  measure,
  register,
  box,
  pinProgress,
  enterProgress,
  inView,
  onResize,
  onLayoutChange,
};

/** Test hook: drop all registrations, listeners and pending timers. */
export function __resetForTests(): void {
  if (listening) window.removeEventListener('resize', handleResize);
  listening = false;
  bodyObserver?.disconnect();
  bodyObserver = undefined;
  if (liveFramePending) cancelAnimationFrame(liveFrame);
  liveFramePending = false;
  clearTimeout(settleTimer);
  settleTimer = undefined;
  if (changeFramePending) cancelAnimationFrame(changeFrame);
  changeFramePending = false;
  changeSubs.clear();
  elements.clear();
  boxes.clear();
  resizeSubs.clear();
  Object.assign(layout, { sy: 0, vw: 0, vh: 0, docH: 0 });
}
