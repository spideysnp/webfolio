/**
 * The framed cursor (mockup "CURSOR"): four corner brackets that grow to wrap
 * whatever clickable thing the pointer is on (or within ~18 px of), a bubble
 * dot that moves freely inside, and a small label tag. Only on hover-capable
 * fine pointers and never in calm mode; otherwise the native cursor stays.
 * Pointer moves only pick the target; a frame task does the easing and writes
 * transforms, so nothing re-renders per frame.
 */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useCalm } from '../engine/calm';
import { addFrameTask } from '../engine/loop';
import { lerp } from '../engine/math';
import { boxable, framePad, pickTarget, tagText } from './cursorTarget';
import { useShell } from './shellState';

const FINE = '(hover: hover) and (pointer: fine)';
const SIZE = 34;
/** The mockup's lerp factors are per 60 Hz frame; scale them by dt so faster screens don't snap harder. */
const ease = (k: number, dt: number) => 1 - (1 - k) ** (dt / 16.7);

function subscribeFine(cb: () => void) {
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(FINE) : undefined;
  mq?.addEventListener?.('change', cb);
  return () => mq?.removeEventListener?.('change', cb);
}
const fineNow = () => (typeof window.matchMedia === 'function' ? window.matchMedia(FINE).matches : false);

export default function Cursor() {
  const fine = useSyncExternalStore(subscribeFine, fineNow, () => false);
  const calm = useCalm();
  if (!fine || calm) return null;
  return <CursorLayer />;
}

function CursorLayer() {
  const { menuOpen } = useShell();
  const boxRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const box = boxRef.current!, dot = dotRef.current!, tag = tagRef.current!;
    let target: HTMLElement | null = null;
    let off = true;
    let mx = -999, my = -999, bx = 0, by = 0, bw = SIZE, bh = SIZE, dx = 0, dy = 0;
    let rect: DOMRect | null = null;
    let framed = false;
    const last = { w: '', h: '', box: '', dot: '', tag: '' };

    const setOff = (v: boolean) => {
      off = v;
      root.classList.toggle('cur-off', v);
    };
    root.classList.add('has-cursor');
    setOff(true);

    const rectOf = (el: Element) => el.getBoundingClientRect();
    const at = (x: number, y: number) => document.elementFromPoint?.(x, y) ?? null;

    const onMove = (e: PointerEvent) => {
      if (off) {
        setOff(false);
        bx = dx = e.clientX;
        by = dy = e.clientY;
      }
      mx = e.clientX;
      my = e.clientY;
      const t = pickTarget(mx, my, e.target instanceof Element ? e.target : null, target, rectOf, at);
      if (t === target) return;
      target = t;
      if (t) {
        tag.textContent = tagText(t.dataset.cursor ?? '');
        tag.classList.add('show');
      } else tag.classList.remove('show');
    };
    // The mouse left the window, or the window lost focus: hide until it moves again.
    const onOut = (e: PointerEvent) => {
      if (!e.relatedTarget) setOff(true);
    };
    const onBlur = () => setOff(true);
    // Clicking while locked onto something (but just outside it) clicks that thing.
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted || off || !boxable(target) || !target.isConnected) return;
      if (e.target instanceof Node && target.contains(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      target.click();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onOut);
    window.addEventListener('blur', onBlur);
    window.addEventListener('click', onClick, true);

    const offTask = addFrameTask({
      read: () => {
        framed = !off && boxable(target) && target.isConnected;
        rect = framed ? target!.getBoundingClientRect() : null;
      },
      write: (_t, dt) => {
        let tx = mx, ty = my, tw = SIZE, th = SIZE;
        const tile = framed && target!.classList.contains('tile');
        if (framed && rect) {
          const pad = framePad(target!, rect);
          tw = rect.width + pad * 2;
          th = rect.height + pad * 2;
          tx = rect.left + rect.width / 2;
          ty = rect.top + rect.height / 2;
        }
        const kb = ease(framed ? 0.22 : 0.35, dt), ks = ease(0.22, dt), kd = ease(framed ? 0.3 : 0.09, dt);
        bx = lerp(bx, tx, kb);
        by = lerp(by, ty, kb);
        bw = lerp(bw, tw, ks);
        bh = lerp(bh, th, ks);
        dx = lerp(dx, mx, kd);
        dy = lerp(dy, my, kd);
        // The label sits on the frame's top-left corner, except on tiles where it rides beside the pointer.
        let gx: number, gy: number;
        if (framed && !tile) {
          gx = bx - bw / 2;
          gy = by - bh / 2 - 24;
        } else {
          gx = (framed ? dx : bx) + 22;
          gy = (framed ? dy : by) + 18;
        }
        const w = `${bw}px`, h = `${bh}px`;
        const bt = `translate(${bx - bw / 2}px, ${by - bh / 2}px)`;
        const dtf = `translate(${dx}px, ${dy}px)`;
        const gt = `translate(${gx}px, ${gy}px)`;
        if (w !== last.w) box.style.width = last.w = w;
        if (h !== last.h) box.style.height = last.h = h;
        if (bt !== last.box) box.style.transform = last.box = bt;
        if (dtf !== last.dot) dot.style.transform = last.dot = dtf;
        if (gt !== last.tag) tag.style.transform = last.tag = gt;
      },
    });

    return () => {
      offTask();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerout', onOut);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('click', onClick, true);
      root.classList.remove('has-cursor', 'cur-off');
    };
  }, []);

  return (
    <div className={menuOpen ? 'cur-root menu-open' : 'cur-root'} aria-hidden="true">
      <div className="cur-box" ref={boxRef}>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="cur-dot" ref={dotRef} />
      <div className="cur-tag" ref={tagRef} />
    </div>
  );
}
