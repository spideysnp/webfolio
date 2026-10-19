import { BOXABLE, BUBBLY, NEAR, boxable, forwardTarget, framePad, pickTarget, tagText } from './cursorTarget';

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
