import { __resetForTests, warmWebGL } from './glWarmup';

afterEach(() => {
  __resetForTests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('resolves at once where there is nothing to warm (no OffscreenCanvas)', async () => {
  vi.stubGlobal('OffscreenCanvas', undefined);
  await expect(warmWebGL()).resolves.toBeUndefined();
});

it('creates the context in a worker, and resolves (and ends the worker) when it answers', async () => {
  const terminate = vi.fn();
  const workers: { onmessage: (() => void) | null }[] = [];
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:warm', revokeObjectURL: () => {} }));
  vi.stubGlobal(
    'Worker',
    class {
      onmessage: (() => void) | null = null;
      onerror: (() => void) | null = null;
      terminate = terminate;
      constructor() {
        workers.push(this);
      }
    },
  );
  let done = false;
  const p = warmWebGL().then(() => (done = true));
  // the same warm-up is shared by every caller
  expect(warmWebGL()).toBe(warmWebGL());
  await Promise.resolve();
  expect(done).toBe(false);
  expect(workers).toHaveLength(1);
  workers[0].onmessage!();
  await p;
  expect(terminate).toHaveBeenCalled();
});

it('never waits longer than its timeout', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:warm', revokeObjectURL: () => {} }));
  vi.stubGlobal('Worker', class { onmessage = null; onerror = null; terminate() {} });
  const p = warmWebGL(500);
  vi.advanceTimersByTime(500);
  await expect(p).resolves.toBeUndefined();
});
