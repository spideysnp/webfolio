/**
 * The one shared requestAnimationFrame loop. Each frame: write `layout.sy`,
 * run every task's read (DOM reads only), then every task's write (DOM writes
 * only), so reads never interleave with writes and force layout. Writes get
 * `dt`, the ms since the previous frame: 16.7 on the first frame after the
 * loop (re)starts, clamped to 0–100 so a stalled tab doesn't jump.
 */
import { layout } from './layout';

export type FrameTask = { read?: () => void; write: (t: number, dt: number) => void };

const FIRST_DT = 16.7;
const MAX_DT = 100;

const tasks = new Set<FrameTask>();
let rafId = 0;
let running = false;
let lastT: number | undefined;

function frame(t: number) {
  running = false;
  if (tasks.size === 0) {
    lastT = undefined;
    return;
  }
  const dt = lastT === undefined ? FIRST_DT : Math.min(MAX_DT, Math.max(0, t - lastT));
  lastT = t;
  layout.sy = window.scrollY;
  const snapshot = [...tasks];
  // Each task is isolated: one that throws is reported and the shared loop keeps running.
  for (const task of snapshot) {
    if (!task.read || !tasks.has(task)) continue;
    try {
      task.read();
    } catch (err) {
      console.error('[engine/loop] frame task read failed', err);
    }
  }
  for (const task of snapshot) {
    if (!tasks.has(task)) continue;
    try {
      task.write(t, dt);
    } catch (err) {
      console.error('[engine/loop] frame task write failed', err);
    }
  }
  if (tasks.size > 0) request();
  else lastT = undefined;
}

function request() {
  if (running) return;
  running = true;
  rafId = requestAnimationFrame(frame);
}

export function addFrameTask(task: FrameTask): () => void {
  // Wrap so the same task object can be added twice and removed independently.
  const entry: FrameTask = { read: task.read, write: task.write };
  tasks.add(entry);
  request();
  return () => {
    tasks.delete(entry);
    if (tasks.size === 0) {
      lastT = undefined;
      if (running) cancelAnimationFrame(rafId);
      running = false;
    }
  };
}

/** Test hook: drop all tasks and any pending frame. */
export function __resetForTests(): void {
  tasks.clear();
  if (running) cancelAnimationFrame(rafId);
  running = false;
  lastT = undefined;
}
