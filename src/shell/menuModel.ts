/**
 * The menu's content and its page map, as pure functions (mockup "MENU").
 * The site reads as one path: Home's four sections, then Projects, then
 * Contact. The map has one segment per stop; Home's are sized by section
 * length, everything before you is filled green, and YOU marks the spot.
 */
import { projects } from '../content/projects';
import { clamp } from '../engine/math';

export type MenuItem = { title: string; em: string; go: string };

export const MENU_ITEMS: readonly MenuItem[] = [
  { title: 'Home', em: 'the top', go: 'hero' },
  { title: 'About', em: 'who I am', go: 'about' },
  { title: 'Pipeline', em: 'how it flows', go: 'pipeline' },
  { title: 'Say hi', em: 'bubble letters', go: 'talk' },
  { title: 'Projects', em: 'the grid', go: '/projects' },
  { title: 'Contact', em: 'links + music', go: '/contact' },
];

export const MENU_TITLE = ['Cirilo', 'Where data matters.', 'How it flows.', 'Say hi.', 'Rendered on drag.', "Let's build something."];
export const MENU_SUB = [
  'data engineering & cybersecurity',
  'who i am · what i care about',
  'ingest · transform · store · serve',
  'bubble letters · a passing fish',
  `${projects.length} projects · case files`,
  'email · github · linkedin · music',
];
export const MAP_NAMES = ['home', 'about', 'pipeline', 'say hi', 'projects', 'contact'];
/** The preview's small label: the section name in title case (the rows' own titles). */
export const PREVIEW_LABELS: readonly string[] = MENU_ITEMS.map((m) => m.title);

/** Home's section ids, in page order. */
export const HOME_IDS = ['hero', 'about', 'pipeline', 'talk'] as const;
/** Section lengths (in window heights) used when Home isn't measured (another page is showing). */
const HOME_FALLBACK = [1, 2.2, 4.2, 2.5];
const GAP = 5;
const KNOB_HALF = 15; // the YOU knob is 30 px tall

export type MapSeg = { top: number; h: number };
export type MapValues = { f: number[]; youY: number; here: number; read: string };

/** '/', '/projects' or '/contact' for any pathname (a project page counts as Projects). */
export function pageKey(pathname: string): string {
  if (pathname === '/projects' || pathname.startsWith('/projects/')) return '/projects';
  if (pathname === '/contact' || pathname.startsWith('/contact/')) return '/contact';
  return '/';
}

/** Measured Home heights, or the fallback lengths × vh when any section is unmeasured. */
export function homeHeights(measured: number[], vh: number): number[] {
  return measured.length === 4 && measured.every((h) => h > 0) ? measured : HOME_FALLBACK.map((x) => x * vh);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Each segment's share of the bar: Home's four in 72% by length, then 14% each. */
export function mapShares(homeH: number[]): number[] {
  const t = sum(homeH);
  const home = t > 0 ? homeH.map((h) => (0.72 * h) / t) : homeH.map(() => 0.72 / homeH.length);
  return [...home, 0.14, 0.14];
}

/** Segment boxes in a bar `H` px tall, stacked with `gap` px between them. */
export function mapSegments(H: number, homeH: number[], gap = GAP): MapSeg[] {
  const avail = Math.max(0, H - 5 * gap);
  let y = 0;
  return mapShares(homeH).map((sh) => {
    const s = { top: y, h: sh * avail };
    y += s.h + gap;
    return s;
  });
}

/** Which stop you are at: 4 on Projects, 5 on Contact, else the last Home section whose top is within half a window. */
export function whereAmI(page: string, sy: number, vh: number, tops: number[]): number {
  if (page === '/projects') return 4;
  if (page === '/contact') return 5;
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
      if (i >= 4) return 0;
      return homeH[i] > 0 ? clamp((homeP * homeT - tops[i]) / homeH[i], 0, 1) : 0;
    }
    if (page === '/projects') return i < 4 ? 1 : i === 4 ? 0.5 : 0;
    return i < 5 ? 1 : pageP;
  });
  const here = whereAmI(page, sy, vh, tops);
  const last = segs[segs.length - 1];
  const H = last ? last.top + last.h : 0;
  const cur = segs[here] ?? { top: 0, h: 0 };
  let youY =
    page === '/' ? homeP * (segs[3].top + segs[3].h) : page === '/projects' ? cur.top + cur.h / 2 : cur.top + pageP * cur.h;
  // The knob always stays on the bar (a bar too short for it centres it).
  youY = H >= 2 * KNOB_HALF ? clamp(youY, KNOB_HALF, H - KNOB_HALF) : H / 2;
  return { f, youY, here, read: page === '/projects' ? 'ON PROJECTS' : `${Math.round(pageP * 100)}% READ` };
}

/** Where the green ends for a set of fills (fills are always "everything above the line"). */
export function fillLine(f: number[], segs: MapSeg[]): number {
  for (let i = 0; i < segs.length; i++) if (f[i] < 0.999) return segs[i].top + f[i] * segs[i].h;
  const l = segs[segs.length - 1];
  return l ? l.top + l.h : 0;
}
