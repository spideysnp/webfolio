import { arcD, barRects, segmentRects, globePoints, isLand, LAND_MASK, MASK_COLS, MASK_ROWS, networkLinks, ringArcs, scatterPoints, wavePath } from './widgetModel';

describe('widgetModel', () => {
  it('ringArcs is deterministic and stays inside the core', () => {
    const a = ringArcs(7, 11);
    expect(a).toEqual(ringArcs(7, 11));
    expect(a).not.toEqual(ringArcs(7, 12));
    expect(a).toHaveLength(7);
    a.forEach((arc) => {
      expect(arc.r - arc.width / 2).toBeGreaterThan(0.2);
      expect(arc.r + arc.width / 2).toBeLessThanOrEqual(1);
      expect(arc.sweep).toBeGreaterThan(0);
      expect(arc.sweep).toBeLessThanOrEqual(Math.PI * 2);
      expect(arc.alpha).toBeGreaterThanOrEqual(0.5);
      expect(arc.alpha).toBeLessThanOrEqual(0.9);
      expect(['#5fd8ff', '#2a8fe6', '#8fe04a']).toContain(arc.colour);
    });
    // concentric: radii grow outwards
    a.slice(1).forEach((arc, i) => expect(arc.r).toBeGreaterThan(a[i].r));
    expect(a.filter((arc) => arc.ticks)).toHaveLength(2);
  });

  it('the land mask is 36 × 18 and puts land where the continents are', () => {
    expect(LAND_MASK).toHaveLength(MASK_ROWS);
    LAND_MASK.forEach((row) => expect(row).toHaveLength(MASK_COLS));
    expect(isLand(20, 5)).toBe(true); // central Africa
    expect(isLand(-60, -10)).toBe(true); // Amazon
    expect(isLand(-30, 30)).toBe(false); // mid Atlantic
    expect(isLand(-150, 0)).toBe(false); // Pacific
    expect(isLand(180, 0)).toBe(isLand(-180, 0)); // wraps
  });

  it('globePoints lie on the sphere and some are land', () => {
    const pts = globePoints(1400, 3);
    expect(pts).toHaveLength(1400);
    expect(pts).toEqual(globePoints(1400, 3));
    pts.forEach((p) => expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1, 6));
    pts.forEach((p) => expect(p.land).toBe(isLand(p.lon, p.lat)));
    const land = pts.filter((p) => p.land).length / pts.length;
    expect(land).toBeGreaterThan(0.2);
    expect(land).toBeLessThan(0.5);
    // evenly spread: both hemispheres
    expect(pts.filter((p) => p.y > 0).length).toBeCloseTo(700, -1);
  });

  it('barRects grow with t and fit the box', () => {
    const v = [0.2, 1, 0.5, 0];
    const full = barRects(v, 100, 50, 4);
    expect(full).toHaveLength(4);
    full.forEach((r, i) => {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(100 + 1e-9);
      expect(r.y + r.h).toBeCloseTo(50);
      expect(r.h).toBeCloseTo(v[i] * 50);
    });
    expect(full[3].x + full[3].w).toBeCloseTo(100);
    expect(full[1].x - (full[0].x + full[0].w)).toBeCloseTo(4);
    const half = barRects(v, 100, 50, 4, 0.5);
    half.forEach((r, i) => expect(r.h).toBeCloseTo(full[i].h / 2));
    barRects(v, 100, 50, 4, 0).forEach((r) => expect(r.h).toBe(0));
    expect(barRects([2], 10, 10, 0)[0].h).toBe(10);
  });

  it('wavePath has one point per value', () => {
    const v = [0, 0.5, 1, 0.5];
    const p = wavePath(v, 30, 10);
    expect(p).toEqual([
      [0, 10],
      [10, 5],
      [20, 0],
      [30, 5],
    ]);
    // a phase of one sample shifts the values left, looping
    expect(wavePath(v, 30, 10, 1).map(([, y]) => y)).toEqual([5, 0, 5, 10]);
    expect(wavePath(v, 30, 10, 0.5)[0][1]).toBeCloseTo(7.5);
  });

  it('scatterPoints form a noisy ring', () => {
    const pts = scatterPoints(500, 9);
    expect(pts).toEqual(scatterPoints(500, 9));
    expect(pts).toHaveLength(500);
    const r = pts.map((p) => Math.hypot(p.x, p.y));
    r.forEach((d) => {
      expect(d).toBeGreaterThan(0.5);
      expect(d).toBeLessThan(0.95);
    });
    const mean = r.reduce((s, d) => s + d, 0) / r.length;
    expect(mean).toBeCloseTo(0.72, 1);
  });

  it('networkLinks join every node to the lowest one', () => {
    const nodes = [
      { name: 'A', ip: '1', x: 0.2, y: 0.3 },
      { name: 'B', ip: '2', x: 0.7, y: 0.3 },
      { name: 'C', ip: '3', x: 0.4, y: 0.8 },
    ];
    const links = networkLinks(nodes);
    expect(links.map((l) => [l.from, l.to])).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(links[0]).toMatchObject({ x1: 0.2, y1: 0.3, x2: 0.4, y2: 0.8 });
    expect(links[0].len).toBeCloseTo(Math.hypot(0.2, 0.5));
    expect(networkLinks(nodes.slice(0, 1))).toEqual([]);
  });

  it('arcD draws a full turn (its end point never lands on its start)', () => {
    const d = arcD(32, -Math.PI / 2, Math.PI * 2);
    const [, x0, y0, , , , , , x1, y1] = d.match(/M(\S+) (\S+) A(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+)/)!.map(String);
    expect(d).toMatch(/ 0 1 1 /); // large arc, clockwise
    expect(`${x0} ${y0}`).not.toBe(`${x1} ${y1}`);
  });

  it('segmentRects split the bar by share, gap apart', () => {
    const s = segmentRects([1, 1, 2], 103, 1.5);
    expect(s.map((r) => r.w)).toEqual([25, 25, 50]);
    expect(s.map((r) => r.x)).toEqual([0, 26.5, 53]);
  });
});
