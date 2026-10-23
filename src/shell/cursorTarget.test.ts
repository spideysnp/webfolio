import { BOXABLE, BUBBLY, NEAR, OWN_GROUND, boxable, forwardTarget, framePad, pickTarget, tagText } from './cursorTarget';

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

// One link at 100..200 × 100..120; `at` returns it only for points inside it, the body elsewhere.
function setup(markup = '<a href="#" data-cursor="open">x</a>') {
  document.body.innerHTML = markup;
  const el = document.body.firstElementChild as HTMLElement;
  const r = rect(100, 100, 100, 20);
  const rectOf = () => r;
  const at = (x: number, y: number) =>
    x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? el : document.body;
  return { el, rectOf, at };
}

afterEach(() => {
  document.body.innerHTML = '';
});

it('exports the mockup selectors and 16 near offsets', () => {
  expect(BOXABLE).toBe('a, button, .tile, [data-boxable]');
  expect(BUBBLY).toBe('.rb, nav a, [data-bubbly]');
  expect(NEAR).toHaveLength(16);
  expect(Math.hypot(...NEAR[0])).toBeCloseTo(11);
  expect(Math.hypot(...NEAR[1])).toBeCloseTo(18);
});

it('locks onto a link 14 px away, holds it at 24 px, lets go at 40 px', () => {
  const { el, rectOf, at } = setup();
  const locked = pickTarget(150, 134, document.body, null, rectOf, at);
  expect(locked).toBe(el);
  expect(pickTarget(150, 144, document.body, locked, rectOf, at)).toBe(el);
  expect(pickTarget(150, 160, document.body, locked, rectOf, at)).toBeNull();
  // Directly under the pointer wins at once.
  expect(pickTarget(150, 110, el, null, rectOf, at)).toBe(el);
});

it('ignores bubbly elements (nav links)', () => {
  const { rectOf, at } = setup('<nav><a href="#" data-cursor="home">Home</a></nav>');
  const link = document.querySelector('a') as HTMLElement;
  expect(boxable(link)).toBe(false);
  // Under the pointer it only gives a label target, never a frame; nearby it is not reached for.
  expect(pickTarget(150, 110, link, null, rectOf, () => link)).toBe(link);
  expect(boxable(pickTarget(150, 110, link, null, rectOf, () => link))).toBe(false);
  expect(pickTarget(150, 134, document.body, null, rectOf, at)).toBeNull();
});

it('keeps a label-only target for non-boxable [data-cursor] elements', () => {
  document.body.innerHTML = '<div data-cursor="scroll"><span>in</span></div>';
  const span = document.querySelector('span') as HTMLElement;
  const div = span.parentElement as HTMLElement;
  expect(boxable(div)).toBe(false);
  expect(pickTarget(5, 5, span, null, () => rect(0, 0, 10, 10), () => span)).toBe(div);
  expect(boxable(null)).toBe(false);
});

it('pads tiles 12, tiny items 7, everything else 8', () => {
  document.body.innerHTML = '<a class="tile"></a><a></a>';
  const [tile, link] = [...document.body.children];
  expect(framePad(tile, { width: 300 } as DOMRect)).toBe(12);
  expect(framePad(link, { width: 10 } as DOMRect)).toBe(7);
  expect(framePad(link, { width: 120 } as DOMRect)).toBe(8);
});

it('appends a random two-decimal reading to the label', () => {
  expect(tagText('open', () => 0)).toBe('open 0.05');
  expect(tagText('open', () => 1)).toBe('open 0.95');
});

describe('forwardTarget', () => {
  function scene() {
    document.body.innerHTML =
      '<a href="#" data-cursor="open"><span>in</span></a><div id="gap"><em>x</em></div><button>near</button><div tabindex="0"><b>t</b></div><label>l</label>';
    const link = document.querySelector('a') as HTMLElement;
    const click = (target: EventTarget | null, over: Partial<{ isTrusted: boolean; detail: number }> = {}) => ({
      isTrusted: true,
      detail: 1,
      target,
      ...over,
    });
    return { link, click, gap: document.querySelector('#gap em')! };
  }

  it('forwards a trusted mouse click that lands just outside the locked target', () => {
    const { link, click, gap } = scene();
    expect(forwardTarget(click(gap), link, false)).toBe(link);
    expect(forwardTarget(click(document.body), link, false)).toBe(link);
  });

  it('leaves untrusted clicks alone', () => {
    const { link, click, gap } = scene();
    expect(forwardTarget(click(gap, { isTrusted: false }), link, false)).toBeNull();
  });

  it('leaves keyboard / assistive-tech activation (detail 0) alone', () => {
    const { link, click, gap } = scene();
    expect(forwardTarget(click(gap, { detail: 0 }), link, false)).toBeNull();
  });

  it('never steals a click on something interactive nearby', () => {
    const { link, click } = scene();
    for (const sel of ['button', '[tabindex] b', 'label'])
      expect(forwardTarget(click(document.querySelector(sel)), link, false)).toBeNull();
  });

  it('does nothing while hidden, unlocked, or when the click is already on the target', () => {
    const { link, click, gap } = scene();
    expect(forwardTarget(click(gap), link, true)).toBeNull();
    expect(forwardTarget(click(gap), null, false)).toBeNull();
    expect(forwardTarget(click(link.querySelector('span')), link, false)).toBeNull();
    link.remove();
    expect(forwardTarget(click(gap), link, false)).toBeNull();
  });
});

describe('own ground (nav, menu button, scrollbar)', () => {
  // A tile at 100..200 × 100..120; `at` finds it for any point inside it.
  function scene(markup: string) {
    document.body.innerHTML = `<a class="tile" href="#" data-cursor="click to open">t</a>${markup}`;
    const tile = document.querySelector('.tile') as HTMLElement;
    const r = rect(100, 100, 100, 20);
    const rectOf = (el: Element) => (el === tile ? r : rect(0, 0, 0, 0));
    const at = (x: number, y: number) =>
      x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? tile : document.body;
    return { tile, rectOf, at };
  }

  it('exports the own-ground selector', () => {
    expect(OWN_GROUND).toBe('header, #topnav, #menuBtn, #menu, #sbar, [data-cursor-own]');
  });

  it('lets go of a locked tile when the pointer moves onto a nav link', () => {
    const { tile, rectOf, at } = scene('<nav id="topnav"><a href="#">Home</a></nav>');
    const link = document.querySelector('#topnav a') as HTMLElement;
    // 10 px below the tile: inside the 26 px hold, but the pointer is on the link.
    expect(pickTarget(150, 130, link, tile, rectOf, at)).toBeNull();
    // A labelled nav link keeps its own label target, never the tile.
    link.dataset.cursor = 'home';
    expect(pickTarget(150, 130, link, tile, rectOf, at)).toBe(link);
  });

  it('does not reach out to a tile from the menu button or the scrollbar', () => {
    const { rectOf, at } = scene(
      '<button id="menuBtn" data-cursor="menu" data-bubbly=""><span>m</span></button><div id="sbar" data-cursor="scroll"><i>s</i></div>',
    );
    const btn = document.querySelector('#menuBtn') as HTMLElement;
    const sbar = document.querySelector('#sbar') as HTMLElement;
    // 12 px below the tile: the NEAR search would find it, but the pointer is on our own ground,
    // so it gets that element's own label and never a frame.
    const onBtn = pickTarget(150, 132, btn.querySelector('span'), null, rectOf, at);
    expect(onBtn).toBe(btn);
    expect(boxable(onBtn)).toBe(false);
    const onSbar = pickTarget(150, 132, sbar.querySelector('i'), null, rectOf, at);
    expect(onSbar).toBe(sbar);
    expect(boxable(onSbar)).toBe(false);
  });

  it('never locks onto the scrollbar arrows from the track', () => {
    document.body.innerHTML =
      '<div id="sbar" data-cursor="scroll"><div id="trk" role="scrollbar"></div><button class="sarrow" data-cursor="scroll" data-bubbly="">up</button></div>';
    const sbar = document.querySelector('#sbar') as HTMLElement;
    const trk = document.querySelector('#trk') as HTMLElement;
    const arrow = document.querySelector('.sarrow') as HTMLElement;
    // The arrow at 100..114 × 112..125; the pointer on the track 12 px above it.
    const ar = rect(100, 112, 14, 13);
    const rectOf = (el: Element) => (el === arrow ? ar : rect(100, 0, 14, 125));
    const at = (x: number, y: number) => (x >= ar.left && x <= ar.right && y >= ar.top && y <= ar.bottom ? arrow : trk);
    expect(boxable(arrow)).toBe(false);
    expect(pickTarget(107, 100, trk, null, rectOf, at)).toBe(sbar);
  });

  it('keeps the hold and the reach-out within the same own-ground root', () => {
    // Two menu rows 100..200 × 100..120 and 100..200 × 121..141, a 1 px gap between them.
    document.body.innerHTML =
      '<a class="tile" href="#" data-cursor="click to open">t</a><div id="menu"><a id="r1" href="#" data-cursor="go to">1</a><a id="r2" href="#" data-cursor="go to">2</a></div>';
    const tile = document.querySelector('.tile') as HTMLElement;
    const menu = document.querySelector('#menu') as HTMLElement;
    const r1 = document.querySelector('#r1') as HTMLElement;
    const rects = new Map<Element, DOMRect>([
      [r1, rect(100, 100, 100, 20)],
      [document.querySelector('#r2')!, rect(100, 121, 100, 20)],
      [tile, rect(100, 100, 100, 20)],
    ]);
    const rectOf = (el: Element) => rects.get(el) ?? rect(0, 0, 0, 0);
    // Pointer on the gap: the locked row is held.
    expect(pickTarget(150, 120.5, menu, r1, rectOf, () => menu)).toBe(r1);
    // Reach-out finds a row in the same root.
    expect(pickTarget(150, 120.5, menu, null, rectOf, (_x, y) => (y < 120 ? r1 : menu))).toBe(r1);
    // A tile outside #menu is neither held nor reached for.
    expect(pickTarget(150, 125, menu, tile, rectOf, () => menu)).toBeNull();
    expect(pickTarget(150, 125, menu, null, rectOf, () => tile)).toBeNull();
  });

  it('still locks onto a boxable link under the pointer', () => {
    const { rectOf, at } = scene('<header><a href="#" data-cursor="open">x</a></header>');
    const link = document.querySelector('header a') as HTMLElement;
    expect(pickTarget(150, 130, link, null, rectOf, at)).toBe(link);
  });

  it('still reaches out from empty space', () => {
    const { tile, rectOf, at } = scene('');
    expect(pickTarget(150, 134, document.body, null, rectOf, at)).toBe(tile);
    expect(pickTarget(150, 144, document.body, tile, rectOf, at)).toBe(tile);
  });
});
