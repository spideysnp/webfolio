/**
 * Keyboard section stops: ↓ → Space go forward, ↑ ← Shift+Space go back, one
 * stop at a time. Home stops come from `homeStops`, Contact's from
 * `contactStops`; Projects has none. Pressing again mid-glide goes on from
 * where the glide is headed.
 */
import { layout } from '../engine/layout';
import { getShell } from './shellState';
import { contactStops, glideTarget, glideTo, homeBoxes, homeStops, nextStop, viewportH } from './scroll';

const SKIP_TARGETS =
  'input, textarea, select, button, audio, video, [role="slider"], [role="textbox"], [contenteditable]:not([contenteditable="false"])';

function inControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(SKIP_TARGETS) !== null || (target instanceof HTMLElement && target.isContentEditable);
}

function rawStops(page: string, vh: number): number[] | null {
  if (page === '/') return homeStops(homeBoxes(), vh);
  if (page === '/contact') return contactStops(layout.box('listen').top);
  return null;
}

/** The page's stops, clamped to the max scroll and de-duplicated: a page that fits the window has only [0]. */
function stopsFor(page: string): number[] | null {
  const vh = viewportH();
  const stops = rawStops(page, vh);
  if (!stops) return null;
  const max = Math.max(0, document.documentElement.scrollHeight - vh);
  return [...new Set(stops.map((y) => Math.min(y, max)))].sort((a, b) => a - b);
}

let stopListening: (() => void) | null = null;

export function startKeyboard(getPage: () => string): () => void {
  stopListening?.();

  const onKey = (e: KeyboardEvent) => {
    const shell = getShell();
    // Under the menu or the bubble flood the page is hidden (and about to change): leave the keys alone.
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || shell.menuOpen || shell.covered || inControl(e.target)) return;
    const space = e.key === ' ';
    const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight' || (space && !e.shiftKey);
    const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft' || (space && e.shiftKey);
    if (!fwd && !back) return;
    const stops = stopsFor(getPage());
    if (!stops) return;
    const target = glideTarget();
    // A held key repeats: keep the native scroll from fighting the glide, but don't stack stops.
    if (e.repeat && target !== null) {
      e.preventDefault();
      return;
    }
    const to = nextStop(stops, target ?? window.scrollY, fwd ? 1 : -1);
    if (to === null) return;
    e.preventDefault();
    glideTo(to, 'key');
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
