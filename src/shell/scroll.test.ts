import { setCalm } from '../engine/calm';
import { setShell } from './shellState';
import { cancelGlide, glideTarget, glideTo, homeStops, contactStops, nextStop, nudgeTarget, startScroll } from './scroll';

const b = { hero: { top: 0, h: 800 }, hud: { top: 800, h: 800 }, about: { top: 1600, h: 1760 }, pipeline: { top: 3360, h: 3200 }, talk: { top: 6560, h: 1600 } };

let frames: FrameRequestCallback[] = [];
let now = 0;
const tickAt = (t: number) => {
  now = t;
  const due = frames;
  frames = [];
  for (const f of due) f(t);
};
let scrollTo: ReturnType<typeof vi.fn>;
const lastTop = () => (scrollTo.mock.calls.at(-1)?.[0] as ScrollToOptions | undefined)?.top;

beforeEach(() => {
  frames = [];
  now = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('stops (pure)', () => {
  it('homeStops: section tops, hold ends and the pipeline thirds', () => {
    expect(homeStops(b, 800)).toEqual([0, 800, 1600, 2560, 3360, 4160, 4960, 5760, 6560, 7360]);
  });

  it('homeStops include the HUD top', () => {
    expect(homeStops(b, 800)).toContain(b.hud.top);
    expect(homeStops({ ...b, hud: { top: 900, h: 800 } }, 800)).toContain(900);
  });

  it('homeStops collapses to [0] when nothing is measured', () => {
    const z = { top: 0, h: 0 };
    expect(homeStops({ hero: z, hud: z, about: z, pipeline: z, talk: z }, 800)).toEqual([0]);
  });

  it('contactStops: the top, then the music; a missing section is no stop', () => {
    expect(contactStops(900)).toEqual([0, 900]);
    expect(contactStops(0)).toEqual([0]);
  });

  it('nextStop finds the first stop beyond 4 px', () => {
    expect(nextStop([0, 800, 1760], 0, 1)).toBe(800);
    expect(nextStop([0, 800, 1760], 802, 1)).toBe(1760); // within 4 px counts as "at" the stop
    expect(nextStop([0, 800], 0, -1)).toBeNull();
    expect(nextStop([0, 800, 1760], 1760, -1)).toBe(800);
  });

  it('nudgeTarget carries on between two sections', () => {
    expect(nudgeTarget(b, 3000, 800, 1)).toBe(3360); // between About's hold end (2560) and Pipeline
    expect(nudgeTarget(b, 3000, 800, -1)).toBe(2560);
    expect(nudgeTarget(b, 400, 800, 1)).toBe(800); // between the hero and the HUD
    expect(nudgeTarget(b, 2000, 800, 1)).toBeNull(); // inside About's hold
  });
});

describe('glides', () => {
  it('a key glide lasts min(1450, 780 + d*0.26) ms', () => {
    glideTo(2000, 'key');
    expect(glideTarget()).toBe(2000);
    tickAt(16);
    tickAt(650);
    const mid = lastTop()!;
    expect(mid).toBeGreaterThan(1000); // ease-out: past halfway at the halfway time
    expect(mid).toBeLessThan(2000);
    tickAt(1299);
    expect(lastTop()).toBeLessThan(2000);
    expect(glideTarget()).toBe(2000);
    tickAt(1300);
    expect(lastTop()).toBe(2000);
    expect(glideTarget()).toBeNull();
    expect(scrollTo.mock.calls.at(-1)?.[0]).toEqual({ top: 2000, behavior: 'instant' });
  });

  it('a nudge glide lasts 950 + d*0.75 ms with an in-out ease', () => {
    glideTo(400, 'nudge'); // d = 400 → 1250 ms
    tickAt(100);
    expect(lastTop()).toBeLessThan(20); // in-out: slow start
    tickAt(1249);
    expect(glideTarget()).toBe(400);
    tickAt(1250);
    expect(lastTop()).toBe(400);
    expect(glideTarget()).toBeNull();
  });

  it('a jump is a single immediate scrollTo', () => {
    glideTo(1234, 'jump');
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 1234, behavior: 'instant' });
    expect(glideTarget()).toBeNull();
    expect(frames).toHaveLength(0);
  });

  it('calm makes every glide instant', () => {
    setCalm(true);
    glideTo(2000, 'key');
    expect(scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: 'instant' });
    glideTo(500, 'nudge');
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(lastTop()).toBe(500);
    expect(glideTarget()).toBeNull();
  });

  it('cancelGlide stops a running glide', () => {
    glideTo(2000, 'key');
    tickAt(100);
    cancelGlide();
    const calls = scrollTo.mock.calls.length;
    tickAt(200);
    expect(scrollTo.mock.calls.length).toBe(calls);
    expect(glideTarget()).toBeNull();
  });

  it('a wheel event cancels a running glide', () => {
    const stop = startScroll(() => '/');
    glideTo(2000, 'key');
    tickAt(100);
    window.dispatchEvent(new WheelEvent('wheel'));
    expect(glideTarget()).toBeNull();
    const calls = scrollTo.mock.calls.length;
    tickAt(200);
    expect(scrollTo.mock.calls.length).toBe(calls);
    stop();
  });

  it('a glide started inside an element pointerdown handler survives', () => {
    const stop = startScroll(() => '/');
    const track = document.createElement('div');
    document.body.appendChild(track);
    track.addEventListener('pointerdown', () => glideTo(1500, 'key'));
    track.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(glideTarget()).toBe(1500);
    track.remove();
    stop();
  });

  it('a window resize cancels a running glide', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const stop = startScroll(() => '/');
    glideTo(2000, 'key');
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200);
    expect(glideTarget()).toBeNull();
    stop();
    vi.useRealTimers();
  });

  it('a pointerdown cancels a running glide', () => {
    const stop = startScroll(() => '/');
    glideTo(2000, 'key');
    window.dispatchEvent(new Event('pointerdown'));
    expect(glideTarget()).toBeNull();
    stop();
  });

  it('a press on the scrollbar arrows keeps the running glide', () => {
    const stop = startScroll(() => '/');
    document.body.innerHTML = '<div id="sarrows"><button>up</button></div>';
    glideTo(2000, 'key');
    document.querySelector('#sarrows button')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(glideTarget()).toBe(2000);
    document.body.innerHTML = '';
    stop();
  });
});

describe('section nudge watcher', () => {
  let scrollY = 0;
  const scrollToY = (y: number) => {
    scrollY = y;
    window.dispatchEvent(new Event('scroll'));
  };
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    scrollY = 0;
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrollY);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    const { layout } = await import('../engine/layout');
    for (const [id, box] of Object.entries(b)) {
      const el = document.createElement('section');
      Object.defineProperty(el, 'offsetTop', { value: box.top });
      Object.defineProperty(el, 'offsetHeight', { value: box.h });
      layout.register(id, el);
    }
    layout.measure();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('on Home, 240 ms after stopping between sections, glides on the way you were scrolling', () => {
    const stop = startScroll(() => '/');
    scrollToY(2900);
    scrollToY(3000);
    vi.advanceTimersByTime(239);
    expect(glideTarget()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(glideTarget()).toBe(3360);
    stop();
  });

  it('scrolling up nudges back to the hold end', () => {
    const stop = startScroll(() => '/');
    scrollToY(3100);
    scrollToY(3000);
    vi.advanceTimersByTime(240);
    expect(glideTarget()).toBe(2560);
    stop();
  });

  it('is off away from Home, when calm, with the menu open, or while the scrollbar is held', async () => {
    const { setScrollbarHeld } = await import('./scroll');
    let page = '/contact';
    const stop = startScroll(() => page);
    const tryNudge = () => {
      scrollToY(2900);
      scrollToY(3000);
      vi.advanceTimersByTime(300);
      return glideTarget();
    };
    expect(tryNudge()).toBeNull();
    page = '/';
    setCalm(true);
    expect(tryNudge()).toBeNull();
    setCalm(false);
    setShell({ menuOpen: true });
    expect(tryNudge()).toBeNull();
    setShell({ menuOpen: false, covered: true });
    expect(tryNudge()).toBeNull();
    setShell({ covered: false });
    setScrollbarHeld(true);
    expect(tryNudge()).toBeNull();
    setScrollbarHeld(false);
    window.dispatchEvent(new Event('pointerdown'));
    expect(tryNudge()).toBeNull(); // a pointer is held down
    window.dispatchEvent(new Event('pointerup'));
    vi.advanceTimersByTime(240);
    expect(glideTarget()).toBe(3360); // released: the nudge re-arms
    cancelGlide();
    window.dispatchEvent(new Event('touchstart'));
    expect(tryNudge()).toBeNull(); // a finger is down
    window.dispatchEvent(new Event('touchend'));
    expect(tryNudge()).toBe(3360);
    stop();
  });
});
