/**
 * The scrollbar turns into the page map (mockup barRects / mapRects / fly /
 * morphOpen / morphClose). Each map segment starts as the stretch of the
 * scrollbar it stands for (Home's sections at their share of the bar; on
 * Contact the whole bar is the Contact segment), the knob is the YOU marker,
 * and copies of them all fly to their places in the menu together, the
 * scrollbar's green fading into the map's. Closing flies back. Real sizes are
 * animated (not a stretched picture), so corners and outlines stay crisp.
 * On Projects (no scrollbar) the map draws in top-down once the panes have
 * shut, and closing squeezes the bars into lines.
 */
import { animate } from 'motion/mini';
import { isCalm } from '../engine/calm';
import { layout } from '../engine/layout';
import { clamp } from '../engine/math';
import { HOME_IDS, type MapSeg } from './menuModel';
import { sbarRefs } from './Scrollbar';

/** EASE_MENU as a Motion bezier. */
const EASE_MENU = [0.76, 0, 0.24, 1] as const;
const EASE_OUT_SOFT = [0.2, 0.8, 0.2, 1] as const;

export type FlyParts = {
  /** #menu: the flying copies are positioned in it (it covers the window, so rects are its coordinates). */
  menu: HTMLElement;
  col: HTMLElement;
  map: HTMLElement;
  segs: HTMLElement[];
  you: HTMLElement;
  /** The map's segment boxes (map-relative), for the Projects reveal. */
  geo: MapSeg[];
  /** pageKey() of the page showing. */
  page: string;
};

type Box = { left: number; top: number; width: number; height: number; opacity?: number; g?: number };
type Rects = { segs: Box[]; you: Box };
type Controls = { stop: () => void; finished: Promise<unknown> };

let job = 0;
let layer: HTMLElement | null = null;
let running: Controls[] = [];
let hideTimer: ReturnType<typeof setTimeout> | undefined;
/** Elements the Projects reveal writes inline styles on (cleared when it ends or is cut short). */
let revealed: HTMLElement[] = [];

/** WAAPI is there (not in jsdom); without it everything snaps. */
const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

const root = () => document.documentElement;

/** The real scrollbar is on screen (not calm, not Projects, not hidden for a page that doesn't scroll). */
export function sbarShowing(page: string): boolean {
  const bar = sbarRefs.bar.current;
  return !isCalm() && page !== '/projects' && !!bar && !bar.hidden && bar.offsetHeight > 0;
}

const rectOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/** Where each segment and the knob sit on the scrollbar right now. */
function barRects(page: string): Rects | null {
  const bar = sbarRefs.bar.current, thumb = sbarRefs.thumb.current;
  if (!bar || !thumb) return null;
  const S = bar.getBoundingClientRect();
  // The scrollbar has no fill any more; the segments fill down to the knob's middle.
  const T = thumb.getBoundingClientRect();
  const fillEnd = T.top + T.height / 2;
  const docH = Math.max(1, layout.docH);
  const segs: Box[] = [];
  for (let i = 0; i < 6; i++) {
    let top = page === '/' ? S.bottom : S.top, h = 0, opacity = 0;
    if (page === '/' && i < 4) {
      const m = layout.box(HOME_IDS[i]);
      top = S.top + (m.top / docH) * S.height;
      h = (m.h / docH) * S.height;
      opacity = 1;
    } else if (page === '/contact' && i === 5) {
      h = S.height;
      opacity = 1;
    }
    segs.push({ left: S.left + 1, top, width: S.width - 2, height: h, opacity, g: h ? clamp((fillEnd - top) / h, 0, 1) : 0 });
  }
  return { segs, you: rectOf(thumb) };
}

const mapRects = (p: FlyParts): Rects => ({ segs: p.segs.map((s) => ({ ...rectOf(s), opacity: 1 })), you: rectOf(p.you) });

const px = (r: Box) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, opacity: r.opacity ?? 1 });

/** Stop any flight, reveal or pending hide. */
export function cancelFly(): void {
  job++;
  for (const a of running) a.stop();
  running = [];
  for (const el of revealed) {
    el.style.clipPath = '';
    el.style.opacity = '';
  }
  revealed = [];
  layer?.remove();
  layer = null;
  clearTimeout(hideTimer);
  hideTimer = undefined;
}

function fly(p: FlyParts, from: Rects, to: Rects, delay: number, dur: number, greenFrom: boolean, done: () => void) {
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
  p.segs.forEach((seg, i) => {
    const c = document.createElement('div');
    c.className = 'mseg';
    c.style.setProperty('--f', seg.style.getPropertyValue('--f'));
    Object.assign(c.style, px(from.segs[i]));
    const g = document.createElement('i');
    g.className = 'g';
    g.style.setProperty('--f', String((greenFrom ? from : to).segs[i].g ?? 0));
    g.style.opacity = greenFrom ? '1' : '0';
    c.appendChild(g);
    L.appendChild(c);
    running.push(animate(c, tween(from.segs[i], to.segs[i]), opt));
    running.push(animate(g, { opacity: greenFrom ? [1, 0] : [0, 1] }, opt));
  });
  const y = document.createElement('div');
  y.className = 'you';
  Object.assign(y.style, px(from.you));
  L.appendChild(y);
  running.push(animate(y, tween(from.you, to.you), opt));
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

/** Opening: the scrollbar flies into the map, or (Projects) the map draws in top-down. Calm: the map is simply there. */
export function morphOpen(p: FlyParts): void {
  cancelFly();
  const { col, map } = p;
  col.style.transitionDelay = '';
  if (isCalm() || !canAnimate()) {
    map.classList.remove('mhide');
    col.classList.add('show');
    return;
  }
  if (!sbarShowing(p.page)) {
    map.classList.remove('mhide');
    col.classList.add('show');
    const H = map.clientHeight || 1;
    revealed = [...p.segs, p.you];
    p.segs.forEach((seg, i) => {
      const a = animate(
        seg,
        { clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'], opacity: [0.3, 1] },
        { duration: 0.36, delay: (760 + ((p.geo[i]?.top ?? 0) / H) * 520) / 1000, ease: EASE_OUT_SOFT },
      );
      running.push(a);
      // The final values are committed inline; clear them so the closing squeeze's CSS applies.
      a.finished.then(() => {
        seg.style.clipPath = '';
        seg.style.opacity = '';
      }, () => {});
    });
    const youTop = parseFloat(p.you.style.top) || 0;
    const a = animate(p.you, { opacity: [0, 1] }, { duration: 0.26, delay: (760 + (youTop / H) * 520 + 200) / 1000 });
    running.push(a);
    a.finished.then(() => {
      p.you.style.opacity = '';
    }, () => {});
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
  fly(p, from, mapRects(p), 40, 760, true, () => map.classList.remove('mhide'));
}

/** Closing: the map flies back into the scrollbar, or (Projects) squeezes away; `instant` just hides it. `isOpen` guards a reopen meanwhile. */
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
  if (!sbarShowing(p.page)) {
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
  fly(p, from, to, 380, 720, false, () => {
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
