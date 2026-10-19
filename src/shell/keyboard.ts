/**
 * Keyboard section stops: ↓ → Space go forward, ↑ ← Shift+Space go back, one
 * stop at a time. Home stops come from `homeStops`, Contact's from
 * `contactStops`; Projects has none. Pressing again mid-glide goes on from
 * where the glide is headed.
 */
import { layout } from '../engine/layout';
import { getShell } from './shellState';
import { contactStops, glideTarget, glideTo, homeBoxes, homeStops, nextStop, viewportH } from './scroll';

const SKIP_TARGETS = 'input, textarea, select, button, [contenteditable]:not([contenteditable="false"])';

function inControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(SKIP_TARGETS) !== null || (target instanceof HTMLElement && target.isContentEditable);
}

function stopsFor(page: string): number[] | null {
  if (page === '/') return homeStops(homeBoxes(), viewportH());
  if (page === '/contact') return contactStops(layout.box('listen').top);
  return null;
}

let stopListening: (() => void) | null = null;

export function startKeyboard(getPage: () => string): () => void {
  stopListening?.();

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || getShell().menuOpen || inControl(e.target)) return;
    const space = e.key === ' ';
    const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight' || (space && !e.shiftKey);
    const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft' || (space && e.shiftKey);
    if (!fwd && !back) return;
    const stops = stopsFor(getPage());
    if (!stops) return;
    e.preventDefault();
    const to = nextStop(stops, glideTarget() ?? window.scrollY, fwd ? 1 : -1);
    if (to !== null) glideTo(to, 'key');
  };

  window.addEventListener('keydown', onKey);
  const stop = () => {
    window.removeEventListener('keydown', onKey);
    if (stopListening === stop) stopListening = null;
  };
  stopListening = stop;
  return stop;
}

/** Test hook: drop the listener. */
export function __resetForTests(): void {
  stopListening?.();
  stopListening = null;
}
