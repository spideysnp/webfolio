/**
 * The hero bubble model: soap bubbles float up through the photo, dodge the cursor,
 * squash softly when they meet, and now and then a small one clings to a big one and
 * rides along. Pure state and maths, no DOM; `rand` is injected so tests are exact.
 * Every number is the mockup's (aero-page-v44.html: spawnBubble, stick, moveBubbles).
 */
import { clamp, vscale } from '../../engine/math';

export { vscale };

/** Smaller bubbles on small windows. */
export const bubScale = (vw: number, vh: number): number => clamp(vscale(vw, vh), 0.5, 1.15);

/** Most a bump pushes two bubbles apart in one frame, px (the rest follows on later frames). */
const PUSH_STEP = 2;
/** How fast a bubble that sticks settles onto its host's surface, per frame. */
const RIDE_EASE = 0.15;

export const HERO_BUBBLES = 36;
const STICK_SMALL = 0.42;
const STICK_SMALL_CHANCE = 0.2;
const PAIR_CHANCE = 0.06;
const MAX_RIDERS = 2;

export type BubbleState = {
  id: number;
  /** Unscaled radius; `r` is base times the window scale. */
  base: number;
  r: number;
  /** Radius the film art was drawn at (equals r after a spawn or rescale). */
  full: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Buoyancy: the upward speed it settles at, px per frame. */
  rise: number;
  ph: number;
  /** Squash from the last bump, and the angle it was bumped from. */
  sq: number;
  ang: number;
  /** Jiggle after a bump or a nearby pop. */
  wob: number;
  host: BubbleState | null;
  relA: number;
  /** A rider's distance from its host's centre, easing toward `relT` (so it settles on, never snaps). */
  relD: number;
  relT: number;
  drift: number;
  /** ms timestamp a rider lets go. */
  until: number;
  gone: boolean;
};

export type World = {
  W: number;
  H: number;
  /** Cursor in hero coordinates, or null when it is off. */
  pointer: { x: number; y: number } | null;
  calm: boolean;
  /** ms. */
  t: number;
  rand: () => number;
};

/** A new bubble: anywhere in the hero (`initial`) or just below its bottom edge. */
export function spawn(id: number, W: number, H: number, k: number, initial: boolean, rand: () => number = Math.random): BubbleState {
  const base = (34 + rand() ** 1.25 * 180) / 2;
  const r = base * k;
  return {
    id, base, r, full: r,
    x: r + rand() * Math.max(1, W - r * 2),
    y: initial ? rand() * H : H + r,
    vx: 0, vy: 0,
    rise: 0.6 + rand() * 0.7,
    ph: rand() * 6,
    sq: 0, ang: 0, wob: 0,
    host: null, relA: 0, relD: 0, relT: 0, drift: 0, until: 0, gone: false,
  };
}

function stick(small: BubbleState, big: BubbleState, depth: number, t: number, rand: () => number): void {
  small.host = big;
  small.relA = Math.atan2(small.y - big.y, small.x - big.x);
  // start where it is and settle onto the surface over a few frames
  small.relD = Math.hypot(small.x - big.x, small.y - big.y);
  small.relT = depth;
  small.drift = (rand() - 0.5) * 0.004;
  small.until = t + 7000 + rand() * 11000;
  small.wob = 1;
  big.wob = Math.max(big.wob, 0.5);
}

const pairKey = (a: BubbleState, c: BubbleState): string => (a.id < c.id ? `${a.id}:${c.id}` : `${c.id}:${a.id}`);

/**
 * One 60 fps step, in place. `touching` holds the pairs in contact right now, so each
 * meeting rolls the stick/join dice once. Calm does nothing at all.
 */
export function step(bubs: BubbleState[], world: World, touching: Set<string>): void {
  if (world.calm) return;
  const { W, H, pointer, t, rand } = world;
  for (const s of bubs) {
    if (s.host && (s.host.gone || t > s.until)) {
      // slips off
      s.vx = s.host.vx + Math.cos(s.relA) * 0.8;
      s.vy = s.host.vy + Math.sin(s.relA) * 0.8;
      s.host = null;
    }
    if (s.host) continue; // riding on its host: placed below
    s.vy += (-s.rise - s.vy) * 0.02;
    s.vx += Math.sin(t / 1300 + s.ph) * 0.012;
    if (pointer) {
      const ddx = s.x - pointer.x, ddy = s.y - pointer.y, d = Math.hypot(ddx, ddy), R = s.r + 130;
      if (d < R) {
        const f = (1 - d / R) * 0.5;
        s.vx += (ddx / (d || 1)) * f;
        s.vy += (ddy / (d || 1)) * f;
      }
    }
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > 3.4) {
      s.vx *= 3.4 / sp;
      s.vy *= 3.4 / sp;
    }
    s.vx *= 0.985;
  }
  for (let i = 0; i < bubs.length; i++) {
    for (let j = i + 1; j < bubs.length; j++) {
      const a = bubs[i], c = bubs[j];
      if (a.host === c || c.host === a || (a.host && a.host === c.host)) continue; // stuck together: they move as one
      const ddx = c.x - a.x, ddy = c.y - a.y, d = Math.hypot(ddx, ddy), min = a.r + c.r, key = pairKey(a, c);
      if (d >= min + 2) {
        touching.delete(key);
        continue;
      }
      if (d < min && d > 0.01) {
        const first = !touching.has(key);
        touching.add(key);
        if (first && !a.host && !c.host && bubs.filter((o) => o.host === (a.r < c.r ? c : a)).length < MAX_RIDERS) {
          // a new meeting: stick, join, or bounce?
          const small = a.r < c.r ? a : c, big = small === a ? c : a, ratio = small.r / big.r;
          if (ratio < STICK_SMALL && rand() < STICK_SMALL_CHANCE) {
            stick(small, big, big.r + small.r * 0.35, t, rand);
            continue;
          }
          if (ratio > 0.6 && rand() < PAIR_CHANCE) {
            stick(small, big, (big.r + small.r) * 0.84, t, rand);
            continue;
          }
        }
        const nx = ddx / d, ny = ddy / d, overlap = min - d, ma = a.r * a.r, mc = c.r * c.r, tot = ma + mc;
        // push apart by at most PUSH_STEP a frame: a deep overlap (one that wrapped in on top of
        // another) eases apart over a few frames instead of jumping
        const push = Math.min(overlap, PUSH_STEP);
        a.x -= nx * push * (mc / tot);
        a.y -= ny * push * (mc / tot);
        c.x += nx * push * (ma / tot);
        c.y += ny * push * (ma / tot);
        const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 1.25;
          a.vx -= nx * imp * (mc / tot);
          a.vy -= ny * imp * (mc / tot);
          c.vx += nx * imp * (ma / tot);
          c.vy += ny * imp * (ma / tot);
        }
        const k = Math.min(0.35, overlap / Math.min(a.r, c.r) + 0.12);
        if (k > a.sq) {
          a.sq = k;
          a.ang = Math.atan2(ny, nx);
        }
        if (k > c.sq) {
          c.sq = k;
          c.ang = Math.atan2(ny, nx);
        }
        if (first) {
          a.wob = Math.max(a.wob, 0.6);
          c.wob = Math.max(c.wob, 0.6);
        }
      }
    }
  }
  for (const s of bubs) {
    if (s.host) continue;
    s.x += s.vx;
    s.y += s.vy;
    if (s.x < s.r) {
      s.x = s.r;
      s.vx = Math.abs(s.vx) * 0.5;
    }
    if (s.x > W - s.r) {
      s.x = W - s.r;
      s.vx = -Math.abs(s.vx) * 0.5;
    }
    if (s.y < -s.r * 2) {
      // left the top: back in at the bottom
      s.y = H + s.r;
      s.x = s.r + rand() * Math.max(1, W - s.r * 2);
      s.vx = s.vy = 0;
    }
  }
  for (const s of bubs) {
    if (s.host) {
      const h = s.host;
      s.relA += s.drift;
      s.relD += (s.relT - s.relD) * RIDE_EASE;
      s.x = h.x + Math.cos(s.relA) * s.relD;
      s.y = h.y + Math.sin(s.relA) * s.relD;
      s.vx = h.vx;
      s.vy = h.vy;
    }
    s.sq *= 0.88;
    s.wob *= 0.95;
  }
}

/** A pop shoves its neighbours within 4 radii away and sets them jiggling. */
export function popImpulse(bubs: BubbleState[], popped: BubbleState): void {
  for (const o of bubs) {
    if (o === popped) continue;
    const ddx = o.x - popped.x, ddy = o.y - popped.y, d = Math.hypot(ddx, ddy);
    if (d < popped.r * 4) {
      const f = (1 - d / (popped.r * 4)) * 3;
      o.vx += (ddx / (d || 1)) * f;
      o.vy += (ddy / (d || 1)) * f;
      o.wob = 1;
    }
  }
}

/** After a resize: every bubble takes its new size, and anything now outside the hero is brought back in. */
export function rescale(bubs: BubbleState[], k: number, W: number, H: number): void {
  for (const s of bubs) {
    const f = s.base * k;
    if (Math.abs(f - s.r) > 0.3) s.r = s.full = f;
    s.x = clamp(s.x, s.r, Math.max(s.r, W - s.r));
    if (s.y > H + s.r * 2) s.y = H + s.r;
  }
}

/** The element transform: position, then the squash along the bump angle plus a never-quite-still wobble (none in calm). */
export function bubbleTransform(s: BubbleState, t: number, calm: boolean): string {
  const jig = calm ? 0 : s.wob * Math.sin(t / 60) * 0.08 + Math.sin(t / 900 + s.ph * 3) * 0.012;
  const deg = s.ang * 57.3;
  return `translate(${s.x - s.r}px, ${s.y - s.r}px) rotate(${deg}deg) scale(${1 - s.sq * 0.45 + jig}, ${1 + s.sq * 0.25 - jig}) rotate(${-deg}deg)`;
}
