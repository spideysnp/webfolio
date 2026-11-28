/**
 * The bubble-flood page transition. `useShownLocation()` holds back the route
 * the app renders: when the top-level page changes (Home, Projects, Contact;
 * a project page counts as Projects) a flood of bubbles and water rises over
 * the screen, the sound plays, and the shown location swaps (scrolled to the
 * top) only once the water covers the window. A navigation made during a flood
 * retargets it: the swap uses the latest location. First load, calm mode and
 * the menu's own navigations (the panes already hide the page) swap at once.
 * `<PageTransition />` is the full-screen canvas the flood is drawn on.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, type Location } from 'react-router-dom';
import { isCalm } from '../engine/calm';
import { sizeCanvas } from '../engine/canvas';
import { addFrameTask } from '../engine/loop';
import { sfxPlay, TRANSITION_SOUND } from '../engine/sfx';
import { cancelGlide } from './scroll';
import { getShell, setShell } from './shellState';
import { floodFrame, makeFlood, paintFlood, prepaintWipeBubbles, type Bubble } from './wipe';

/** The mounted overlay canvas (PageTransition registers it); floods still time out without one. */
let canvasEl: HTMLCanvasElement | null = null;
let canvasSize = '';

const topPage = (pathname: string): string => {
  if (pathname === '/projects' || pathname.startsWith('/projects/')) return '/projects';
  if (pathname === '/contact' || pathname.startsWith('/contact/')) return '/contact';
  return '/';
};

type Run = {
  bubs: Bubble[];
  W: number;
  H: number;
  /** The canvas this flood shows on (hidden again when it ends, even if PageTransition is gone). */
  cv: HTMLCanvasElement | null;
  g: CanvasRenderingContext2D | null;
  /** The loop time of the flood's first frame. */
  t0: number | undefined;
  swapped: boolean;
  hides: boolean;
  stop: () => void;
};

function createFlood(initial: Location, show: (to: Location) => void) {
  let shown = initial;
  let latest = initial;
  let run: Run | null = null;

  const swap = (to: Location) => {
    if (to.key === shown.key) return;
    // A new page starts at the top, not at the previous page's scroll position.
    if (to.pathname !== shown.pathname) {
      cancelGlide();
      window.scrollTo(0, 0);
    }
    shown = to;
    show(to);
  };

  const end = () => {
    if (!run) return;
    run.stop();
    if (run.cv) run.cv.style.display = 'none';
    run = null;
    setShell({ covered: false, flooding: false });
  };

  const start = () => {
    end();
    sfxPlay(TRANSITION_SOUND.name, TRANSITION_SOUND.maxDur, TRANSITION_SOUND.fade);
    const W = window.innerWidth, H = window.innerHeight;
    const cv = canvasEl;
    let g: CanvasRenderingContext2D | null = null;
    if (cv) {
      cv.style.display = 'block';
      g = cv.getContext('2d');
      if (g) {
        const size = `${W}x${H}@${window.devicePixelRatio}`;
        if (canvasSize !== size) {
          canvasSize = size;
          g = sizeCanvas(cv, W, H);
        }
        prepaintWipeBubbles();
      }
    }
    const r: Run = { bubs: makeFlood(W, H), W, H, cv, g, t0: undefined, swapped: false, hides: false, stop: () => {} };
    r.stop = addFrameTask({
      write: (t) => {
        if (run !== r) return;
        // Calm switched on mid-flood: finish at once.
        if (isCalm()) {
          r.swapped = true;
          swap(latest);
          end();
          return;
        }
        if (r.t0 === undefined) r.t0 = t;
        const e = t - r.t0;
        const f = floodFrame(e, r.H);
        // State first, drawing last: a drawing error can never stop the swap or leave the screen covered.
        r.hides = f.hides;
        setShell({ covered: f.hides });
        // Keyed to time, so a late frame can never skip the swap.
        if (f.covered && !r.swapped) {
          r.swapped = true;
          swap(latest);
        }
        if (f.done) {
          end();
          return;
        }
        if (!r.g) return;
        try {
          paintFlood(r.g, r.bubs, e, r.W, r.H);
        } catch (err) {
          // Stop drawing (and drop the half-drawn frame); the flood still times out and swaps.
          console.error('[PageTransition] flood paint failed', err);
          r.g = null;
          if (r.cv) r.cv.style.display = 'none';
        }
      },
    });
    run = r;
    setShell({ flooding: true });
  };

  return {
    onLocation(to: Location, skip: boolean) {
      latest = to;
      if (to.key === shown.key) return;
      if (isCalm() || skip || topPage(to.pathname) === topPage(shown.pathname)) {
        // Any running flood carries on and finds this page already showing when it swaps.
        swap(to);
        return;
      }
      if (run && !run.swapped) return; // retarget: the coming swap uses `latest`
      if (run?.hides) {
        swap(to); // the water still hides the screen: change again behind it
        return;
      }
      start();
    },
    dispose: end,
  };
}

/** The location to render: the router's, held back behind the bubble flood on page changes. */
// oxlint-disable-next-line react/only-export-components -- the hook and its canvas share module state; Fast Refresh of this one file is not worth a second module.
export function useShownLocation(): Location {
  const location = useLocation();
  const [shown, setShown] = useState(location);
  const [flood] = useState(() => createFlood(location, setShown));
  useLayoutEffect(() => {
    // The menu marks its own navigations; the mark is used up by the next route change.
    const skip = getShell().skipNextFlood;
    if (skip) setShell({ skipNextFlood: false });
    flood.onLocation(location, skip);
  }, [flood, location]);
  useEffect(() => () => flood.dispose(), [flood]);
  return shown;
}

/** Fixed full-screen canvas the flood is drawn on; hidden except during a flood. */
export default function PageTransition() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    canvasEl = cv;
    canvasSize = '';
    // Paint the bubble sprites while idle, so the first flood doesn't stall (a flood paints them itself otherwise).
    let idle = 0;
    if (cv && typeof window.requestIdleCallback === 'function') {
      idle = window.requestIdleCallback(() => {
        if (cv.getContext('2d')) prepaintWipeBubbles();
      });
    }
    return () => {
      if (idle) window.cancelIdleCallback(idle);
      if (canvasEl === cv) canvasEl = null;
    };
  }, []);
  return (
    <canvas
      ref={ref}
      data-flood=""
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 81, pointerEvents: 'none', display: 'none' }}
    />
  );
}
