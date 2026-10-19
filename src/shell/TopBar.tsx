import {
  cancelFrame,
  frame,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
  useVelocity,
  type FrameData,
} from 'motion/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { NavLink } from 'react-router-dom';
import { isCalm, useCalm } from '../engine/calm';
import { onResize } from '../engine/layout';
import { hoverTarget, PILL_SPRING, pillStretch, pillTransform, SQUISH_DURATION, squishAt } from './jelly';
import { useTargetPathname } from './targetLocation';

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/projects', label: 'Projects', end: false },
  { to: '/contact', label: 'Contact', end: false },
] as const;

/** Which link the pressed pill sits under; anything unknown falls back to Home, as in the mockup. */
function activeIndex(pathname: string): number {
  if (pathname === '/projects' || pathname.startsWith('/projects/')) return 1;
  if (pathname === '/contact' || pathname.startsWith('/contact/')) return 2;
  return 0;
}

type Pill = {
  ref: RefObject<HTMLSpanElement | null>;
  /** Move the pill to a new target: spring, or snap (first placement, re-measures, calm). */
  put: (x: number, w: number, snap?: boolean) => void;
  /** The click "give": squash, then relax over ≈ 0.9 s. */
  squash: () => void;
};

/**
 * One jelly pill: springs on x and width, stretch from x's velocity, a decaying squish.
 * The pill is a plain <span>; the composed transform is written to its style on change.
 */
function usePill(): Pill {
  const ref = useRef<HTMLSpanElement>(null);
  const ready = useRef(false);
  const target = useRef({ x: 0, w: 60 });
  const x = useSpring(0, PILL_SPRING);
  const w = useSpring(60, PILL_SPRING);
  const vx = useVelocity(x);
  const squish = useMotionValue(0);
  const decay = useRef<((d: FrameData) => void) | null>(null);
  const transform = useTransform([x, w, vx, squish], ([px, pw, v, s]: number[]) =>
    isCalm() ? pillTransform(px, pw, 0, 0) : pillTransform(px, pw, pillStretch(v), s),
  );
  useMotionValueEvent(transform, 'change', (t) => {
    if (ref.current) ref.current.style.transform = t;
  });

  const stopSquish = useCallback(() => {
    if (decay.current) cancelFrame(decay.current);
    decay.current = null;
    squish.jump(0);
  }, [squish]);

  /** Jump everything to the target and draw it now, so the first paint and calm never show travel. */
  const snap = useCallback(() => {
    const t = target.current;
    stopSquish();
    x.jump(t.x);
    w.jump(t.w);
    if (ref.current) ref.current.style.transform = pillTransform(t.x, t.w, 0, 0);
  }, [x, w, stopSquish]);

  const put = useCallback(
    (tx: number, tw: number, forceSnap = false) => {
      target.current = { x: tx, w: tw };
      const el = ref.current;
      if (el) {
        el.dataset.targetX = String(tx);
        el.dataset.targetW = String(tw);
      }
      if (!ready.current || forceSnap || isCalm()) {
        ready.current = true;
        snap();
      } else {
        x.set(tx);
        w.set(tw);
      }
    },
    [x, w, snap],
  );

  const squash = useCallback(() => {
    if (isCalm()) return;
    stopSquish();
    let elapsed = 0;
    squish.set(squishAt(0));
    const step = ({ delta }: FrameData) => {
      elapsed += delta / 1000;
      if (elapsed >= SQUISH_DURATION) stopSquish();
      else squish.set(squishAt(elapsed));
    };
    decay.current = step;
    frame.update(step, true);
  }, [squish, stopSquish]);

  // Calm switched on mid-flight: land on the target at once.
  const calm = useCalm();
  useEffect(() => {
    if (calm && ready.current) snap();
  }, [calm, snap]);
  useEffect(() => stopSquish, [stopSquish]);

  return { ref, put, squash };
}

/** Glass soap-bubble capsule, fixed top-right; the pressed pill follows the route, the hover bubble the pointer. */
export default function TopBar() {
  // The pill follows the navigation as it's made (the target), not the page swap under the flood.
  const pathname = useTargetPathname();
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const { ref: onRef, put: putOn, squash: squashOn } = usePill();
  const { ref: hoverRef, put: putHover } = usePill();
  const active = activeIndex(pathname);

  const measured = () =>
    linkRefs.current.map((a) => ({ left: a?.offsetLeft ?? 0, width: a?.offsetWidth ?? 0 }));

  /** Put the pressed pill under the current route's link. */
  const place = useCallback(
    (snap: boolean) => {
      const a = linkRefs.current[active];
      if (a) putOn(a.offsetLeft, a.offsetWidth, snap);
    },
    [active, putOn],
  );
  const placeNow = useRef(place);
  useLayoutEffect(() => {
    placeNow.current = place;
  }, [place]);

  // First paint: placed before the browser draws (the first put always snaps).
  // Route changes: spring there.
  useLayoutEffect(() => {
    place(false);
  }, [place]);

  // Re-measures (resize, fonts arriving) snap: the links moved, the pill should not travel.
  useEffect(() => {
    const stopResize = onResize(() => placeNow.current(true));
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) placeNow.current(true);
    });
    return () => {
      alive = false;
      stopResize();
    };
  }, []);

  const setHovering = (onOff: boolean) => navRef.current?.classList.toggle('hovering', onOff);

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const nav = navRef.current;
    if (!nav) return;
    const t = hoverTarget(e.clientX - nav.getBoundingClientRect().left, measured());
    putHover(t.x, t.w);
    setHovering(true);
  };

  return (
    <header>
      <nav
        id="topnav"
        ref={navRef}
        aria-label="Main"
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHovering(false)}
      >
        <span ref={onRef} className="nav-pill on" aria-hidden="true" />
        <span ref={hoverRef} className="nav-pill hover" aria-hidden="true" />
        {LINKS.map(({ to, label, end }, i) => (
          <NavLink
            key={to}
            to={to}
            // Clicking the page you're already headed to (say, twice during a flood) adds no history entry.
            replace={pathname === to}
            end={end}
            data-cursor={label.toLowerCase()}
            ref={(el) => {
              linkRefs.current[i] = el;
            }}
            onPointerEnter={(e) => {
              setHovering(true);
              putHover(e.currentTarget.offsetLeft, e.currentTarget.offsetWidth);
            }}
            onClick={(e) => {
              putOn(e.currentTarget.offsetLeft, e.currentTarget.offsetWidth);
              squashOn();
            }}
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
