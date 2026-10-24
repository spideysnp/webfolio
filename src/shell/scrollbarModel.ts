/** Aero scrollbar geometry (pure). */

/** The id the scrollbar's `aria-controls` points at: the page content wrapper in Shell. */
export const PAGE_CONTENT_ID = 'page';

/** Height of the arrow cap at the foot of the bar; the knob's track is the bar above it. */
export const ARROW_CAP = 26;

/** How far one arrow click scrolls: 0.6 of the window. */
export const arrowStep = (vh: number): number => Math.round(vh * 0.6);

export type ThumbGeometry = { h: number; y: number; fill: number };

/**
 * Knob height and offset in a track of `track` px (the bar minus the arrow
 * cap), plus `fill`: the distance down to the knob's middle. Null when the page doesn't scroll or there
 * is no track (the scrollbar hides).
 */
export function thumbGeometry(docH: number, vh: number, sy: number, track: number): ThumbGeometry | null {
  if (docH <= vh + 1 || track <= 0) return null;
  const h = Math.max(44, (track * vh) / docH);
  const y = (track - h) * (sy / (docH - vh));
  return { h, y, fill: Math.max(0, y + h / 2 - 1) };
}
