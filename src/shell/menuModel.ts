/**
 * The menu's content and its page map, as pure functions (mockup "MENU").
 * The site reads as one path: Home's five sections, then Projects, then
 * Contact. The map is one continuous track with a region per stop (Home's
 * sized by section length); YOU marks the spot and the track fills green
 * down to it. Beside it each stop has a marker (a line the length of its
 * region and its name) that goes there on click; the one after yours says next.
 */
import { projects } from '../content/projects';
import { clamp } from '../engine/math';

export type MenuItem = { title: string; em: string; go: string };

export const MENU_ITEMS: readonly MenuItem[] = [
  { title: 'Home', em: 'the top', go: 'hero' },
  { title: 'Systems', em: 'live data node', go: 'hud' },
  { title: 'About', em: 'who I am', go: 'about' },
  { title: 'Pipeline', em: 'how it flows', go: 'pipeline' },
  { title: 'Say hi', em: 'bubble letters', go: 'talk' },
  { title: 'Projects', em: 'the grid', go: '/projects' },
  { title: 'Contact', em: 'links + music', go: '/contact' },
];

export const MENU_TITLE = ['Cirilo', 'Live data node.', 'Where data matters.', 'How it flows.', 'Say hi.', 'Rendered on drag.', "Let's build something."];
export const MENU_SUB = [
  'data engineering & cybersecurity',
  'status · streams · diagnostics',
  'who i am · what i care about',
  'ingest · transform · store · serve',
  'bubble letters · a passing fish',
  `${projects.length} projects · case files`,
  'email · github · linkedin · music',
];
/** The section names in title case (the rows' own titles): the preview's small label and the map's labels. */
export const PREVIEW_LABELS: readonly string[] = MENU_ITEMS.map((m) => m.title);

/** Home's section ids, in page order. */
export const HOME_IDS = ['hero', 'hud', 'about', 'pipeline', 'talk'] as const;
/** The Projects and Contact stops follow Home's sections. */
export const PROJECTS = HOME_IDS.length;
export const CONTACT = HOME_IDS.length + 1;
/** Section lengths (in window heights) used when Home isn't measured (another page is showing). */
export const HOME_FALLBACK = [1, 1, 2.2, 4.2, 2.5];
/** The regions sit flush: one continuous track. */
const GAP = 0;
const KNOB_HALF = 15; // the YOU knob is 30 px tall

export type MapSeg = { top: number; h: number };
/** `f`: how much of each region is behind you (0–1); not painted, kept for the model's tests. */
export type MapValues = { f: number[]; youY: number; here: number; read: string };
/** A map label's tone: a region above the knob, the one you're at, or one below. */
export type MapTone = 'above' | 'cur' | 'below';

/** '/', '/projects' or '/contact' for any pathname (a project page counts as Projects). */
export function pageKey(pathname: string): string {
  if (pathname === '/projects' || pathname.startsWith('/projects/')) return '/projects';
  if (pathname === '/contact' || pathname.startsWith('/contact/')) return '/contact';
  return '/';
}

/** Measured Home heights, or the fallback lengths × vh when any section is unmeasured. */
export function homeHeights(measured: number[], vh: number): number[] {
  return measured.length === HOME_IDS.length && measured.every((h) => h > 0) ? measured : HOME_FALLBACK.map((x) => x * vh);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Each segment's share of the bar: Home's five in 72% by length, then 14% each. */
export function mapShares(homeH: number[]): number[] {
  const t = sum(homeH);
  const home = t > 0 ? homeH.map((h) => (0.72 * h) / t) : homeH.map(() => 0.72 / homeH.length);
  return [...home, 0.14, 0.14];
}

/** Segment boxes in a bar `H` px tall, stacked with `gap` px between them (flush by default). */
export function mapSegments(H: number, homeH: number[], gap = GAP): MapSeg[] {
  const avail = Math.max(0, H - (MENU_ITEMS.length - 1) * gap);
  let y = 0;
  return mapShares(homeH).map((sh) => {
    const s = { top: y, h: sh * avail };
    y += s.h + gap;
    return s;
  });
}

/** Which stop you are at: PROJECTS on Projects, CONTACT on Contact, else the last Home section whose top is within half a window. */
export function whereAmI(page: string, sy: number, vh: number, tops: number[]): number {
  if (page === '/projects') return PROJECTS;
  if (page === '/contact') return CONTACT;
  let at = 0;
  tops.forEach((top, i) => {
    if (sy >= top - vh * 0.5) at = i;
  });
  return at;
}

/** Everything the map shows for the page and scroll: each segment's fill, the YOU spot, the stop you're at, the label. */
export function mapValues(page: string, segs: MapSeg[], homeH: number[], sy: number, vh: number, docH: number): MapValues {
  const homeT = sum(homeH);
  const pageP = clamp(sy / Math.max(1, docH - vh), 0, 1);
  const homeP = page === '/' ? pageP : 0;
  const tops = homeH.map((_, i) => sum(homeH.slice(0, i)));
  const f = segs.map((_, i) => {
    if (page === '/') {
      if (i >= HOME_IDS.length) return 0;
      return homeH[i] > 0 ? clamp((homeP * homeT - tops[i]) / homeH[i], 0, 1) : 0;
    }
    if (page === '/projects') return i < PROJECTS ? 1 : i === PROJECTS ? 0.5 : 0;
    return i < CONTACT ? 1 : pageP;
  });
  const here = whereAmI(page, sy, vh, tops);
  const last = segs[segs.length - 1];
  const H = last ? last.top + last.h : 0;
  const cur = segs[here] ?? { top: 0, h: 0 };
  let youY =
    page === '/' ? homeP * (segs[HOME_IDS.length - 1].top + segs[HOME_IDS.length - 1].h) : page === '/projects' ? cur.top + cur.h / 2 : cur.top + pageP * cur.h;
  // The knob always stays on the bar (a bar too short for it centres it).
  youY = H >= 2 * KNOB_HALF ? clamp(youY, KNOB_HALF, H - KNOB_HALF) : H / 2;
  return { f, youY, here, read: page === '/projects' ? 'ON PROJECTS' : `${Math.round(pageP * 100)}% READ` };
}

/** Where the green progress fill ends: the knob's centre (it starts at the top of the track). */
export function progressEnd(youY: number): number {
  return youY;
}

/** The stop after the one you're at (its marker says "next"), or -1 at the end. */
export function nextStopIndex(here: number, n = MENU_ITEMS.length): number {
  return here + 1 < n ? here + 1 : -1;
}

/** Each label's tone for the stop you're at. */
export function mapTones(here: number, n = MENU_ITEMS.length): MapTone[] {
  return Array.from({ length: n }, (_, i) => (i < here ? 'above' : i === here ? 'cur' : 'below'));
}
