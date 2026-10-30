/**
 * The HUD's boot-up timeline (pure): when each element starts and how long it takes, in ms,
 * read off the fui-dash reference frames. `useBoot` drives the DOM from these.
 */
import type { SectionBox } from '../../engine/layout';
import { clamp01, ease } from './widgets/widgetModel';

export const BOOT_MS = 6000;

export type BootId = 'grid' | 'rule' | 'title' | 'badge' | 'left' | 'ring' | 'frames' | 'tables' | 'globe' | 'bars' | 'wave' | 'network' | 'scatter';

/** Panel frames: the first starts at 900 ms, the next 120 ms later, none after 2400 ms; each draws for 400 ms. */
const FRAME_START = 900;
const FRAME_STAGGER = 120;
const FRAME_LAST = 2400;
const FRAME_MS = 400;
/** Table rows fill between 1400 and 3400 ms, each over 300 ms, in reading order. */
const TABLES_START = 1400;
const TABLES_MS = 2000;
const ROW_MS = 300;

export const TIMELINE: readonly { id: BootId; start: number; dur: number }[] = [
  { id: 'grid', start: 0, dur: 600 },
  { id: 'rule', start: 0, dur: 900 },
  { id: 'title', start: 200, dur: 900 },
  { id: 'badge', start: 400, dur: 400 },
  { id: 'left', start: 500, dur: 600 },
  { id: 'ring', start: 600, dur: 1800 },
  { id: 'frames', start: FRAME_START, dur: FRAME_LAST + FRAME_MS - FRAME_START },
  { id: 'tables', start: TABLES_START, dur: TABLES_MS },
  { id: 'globe', start: 1800, dur: 2200 },
  { id: 'bars', start: 2200, dur: 1200 },
  { id: 'wave', start: 2400, dur: 1600 },
  { id: 'network', start: 3600, dur: 1200 },
  { id: 'scatter', start: 3800, dur: 1400 },
];

const BY_ID = new Map(TIMELINE.map((e) => [e.id, e]));

/** The left column's panels: their titles type in early (the `left` entry), before their frames. */
export const LEFT_PANELS: ReadonlySet<string> = new Set(['status', 'lookup', 'gps', 'sector']);

/** The LOOKUP_DATA rows whose numbers tick while idle (two, as in the reference). */
export const TICK_ROWS: readonly number[] = [1, 5];

const lin = (ms: number, start: number, dur: number) => clamp01((ms - start) / dur);

/** When an entry has finished drawing in (ms from the boot's start); 0 for an unknown id. */
export function bootEnd(id: BootId): number {
  const e = BY_ID.get(id);
  return e ? e.start + e.dur : 0;
}

/** Linear 0..1 progress of an entry (widgets take this: they ease their own stages). */
export function raw(id: BootId, ms: number): number {
  const e = BY_ID.get(id);
  return e ? lin(ms, e.start, e.dur) : 1;
}

/** Eased 0..1 progress of an entry. */
export const progress = (id: BootId, ms: number): number => ease(raw(id, ms));

/** When the i-th panel's frame (in reading order) starts drawing. */
export const frameStart = (i: number): number => FRAME_START + Math.min(i * FRAME_STAGGER, FRAME_LAST - FRAME_START);

/** Eased progress of the i-th panel's frame. */
export const frameProgress = (i: number, ms: number): number => ease(lin(ms, frameStart(i), FRAME_MS));

/** Eased progress of row i of n (all tables' rows together, in reading order). */
export function rowProgress(i: number, n: number, ms: number): number {
  const start = TABLES_START + (n > 1 ? (i * (TABLES_MS - ROW_MS)) / (n - 1) : 0);
  return ease(lin(ms, start, ROW_MS));
}

const CURSOR = '█';

/** Type-on: the first p of the text and a block cursor while p < 1; nothing at 0. */
export function typed(text: string, p: number): string {
  if (p <= 0) return '';
  if (p >= 1) return text;
  return text.slice(0, Math.floor(p * text.length)) + CURSOR;
}

/**
 * Count up: the first number in `value` scaled by p, keeping its decimals, sign and zero padding
 * (`'+175.08'` at 0.5 is `'+87.54'`, `'07'` at 0 is `'00'`). At 1 it is `value` exactly.
 */
export function countUp(value: string | number, p: number): string {
  const s = String(value);
  if (p >= 1) return s;
  const m = /(\d+)(?:\.(\d+))?/.exec(s);
  if (!m) return s;
  const decimals = m[2]?.length ?? 0;
  const v = Number(m[0]) * clamp01(p);
  let out = v.toFixed(decimals);
  if (m[1].length > 1 && m[1].startsWith('0')) out = out.padStart(m[0].length, '0');
  return s.slice(0, m.index) + out + s.slice(m.index + m[0].length);
}

/** The share of the section on screen, against the section or the window, whichever is shorter. */
export function visibleFraction(box: SectionBox, sy: number, vh: number): number {
  if (box.h <= 0 || vh <= 0) return 0;
  const seen = Math.min(box.top + box.h, sy + vh) - Math.max(box.top, sy);
  return clamp01(seen / Math.min(box.h, vh));
}
