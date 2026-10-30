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
  { x: 0, w: 0.058, h: 0.363 },
  { x: 0.063, w: 0.075, h: 0.177 },
  { x: 0.154, w: 0.042, h: 0.214 },
  { x: 0.21, w: 0.036, h: 0.314 },
  { x: 0.265, w: 0.048, h: 0.173 },
  { x: 0.364, w: 0.054, h: 0.103 },
  { x: 0.5, w: 0.046, h: 0.081 },
  { x: 0.588, w: 0.077, h: 0.14 },
  { x: 0.714, w: 0.03, h: 0.207 },
  { x: 0.789, w: 0.044, h: 0.377 },
  { x: 0.875, w: 0.104, h: 0.288 },
  { x: 0.979, w: 0.03, h: 0.214 },
];

/** Glowing rings, in 1600x900 scene units. */
export const RINGS: Ring[] = [
  { x: 624, y: 18, r: 67 },
  { x: 448, y: 171, r: 56 },
  { x: 1024, y: 198, r: 80 },
  { x: 288, y: 189, r: 40 },
];

export const W = 1600;
export const H = 900;
export const HORIZON = 400;
