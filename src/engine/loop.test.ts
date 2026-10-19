import { __resetForTests, addFrameTask } from './loop';

let frames: FrameRequestCallback[] = [];
let requests = 0;
const tick = () => {
  const due = frames;
  frames = [];
  for (const f of due) f(performance.now());
};

beforeEach(() => {
  frames = [];
  requests = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    requests++;
    frames.push(cb);
    return requests;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  __resetForTests();
});
afterEach(() => {
  __resetForTests();
  vi.unstubAllGlobals();
});

describe('frame loop', () => {
  it('runs every read before any write, once per frame', () => {
    const log: string[] = [];
    addFrameTask({ read: () => log.push('r1'), write: () => log.push('w1') });
    addFrameTask({ read: () => log.push('r2'), write: () => log.push('w2') });
    tick();
    expect(log).toEqual(['r1', 'r2', 'w1', 'w2']);
  });

  it('stops calling a task after unsubscribe', () => {
    const write = vi.fn();
    const off = addFrameTask({ write });
    tick();
    expect(write).toHaveBeenCalledTimes(1);
    off();
    tick();
    expect(write).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0); // loop stopped requesting frames
  });

  it('requests one frame per tick no matter how many tasks', () => {
    addFrameTask({ write: () => {} });
    addFrameTask({ write: () => {} });
    addFrameTask({ write: () => {} });
    expect(requests).toBe(1);
    tick();
    expect(requests).toBe(2);
    tick();
    expect(requests).toBe(3);
  });

  it('skips the read of a task unsubscribed earlier in the same read phase', () => {
    const read2 = vi.fn();
    let off2 = () => {};
    addFrameTask({ read: () => off2(), write: () => {} });
    off2 = addFrameTask({ read: read2, write: () => {} });
    tick();
    expect(read2).not.toHaveBeenCalled();
  });

  it('keeps running other tasks when one throws', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const write = vi.fn();
    addFrameTask({ write: () => { throw new Error('boom'); } });
    addFrameTask({ write });
    tick();
    tick();
    expect(write).toHaveBeenCalledTimes(2);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
