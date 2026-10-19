/**
 * Canvas helpers: a DPR capped at 1.5 (re-read on every call so a resize or
 * zoom picks it up), backing-store sizing, and a cache of pre-painted sprites
 * that are stamped with drawImage instead of rebuilding gradients every frame.
 */

const MAX_DPR = 1.5;

export const canvasDPR = (): number => Math.min(MAX_DPR, window.devicePixelRatio || 1);

/** Size `cv` to `w × h` CSS px with a DPR-scaled backing store; returns its 2D context. */
export function sizeCanvas(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const dpr = canvasDPR();
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  cv.style.width = `${w}px`;
  cv.style.height = `${h}px`;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

const sprites = new Map<string, HTMLCanvasElement>();

/** A `size × size` offscreen canvas painted once by `paint`, then cached by `key`. */
export function sprite(
  key: string,
  size: number,
  paint: (g: CanvasRenderingContext2D, size: number) => void,
): HTMLCanvasElement {
  const cached = sprites.get(key);
  if (cached) return cached;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  paint(cv.getContext('2d') as CanvasRenderingContext2D, size);
  sprites.set(key, cv);
  return cv;
}

/** Test hook: empty the sprite cache. */
export function __resetForTests(): void {
  sprites.clear();
}
