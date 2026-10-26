/** Scene geometry read off background2 (left to right). x, w are fractions of the width; h of the height. */
export interface Tower {
  x: number;
  w: number;
  h: number;
}
export interface Ring {
  x: number;
  y: number;
  r: number;
}

export const TOWERS: Tower[] = [
  { x: 0.0, w: 0.058, h: 0.47 },
  { x: 0.064, w: 0.075, h: 0.275 },
  { x: 0.155, w: 0.042, h: 0.315 },
  { x: 0.21, w: 0.04, h: 0.43 },
  { x: 0.267, w: 0.047, h: 0.275 },
  { x: 0.33, w: 0.045, h: 0.2 },
  { x: 0.364, w: 0.055, h: 0.18 },
  { x: 0.5, w: 0.046, h: 0.18 },
  { x: 0.587, w: 0.08, h: 0.245 },
  { x: 0.714, w: 0.04, h: 0.31 },
  { x: 0.788, w: 0.046, h: 0.48 },
  { x: 0.875, w: 0.106, h: 0.39 },
  { x: 0.9, w: 0.045, h: 0.2 },
  { x: 0.96, w: 0.04, h: 0.335 },
];

/** Glowing rings, in 1600x900 scene units. */
export const RINGS: Ring[] = [
  { x: 620, y: 20, r: 70 },
  { x: 445, y: 180, r: 62 },
  { x: 1020, y: 200, r: 82 },
  { x: 40, y: 90, r: 120 },
];

export const W = 1600;
export const H = 900;
export const HORIZON = 414;
