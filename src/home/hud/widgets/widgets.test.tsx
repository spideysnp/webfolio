import { createRef, type ComponentType, type ReactElement, type Ref } from 'react';
import { act, render } from '@testing-library/react';
import { hud } from '../../../content/hud';
import { setCalm } from '../../../engine/calm';
import { BarChart } from './BarChart';
import { Dial } from './Dial';
import { Globe } from './Globe';
import type { WidgetHandle } from './handle';
import { LossBar } from './LossBar';
import { Network } from './Network';
import { RingCore } from './RingCore';
import { Scatter } from './Scatter';
import { Scope } from './Scope';
import { MAP_ROWS, SectorMap } from './SectorMap';
import { Sliders } from './Sliders';
import { Sparkline } from './Sparkline';
import { Transmission } from './Transmission';
import { ViewMeter } from './ViewMeter';
import { Wave } from './Wave';
import { barRects, LAND_MASK, SLIDER_TRACK as TRACK } from './widgetModel';

let draws = 0;
const grad = { addColorStop() {} };
const fakeCtx = new Proxy(
  {},
  {
    get: (_, p) => (p === 'drawImage' ? () => draws++ : p === 'createRadialGradient' || p === 'createLinearGradient' ? () => grad : () => {}),
    set: () => true,
  },
);
const withCanvas = () => vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => fakeCtx) as never);

beforeEach(() => {
  draws = 0;
});
afterEach(() => {
  setCalm(false);
  vi.restoreAllMocks();
});

const q = (c: Element, sel: string) => [...c.querySelectorAll(sel)];
const num = (el: Element, a: string) => Number(el.getAttribute(a));

/** Every widget, its slot name, and a check that it shows its full content at t = 1. */
const CASES: [string, (t: number) => ReactElement, (c: HTMLElement) => void][] = [
  [
    'ring',
    (t) => <RingCore t={t} />,
    (c) => {
      const arcs = q(c, '[data-arc]');
      expect(arcs).toHaveLength(7);
      arcs.forEach((a) => expect(a.getAttribute('stroke-dasharray')).toBe('1 2'));
      expect(q(c, '[data-ticks]')).toHaveLength(2);
      expect(q(c, '[data-hilite]')).toHaveLength(7);
      expect(c.querySelector('[data-rings]')?.getAttribute('transform')).toBe('scale(1)');
      expect(c.querySelector('[data-bubble]')?.getAttribute('opacity')).toBe('1');
    },
  ],
  [
    'flow',
    (t) => <BarChart name="flow" series={[hud.packetFlow.a, hud.packetFlow.b]} t={t} />,
    (c) => {
      const bars = q(c, '[data-bar]');
      expect(bars).toHaveLength(hud.packetFlow.a.length * 2);
      const full = barRects(
        hud.packetFlow.a.flatMap((a, i) => [a, hud.packetFlow.b[i]]),
        200,
        150,
        2,
      );
      bars.forEach((b, i) => expect(num(b, 'height')).toBeCloseTo(full[i].h, 1));
      expect(q(c, '[data-hi]')).toHaveLength(bars.length);
    },
  ],
  [
    'tree',
    (t) => <BarChart name="tree" series={[hud.treeDepth]} t={t} />,
    (c) => expect(q(c, '[data-bar]').every((b) => num(b, 'height') > 0)).toBe(true),
  ],
  [
    'wave',
    (t) => <Wave values={hud.wave} t={t} />,
    (c) => {
      const bars = q(c, '[data-bar]');
      expect(bars).toHaveLength(hud.wave.length);
      expect(bars.filter((b) => num(b, 'height') > 0).length).toBe(hud.wave.filter((v) => v > 0).length);
    },
  ],
  [
    'transmission',
    (t) => <Transmission a={hud.transmission.a} b={hud.transmission.b} t={t} />,
    (c) => {
      const bars = q(c, '[data-bar]');
      expect(bars).toHaveLength(36);
      bars.forEach((b) => expect(num(b, 'width')).toBeGreaterThan(0));
    },
  ],
  [
    'network',
    (t) => <Network nodes={hud.nodes} t={t} />,
    (c) => {
      expect(q(c, '[data-node]')).toHaveLength(3);
      expect(q(c, '[data-orbit]')).toHaveLength(6);
      const links = q(c, '[data-link]');
      expect(links).toHaveLength(2);
      links.forEach((l) => expect(l.getAttribute('stroke-dasharray')).toBe('1 2'));
      hud.nodes.forEach((n) => {
        expect(c).toHaveTextContent(n.name);
        expect(c).toHaveTextContent(n.ip);
      });
      expect(c.querySelector('[data-labels]')?.getAttribute('opacity')).toBe('1');
    },
  ],
  [
    'scope',
    (t) => <Scope t={t} />,
    (c) => {
      expect(c.querySelector('[data-sweep]')?.getAttribute('opacity')).toBe('1');
      expect(c.querySelector('[data-arc]')?.getAttribute('stroke-dasharray')).toBe('1 2');
    },
  ],
  [
    'sliders',
    (t) => <Sliders values={hud.sliders} t={t} />,
    (c) => {
      const knobs = q(c, '[data-knob]');
      expect(knobs).toHaveLength(4);
      // each knob sits at its value along its track
      knobs.forEach((k, i) => expect(num(k, 'cx')).toBeCloseTo(TRACK.x0 + hud.sliders[i] * TRACK.len, 1));
    },
  ],
  [
    'sector',
    (t) => <SectorMap t={t} />,
    (c) => {
      const land = LAND_MASK.slice(0, MAP_ROWS).join('').split('').filter((ch) => ch === '#').length;
      expect(q(c, '[data-land]')).toHaveLength(land);
      expect(c.querySelector('[data-map]')?.getAttribute('opacity')).toBe('1');
      expect(c.querySelector('[data-radar]')?.getAttribute('stroke-dasharray')).toBe('1 2');
    },
  ],
  [
    'sparkline',
    (t) => <Sparkline values={hud.signal.series} t={t} />,
    (c) => expect(c.querySelector('[data-line]')?.getAttribute('stroke-dasharray')).toBe('1 2'),
  ],
  [
    'loss-bar',
    (t) => <LossBar segments={hud.packetLoss.segments} t={t} />,
    (c) => {
      const segs = q(c, '[data-seg]');
      expect(segs).toHaveLength(hud.packetLoss.segments.length);
      const total = segs.reduce((s, el) => s + num(el, 'width'), 0);
      expect(total).toBeGreaterThan(90);
    },
  ],
  [
    'dial',
    (t) => <Dial values={hud.force} t={t} />,
    (c) => {
      const arcs = q(c, '[data-arc]');
      expect(arcs).toHaveLength(hud.force.length);
      arcs.forEach((a) => expect(a.getAttribute('stroke-dasharray')).toBe('1 2'));
    },
  ],
  [
    'view',
    (t) => <ViewMeter value={hud.view.value} levels={hud.view.levels} t={t} />,
    (c) => {
      expect(q(c, '[data-mark]')).toHaveLength(hud.view.levels.length);
      expect(c).toHaveTextContent(hud.view.value);
      q(c, '[data-mark]').forEach((m) => expect(m.getAttribute('opacity')).toBe('1'));
    },
  ],
];

describe('HUD widgets', () => {
  it.each(CASES)('%s renders aria-hidden and at t=1 shows its full content', (name, el, full) => {
    const { container } = render(el(1));
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('data-widget')).toBe(name);
    expect(root.getAttribute('aria-hidden')).toBe('true');
    full(root);
  });

  it.each(CASES)('%s: setT moves it from nothing (t=0) to full', (name, el, full) => {
    const ref = createRef<WidgetHandle>();
    const { container } = render(<div>{el(0)}</div>);
    const root = container.querySelector(`[data-widget="${name}"]`) as HTMLElement;
    expect(() => full(root)).toThrow();
    // re-render with the handle attached and drive it
    const { container: c2 } = render(withRef(el(0), ref));
    const r2 = c2.querySelector(`[data-widget="${name}"]`) as HTMLElement;
    act(() => ref.current!.setT(1));
    full(r2);
    act(() => ref.current!.idle(1234));
  });

  it('calm renders at t=1 even when asked for t=0', () => {
    setCalm(true);
    const { container } = render(<RingCore t={0} />);
    q(container, '[data-arc]').forEach((a) => expect(a.getAttribute('stroke-dasharray')).toBe('1 2'));
  });

  it('ring idle turns the rings, and does nothing when calm', () => {
    const ref = createRef<WidgetHandle>();
    const { container } = render(<RingCore ref={ref} />);
    const spin = () => q(container, '[data-spin]').map((g) => g.getAttribute('transform'));
    const before = spin();
    act(() => ref.current!.idle(5000));
    const after = spin();
    expect(after).not.toEqual(before);
    setCalm(true);
    act(() => ref.current!.idle(9000));
    expect(spin()).toEqual(after);
  });

  it('the wave scrolls while idle', () => {
    const ref = createRef<WidgetHandle>();
    const { container } = render(<Wave ref={ref} values={hud.wave} />);
    const h = () => q(container, '[data-bar]').map((b) => b.getAttribute('height'));
    const before = h();
    act(() => ref.current!.idle(3000));
    expect(h()).not.toEqual(before);
  });

  it('globe: a canvas that tolerates no context, then draws the settled sphere at t=1', () => {
    const { container } = render(<Globe />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('data-widget')).toBe('globe');
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('canvas')).not.toBeNull();

    withCanvas();
    const ref = createRef<WidgetHandle>();
    render(<Globe ref={ref} t={0} />);
    expect(draws).toBe(0);
    act(() => ref.current!.setT(1));
    // every land point and front sea point, plus body and gloss; settled sea points behind are culled
    expect(draws).toBeGreaterThan(800);
    expect(draws).toBeLessThan(1400);
    const full = draws;
    draws = 0;
    act(() => ref.current!.idle(1000));
    expect(draws).toBeGreaterThan(800);
    expect(Math.abs(draws - full)).toBeLessThan(100);
    // idle only repaints when the turn reaches its next step
    draws = 0;
    act(() => ref.current!.idle(1016));
    expect(draws).toBe(0);
    act(() => ref.current!.idle(1200));
    expect(draws).toBeGreaterThan(800);
    draws = 0;
    setCalm(true);
    act(() => ref.current!.idle(2000));
    expect(draws).toBe(0);
  });

  it('scatter: a canvas of 500 points that fill in, then twinkle while idle', () => {
    const { container } = render(<Scatter />);
    expect(container.querySelector('[data-widget="scatter"][aria-hidden="true"] canvas')).not.toBeNull();

    withCanvas();
    const ref = createRef<WidgetHandle>();
    render(<Scatter ref={ref} t={0} />);
    expect(draws).toBe(0);
    act(() => ref.current!.setT(0.5));
    expect(draws).toBeGreaterThan(100);
    expect(draws).toBeLessThan(500);
    draws = 0;
    act(() => ref.current!.setT(1));
    expect(draws).toBe(500);
    draws = 0;
    act(() => ref.current!.idle(1000));
    expect(draws).toBe(500);
    // the twinkle moves in steps: frames in between paint nothing
    draws = 0;
    act(() => ref.current!.idle(1050));
    expect(draws).toBe(0);
    act(() => ref.current!.idle(1100));
    expect(draws).toBe(500);
  });

  it.each(CASES)('%s at t=0 hides its zero-length strokes (a round cap would paint a dot)', (_name, el) => {
    const { container } = render(el(0));
    const zero = q(container, '[pathLength][stroke-dasharray="0 2"]');
    zero.forEach((p) => expect(p.getAttribute('visibility')).toBe('hidden'));
    expect(zero.length > 0).toBe(q(container, '[pathLength]').length > 0);
    const { container: c1 } = render(el(1));
    q(c1, '[pathLength][stroke-dasharray="1 2"]').forEach((p) => expect(p.getAttribute('visibility')).toBe('visible'));
  });
});

/** Clone a widget element with a ref attached. */
function withRef(el: ReactElement, ref: Ref<WidgetHandle>): ReactElement {
  const Type = el.type as ComponentType<{ ref?: Ref<WidgetHandle> }>;
  return <Type {...(el.props as object)} ref={ref} />;
}
