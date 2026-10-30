import { __resetForTests, warmWebGL } from './glWarmup';

/** jsdom has no blob URLs: give URL the two statics for the test, restored afterwards. */
function stubBlobUrls() {
  if (!('createObjectURL' in URL)) Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: () => '' });
  if (!('revokeObjectURL' in URL)) Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => {} });
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:warm');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
}
const hadCreate = 'createObjectURL' in URL, hadRevoke = 'revokeObjectURL' in URL;

afterEach(() => {
  __resetForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  // drop the statics this file added, so nothing leaks to later tests
  if (!hadCreate) delete (URL as { createObjectURL?: unknown }).createObjectURL;
  if (!hadRevoke) delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
});

it('resolves at once where there is nothing to warm (no OffscreenCanvas)', async () => {
  vi.stubGlobal('OffscreenCanvas', undefined);
  await expect(warmWebGL()).resolves.toBeUndefined();
});

it('creates the context in a worker, and resolves (and ends the worker) when it answers', async () => {
  const terminate = vi.fn();
  const workers: { onmessage: (() => void) | null }[] = [];
  vi.stubGlobal('OffscreenCanvas', class {});
  stubBlobUrls();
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
  stubBlobUrls();
  vi.stubGlobal('Worker', class { onmessage = null; onerror = null; terminate() {} });
  const p = warmWebGL(500);
  vi.advanceTimersByTime(500);
  await expect(p).resolves.toBeUndefined();
});
