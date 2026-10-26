/**
 * The liquid-metal title's pure model: a round gap the pointer parts in the
 * letters (it opens under the pointer and flows shut when it leaves). Rates are
 * per 16.7 ms frame and scale with `dt`.
 */
export type Hole = { x: number; y: number; r: number };

/** Gap radius in px at vscale 1. */
export const HOLE_R = 34;

const FRAME_MS = 16.7;
const OPEN = 0.18;
const FOLLOW = 0.25;
const CLOSE = 0.22;
const SNAP = 0.3;

/** The fraction of the way covered in `dt` ms at `rate` per frame. */
const ease = (rate: number, dt: number) => 1 - (1 - rate) ** (dt / FRAME_MS);

export function stepHole(h: Hole, target: { x: number; y: number } | null, R: number, dt: number): Hole {
  if (!target) {
    const r = h.r - h.r * ease(CLOSE, dt);
    return { x: h.x, y: h.y, r: r < SNAP ? 0 : r };
  }
  // a closed gap opens where the pointer is instead of sliding over from where it last shut
  if (h.r === 0) return { x: target.x, y: target.y, r: R * ease(OPEN, dt) };
  const f = ease(FOLLOW, dt);
  return { x: h.x + (target.x - h.x) * f, y: h.y + (target.y - h.y) * f, r: h.r + (R - h.r) * ease(OPEN, dt) };
}

export const holeActive = (h: Hole): boolean => h.r > 0;

/**
 * Droplets: the metal the gap pushes aside. They bud off the edge of the gap (only where
 * there is metal), spread out away from the pointer and from each other, and when the
 * pointer leaves they flow back to where they came from, sink in and are gone. Same
 * metal, so in the renderer they melt into each other and into the letters like liquid.
 */
export type Drop = { x: number; y: number; hx: number; hy: number; vx: number; vy: number; r: number };

export const MAX_DROPS = 16;
/** Spawn a new ring of droplets every time the pointer travels this far (× R) over metal. */
const SPAWN_EVERY = 0.45;
/** Droplets spread out to about this many R from the pointer. */
const PUSH_REACH = 2.8;

export type DropState = { drops: Drop[]; travel: number; last: { x: number; y: number } | null };
export const newDrops = (): DropState => ({ drops: [], travel: 0, last: null });

/**
 * One step. `pointer` is null when nobody is touching the title; `hole` is the gap; `metalAt`
 * says how much metal is at a point (the letters' outline field, 0–1, metal above 0.5).
 */
export function stepDrops(
  st: DropState,
  pointer: { x: number; y: number } | null,
  hole: Hole,
  R: number,
  dt: number,
  metalAt: (x: number, y: number) => number,
  rand: () => number = Math.random,
): void {
  const k = dt / FRAME_MS;
  // bud off a ring of droplets as the opening gap moves over the metal
  if (pointer && hole.r > R * 0.5) {
    st.travel += st.last ? Math.hypot(pointer.x - st.last.x, pointer.y - st.last.y) : R * SPAWN_EVERY;
    st.last = { x: pointer.x, y: pointer.y };
    if (st.travel >= R * SPAWN_EVERY) {
      st.travel = 0;
      const n = 4, a0 = rand() * Math.PI * 2;
      for (let i = 0; i < n && st.drops.length < MAX_DROPS; i++) {
        const a = a0 + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.6;
        const x = pointer.x + Math.cos(a) * R * 0.8, y = pointer.y + Math.sin(a) * R * 0.8;
        if (metalAt(x, y) < 0.5) continue;
        const sp = R * (0.07 + rand() * 0.05);
        st.drops.push({ x, y, hx: x, hy: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: R * (0.22 + rand() * 0.18) });
      }
    }
  } else st.last = null;

  for (const d of st.drops) {
    if (pointer) {
      // pushed away from the pointer, a weak pull home keeps them from drifting off
      const dx = d.x - pointer.x, dy = d.y - pointer.y, dist = Math.hypot(dx, dy) || 1, reach = R * PUSH_REACH;
      if (dist < reach) {
        const f = (1 - dist / reach) * R * 0.035 * k;
        d.vx += (dx / dist) * f;
        d.vy += (dy / dist) * f;
      }
      d.vx += (d.hx - d.x) * 0.003 * k;
      d.vy += (d.hy - d.y) * 0.003 * k;
    } else {
      // flowing back home, quickly
      d.vx += (d.hx - d.x) * 0.14 * k;
      d.vy += (d.hy - d.y) * 0.14 * k;
    }
  }
  // while the pointer is there they keep a little apart from each other (not on the way home,
  // or two with the same home would hold each other off it)
  for (let i = 0; pointer && i < st.drops.length; i++) {
    for (let j = i + 1; j < st.drops.length; j++) {
      const a = st.drops[i], b = st.drops[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
      const min = (a.r + b.r) * 1.2;
      if (dist < min) {
        const f = ((min - dist) / min) * 0.4 * k;
        a.vx -= (dx / dist) * f;
        a.vy -= (dy / dist) * f;
        b.vx += (dx / dist) * f;
        b.vy += (dy / dist) * f;
      }
    }
  }
  const damp = (pointer ? 0.88 : 0.74) ** k;
  for (const d of st.drops) {
    d.vx *= damp;
    d.vy *= damp;
    d.x += d.vx * k;
    d.y += d.vy * k;
  }
  // nobody touching: they shrink as they fly home, melting back into the metal they came from, and
  // are all gone by the time the gap has shut, so the letters end up exactly as they were
  if (!pointer) {
    for (const d of st.drops) d.r *= 0.9 ** k;
    st.drops = hole.r === 0 ? [] : st.drops.filter((d) => d.r > 0.5);
  }
}
