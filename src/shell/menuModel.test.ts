import { mapSegments, mapShares, mapTones, mapValues, MENU_ITEMS, MENU_SUB, nextStopIndex, PREVIEW_LABELS, progressEnd, whereAmI } from './menuModel';

const HOME_H = [800, 1760, 3200, 1600];

it('lists the six stops in order', () => {
  expect(MENU_ITEMS.map((m) => m.title)).toEqual(['Home', 'About', 'Pipeline', 'Say hi', 'Projects', 'Contact']);
  expect(MENU_ITEMS.map((m) => m.go)).toEqual(['hero', 'about', 'pipeline', 'talk', '/projects', '/contact']);
  expect(MENU_SUB[4]).toBe('12 projects · case files');
});

it('rows carry no numbers, and the preview labels are the plain section names', () => {
  MENU_ITEMS.forEach((m) => expect(m).not.toHaveProperty('n'));
  expect(PREVIEW_LABELS).toEqual(['Home', 'About', 'Pipeline', 'Say hi', 'Projects', 'Contact']);
});

it('shares: Home sections by length in 72%, then 14% each for Projects and Contact', () => {
  expect(mapShares([800, 1760, 3200, 1600]).map((x) => +x.toFixed(4))).toEqual([0.0783, 0.1722, 0.313, 0.1565, 0.14, 0.14]);
});

it('segments sit flush in one continuous track and fill the bar', () => {
  const segs = mapSegments(600, HOME_H);
  expect(segs).toHaveLength(6);
  expect(segs[0].top).toBe(0);
  expect(segs.every((s, i, a) => i === 0 || Math.abs(s.top - (a[i - 1].top + a[i - 1].h)) < 1e-9)).toBe(true);
  expect(segs[5].top + segs[5].h).toBeCloseTo(600);
  expect(segs[4].h).toBeCloseTo(0.14 * 600);
});

it('the progress line runs from the top of the track to the knob\'s centre', () => {
  expect(progressEnd(212)).toBe(212);
  expect(progressEnd(0)).toBe(0);
});

it('the next stop: the one after yours, none after Contact', () => {
  expect(nextStopIndex(0)).toBe(1);
  expect(nextStopIndex(4)).toBe(5);
  expect(nextStopIndex(5)).toBe(-1);
});

it('label tones: above the knob, the current one, below', () => {
  expect(mapTones(0)).toEqual(['cur', 'below', 'below', 'below', 'below', 'below']);
  expect(mapTones(4)).toEqual(['above', 'above', 'above', 'above', 'cur', 'below']);
  expect(mapTones(5)).toEqual(['above', 'above', 'above', 'above', 'above', 'cur']);
});

it('where am I', () => {
  expect(whereAmI('/', 0, 800, [0, 800, 2560, 5760])).toBe(0);
  expect(whereAmI('/', 2200, 800, [0, 800, 2560, 5760])).toBe(2);
  expect(whereAmI('/contact', 0, 800, [])).toBe(5);
  expect(whereAmI('/projects', 0, 800, [])).toBe(4);
});

it('Projects map: four full, projects half, YOU mid-segment, ON PROJECTS', () => {
  const segs = mapSegments(600, HOME_H);
  const v = mapValues('/projects', segs, HOME_H, 0, 800, 800);
  expect(v.f).toEqual([1, 1, 1, 1, 0.5, 0]);
  expect(v.youY).toBeCloseTo(segs[4].top + segs[4].h / 2);
  expect(v.here).toBe(4);
  expect(v.read).toBe('ON PROJECTS');
});

it('Home map fills through the sections by page progress', () => {
  const segs = mapSegments(600, HOME_H);
  // docH 8160, vh 800: scroll max 7360 = the Home total, so sy maps 1:1 onto the sections.
  const v = mapValues('/', segs, HOME_H, 1680, 800, 8160);
  expect(v.f.map((x) => +x.toFixed(3))).toEqual([1, 0.5, 0, 0, 0, 0]);
  expect(v.here).toBe(1);
  expect(v.read).toBe('23% READ');
});

it('Contact map: first five full, Contact by page progress', () => {
  const segs = mapSegments(600, HOME_H);
  const v = mapValues('/contact', segs, HOME_H, 600, 800, 2000);
  expect(v.f).toEqual([1, 1, 1, 1, 1, 0.5]);
  expect(v.youY).toBeCloseTo(segs[5].top + 0.5 * segs[5].h);
  expect(v.read).toBe('50% READ');
});

it('youY never leaves the bar', () => {
  const segs = mapSegments(600, HOME_H);
  expect(mapValues('/contact', segs, HOME_H, 99999, 800, 2000).youY).toBe(600 - 15);
  expect(mapValues('/', segs, HOME_H, -500, 800, 8160).youY).toBe(15);
});

it('values stay finite when the page does not scroll', () => {
  for (const H of [600, 0]) {
    const segs = mapSegments(H, HOME_H);
    for (const page of ['/', '/projects', '/contact']) {
      const v = mapValues(page, segs, HOME_H, 0, 800, 800);
      for (const x of [...v.f, v.youY]) expect(Number.isFinite(x)).toBe(true);
      expect(v.read).not.toMatch(/NaN/);
    }
  }
  // Unmeasured Home sections (all zero) must not divide by zero either.
  const v = mapValues('/', mapSegments(600, [0, 0, 0, 0]), [0, 0, 0, 0], 100, 800, 4000);
  for (const x of [...v.f, v.youY]) expect(Number.isFinite(x)).toBe(true);
});
