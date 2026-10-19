/** Aero scrollbar geometry (pure). */

/** The id the scrollbar's `aria-controls` points at: the page content wrapper in Shell. */
export const PAGE_CONTENT_ID = 'page';

export type ThumbGeometry = { h: number; y: number; fill: number };

/**
 * Knob height and offset in a track of `track` px, plus the green fill that
 * runs down to the knob's middle. Null when the page doesn't scroll or there
 * is no track (the scrollbar hides).
 */
export function thumbGeometry(docH: number, vh: number, sy: number, track: number): ThumbGeometry | null {
  if (docH <= vh + 1 || track <= 0) return null;
  const h = Math.max(44, (track * vh) / docH);
  const y = (track - h) * (sy / (docH - vh));
  return { h, y, fill: Math.max(0, y + h / 2 - 1) };
}
