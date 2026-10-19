import { animate, motion, useMotionValue, useSpring, useTransform, useVelocity, type MotionValue } from 'motion/react';
import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { isCalm } from '../engine/calm';
import { onResize } from '../engine/layout';
import { hoverTarget, PILL_SPRING, pillStretch, pillTransform, SQUISH_DURATION, SQUISH_START, squishEase } from './jelly';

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
  transform: MotionValue<string>;
  /** Move the pill to a new target: spring, or jump the first time and in calm mode. */
  put: (x: number, w: number) => void;
  /** The click "give": squash, then relax over ≈ 0.9 s. */
  squash: () => void;
};

/** One jelly pill: springs on x and width, stretch from x's velocity, a decaying squish. */
function usePill(): Pill {
  const ref = useRef<HTMLSpanElement>(null);
  const ready = useRef(false);
  const x = useSpring(0, PILL_SPRING);
  const w = useSpring(60, PILL_SPRING);
  const vx = useVelocity(x);
  const squish = useMotionValue(0);
  const transform = useTransform([x, w, vx, squish], ([px, pw, v, s]: number[]) =>
    isCalm() ? pillTransform(px, pw, 0, 0) : pillTransform(px, pw, pillStretch(v), s),
  );
  const put = useCallback(
    (tx: number, tw: number) => {
      const el = ref.current;
      if (el) {
        el.dataset.targetX = String(tx);
        el.dataset.targetW = String(tw);
      }
      if (!ready.current || isCalm()) {
        ready.current = true;
        x.jump(tx);
        w.jump(tw);
        squish.jump(0);
      } else {
        x.set(tx);
        w.set(tw);
      }
    },
    [x, w, squish],
  );
  const squash = useCallback(() => {
    if (isCalm()) return;
    squish.jump(SQUISH_START);
    animate(squish, 0, { duration: SQUISH_DURATION, ease: squishEase });
  }, [squish]);
  return { ref, transform, put, squash };
}

/** Glass soap-bubble capsule, fixed top-right; the pressed pill follows the route, the hover bubble the pointer. */
export default function TopBar() {
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const { ref: onRef, transform: onTransform, put: putOn, squash: squashOn } = usePill();
  const { ref: hoverRef, transform: hoverTransform, put: putHover } = usePill();
  const active = activeIndex(pathname);

  const measured = () =>
    linkRefs.current.map((a) => ({ left: a?.offsetLeft ?? 0, width: a?.offsetWidth ?? 0 }));

  const place = useCallback(() => {
    const a = linkRefs.current[active];
    if (a) putOn(a.offsetLeft, a.offsetWidth);
  }, [active, putOn]);

  // Mount and every route change; also re-measure on resize and once the fonts have loaded.
  useEffect(() => {
    place();
    const stopResize = onResize(place);
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) place();
    });
    return () => {
      alive = false;
      stopResize();
    };
  }, [place]);

  const setHovering = (onOff: boolean) => navRef.current?.classList.toggle('hovering', onOff);

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const nav = navRef.current;
    if (!nav) return;
    const t = hoverTarget(e.clientX - nav.getBoundingClientRect().left, measured());
    putHover(t.x, t.w);
    setHovering(true);
  };

  return (
    <nav
      id="topnav"
      ref={navRef}
      aria-label="Main"
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHovering(false)}
    >
      <motion.span ref={onRef} className="nav-pill on" aria-hidden="true" style={{ transform: onTransform }} />
      <motion.span ref={hoverRef} className="nav-pill hover" aria-hidden="true" style={{ transform: hoverTransform }} />
      {LINKS.map(({ to, label, end }, i) => (
        <NavLink
          key={to}
          to={to}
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
  );
}
