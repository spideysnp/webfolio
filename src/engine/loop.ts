/**
 * The one shared requestAnimationFrame loop. Each frame: write `layout.sy`,
 * run every task's read (DOM reads only), then every task's write (DOM writes
 * only), so reads never interleave with writes and force layout.
 */
import { layout } from './layout';

export type FrameTask = { read?: () => void; write: (t: number) => void };

const tasks = new Set<FrameTask>();
let rafId = 0;
let running = false;

function frame(t: number) {
  running = false;
  if (tasks.size === 0) return;
  layout.sy = window.scrollY;
  const snapshot = [...tasks];
  for (const task of snapshot) task.read?.();
  for (const task of snapshot) if (tasks.has(task)) task.write(t);
  if (tasks.size > 0) request();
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
    if (tasks.size === 0 && running) {
      cancelAnimationFrame(rafId);
      running = false;
    }
  };
}

/** Test hook: drop all tasks and any pending frame. */
export function __resetForTests(): void {
  tasks.clear();
  if (running) cancelAnimationFrame(rafId);
  running = false;
}
