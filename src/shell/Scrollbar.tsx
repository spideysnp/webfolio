/**
 * The Aero scrollbar: glass track, green fill down to the knob's middle, a
 * silver knob with green end caps. A frame task writes the knob and fill only
 * when they change; the track's own height is read on layout changes only.
 */
import { useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { layout } from '../engine/layout';
import { addFrameTask } from '../engine/loop';
import { clamp } from '../engine/math';
import { glideTo, setScrollbarHeld } from './scroll';
import { PAGE_CONTENT_ID, thumbGeometry } from './scrollbarModel';

/** Live elements, for the menu's scrollbar ↔ page-map flight (Task 6). */
// oxlint-disable-next-line react/only-export-components -- a shared ref object, not state; Fast Refresh of this one file is not worth a second module.
export const sbarRefs = {
  bar: { current: null as HTMLDivElement | null },
  fill: { current: null as HTMLDivElement | null },
  thumb: { current: null as HTMLDivElement | null },
};

// Callback refs keep the shared ref objects in step with mount and unmount.
const setBar = (el: HTMLDivElement | null) => {
  sbarRefs.bar.current = el;
};
const setFill = (el: HTMLDivElement | null) => {
  sbarRefs.fill.current = el;
};
const setThumb = (el: HTMLDivElement | null) => {
  sbarRefs.thumb.current = el;
};

type Drawn = { hidden: boolean; h: number; y: number; fill: number; now: number };

const vh = () => layout.vh || window.innerHeight;
const scrollMax = () => Math.max(0, layout.docH - vh());

export default function Scrollbar() {
  const { pathname } = useLocation();
  // The grid only (trailing slash too); a project page scrolls like any other.
  const onProjects = matchPath({ path: '/projects', end: true }, pathname) !== null;
  const projectsRef = useRef(onProjects);
  const track = useRef(0);
  const drawn = useRef<Drawn>({ hidden: false, h: -1, y: -1, fill: -1, now: -1 });
  const drag = useRef<{ y: number; s: number } | null>(null);

  // Reads only refs, so any render's copy is current; called from effects and the frame task.
  const drawNow = () => {
    const bar = sbarRefs.bar.current, fill = sbarRefs.fill.current, thumb = sbarRefs.thumb.current;
    if (!bar || !fill || !thumb) return;
    const d = drawn.current;
    const g = projectsRef.current ? null : thumbGeometry(layout.docH, vh(), layout.sy, track.current);
    const hide = g === null;
    if (hide !== d.hidden) {
      d.hidden = hide;
      bar.hidden = hide;
    }
    if (!g) return;
    if (g.h !== d.h) {
      d.h = g.h;
      thumb.style.height = `${g.h}px`;
    }
    if (g.y !== d.y) {
      d.y = g.y;
      thumb.style.transform = `translateY(${g.y}px)`;
    }
    if (g.fill !== d.fill) {
      d.fill = g.fill;
      fill.style.height = `${g.fill}px`;
    }
    const v = clamp(Math.round((100 * layout.sy) / (layout.docH - vh())), 0, 100);
    if (v !== d.now) {
      d.now = v;
      bar.setAttribute('aria-valuenow', String(v));
    }
  };

  // Track height: read on mount and on layout changes, never per frame. A hidden
  // bar has no height, so it is shown for the read and restored.
  useLayoutEffect(() => {
    const measureTrack = () => {
      const bar = sbarRefs.bar.current;
      if (!bar) return;
      const wasHidden = bar.hidden;
      if (wasHidden) bar.hidden = false;
      track.current = bar.clientHeight;
      if (wasHidden) bar.hidden = true;
      drawNow();
    };
    const offChange = layout.onLayoutChange(measureTrack);
    // Live while resizing too (every frame), so the knob can't overrun a shrinking track.
    const offResize = layout.onResize(measureTrack);
    measureTrack();
    const offTask = addFrameTask({ write: () => drawNow() });
    return () => {
      offTask();
      offResize();
      offChange();
    };
  }, []);

  // A route change shows or hides the bar at once, not a frame later.
  useLayoutEffect(() => {
    projectsRef.current = onProjects;
    drawNow();
  }, [onProjects]);

  // Held while any pointer is down on it; released anywhere.
  useLayoutEffect(() => {
    const release = () => {
      drag.current = null;
      sbarRefs.bar.current?.classList.remove('held');
      setScrollbarHeld(false);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      setScrollbarHeld(false);
    };
  }, []);

  const hold = () => {
    sbarRefs.bar.current?.classList.add('held');
    setScrollbarHeld(true);
  };

  // Clicking the track glides so that point is centred.
  const onBarDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    hold();
    const r = e.currentTarget.getBoundingClientRect();
    if (r.height <= 0) return;
    const to = ((e.clientY - r.top) / r.height) * scrollMax() - vh() / 2;
    glideTo(clamp(to, 0, scrollMax()), 'key');
  };

  const onThumbDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation(); // not a track click
    if (e.button !== 0) return;
    hold();
    drag.current = { y: e.clientY, s: window.scrollY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onThumbMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const room = track.current - drawn.current.h;
    if (!d || room <= 0) return;
    glideTo(clamp(d.s + ((e.clientY - d.y) * scrollMax()) / room, 0, scrollMax()), 'jump');
  };
  const onThumbUp = () => {
    drag.current = null;
  };

  return (
    <div
      id="sbar"
      ref={setBar}
      data-testid="sbar"
      data-cursor="scroll"
      role="scrollbar"
      aria-controls={PAGE_CONTENT_ID}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      onPointerDown={onBarDown}
    >
      <div id="sfill" ref={setFill} />
      <div
        id="sthumb"
        ref={setThumb}
        onPointerDown={onThumbDown}
        onPointerMove={onThumbMove}
        onPointerUp={onThumbUp}
        onPointerCancel={onThumbUp}
      />
    </div>
  );
}
