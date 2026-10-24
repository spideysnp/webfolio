/**
 * What the framed cursor is on (mockup "CURSOR"). Clickable things get wrapped
 * by the brackets; bubbly things (nav links, round buttons) keep their own
 * hover and only ever get a label. DOM queries are injected so this stays
 * testable without layout.
 */

export const BOXABLE = 'a, button, .tile, [data-boxable]';
export const BUBBLY = '.rb, nav a, [data-bubbly]';

export const boxable = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement && el.matches(BOXABLE) && !el.matches(BUBBLY);

/** 8 directions at radius 11 and 18: how far the cursor reaches out to lock on. */
export const NEAR: readonly (readonly [number, number])[] = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => {
  const a = (i / 8) * 6.283;
  return [
    [Math.cos(a) * 11, Math.sin(a) * 11] as const,
    [Math.cos(a) * 18, Math.sin(a) * 18] as const,
  ];
});

/**
 * Shell chrome that owns the pointer: over it the cursor never holds or reaches
 * out to anything outside its own root, only shows what is really under the pointer.
 */
export const OWN_GROUND = 'header, #topnav, #menuBtn, #menu, #sbar, [data-cursor-own]';

/** Things a click must never be taken away from. */
const INTERACTIVE =
  'a, button, input, select, textarea, label, summary, [role="button"], [tabindex]:not([tabindex="-1"]), [contenteditable]';

/** Under the pointer, these stop the hold and the reach-out from crossing out of their own-ground root. */
const POINTER_OWNERS = `${INTERACTIVE}, ${OWN_GROUND}`;

/** How far the pointer may stray outside the locked frame before it lets go. */
const HOLD = 26;

const labelled = (el: Element | null): HTMLElement | null => {
  const t = el?.closest?.('[data-cursor]');
  return t instanceof HTMLElement ? t : null;
};

/**
 * 1) the `[data-cursor]` item under the pointer, if boxable; 2) the locked item
 * while the pointer is within 26 px of it; 3) anything boxable within ~18 px;
 * 4) the non-boxable `[data-cursor]` item under the pointer (label only), or null.
 * With the pointer on a control or on OWN_GROUND, 2) and 3) only count items in
 * the same own-ground root (none outside one): a tile underneath never holds,
 * rows inside the open menu still do.
 */
export function pickTarget(
  x: number,
  y: number,
  under: Element | null,
  current: HTMLElement | null,
  rectOf: (el: Element) => DOMRect,
  at: (x: number, y: number) => Element | null,
): HTMLElement | null {
  const t = labelled(under);
  if (boxable(t)) return t;
  const owned = !!under?.closest?.(POINTER_OWNERS);
  const root = owned ? (under?.closest(OWN_GROUND) ?? null) : null;
  const reachable = (el: HTMLElement) => !owned || (root !== null && el.closest(OWN_GROUND) === root);
  if (boxable(current) && current.isConnected && reachable(current)) {
    const r = rectOf(current);
    if (x > r.left - HOLD && x < r.right + HOLD && y > r.top - HOLD && y < r.bottom + HOLD) return current;
  }
  for (const [ox, oy] of NEAR) {
    const t2 = labelled(at(x + ox, y + oy));
    if (boxable(t2) && reachable(t2)) return t2;
  }
  return t;
}

/** Bracket padding around the framed item. */
export const framePad = (el: Element, rect: DOMRect): number =>
  el.classList.contains('tile') ? 12 : rect.width < 16 ? 7 : 8;

/** The label plus a random reading, e.g. "open 0.42". */
export const tagText = (label: string, rand: () => number = Math.random): string =>
  `${label} ${(rand() * 0.9 + 0.05).toFixed(2)}`;

export type ClickLike = { isTrusted: boolean; detail: number; target: EventTarget | null };

/**
 * The element a click should be forwarded to, or null to leave it alone. Only a
 * real pointer click (trusted, detail > 0: not keyboard or assistive tech) that
 * lands outside the locked target and on nothing interactive itself.
 */
export function forwardTarget(e: ClickLike, current: HTMLElement | null, off: boolean): HTMLElement | null {
  if (!e.isTrusted || e.detail === 0 || off) return null;
  if (!boxable(current) || !current.isConnected) return null;
  const t = e.target;
  if (t instanceof Node) {
    if (current.contains(t)) return null;
    const el = t instanceof Element ? t : t.parentElement;
    if (el?.closest(INTERACTIVE)) return null;
  }
  return current;
}
