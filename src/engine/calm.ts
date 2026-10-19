/**
 * Reduced-motion ("calm") state. Starts from `prefers-reduced-motion: reduce`,
 * follows it if the system setting changes, and the M key toggles a preview.
 * Reflected as class `calm` on <html> so CSS can react before React renders.
 * `data-calm-ready` on <html> marks that JS has taken over: from then on the
 * class alone decides, and the CSS media-query fallback stops applying.
 */
import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

let calm = false;
let initialised = false;
let mq: MediaQueryList | undefined;
const subs = new Set<() => void>();

export const isCalm = (): boolean => calm;

export function setCalm(on: boolean): void {
  document.documentElement.classList.toggle('calm', on);
  if (on === calm) return;
  calm = on;
  for (const fn of [...subs]) fn();
}

function subscribe(fn: () => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

export const useCalm = (): boolean => useSyncExternalStore(subscribe, isCalm, isCalm);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'm' && e.key !== 'M') return;
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (isTyping(e.target)) return;
  setCalm(!calm);
}

function onSystemChange(e: MediaQueryListEvent) {
  setCalm(e.matches);
}

// Safari < 14 only has the deprecated addListener/removeListener.
function watch(list: MediaQueryList) {
  if (typeof list.addEventListener === 'function') list.addEventListener('change', onSystemChange);
  else list.addListener?.(onSystemChange);
}

function unwatch(list: MediaQueryList) {
  if (typeof list.removeEventListener === 'function') list.removeEventListener('change', onSystemChange);
  else list.removeListener?.(onSystemChange);
}

/** Idempotent; call once before first paint (e.g. in main.tsx). */
export function initCalm(): void {
  if (initialised) return;
  initialised = true;
  mq = typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : undefined;
  setCalm(mq?.matches ?? false);
  document.documentElement.setAttribute('data-calm-ready', '');
  if (mq) watch(mq);
  window.addEventListener('keydown', onKey);
}

/** Test hook: unbind listeners and return to the not-calm, uninitialised state. */
export function __resetForTests(): void {
  window.removeEventListener('keydown', onKey);
  if (mq) unwatch(mq);
  mq = undefined;
  initialised = false;
  calm = false;
  subs.clear();
  document.documentElement.classList.remove('calm');
  document.documentElement.removeAttribute('data-calm-ready');
}
