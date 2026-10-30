import { runNow, runSliced } from './slice';

/** A job of `n` steps, each `ms` long (on a fake clock), returning its step count. */
function* steps(n: number, ms: number, log: number[], clock: { t: number }) {
  for (let i = 0; i < n; i++) {
    clock.t += ms;
    log.push(i);
    yield;
  }
  return n;
}

let clock = { t: 0 };
beforeEach(() => {
  clock = { t: 0 };
  vi.spyOn(performance, 'now').mockImplementation(() => clock.t);
});
afterEach(() => vi.restoreAllMocks());

const flush = () => new Promise((r) => setTimeout(r, 0));

it('runs the first slice now, the rest after yielding, and hands over the result', async () => {
  const log: number[] = [];
  const done = vi.fn();
  runSliced(steps(10, 2, log, clock), done, 6);
  // 6 ms of 2 ms steps: three now
  expect(log).toEqual([0, 1, 2]);
  expect(done).not.toHaveBeenCalled();
  for (let i = 0; i < 10 && !done.mock.calls.length; i++) await flush();
  expect(log).toHaveLength(10);
  expect(done).toHaveBeenCalledWith(10);
});

it('a short job finishes in the first slice', () => {
  const done = vi.fn();
  runSliced(steps(2, 1, [], clock), done, 6);
  expect(done).toHaveBeenCalledWith(2);
});

it('cancel stops the job and never calls done', async () => {
  const log: number[] = [];
  const done = vi.fn();
  const cancel = runSliced(steps(10, 2, log, clock), done, 6);
  cancel();
  for (let i = 0; i < 5; i++) await flush();
  expect(log).toEqual([0, 1, 2]);
  expect(done).not.toHaveBeenCalled();
});

it('runNow runs a job to the end at once', () => {
  expect(runNow(steps(5, 1, [], clock))).toBe(5);
});
