/**
 * The menu (mockup "MENU"): a round glass button whose two lines turn into an
 * X, and a panel where two white panes close in from top and bottom, then a
 * list rises row by row beside a preview and the page map. The pane,
 * row and body timings are CSS transitions on `#menu.open` (so calm's
 * zero-duration rules make them instant); the scrollbar ↔ map flight is in
 * mapFly.ts. Picking a place jumps there behind the panes, glides the map's
 * knob and progress line to it, then closes.
 */
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { useHref, useLocation, useNavigate } from 'react-router-dom';
import { site } from '../content/site';
import { isCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import { addFrameTask } from '../engine/loop';
import { lerp } from '../engine/math';
import { cancelFly, morphClose, morphOpen, resetFly, type FlyParts } from './mapFly';
import {
  HOME_IDS,
  homeHeights,
  mapSegments,
  mapTones,
  mapValues,
  MENU_ITEMS,
  MENU_SUB,
  MENU_TITLE,
  pageKey,
  PREVIEW_LABELS,
  nextStopIndex,
  progressEnd,
  type MapSeg,
  type MapValues,
} from './menuModel';
import { cancelGlide, glideTo } from './scroll';
import { getShell, setShell, useShell } from './shellState';
import { useTargetPathname } from './targetLocation';

/** The panes have met this long after opening: the page underneath can skip its frame work. */
const COVER_MS = 760;
/** The panes have closed this long after opening: the backing layer goes under the body and their seam disappears. */
const FILL_MS = 700;
/** On close the panes wait this long (their CSS transition-delay) before parting; the backing stays until then. */
const UNFILL_MS = 450;
/** The map's knob and progress line glide to a chosen place over this long (ease in-out quad), then the menu closes. */
const GLIDE_MS = 850;
const CLOSE_AFTER_GLIDE_MS = 60;
/** Frames to wait for Home's sections to be measured after navigating there from another page. */
const HOME_WAIT_FRAMES = 60;

const easeInOutQuad = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const vh = () => layout.vh || window.innerHeight;
const SCROLL_KEYS = new Set([' ', 'Spacebar', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Menu() {
  // The map shows the page on screen (the shown location under the bubble flood);
  // closing on a route change follows the navigation itself (the target).
  const { pathname } = useLocation();
  const target = useTargetPathname();
  const navigate = useNavigate();
  const { menuOpen: open } = useShell();
  const page = pageKey(pathname);
  const hrefs: Record<string, string> = { '/': useHref('/'), '/projects': useHref('/projects'), '/contact': useHref('/contact') };

  const [here, setHere] = useState(0);
  const [prev, setPrev] = useState(0);
  /** The seam backing (.mfill) is showing. */
  const [filled, setFilled] = useState(false);
  const emId = useId();

  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const youRef = useRef<HTMLDivElement>(null);
  const greenRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLDivElement>(null);
  const segRefs = useRef<(HTMLDivElement | null)[]>([]);
  const markRefs = useRef<(HTMLDivElement | null)[]>([]);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  const pageRef = useRef(page);
  const navRef = useRef(navigate);
  const geo = useRef<MapSeg[]>([]);
  /** The page the map was last drawn for. */
  const mapPage = useRef(page);
  const busy = useRef(false);
  /** The next route change is the menu's own (not a reason to close it). */
  const menuNav = useRef(false);
  const timers = useRef<{
    cover?: ReturnType<typeof setTimeout>;
    close?: ReturnType<typeof setTimeout>;
    fill?: ReturnType<typeof setTimeout>;
  }>({});
  const tasks = useRef<{ glide?: () => void; wait?: () => void }>({});

  useLayoutEffect(() => {
    pageRef.current = page;
    navRef.current = navigate;
  });

  // ------------------------------------------------------------ the map (imperative: no re-render per glide frame)

  const segEls = () => segRefs.current.filter((s): s is HTMLDivElement => !!s);
  const markEls = () => markRefs.current.filter((s): s is HTMLDivElement => !!s);
  const homeH = () => homeHeights(HOME_IDS.map((id) => layout.box(id).h), vh());
  const valuesFor = (pg: string): MapValues => mapValues(pg, geo.current, homeH(), layout.sy, vh(), layout.docH);

  /** Knob and green fill at `y` (they always move together). */
  const placeYou = (y: number) => {
    if (youRef.current) youRef.current.style.top = `${y}px`;
    if (greenRef.current) greenRef.current.style.height = `${progressEnd(y)}px`;
  };

  const applyMap = (v: MapValues, pg: string) => {
    placeYou(v.youY);
    const tones = mapTones(v.here);
    const next = nextStopIndex(v.here);
    markEls().forEach((m, i) => {
      m.dataset.tone = tones[i];
      if (i === next) m.dataset.next = '';
      else delete m.dataset.next;
    });
    if (readRef.current) readRef.current.textContent = v.read;
    mapPage.current = pg;
  };

  const buildMap = (pg: string): MapValues => {
    const map = mapRef.current;
    map?.classList.remove('mcollapse');
    geo.current = mapSegments(map?.clientHeight ?? 0, homeH());
    segEls().forEach((s, i) => {
      s.style.top = `${geo.current[i].top}px`;
      s.style.height = `${geo.current[i].h}px`;
    });
    markEls().forEach((m, i) => {
      m.style.top = `${geo.current[i].top}px`;
      m.style.height = `${geo.current[i].h}px`;
    });
    const v = valuesFor(pg);
    applyMap(v, pg);
    return v;
  };

  const parts = (): FlyParts | null => {
    const menu = menuRef.current, col = colRef.current, map = mapRef.current, track = trackRef.current, you = youRef.current;
    const green = greenRef.current;
    if (!menu || !col || !map || !track || !you || !green) return null;
    return { menu, col, map, track, you, green, marks: markEls(), segs: segEls(), geo: geo.current, page: pageRef.current };
  };

  // Cleared in place (never replaced), so the unmount cleanup always sees the live tasks.
  const stopTasks = () => {
    const k = tasks.current;
    k.glide?.();
    k.wait?.();
    k.glide = undefined;
    k.wait = undefined;
  };

  // ------------------------------------------------------------ open / close

  const openMenu = () => {
    if (getShell().menuOpen) return;
    clearTimeout(timers.current.close);
    stopTasks();
    busy.current = false;
    cancelGlide();
    layout.measure();
    const v = buildMap(pageRef.current);
    setHere(v.here);
    setPrev(v.here);
    const calm = isCalm();
    setShell({ menuOpen: true, menuCovering: calm });
    clearTimeout(timers.current.cover);
    clearTimeout(timers.current.fill);
    setFilled(calm);
    if (!calm) {
      timers.current.cover = setTimeout(() => {
        if (getShell().menuOpen) setShell({ menuCovering: true });
      }, COVER_MS);
      timers.current.fill = setTimeout(() => {
        if (getShell().menuOpen) setFilled(true);
      }, FILL_MS);
    }
    const p = parts();
    if (p) morphOpen(p);
  };

  /** Close; `instant` skips the flight back (a route change the menu didn't make). */
  const closeMenu = (instant = false) => {
    if (!getShell().menuOpen) return;
    clearTimeout(timers.current.cover);
    clearTimeout(timers.current.close);
    // The backing stays while the rows slide out and goes as the panes start parting (at once in calm).
    clearTimeout(timers.current.fill);
    if (isCalm()) setFilled(false);
    else
      timers.current.fill = setTimeout(() => {
        if (!getShell().menuOpen) setFilled(false);
      }, UNFILL_MS);
    stopTasks();
    busy.current = false;
    // Jumped to another page from the menu? Redraw the map for it, so what flies back matches the scrollbar.
    if (mapPage.current !== pageRef.current) buildMap(pageRef.current);
    setShell({ menuOpen: false, menuCovering: false });
    const p = parts();
    if (p) morphClose(p, () => getShell().menuOpen, instant);
    // Focus goes back to the button unless it already moved somewhere outside the panel.
    const a = document.activeElement;
    if (!a || a === document.body || menuRef.current?.contains(a)) btnRef.current?.focus({ preventScroll: true });
  };

  /** The knob and the green fill glide together to where you're going, then the menu closes. */
  const glideMapThenClose = (pg: string, target?: MapValues) => {
    const v = target ?? valuesFor(pg);
    const you = youRef.current;
    const y0 = (you && parseFloat(you.style.top)) || v.youY;
    if (readRef.current) readRef.current.textContent = v.read;
    const done = () => {
      tasks.current.glide?.();
      tasks.current.glide = undefined;
      applyMap(v, pg);
      if (isCalm()) closeMenu();
      else timers.current.close = setTimeout(() => closeMenu(), CLOSE_AFTER_GLIDE_MS);
    };
    if (isCalm() || Math.abs(v.youY - y0) < 1) return done();
    let elapsed = 0;
    tasks.current.glide = addFrameTask({
      write: (_t, dt) => {
        elapsed += dt;
        const k = easeInOutQuad(Math.min(1, elapsed / GLIDE_MS));
        placeYou(lerp(y0, v.youY, k));
        if (k >= 1) done();
      },
    });
  };

  /** Run `cb` once Home's section `id` is measured (it mounts after the route change), or after ~1 s regardless. */
  const whenMeasured = (id: string, cb: () => void) => {
    let frames = 0;
    tasks.current.wait = addFrameTask({
      write: () => {
        if (layout.box(id).h <= 0 && ++frames < HOME_WAIT_FRAMES) return;
        tasks.current.wait?.();
        tasks.current.wait = undefined;
        cb();
      },
    });
  };

  const choose = (i: number) => {
    if (!getShell().menuOpen || busy.current) return;
    busy.current = true;
    const go = MENU_ITEMS[i].go;
    const from = pageRef.current;
    if (go.startsWith('/')) {
      if (from === go) {
        glideMapThenClose(go);
        return;
      }
      // The panes already cover the screen: no flood. The new page opens at its top, so that's where
      // the map glides (the layout store still holds the old page's scroll and height).
      menuNav.current = true;
      setShell({ skipNextFlood: true });
      navRef.current(go);
      glideMapThenClose(go, mapValues(go, geo.current, homeH(), 0, vh(), vh()));
      return;
    }
    // A Home section: jump there instantly behind the panes.
    const jump = () => {
      layout.measure();
      const top = layout.box(go).top;
      glideTo(top, 'jump');
      layout.sy = top;
      glideMapThenClose('/');
    };
    if (from === '/') jump();
    else {
      menuNav.current = true;
      setShell({ skipNextFlood: true });
      navRef.current('/');
      whenMeasured(go, jump);
    }
  };

  const onItemClick = (e: ReactMouseEvent<HTMLAnchorElement>, i: number) => {
    // Let the browser have modified clicks (new tab, new window).
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    choose(i);
  };

  // ------------------------------------------------------------ effects

  // Esc closes; Tab cycles through the menu and its close button only. Focus moves in on open.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useLayoutEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (SCROLL_KEYS.has(e.key)) {
        // The page underneath stays put; Space still presses a focused button, and form fields keep their keys.
        const t = e.target;
        const field = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        const pressing = e.key === ' ' && t instanceof HTMLButtonElement;
        if (!field && !pressing) e.preventDefault();
        return;
      }
      if (e.key !== 'Tab') return;
      const menu = menuRef.current, btn = btnRef.current;
      if (!menu || !btn) return;
      const els = [btn, ...menu.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = els.indexOf(document.activeElement as HTMLElement);
      const n = els.length;
      const next = at < 0 ? (e.shiftKey ? n - 1 : 1 % n) : (at + (e.shiftKey ? -1 : 1) + n) % n;
      e.preventDefault();
      els[next].focus({ preventScroll: true });
    };
  });
  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // The page underneath stays put while the menu is open (React's wheel listener is passive, so bind our own).
  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const block = (e: WheelEvent) => {
      if (getShell().menuOpen) e.preventDefault();
    };
    menu.addEventListener('wheel', block, { passive: false });
    return () => menu.removeEventListener('wheel', block);
  }, []);

  // Line the preview up with its map segment.
  const placePrev = (i: number) => {
    const seg = segRefs.current[i], side = sideRef.current, pv = prevRef.current;
    if (!seg || !side || !pv) return;
    const sr = seg.getBoundingClientRect(), s = side.getBoundingClientRect();
    pv.style.top = `${sr.top + sr.height / 2 - s.top - pv.offsetHeight / 2}px`;
  };
  useLayoutEffect(() => {
    if (open) placePrev(prev);
  }, [open, prev]);

  // While open, a resize or a re-measure redraws the map (not mid-glide: the glide lands on its own values).
  const relayoutRef = useRef(() => {});
  useLayoutEffect(() => {
    relayoutRef.current = () => {
      if (!getShell().menuOpen || busy.current) return;
      buildMap(pageRef.current);
      placePrev(prev);
    };
  });
  useEffect(() => {
    if (!open) return;
    const redraw = () => relayoutRef.current();
    const offResize = layout.onResize(redraw);
    const offChange = layout.onLayoutChange(redraw);
    return () => {
      offResize();
      offChange();
    };
  }, [open]);

  // A route change the menu didn't make (browser Back, say) closes it at once, without the flight.
  const closeRef = useRef(closeMenu);
  useLayoutEffect(() => {
    closeRef.current = closeMenu;
  });
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    if (menuNav.current) menuNav.current = false;
    else if (getShell().menuOpen) closeRef.current(true);
  }, [target]);

  // Unmount: nothing left running, the scrollbar back, the flags down.
  useEffect(() => {
    // Both objects are only ever mutated in place, so these are the live ones at unmount.
    const t = timers.current, k = tasks.current;
    return () => {
      clearTimeout(t.cover);
      clearTimeout(t.close);
      clearTimeout(t.fill);
      k.glide?.();
      k.wait?.();
      cancelFly();
      resetFly();
      setShell({ menuOpen: false, menuCovering: false });
    };
  }, []);

  return (
    <>
      <button
        id="menuBtn"
        ref={btnRef}
        type="button"
        className={open ? 'open' : undefined}
        data-cursor={open ? 'close' : 'menu'}
        data-bubbly=""
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="menu"
        onClick={() => (getShell().menuOpen ? closeMenu() : openMenu())}
      >
        <i aria-hidden="true" />
        <i aria-hidden="true" />
      </button>
      <div
        id="menu"
        ref={menuRef}
        className={[open && 'open', filled && 'filled'].filter(Boolean).join(' ') || undefined}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="mpane top" />
        <div className="mpane bot" />
        {/* One full-screen backing once the panes have closed, so their meeting line doesn't show. */}
        <div className={filled ? 'mfill show' : 'mfill'} aria-hidden="true" />
        {/* The map repeats the list for the eye; screen readers get the list. Its classes (show, mhide, mcollapse; not Tailwind's hidden/collapse utilities) are set by mapFly.ts. */}
        <div className="mmapcol" ref={colRef} aria-hidden="true">
          <small>PAGE MAP</small>
          <div className="mmap" ref={mapRef}>
            {/* One continuous track, green down to the knob; each region stands for a stop and chooses it on click. */}
            <div className="mtrack" ref={trackRef}>
              <div className="mgreen" ref={greenRef} />
              {PREVIEW_LABELS.map((name, i) => (
                <div
                  key={name}
                  ref={(el) => {
                    segRefs.current[i] = el;
                  }}
                  className={i === prev ? 'mseg hov' : 'mseg'}
                  data-cursor={name.toLowerCase()}
                  data-boxable=""
                  onPointerEnter={() => setPrev(i)}
                  onClick={() => choose(i)}
                />
              ))}
            </div>
            {/* Beside the track, a marker per stop: a line the length of its region and its name; the one after yours says next. */}
            {PREVIEW_LABELS.map((name, i) => (
              <div
                key={name}
                ref={(el) => {
                  markRefs.current[i] = el;
                }}
                className={i === prev ? 'mmark hov' : 'mmark'}
                data-cursor={`go to ${name.toLowerCase()}`}
                data-boxable=""
                onPointerEnter={() => setPrev(i)}
                onClick={() => choose(i)}
              >
                <i className="mline" />
                <span className="mlab font-heavy">{name}</span>
              </div>
            ))}
            <div className="you" ref={youRef} />
          </div>
          <div className="mread" ref={readRef} />
        </div>
        <div className="mbody">
          <div className="mhead">
            <span className="mtitle">Menu</span>
            <span>Esc to close</span>
          </div>
          <ol>
            {MENU_ITEMS.map((m, i) => (
              <li key={m.go}>
                <a
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
                  className={i === here ? 'mi here' : 'mi'}
                  href={hrefs[m.go.startsWith('/') ? m.go : '/']}
                  data-cursor="go to"
                  aria-current={i === here ? 'location' : undefined}
                  aria-describedby={`${emId}-${i}`}
                  style={{ '--i': i } as CSSProperties}
                  onPointerEnter={() => setPrev(i)}
                  onFocus={() => setPrev(i)}
                  onClick={(e) => onItemClick(e, i)}
                >
                  <span className="t font-wide">{m.title}</span>
                  <em id={`${emId}-${i}`} aria-hidden="true">
                    {m.em}
                  </em>
                </a>
              </li>
            ))}
          </ol>
          <div className="mside" ref={sideRef}>
            <div className="mprev" ref={prevRef}>
              <div className="txt">
                <small>{PREVIEW_LABELS[prev]}</small>
                <b>{MENU_TITLE[prev]}</b>
                <p>{MENU_SUB[prev]}</p>
              </div>
              <i />
            </div>
          </div>
          <div className="mfoot">
            <div>
              <small>Say hello</small>
              <a className="mmail" href={`mailto:${site.email}`} data-cursor="write to me">
                {site.email}
              </a>
            </div>
            <div>
              <small>Elsewhere</small>
              <div className="msoc">
                <a href={site.github} target="_blank" rel="noopener noreferrer" data-cursor="open">
                  GitHub ↗
                </a>
                <a href={site.linkedin} target="_blank" rel="noopener noreferrer" data-cursor="open">
                  LinkedIn ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
