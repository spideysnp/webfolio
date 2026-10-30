import { BOOT_MS, TIMELINE, bootEnd, countUp, frameStart, progress, raw, rowProgress, typed, visibleFraction } from './boot';

describe('boot timeline', () => {
  it('bootEnd is when an entry has drawn in', () => {
    expect(bootEnd('ring')).toBe(2400);
    expect(bootEnd('scatter')).toBe(5200);
  });

  it('follows the reference boot order with the planned times', () => {
    const at = Object.fromEntries(TIMELINE.map((e) => [e.id, [e.start, e.dur]]));
    expect(BOOT_MS).toBe(6000);
    expect(at).toMatchObject({
      grid: [0, 600],
      rule: [0, 900],
      title: [200, 900],
      badge: [400, 400],
      left: [500, 600],
      ring: [600, 1800],
      tables: [1400, 2000],
      globe: [1800, 2200],
      bars: [2200, 1200],
      wave: [2400, 1600],
      network: [3600, 1200],
      scatter: [3800, 1400],
    });
    TIMELINE.forEach((e) => expect(e.start + e.dur).toBeLessThanOrEqual(BOOT_MS));
  });

  it('progress is 0 before start, 1 after start+dur, eased between', () => {
    expect(progress('ring', 0)).toBe(0);
    expect(progress('ring', 600)).toBe(0);
    expect(progress('ring', 2400)).toBe(1);
    expect(progress('ring', 9999)).toBe(1);
    const mid = progress('ring', 1500);
    // ease-out: past the linear midpoint
    expect(raw('ring', 1500)).toBeCloseTo(0.5);
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(1);
    expect(progress('ring', 1000)).toBeLessThan(progress('ring', 1100));
  });

  it('panel frames start at 900 ms, 120 ms apart, none after 2400 ms, each drawing for 400 ms', () => {
    expect(frameStart(0)).toBe(900);
    expect(frameStart(1)).toBe(1020);
    expect(frameStart(5)).toBe(1500);
    expect(frameStart(19)).toBe(2400);
  });

  it('table rows fill in order between 1400 and 3400 ms', () => {
    expect(rowProgress(0, 10, 1399)).toBe(0);
    expect(rowProgress(0, 10, 3400)).toBe(1);
    expect(rowProgress(9, 10, 3399)).toBeLessThan(1);
    expect(rowProgress(9, 10, 3400)).toBe(1);
    expect(rowProgress(3, 10, 2000)).toBeGreaterThan(rowProgress(6, 10, 2000));
  });

  it('typed reveals text letter by letter with a cursor, full at 1', () => {
    expect(typed('ABCD', 0)).toBe('');
    expect(typed('ABCD', 0.5)).toBe('AB█');
    expect(typed('ABCD', 0.99)).toBe('ABC█');
    expect(typed('ABCD', 1)).toBe('ABCD');
  });

  it('countUp keeps decimals and ends at the value', () => {
    expect(countUp('787', 0)).toBe('0');
    expect(countUp('787', 0.5)).toBe('394');
    expect(countUp('787', 1)).toBe('787');
    expect(countUp('+175.08', 0.5)).toBe('+87.54');
    expect(countUp('+175.08', 1)).toBe('+175.08');
    expect(countUp('07', 0)).toBe('00');
    expect(countUp(87, 0.25)).toBe('22');
    expect(countUp('n/a', 0.5)).toBe('n/a');
  });

  it('visibleFraction: the share of the section (or of the window, if taller) on screen', () => {
    const box = { top: 1000, h: 800 };
    expect(visibleFraction(box, 0, 800)).toBe(0);
    expect(visibleFraction(box, 520, 800)).toBeCloseTo(0.4);
    expect(visibleFraction(box, 1000, 800)).toBe(1);
    // a section 4 windows tall counts against the window
    expect(visibleFraction({ top: 1000, h: 3200 }, 1000, 800)).toBe(1);
    expect(visibleFraction({ top: 0, h: 0 }, 0, 800)).toBe(0);
  });
});
