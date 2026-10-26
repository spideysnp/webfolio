/**
 * The scrollbar turns into the page map (mockup barRects / mapRects / fly /
 * morphOpen / morphClose). The scrollbar's track becomes the map's track, each
 * region starts as the stretch of the track it stands for (Home's sections at
 * their share of it; on Contact or a project page the whole track is that
 * page's region), the knob is the YOU marker, and copies of them all fly to
 * their places in the menu together, the green fill growing down to the knob
 * as it lands. Closing flies back. Real sizes are animated (not a stretched
 * picture), so corners and outlines stay crisp. On the projects grid (no
 * scrollbar) the map draws in top-down once the panes have shut and the knob
 * slides down to its spot with the green behind it; closing squeezes the track
 * into a line.
 */
import { animate } from 'motion/mini';
import { isCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import { clamp } from '../engine/math';
import { CONTACT, HOME_IDS, MENU_ITEMS, PROJECTS, type MapSeg } from './menuModel';
import { sbarRefs } from './Scrollbar';
import { ARROW_CAP } from './scrollbarModel';

/** EASE_MENU as a Motion bezier. */
const EASE_MENU = [0.76, 0, 0.24, 1] as const;
const EASE_OUT_SOFT = [0.2, 0.8, 0.2, 1] as const;

export type FlyParts = {
  /** #menu: the flying copies are positioned in it (it covers the window, so rects are its coordinates). */
  menu: HTMLElement;
  col: HTMLElement;
  map: HTMLElement;
  /** The map's track (the regions sit in it). */
  track: HTMLElement;
  segs: HTMLElement[];
  you: HTMLElement;
  /** The green fill down to the knob (inside the track). */
  green: HTMLElement;
  /** The stop markers beside the track (they appear with the map; they don't fly). */
  marks: HTMLElement[];
  /** The map's segment boxes (map-relative), for the projects-grid reveal. */
  geo: MapSeg[];
  /** pageKey() of the page showing. */
  page: string;
};

type Box = { left: number; top: number; width: number; height: number; opacity?: number };
type Rects = { track: Box; segs: Box[]; green: Box; you: Box };
type Controls = { stop: () => void; finished: Promise<unknown> };

let job = 0;
let layer: HTMLElement | null = null;
let running: Controls[] = [];
let hideTimer: ReturnType<typeof setTimeout> | undefined;
/** Elements the projects-grid reveal writes inline styles on, with the top/height to put back if it is cut short. */
let revealed: { el: HTMLElement; top: string; height: string }[] = [];

/** WAAPI is there (not in jsdom); without it everything snaps. */
const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

const root = () => document.documentElement;

/** The real scrollbar is on screen (not calm, not hidden: the projects grid and pages that don't scroll have none). */
export function sbarShowing(): boolean {
  const bar = sbarRefs.bar.current;
  return !isCalm() && !!bar && !bar.hidden && bar.offsetHeight > 0;
}

const rectOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** The region that is the whole track on a page other than Home (PROJECTS, CONTACT); -1 on Home. */
const wholeRegion = (page: string) => (page === '/projects' ? PROJECTS : page === '/contact' ? CONTACT : -1);

/** Where the track, each region and the knob sit on the scrollbar right now (regions over the track, above the arrow cap). */
function barRects(page: string): Rects | null {
  const bar = sbarRefs.bar.current, thumb = sbarRefs.thumb.current;
  if (!bar || !thumb) return null;
  const S = bar.getBoundingClientRect();
  // The track's inside: below the top border, above the arrow cap.
  const top0 = S.top + bar.clientTop;
  const H = Math.max(0, bar.clientHeight - ARROW_CAP);
  const left = S.left + bar.clientLeft, width = bar.clientWidth;
  const docH = Math.max(1, layout.docH);
  const whole = wholeRegion(page);
  const segs: Box[] = [];
  for (let i = 0; i < MENU_ITEMS.length; i++) {
    // Regions not on this page sit as lines at the end of the track they come before or after.
    let top = whole < 0 ? (i < HOME_IDS.length ? top0 : top0 + H) : i < whole ? top0 : top0 + H;
    let h = 0, opacity = 0;
    if (whole < 0 && i < HOME_IDS.length) {
      const m = layout.box(HOME_IDS[i]);
      top = top0 + clamp(m.top / docH, 0, 1) * H;
      h = clamp(m.h / docH, 0, 1) * H;
      opacity = 1;
    } else if (i === whole) {
      top = top0;
      h = H;
      opacity = 1;
    }
    segs.push({ left, top, width, height: h, opacity });
  }
  // The track copy is the bar's outline down to the arrow cap.
  const track = { left: S.left, top: S.top, width: S.width, height: H + 2 * bar.clientTop };
  // The scrollbar has no green: it grows from nothing at the top of the track.
  const green = { left, top: top0, width, height: 0 };
  return { track, segs, green, you: rectOf(thumb) };
}

const mapRects = (p: FlyParts): Rects => ({
  track: rectOf(p.track),
  segs: p.segs.map((s) => ({ ...rectOf(s), opacity: 1 })),
  green: rectOf(p.green),
  you: rectOf(p.you),
});

const px = (r: Box) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, opacity: r.opacity ?? 1 });

/** Stop any flight, reveal or pending hide. */
export function cancelFly(): void {
  job++;
  for (const a of running) a.stop();
  running = [];
  for (const { el, top, height } of revealed) {
    el.style.clipPath = '';
    el.style.opacity = '';
    el.style.top = top;
    el.style.height = height;
  }
  revealed = [];
  layer?.remove();
  layer = null;
  clearTimeout(hideTimer);
  hideTimer = undefined;
}

function fly(p: FlyParts, from: Rects, to: Rects, delay: number, dur: number, done: () => void) {
  const j = job;
  const L = document.createElement('div');
  L.id = 'mapFly';
  p.menu.appendChild(L);
  layer = L;
  const opt = { duration: dur / 1000, delay: delay / 1000, ease: EASE_MENU };
  const tween = (a: Box, b: Box) => {
    const x = px(a), y = px(b);
    return { left: [x.left, y.left], top: [x.top, y.top], width: [x.width, y.width], height: [x.height, y.height], opacity: [x.opacity, y.opacity] };
  };
  const copy = (className: string, a: Box, b: Box) => {
    const c = document.createElement('div');
    c.className = className;
    Object.assign(c.style, px(a));
    L.appendChild(c);
    running.push(animate(c, tween(a, b), opt));
  };
  copy('mtrack', from.track, to.track);
  copy('mgreen', from.green, to.green);
  p.segs.forEach((_, i) => copy('mseg', from.segs[i], to.segs[i]));
  copy('you', from.you, to.you);
  Promise.all(running.map((a) => a.finished)).then(
    () => {
      if (j !== job) return;
      running = [];
      L.remove();
      layer = null;
      done();
    },
    () => {},
  );
}

/** Hide the map column at once (no fade). */
function hideCol(col: HTMLElement) {
  col.style.transition = 'none';
  col.classList.remove('show');
  void col.offsetWidth;
  col.style.transition = '';
}

/** Opening: the scrollbar flies into the map, or (projects grid) the map draws in top-down. Calm: the map is simply there. */
export function morphOpen(p: FlyParts): void {
  cancelFly();
  const { col, map } = p;
  col.style.transitionDelay = '';
  if (isCalm() || !canAnimate()) {
    map.classList.remove('mhide');
    col.classList.add('show');
    return;
  }
  if (!sbarShowing()) {
    map.classList.remove('mhide');
    col.classList.add('show');
    const H = map.clientHeight || 1;
    // The final values are committed inline; clear them so the closing squeeze's CSS applies.
    const run = (el: HTMLElement, kf: Record<string, string[] | number[]>, duration: number, delay: number, ease?: typeof EASE_OUT_SOFT | typeof EASE_MENU) => {
      revealed.push({ el, top: el.style.top, height: el.style.height });
      const a = animate(el, kf, { duration: duration / 1000, delay: delay / 1000, ease });
      running.push(a);
      a.finished.then(() => {
        el.style.clipPath = '';
        el.style.opacity = '';
      }, () => {});
    };
    const sweep = { clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'], opacity: [0.3, 1] };
    // The track sweeps down over the span the regions used to draw in (760 ms on, 360 ms + 520 ms down the bar).
    run(p.track, sweep, 360 + 520, 760, EASE_OUT_SOFT);
    // Each marker comes in as the sweep reaches its region's top.
    p.marks.forEach((m, i) => run(m, { opacity: [0, 1] }, 360, 760 + ((p.geo[i]?.top ?? 0) / H) * 520, EASE_OUT_SOFT));
    // The knob slides in from the top of the track to its spot, the green filling behind it.
    const youTop = parseFloat(p.you.style.top) || 0;
    const slide = 420 + (youTop / H) * 380;
    run(p.you, { top: ['0px', `${youTop}px`], opacity: [0, 1] }, slide, 900, EASE_MENU);
    run(p.green, { height: ['0px', `${youTop}px`] }, slide, 900, EASE_MENU);
    return;
  }
  const from = barRects(p.page);
  col.style.transition = 'none';
  col.classList.add('show');
  map.classList.add('mhide');
  void col.offsetWidth;
  col.style.transition = '';
  if (!from) {
    map.classList.remove('mhide');
    return;
  }
  root().classList.add('sbar-morph');
  fly(p, from, mapRects(p), 40, 760, () => map.classList.remove('mhide'));
}

/** Closing: the map flies back into the scrollbar, or (projects grid) squeezes away; `instant` just hides it. `isOpen` guards a reopen meanwhile. */
export function morphClose(p: FlyParts, isOpen: () => boolean, instant = false): void {
  cancelFly();
  const { col, map } = p;
  col.style.transitionDelay = '';
  if (instant || isCalm() || !canAnimate()) {
    root().classList.remove('sbar-morph');
    map.classList.remove('mhide', 'mcollapse');
    hideCol(col);
    return;
  }
  if (!sbarShowing()) {
    root().classList.remove('sbar-morph');
    map.classList.add('mcollapse');
    hideTimer = setTimeout(() => {
      hideTimer = undefined;
      if (!isOpen()) hideCol(col);
    }, 650);
    return;
  }
  const to = barRects(p.page);
  if (!to) {
    root().classList.remove('sbar-morph');
    hideCol(col);
    return;
  }
  // The real scrollbar stays hidden until the flight lands.
  root().classList.add('sbar-morph');
  const from = mapRects(p);
  map.classList.add('mhide');
  fly(p, from, to, 380, 720, () => {
    hideCol(col);
    root().classList.remove('sbar-morph');
    map.classList.remove('mhide');
  });
}

/** Test/unmount hook: stop everything and give the scrollbar back. */
export function resetFly(): void {
  cancelFly();
  root().classList.remove('sbar-morph');
}
