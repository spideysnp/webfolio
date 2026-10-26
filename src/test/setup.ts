import '@testing-library/jest-dom/vitest';
import { __resetForTests as resetCalm } from '../engine/calm';
import { __resetForTests as resetCanvas } from '../engine/canvas';
import { __resetForTests as resetLayout } from '../engine/layout';
import { __resetForTests as resetLoop } from '../engine/loop';
import { __resetForTests as resetSfx } from '../engine/sfx';
import { __resetForTests as resetKeyboard } from '../shell/keyboard';
import { __resetForTests as resetScroll } from '../shell/scroll';
import { __resetForTests as resetShell } from '../shell/shellState';

// jsdom does not implement scrolling; keep calls quiet in tests.
window.scrollTo = (() => {}) as typeof window.scrollTo;

// jsdom has no canvas (and logs "Not implemented" on getContext); canvas components tolerate null.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
// Same for encoding: a test that fakes a 2D context can reach these. Tests that need output spy on them.
HTMLCanvasElement.prototype.toDataURL = (() => '') as HTMLCanvasElement['toDataURL'];
HTMLCanvasElement.prototype.toBlob = (() => {}) as HTMLCanvasElement['toBlob'];

// jsdom lacks these; tests that need specific behaviour stub their own with vi.stubGlobal.
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}
if (typeof globalThis.ResizeObserver !== 'function') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// Every engine and shell module starts each test fresh.
afterEach(() => {
  resetLayout();
  resetLoop();
  resetCalm();
  resetCanvas();
  resetSfx();
  resetShell();
  resetScroll();
  resetKeyboard();
});
