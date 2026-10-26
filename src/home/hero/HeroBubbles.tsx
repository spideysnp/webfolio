/**
 * The hero's floating soap bubbles. `#bubbleZone` is filled with `.rb` elements
 * made by hand (no per-frame React state): one frame task steps the model and
 * writes transforms. A press tears a bubble open from the touch point, with a
 * mist ring and flying droplets, shoves its neighbours, pops, and a new bubble
 * rises 1.4 s later. Calm: placed once (de-overlapped), never moved again.
 */
import { useEffect, useRef } from 'react';
import { isCalm } from '../../engine/calm';
import { addFrameTask } from '../../engine/loop';
import { layout } from '../../engine/layout';
import { popSfx } from '../../engine/sfx';
import { pageHidden } from '../../shell/shellState';
import { bubScale, bubbleTransform, HERO_BUBBLES, popImpulse, rescale, spawn, step, type BubbleState } from './bubbleModel';

const FRAME_MS = 1000 / 60;
const TEAR_MS = 90;
const MIST_MS = 380;
const RESPAWN_MS = 1400;

export default function HeroBubbles() {
  const zoneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;
    const hero = zone.parentElement ?? zone;

    let W = hero.clientWidth, H = hero.clientHeight, k = bubScale(layout.vw || window.innerWidth, layout.vh || window.innerHeight);
    let bubs: BubbleState[] = [];
    const els = new Map<BubbleState, HTMLElement>();
    const last = new Map<BubbleState, string>();
    const touching = new Set<string>();
    let nextId = 0;
    /** Every timer and effect frame task still pending; cleared on unmount. */
    const pending = new Set<() => void>();
    let client: { x: number; y: number } | null = null;
    let pointer: { x: number; y: number } | null = null;

    const place = (s: BubbleState, t: number) => {
      const tf = bubbleTransform(s, t, isCalm());
      if (last.get(s) === tf) return;
      last.set(s, tf);
      els.get(s)!.style.transform = tf;
    };
    const size = (s: BubbleState) => {
      const el = els.get(s)!;
      el.style.width = el.style.height = `${s.r * 2}px`;
    };

    const later = (fn: () => void, ms: number) => {
      const stop = () => {
        clearTimeout(id);
        pending.delete(stop);
      };
      const id = setTimeout(() => {
        pending.delete(stop);
        fn();
      }, ms);
      pending.add(stop);
    };
    /** A frame task that ends itself when `fn` returns true. */
    const frames = (fn: (t: number) => boolean) => {
      const off = addFrameTask({
        write: (t) => {
          if (fn(t)) stop();
        },
      });
      const stop = () => {
        off();
        pending.delete(stop);
      };
      pending.add(stop);
    };

    const spawnBubble = (initial: boolean) => {
      const s = spawn(++nextId, W, H, k, initial);
      const el = document.createElement('div');
      el.className = 'rb';
      el.dataset.cursor = 'pop';
      el.style.setProperty('--fd', `${(-Math.random() * 14).toFixed(2)}s`);
      els.set(s, el);
      size(s);
      el.addEventListener('pointerdown', (e) => {
        const rc = el.getBoundingClientRect();
        pop(s, e.clientX - rc.left, e.clientY - rc.top);
      });
      zone.appendChild(el);
      bubs.push(s);
      place(s, 0);
    };

    const pop = (s: BubbleState, hitX: number, hitY: number) => {
      if (s.gone) return;
      s.gone = true;
      popSfx();
      const el = els.get(s)!;
      const { x: cx, y: cy, r, full } = s;
      el.classList.add('popping');
      // the film tears open from where it was touched: a hole races across the bubble
      el.style.setProperty('--hx', `${hitX}px`);
      el.style.setProperty('--hy', `${hitY}px`);
      let t0: number | undefined;
      frames((t) => {
        t0 ??= t;
        const p = Math.min(1, (t - t0) / TEAR_MS);
        el.style.setProperty('--hr', `${p * full * 3}px`);
        if (p < 1) return false;
        el.remove();
        return true;
      });
      // a faint shimmer where the film was
      const mist = document.createElement('div');
      mist.className = 'mist';
      Object.assign(mist.style, { left: `${cx}px`, top: `${cy}px`, width: `${r * 2}px`, height: `${r * 2}px` });
      zone.appendChild(mist);
      later(() => mist.remove(), MIST_MS);
      // the film snaps back into droplets thrown off the rim, mostly away from the tear
      const gk = r / full, ox0 = cx + (hitX - full) * gk, oy0 = cy + (hitY - full) * gk;
      const away = Math.atan2(cy - oy0, cx - ox0), n = Math.round(14 + r * 0.35);
      for (let i = 0; i < n; i++) {
        const rimA = away + (Math.random() - 0.5) * Math.PI * 1.6;
        const d = document.createElement('div');
        d.className = 'drop';
        const sz = 2 + Math.random() * 3;
        d.style.width = d.style.height = `${sz}px`;
        zone.appendChild(d);
        const sp = 1.5 + Math.random() * 3.5, L = 26 + Math.random() * 18;
        let x = cx + Math.cos(rimA) * r, y = cy + Math.sin(rimA) * r;
        let vx = Math.cos(rimA) * sp, vy = Math.sin(rimA) * sp - 0.8, life = 0;
        frames(() => {
          life++;
          vy += 0.16;
          vx *= 0.98;
          x += vx;
          y += vy;
          d.style.transform = `translate(${x}px, ${y}px)`;
          d.style.opacity = String(1 - life / L);
          if (life < L) return false;
          d.remove();
          return true;
        });
      }
      popImpulse(bubs, s);
      bubs = bubs.filter((o) => o !== s);
      els.delete(s);
      last.delete(s);
      later(() => spawnBubble(isCalm()), RESPAWN_MS); // calm bubbles never move: a new one appears in place
    };

    for (let i = 0; i < HERO_BUBBLES; i++) spawnBubble(true);
    // One step with the cursor off pulls the first placement apart; calm gets only this one.
    step(bubs, { W, H, pointer: null, calm: false, t: 0, rand: Math.random }, touching);
    for (const s of bubs) place(s, 0);

    const onMove = (e: PointerEvent) => {
      client = { x: e.clientX, y: e.clientY };
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') client = null;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onLeave, { passive: true });
    window.addEventListener('pointercancel', onLeave, { passive: true });

    const offResize = layout.onResize(() => {
      W = hero.clientWidth;
      H = hero.clientHeight;
      k = bubScale(layout.vw, layout.vh);
      rescale(bubs, k, W, H);
      for (const s of bubs) {
        size(s);
        place(s, 0); // calm bubbles get no frames: they follow the new size here
      }
    });

    const active = () => !pageHidden() && layout.inView('hero');
    const offFrame = addFrameTask({
      read: () => {
        if (!active() || isCalm()) return;
        if (client && !document.documentElement.classList.contains('cur-off')) {
          const rc = hero.getBoundingClientRect();
          pointer = { x: client.x - rc.left, y: client.y - rc.top };
        } else pointer = null;
      },
      write: (t, dt) => {
        if (!active() || isCalm()) return;
        const sub = Math.min(2, Math.max(1, Math.round(dt / FRAME_MS)));
        for (let i = 0; i < sub; i++) step(bubs, { W, H, pointer, calm: false, t, rand: Math.random }, touching);
        for (const s of bubs) place(s, t);
      },
    });

    return () => {
      offFrame();
      offResize();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onLeave);
      window.removeEventListener('pointercancel', onLeave);
      for (const stop of [...pending]) stop();
      zone.replaceChildren();
    };
  }, []);

  return <div id="bubbleZone" ref={zoneRef} aria-hidden="true" />;
}
