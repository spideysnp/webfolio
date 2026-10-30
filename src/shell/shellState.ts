/**
 * Shared shell flags in a tiny external store. Components render from
 * `useShell()`; frame tasks read `getShell()` / `pageHidden()` directly so no
 * per-frame React state is needed.
 */
import { useSyncExternalStore } from 'react';

export type ShellSnapshot = {
  /** The menu is open (or opening). */
  menuOpen: boolean;
  /** The bubble flood fully covers the screen. */
  covered: boolean;
  /** The menu panes fully cover the page. */
  menuCovering: boolean;
  /** Set by the menu before it navigates; consumed and cleared by useShownLocation. */
  skipNextFlood: boolean;
  /** A bubble flood (page change) is running: the old page is still shown but on its way out. */
  flooding: boolean;
};

const INITIAL: ShellSnapshot = Object.freeze({
  menuOpen: false,
  covered: false,
  menuCovering: false,
  skipNextFlood: false,
  flooding: false,
});

let state: ShellSnapshot = INITIAL;
const subs = new Set<() => void>();

export const getShell = (): ShellSnapshot => state;

/** Merge `patch`; subscribers run only if some value actually changed. */
export function setShell(patch: Partial<ShellSnapshot>): void {
  let changed = false;
  for (const k of Object.keys(patch) as (keyof ShellSnapshot)[]) {
    const v = patch[k];
    if (v !== undefined && v !== state[k]) changed = true;
  }
  if (!changed) return;
  const next = { ...state };
  for (const k of Object.keys(patch) as (keyof ShellSnapshot)[]) {
    const v = patch[k];
    if (v !== undefined) next[k] = v;
  }
  state = Object.freeze(next);
  for (const fn of [...subs]) fn();
}

export function subscribeShell(cb: () => void): () => void {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
}

export const useShell = (): ShellSnapshot => useSyncExternalStore(subscribeShell, getShell, getShell);

/** The page is hidden behind the flood or the menu: sections can skip their frame work. */
export const pageHidden = (): boolean => state.covered || state.menuCovering;

/** Test hook: back to all-false with no subscribers. */
export function __resetForTests(): void {
  state = INITIAL;
  subs.clear();
}
