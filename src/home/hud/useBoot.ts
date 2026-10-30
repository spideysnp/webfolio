/**
 * The HUD's boot clock and idle motion: one frame task on the shared loop.
 *
 * Boot: starts the first time `#hud` is >= 40% in view, freezes while it is out of view or the page
 * is covered, and runs to BOOT_MS. Each frame it writes `--p` (0..1, two decimals, only on change)
 * on the timed elements, the typed / counted text of the text elements, and `setT` on the widget
 * handles. React renders twice: at t = 0 and once at the end (`done`).
 * Idle (in view, not calm): each widget's idle motion from the moment its own draw-in ends (so
 * nothing stands still once drawn), and two ticking table numbers after the boot.
 * Calm: everything jumps to its end state at once; no idle motion.
 *
 * The DOM hooks it reads (set by the panels):
 * - `[data-boot]` on a `section.panel`: its frame, timed by its reading-order index; its `.panel-tab` types in;
 * - `[data-boot]` elsewhere: a TIMELINE entry, named through TARGETS (`dots` → `grid`, …);
 * - `[data-row]`: a table/list row, filling in reading order; `[data-type]` text types in, `[data-count]` counts up;
 *   `data-type="title"` (a TIMELINE id) times it by that entry instead;
 * - `[data-tick]`: a number that ticks every 2 s while idle.
 */
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type RefCallback, type RefObject } from 'react';
import { isCalm, useCalm } from '../../engine/calm';
import { addFrameTask } from '../../engine/loop';
import { inViewOf, layout } from '../../engine/layout';
import { pageHidden } from '../../shell/shellState';
import { BOOT_MS, LEFT_PANELS, TIMELINE, bootEnd, countUp, frameProgress, progress, raw, rowProgress, typed, visibleFraction, type BootId } from './boot';
import type { WidgetHandle } from './widgets/handle';

/** The timeline entries that drive widgets. */
export type WidgetBootId = 'ring' | 'globe' | 'bars' | 'wave' | 'network' | 'scatter';

/** `data-boot` values (other than panels) and the TIMELINE entry each follows. */
const TARGETS: Record<string, BootId> = { dots: 'grid', rule: 'rule', title: 'title', badge: 'badge', ring: 'ring', wave: 'wave' };
const IDS = new Set<string>(TIMELINE.map((e) => e.id));

const START_FRACTION = 0.4;
const TICK_MS = 2000;
/** The ticking numbers' offsets from their value, every TICK_MS; the j-th number steps through them (2j + 1) at a time, so both start at 0 (no jump after the boot) and move apart. */
const TICKS = [0, 3, -2, 5, -4, 1, -1, 2];

type Slot = { t: number; ref: RefCallback<WidgetHandle> };
type BootCtx = { t: number; slot: (id: WidgetBootId) => RefCallback<WidgetHandle> };

const BootContext = createContext<BootCtx | null>(null);
export const BootProvider = BootContext.Provider;

/** For a widget inside a panel: its `t` and `ref` from the HUD's boot (nothing outside a HUD). */
export function useBootSlot(id: WidgetBootId): Partial<Slot> {
  const ctx = useContext(BootContext);
  return ctx ? { t: ctx.t, ref: ctx.slot(id) } : {};
}

type Timed = { el: HTMLElement | SVGElement; p: (ms: number) => number; last: string };
type Text = { el: Element; text: string; out: (ms: number) => string; last: string };

const q2 = (v: number): string => String(Math.round(v * 100) / 100);

export function useBoot(root: RefObject<HTMLElement | null>) {
  const calm = useCalm();
  const [done, setDone] = useState(isCalm);
  /** The ref-held clock: boot ms (frozen while away), idle ms, and state. */
  const clock = useRef({ ms: 0, idleMs: 0, started: false, done: isCalm() });
  const handles = useRef(new Map<WidgetHandle, WidgetBootId>());
  const slots = useRef(new Map<WidgetBootId, RefCallback<WidgetHandle>>());
  const finish = useRef(() => {});

  const slot = useCallback((id: WidgetBootId) => {
    let fn = slots.current.get(id);
    if (!fn) {
      fn = (h: WidgetHandle | null) => {
        if (!h) return;
        handles.current.set(h, id);
        return () => void handles.current.delete(h);
      };
      slots.current.set(id, fn);
    }
    return fn;
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const section = el.closest<HTMLElement>('#hud');
    const c = clock.current;

    const timed: Timed[] = [];
    const texts: Text[] = [];
    const widgetT = new Map<WidgetHandle, number>();

    const rows = [...el.querySelectorAll<HTMLElement>('[data-row]')];
    const rowP = new Map(rows.map((r, i) => [r, (ms: number) => rowProgress(i, rows.length, ms)]));
    rows.forEach((r) => timed.push({ el: r, p: rowP.get(r)!, last: '' }));

    const panels = [...el.querySelectorAll<HTMLElement>('section.panel[data-boot]')];
    const tabs = new Set<Element>();
    panels.forEach((panel, i) => {
      const p = (ms: number) => frameProgress(i, ms);
      timed.push({ el: panel, p, last: '' });
      const tab = panel.querySelector<HTMLElement>(':scope > .panel-tab');
      if (!tab) return;
      tabs.add(tab);
      const tp = LEFT_PANELS.has(panel.dataset.boot ?? '') ? (ms: number) => progress('left', ms) : p;
      timed.push({ el: tab, p: tp, last: '' });
      const text = tab.textContent ?? '';
      texts.push({ el: tab, text, out: (ms) => typed(text, tp(ms)), last: text });
    });

    el.querySelectorAll<HTMLElement | SVGElement>('[data-boot]').forEach((b) => {
      const id = TARGETS[b.dataset.boot ?? ''];
      if (id && !(b instanceof HTMLElement && b.classList.contains('panel'))) timed.push({ el: b, p: (ms) => progress(id, ms), last: '' });
    });

    /** A text element's progress: its own TIMELINE id, else its row's, else `fallback`. */
    const pOf = (t: HTMLElement, own: string | undefined, fallback: (ms: number) => number) => {
      if (own && IDS.has(own)) return (ms: number) => progress(own as BootId, ms);
      const row = t.closest<HTMLElement>('[data-row]');
      return (row && rowP.get(row)) || fallback;
    };
    el.querySelectorAll<HTMLElement>('[data-type]').forEach((t) => {
      if (tabs.has(t)) return;
      const p = pOf(t, t.dataset.type, (ms) => progress('tables', ms));
      const text = t.textContent ?? '';
      texts.push({ el: t, text, out: (ms) => typed(text, p(ms)), last: text });
    });
    el.querySelectorAll<HTMLElement>('[data-count]').forEach((t) => {
      const p = pOf(t, t.dataset.count, (ms) => progress('tables', ms));
      const text = t.textContent ?? '';
      texts.push({ el: t, text, out: (ms) => countUp(text, p(ms)), last: text });
    });

    const ticks = [...el.querySelectorAll<HTMLElement>('[data-tick]')].map((t) => {
      const text = t.textContent ?? '';
      return { el: t, text, base: Number(text), last: text };
    });
    /** Put the ticking numbers back on their data values. */
    const untick = () => {
      for (const t of ticks) {
        t.last = t.text;
        t.el.textContent = t.text;
      }
    };

    const paint = (ms: number) => {
      for (const v of timed) {
        const s = q2(v.p(ms));
        if (s !== v.last) {
          v.last = s;
          v.el.style.setProperty('--p', s);
        }
      }
      for (const t of texts) {
        const s = t.out(ms);
        if (s !== t.last) {
          t.last = s;
          t.el.textContent = s;
        }
      }
      for (const [h, id] of handles.current) {
        const v = raw(id, ms);
        if (widgetT.get(h) !== v) {
          widgetT.set(h, v);
          h.setT(v);
        }
      }
    };

    finish.current = () => {
      // calm after the boot: the idle ticks stop on the data values
      if (c.done) return untick();
      c.done = true;
      for (const v of timed) v.el.style.removeProperty('--p');
      for (const t of texts) t.el.textContent = t.text;
      for (const h of handles.current.keys()) h.setT(1);
      setDone(true);
    };

    const tick = (ms: number) => {
      const k = Math.floor(ms / TICK_MS);
      ticks.forEach((t, j) => {
        if (!Number.isFinite(t.base)) return;
        const s = String(Math.max(0, t.base + TICKS[(k * (2 * j + 1)) % TICKS.length]));
        if (s === t.last) return;
        t.last = s;
        t.el.textContent = s;
      });
    };

    if (!c.done) paint(0);

    /** Idle motion for every widget whose draw-in has ended by `ms` (boot time), timed from that end. */
    const idleFrom = (ms: number) => {
      for (const [h, id] of handles.current) {
        const end = bootEnd(id);
        if (ms >= end) h.idle(ms - end);
      }
    };
    let off = section?.classList.contains('off') ?? false;
    const stop = addFrameTask({
      write: (_t, dt) => {
        if (pageHidden()) return;
        const box = layout.box('hud');
        const vh = layout.vh || window.innerHeight;
        const seen = inViewOf(box, layout.sy, vh);
        if (section && seen === off) {
          off = !seen;
          section.classList.toggle('off', off);
        }
        if (!seen || isCalm()) return;
        if (!c.done) {
          if (!c.started) {
            if (visibleFraction(box, layout.sy, vh) < START_FRACTION) return;
            c.started = true;
          }
          c.ms = Math.min(BOOT_MS, c.ms + dt);
          paint(c.ms);
          // each widget moves on as soon as its own draw-in ends, not when the whole boot does
          // (otherwise the rings, done at 2.4 s, would stand still like a picture until 6 s)
          idleFrom(c.ms);
          if (c.ms >= BOOT_MS) finish.current();
          return;
        }
        c.idleMs += dt;
        idleFrom(BOOT_MS + c.idleMs);
        tick(c.idleMs);
      },
    });

    return () => {
      stop();
      section?.classList.remove('off');
      // restore the real text for a remount (StrictMode) of the same DOM
      for (const t of texts) t.el.textContent = t.text;
      untick();
      finish.current = () => {};
    };
  }, [root]);

  // calm switched on (mid-boot, or before it started): the end state at once
  useLayoutEffect(() => {
    if (calm) finish.current();
  }, [calm]);

  const ctx = useMemo<BootCtx>(() => ({ t: done ? 1 : 0, slot }), [done, slot]);
  return { clock, done, ctx };
}
