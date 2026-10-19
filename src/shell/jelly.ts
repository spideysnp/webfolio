/**
 * Nav pill "jelly" math (pure). The pill element is 100 px wide and scaled to the link width;
 * it stretches along its motion and squashes top-to-bottom, like a soap bubble sliding on glass.
 * Values from the mockup's NAV section (per-frame spring k .04 / damping .74, stretch |vx|/70 px per frame).
 */
import { clamp } from '../engine/math';

/** The pill element's layout width; the transform scales it to the target width. */
export const PILL_BASE_W = 100;

/** The mockup's per-frame spring (k 0.04, damping 0.74) expressed for Motion at 60 fps. */
export const PILL_SPRING = { stiffness: 144, damping: 18, mass: 1 };

/** Squish given by a click; it decays ×0.93 per 60 fps frame (≈ exp(-4.35·s)). */
export const SQUISH_START = 0.45;
const SQUISH_RATE = -60 * Math.log(0.93); // ≈ 4.35 per second
/** The mockup drops the squish once it is under 0.01: ≈ 0.875 s. */
export const SQUISH_DURATION = Math.log(SQUISH_START / 0.01) / SQUISH_RATE;

/** Squish `s` seconds after a click. */
export const squishAt = (s: number): number => SQUISH_START * Math.exp(-SQUISH_RATE * s);

/** Motion easing (progress 0→1 over SQUISH_DURATION) that reproduces squishAt and lands exactly on 0. */
export function squishEase(t: number): number {
  const a = SQUISH_RATE * SQUISH_DURATION;
  return (1 - Math.exp(-a * t)) / (1 - Math.exp(-a));
}

/** Horizontal stretch from the pill's velocity in px/s: min(0.18, |vx| / 4200). */
export const pillStretch = (vxPxPerSec: number): number => Math.min(0.18, Math.abs(vxPxPerSec) / 4200);

/** Scale for the 100 px pill drawn `w` wide with the given stretch and squish. */
export function pillScale(w: number, stretch: number, squish: number): { sx: number; sy: number } {
  return {
    sx: (w / PILL_BASE_W) * (1 + stretch) * (1 - squish * 0.12),
    sy: (1 - stretch * 0.45) * (1 - squish * 0.2),
  };
}

/** The full transform for a pill whose left edge is at `x` and width is `w`. */
export function pillTransform(x: number, w: number, stretch: number, squish: number): string {
  const { sx, sy } = pillScale(w, stretch, squish);
  return `translateX(${x + w / 2 - PILL_BASE_W / 2}px) scale(${sx}, ${sy})`;
}

/** Hover bubble target: the nearest link's width, centred on the pointer, kept inside the links. */
export function hoverTarget(pointerX: number, links: { left: number; width: number }[]): { x: number; w: number } {
  if (links.length === 0) return { x: 0, w: 0 };
  const dist = (l: { left: number; width: number }) => Math.abs(l.left + l.width / 2 - pointerX);
  const near = links.reduce((best, l) => (dist(l) < dist(best) ? l : best), links[0]);
  const first = links[0];
  const last = links[links.length - 1];
  const w = near.width;
  return { x: clamp(pointerX - w / 2, first.left, last.left + last.width - w), w };
}
