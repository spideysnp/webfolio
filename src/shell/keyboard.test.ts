import { layout } from '../engine/layout';
import { setCalm } from '../engine/calm';
import { setShell } from './shellState';
import { glideTarget } from './scroll';
import { startKeyboard } from './keyboard';

const b = { hero: { top: 0, h: 800 }, about: { top: 800, h: 1760 }, pipeline: { top: 2560, h: 3200 }, talk: { top: 5760, h: 1600 } };

let scrollTo: ReturnType<typeof vi.fn>;
const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = window) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};
const registerBoxes = (boxes: Record<string, { top: number; h: number }>) => {
  for (const [id, box] of Object.entries(boxes)) {
    const el = document.createElement('section');
    Object.defineProperty(el, 'offsetTop', { value: box.top });
    Object.defineProperty(el, 'offsetHeight', { value: box.h });
    layout.register(id, el);
  }
  layout.measure();
};

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('keyboard stops', () => {
  it('ArrowDown on Home glides to the next stop; Shift+Space goes back', () => {
    registerBoxes(b);
    const stop = startKeyboard(() => '/');
    const e = press('ArrowDown');
    expect(e.defaultPrevented).toBe(true);
    expect(glideTarget()).toBe(800);
    press(' '); // pressing again mid-glide continues from where it's headed
    expect(glideTarget()).toBe(1760);
    press('ArrowRight');
    expect(glideTarget()).toBe(2560);
    press(' ', { shiftKey: true });
    expect(glideTarget()).toBe(1760);
    press('ArrowUp');
    expect(glideTarget()).toBe(800);
    press('ArrowLeft');
    expect(glideTarget()).toBe(0);
    stop();
  });

  it('on Contact the stops are the top and the music', () => {
    registerBoxes({ listen: { top: 900, h: 600 } });
    const stop = startKeyboard(() => '/contact');
    press('ArrowDown');
    expect(glideTarget()).toBe(900);
    stop();
  });

  it('calm jumps straight to the stop', () => {
    registerBoxes(b);
    setCalm(true);
    const stop = startKeyboard(() => '/');
    press('ArrowDown');
    expect(scrollTo).toHaveBeenCalledWith({ top: 800, behavior: 'instant' });
    expect(glideTarget()).toBeNull();
    stop();
  });

  it('keys do nothing on /projects, with the menu open, or inside an input', () => {
    registerBoxes(b);
    let page = '/projects';
    const stop = startKeyboard(() => page);
    expect(press('ArrowDown').defaultPrevented).toBe(false);
    expect(glideTarget()).toBeNull();

    page = '/';
    setShell({ menuOpen: true });
    press('ArrowDown');
    expect(glideTarget()).toBeNull();
    setShell({ menuOpen: false });

    for (const tag of ['input', 'textarea', 'select', 'button']) {
      const el = document.createElement(tag);
      document.body.appendChild(el);
      expect(press('ArrowDown', {}, el).defaultPrevented).toBe(false);
      expect(press(' ', {}, el).defaultPrevented).toBe(false);
    }
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    document.body.appendChild(editable);
    press('ArrowDown', {}, editable);
    expect(glideTarget()).toBeNull();

    press('ArrowDown', { metaKey: true });
    press('ArrowDown', { ctrlKey: true });
    press('ArrowDown', { altKey: true });
    expect(glideTarget()).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
    stop();
  });

  it('on a page that does not scroll the keys do nothing', () => {
    // nothing registered: every stop equals 0
    const stop = startKeyboard(() => '/');
    press('ArrowDown');
    press(' ');
    expect(glideTarget()).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
    stop();
    const stopContact = startKeyboard(() => '/contact');
    press('ArrowDown');
    expect(glideTarget()).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
    stopContact();
  });

  it('stops listening after the returned cleanup', () => {
    registerBoxes(b);
    const stop = startKeyboard(() => '/');
    stop();
    press('ArrowDown');
    expect(glideTarget()).toBeNull();
  });
});
