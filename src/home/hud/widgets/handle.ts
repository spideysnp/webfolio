/**
 * The contract every HUD widget shares: a `t` prop (0..1 boot progress) for its first render,
 * and an imperative handle the boot clock / idle frame task (Task 5) drives directly,
 * writing attributes or redrawing a canvas: never React state per frame.
 */
import { useId, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { isCalm } from '../../../engine/calm';
import { clamp01 } from './widgetModel';

export type WidgetHandle = {
  /** Show the widget at boot progress t (0 = not started, 1 = fully drawn). */
  setT(t: number): void;
  /** One idle frame at `timeMs` (after the boot). Does nothing when calm. */
  idle(timeMs: number): void;
};

export type WidgetProps = {
  /** boot progress for the first render; defaults to 1 (fully drawn) */
  t?: number;
  ref?: Ref<WidgetHandle>;
};

/** Calm shows everything in its end state. */
export const bootT = (t: number | undefined): number => (isCalm() ? 1 : clamp01(t ?? 1));

/**
 * Wires a widget: `apply(t)` writes the t-dependent attributes (run on mount, when the `t`
 * prop changes, and from setT); `idle(ms)` runs the idle motion unless calm.
 * Both are read through refs, so they can close over the latest render.
 */
export function useWidget(ref: Ref<WidgetHandle> | undefined, t: number | undefined, apply: (t: number) => void, idle?: (ms: number) => void) {
  const fns = useRef({ apply, idle });
  // latest closures, updated before the layout effect below reads them
  useLayoutEffect(() => {
    fns.current = { apply, idle };
  });
  useLayoutEffect(() => {
    fns.current.apply(bootT(t));
  }, [t]);
  useImperativeHandle(
    ref,
    () => ({
      setT: (v: number) => fns.current.apply(bootT(v)),
      idle: (ms: number) => {
        if (!isCalm()) fns.current.idle?.(ms);
      },
    }),
    [],
  );
}

/** Set an attribute only when its value changes. */
export function setAttr(el: Element | null | undefined, name: string, value: string): void {
  if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/**
 * Reveal a `pathLength={1}` stroke to fraction k: dasharray "k 2". At k = 0 the stroke is hidden,
 * since a zero-length dash with a round cap still paints a dot.
 */
export function setDash(el: Element | null | undefined, k: number): void {
  const len = n2(k);
  setAttr(el, 'stroke-dasharray', `${len} 2`);
  setAttr(el, 'visibility', len === '0' ? 'hidden' : 'visible');
}

/** A per-instance prefix for SVG gradient ids (safe inside url(#…)). */
export function useSvgId(): string {
  return `hw${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/** Round for attribute strings, so tiny changes don't cause writes. */
export const n2 = (v: number): string => String(Math.round(v * 100) / 100);
