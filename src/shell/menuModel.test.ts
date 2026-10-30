import { CONTACT, HOME_IDS, mapSegments, mapShares, mapTones, mapValues, MENU_ITEMS, MENU_SUB, nextStopIndex, PREVIEW_LABELS, progressEnd, PROJECTS, whereAmI } from './menuModel';

const HOME_H = [800, 800, 1760, 3200, 1600];
const TOPS = [0, 800, 1600, 3360, 6560];

it('Home has five sections, then Projects and Contact', () => {
  expect(HOME_IDS).toEqual(['hero', 'hud', 'about', 'pipeline', 'talk']);
  expect(PROJECTS).toBe(5);
  expect(CONTACT).toBe(6);
  expect(MENU_ITEMS.map((m) => m.title)).toEqual(['Home', 'Systems', 'About', 'Pipeline', 'Say hi', 'Projects', 'Contact']);
  expect(MENU_ITEMS.map((m) => m.go)).toEqual(['hero', 'hud', 'about', 'pipeline', 'talk', '/projects', '/contact']);
  expect(MENU_ITEMS[1].em).toBe('live data node');
  expect(MENU_SUB[1]).toBe('status · streams · diagnostics');
  expect(MENU_SUB[PROJECTS]).toBe('12 projects · case files');
});

it('rows carry no numbers, and the preview labels are the plain section names', () => {
  MENU_ITEMS.forEach((m) => expect(m).not.toHaveProperty('n'));
  expect(PREVIEW_LABELS).toEqual(['Home', 'Systems', 'About', 'Pipeline', 'Say hi', 'Projects', 'Contact']);
});

it('the map gives Home 72% across five regions by length', () => {
  const sh = mapShares(HOME_H);
  expect(sh.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  expect(sh.map((x) => +x.toFixed(4))).toEqual([0.0706, 0.0706, 0.1553, 0.2824, 0.1412, 0.14, 0.14]);
});

it('segments sit flush in one continuous track and fill the bar', () => {
  const segs = mapSegments(600, HOME_H);
  expect(segs).toHaveLength(7);
  expect(segs[0].top).toBe(0);
  expect(segs.every((s, i, a) => i === 0 || Math.abs(s.top - (a[i - 1].top + a[i - 1].h)) < 1e-9)).toBe(true);
  expect(segs[6].top + segs[6].h).toBeCloseTo(600);
  expect(segs[PROJECTS].h).toBeCloseTo(0.14 * 600);
});

it('the progress line runs from the top of the track to the knob\'s centre', () => {
  expect(progressEnd(212)).toBe(212);
  expect(progressEnd(0)).toBe(0);
});

it('the next stop: the one after yours, none after Contact', () => {
  expect(nextStopIndex(0)).toBe(1);
  expect(nextStopIndex(PROJECTS)).toBe(CONTACT);
  expect(nextStopIndex(CONTACT)).toBe(-1);
});

it('label tones: above the knob, the current one, below', () => {
  expect(mapTones(0)).toEqual(['cur', 'below', 'below', 'below', 'below', 'below', 'below']);
  expect(mapTones(PROJECTS)).toEqual(['above', 'above', 'above', 'above', 'above', 'cur', 'below']);
  expect(mapTones(CONTACT)).toEqual(['above', 'above', 'above', 'above', 'above', 'above', 'cur']);
});

it('where am I', () => {
  expect(whereAmI('/', 0, 800, TOPS)).toBe(0);
  expect(whereAmI('/', 2200, 800, TOPS)).toBe(2);
  expect(whereAmI('/contact', 0, 800, [])).toBe(CONTACT);
  expect(whereAmI('/projects', 0, 800, [])).toBe(PROJECTS);
});

it('whereAmI: the HUD is stop 1 when its top is within half a window', () => {
  expect(whereAmI('/', 399, 800, TOPS)).toBe(0);
  expect(whereAmI('/', 400, 800, TOPS)).toBe(1);
});

it('Projects map: five full, projects half, YOU mid-segment, ON PROJECTS', () => {
  const segs = mapSegments(600, HOME_H);
  const v = mapValues('/projects', segs, HOME_H, 0, 800, 800);
  expect(v.f).toEqual([1, 1, 1, 1, 1, 0.5, 0]);
  expect(v.youY).toBeCloseTo(segs[PROJECTS].top + segs[PROJECTS].h / 2);
  expect(v.here).toBe(PROJECTS);
  expect(v.read).toBe('ON PROJECTS');
});

it('Home map fills through the sections by page progress', () => {
  const segs = mapSegments(600, HOME_H);
  // docH 8960, vh 800: scroll max 8160 = the Home total, so sy maps 1:1 onto the sections.
  const v = mapValues('/', segs, HOME_H, 2480, 800, 8960);
  expect(v.f.map((x) => +x.toFixed(3))).toEqual([1, 1, 0.5, 0, 0, 0, 0]);
  expect(v.here).toBe(2);
  expect(v.read).toBe('30% READ');
});

it('Contact map: first six full, Contact by page progress', () => {
  const segs = mapSegments(600, HOME_H);
  const v = mapValues('/contact', segs, HOME_H, 600, 800, 2000);
  expect(v.f).toEqual([1, 1, 1, 1, 1, 1, 0.5]);
  expect(v.youY).toBeCloseTo(segs[CONTACT].top + 0.5 * segs[CONTACT].h);
  expect(v.read).toBe('50% READ');
});

it('youY never leaves the bar', () => {
  const segs = mapSegments(600, HOME_H);
  expect(mapValues('/contact', segs, HOME_H, 99999, 800, 2000).youY).toBe(600 - 15);
  expect(mapValues('/', segs, HOME_H, -500, 800, 8960).youY).toBe(15);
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
  const v = mapValues('/', mapSegments(600, [0, 0, 0, 0, 0]), [0, 0, 0, 0, 0], 100, 800, 4000);
  for (const x of [...v.f, v.youY]) expect(Number.isFinite(x)).toBe(true);
});
