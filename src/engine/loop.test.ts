import { __resetForTests, addFrameTask } from './loop';

let frames: FrameRequestCallback[] = [];
let requests = 0;
const tick = () => {
  const due = frames;
  frames = [];
  for (const f of due) f(performance.now());
};
const tickAt = (t: number) => {
  const due = frames;
  frames = [];
  for (const f of due) f(t);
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

  it('passes dt to write, 16.7 on the first frame', () => {
    const dts: number[] = [];
    const ts: number[] = [];
    addFrameTask({ write: (t, dt) => { ts.push(t); dts.push(dt); } });
    tickAt(1000);
    tickAt(1033);
    expect(ts).toEqual([1000, 1033]);
    expect(dts[0]).toBeCloseTo(16.7);
    expect(dts[1]).toBeCloseTo(33);
  });

  it('clamps dt to 100 after a stall', () => {
    const dts: number[] = [];
    addFrameTask({ write: (_t, dt) => dts.push(dt) });
    tickAt(1000);
    tickAt(5000);
    expect(dts[1]).toBe(100);
  });

  it('clamps a backwards clock to 0 and restarts at 16.7 after the loop stops', () => {
    const dts: number[] = [];
    const off = addFrameTask({ write: (_t, dt) => dts.push(dt) });
    tickAt(1000);
    tickAt(990);
    off();
    addFrameTask({ write: (_t, dt) => dts.push(dt) });
    tickAt(9000);
    expect(dts[1]).toBe(0);
    expect(dts[2]).toBeCloseTo(16.7);
  });
});
