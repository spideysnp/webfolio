/** The Contact visualizer's numbers (v44 `drawViz`): pure, so the drawing in Listen stays thin. */

export const SPOKES = 64;

/** Before play (or in calm): a slow shimmer, or flat at 40. */
export function idleLevels(t: number, calm: boolean, out: Uint8Array): void {
  for (let i = 0; i < out.length; i++) out[i] = calm ? 40 : 46 + 30 * Math.sin(t / 700 + i * 0.35);
}

/** 0..1: the mean of bins 1–6. */
export function bassOf(freq: Uint8Array): number {
  let s = 0;
  for (let i = 1; i < 7; i++) s += freq[i];
  return s / (6 * 255);
}

/** 0..1: spoke `i`'s level. */
export const spokeLevel = (freq: Uint8Array, i: number): number => freq[Math.floor(i * 1.6) + 1] / 255;

/** Bubbles rise off the orb on a strong beat that is still rising. */
export const shouldSpawn = (bass: number, lastBass: number, count: number, playing: boolean, calm: boolean): boolean =>
  !calm && playing && bass > 0.55 && bass - lastBass > 0.04 && count < 60;
