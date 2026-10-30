import { readFileSync } from 'node:fs';
import { act, render, screen, within } from '@testing-library/react';
import { hud } from '../../content/hud';
import { setCalm } from '../../engine/calm';
import { layout } from '../../engine/layout';
import { setShell } from '../../shell/shellState';
import { Hud } from './Hud';

/** Panel labels in reading order (the order a single column shows below 1024 px). */
const ORDER = [
  'SERVER_STATUS',
  'LOOKUP_DATA',
  'GPS_DATA',
  'TRANSMISSION',
  '12-AT',
  'VIEW',
  'SLIDERS',
  'FORCE',
  'COMPUTER_GRID',
  'LOCATION',
  'SERVER_DATA',
  'TREE_DEPTH',
  'SECTOR_SCAN',
  'DATA_STREAM',
  'SIGNAL_STRENGTH',
  'MATRIX_DATA',
  'PACKET_DATA_FLOW',
  'VISUAL_ANALYSIS',
  'PACKET_LOSS',
  'DIAGNOSTIC_DATA',
];

const WIDGETS = ['ring', 'globe', 'transmission', 'scope', 'view', 'sliders', 'dial', 'sector', 'sparkline', 'flow', 'scatter', 'loss-bar', 'network', 'tree', 'wave'];

describe('Hud (end state)', () => {
  // the content tests read the finished HUD: calm shows the end state at once
  beforeEach(() => setCalm(true));

  it('leaves the Systems heading to Home (it exists before the lazy chunk), the scene behind, aria-hidden', () => {
    const { container } = render(<Hud />);
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(container.querySelector('svg.hud-scene')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText(hud.title)).toBeInTheDocument();
    expect(screen.getByText(hud.badge)).toBeInTheDocument();
  });

  it('renders every reference panel as a labelled region', () => {
    render(<Hud />);
    const names = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(names).toEqual(expect.arrayContaining(ORDER));
    screen.getAllByRole('region').forEach((r) => {
      expect(r.tagName).toBe('SECTION');
      expect(r.getAttribute('data-boot')).toBeTruthy();
      expect(r.style.gridArea).toBeTruthy();
    });
    const boots = screen.getAllByRole('region').map((r) => r.getAttribute('data-boot'));
    expect(new Set(boots).size).toBe(boots.length);
  });

  it('leaves an aria-hidden placeholder for every graphic widget', () => {
    const { container } = render(<Hud />);
    for (const name of WIDGETS) {
      const el = container.querySelector(`[data-widget="${name}"]`);
      expect(el, name).not.toBeNull();
      expect(el!.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('tables are real tables with the sample values', () => {
    render(<Hud />);
    const lookup = within(screen.getByRole('region', { name: 'LOOKUP_DATA' })).getByRole('table');
    const rows = within(lookup).getAllByRole('row');
    expect(rows).toHaveLength(hud.lookup.length);
    hud.lookup.forEach((r, i) => {
      expect(within(rows[i]).getByRole('rowheader')).toHaveTextContent(r.code);
      expect(rows[i]).toHaveTextContent(String(r.value));
    });

    const matrix = within(screen.getByRole('region', { name: 'MATRIX_DATA' })).getByRole('table');
    const cells = within(matrix).getAllByRole('cell').map((c) => c.textContent);
    expect(cells).toEqual(hud.matrix.flat().map(String));
  });

  it('text panels show their sample values', () => {
    render(<Hud />);
    const status = screen.getByRole('region', { name: 'SERVER_STATUS' });
    const items = within(status).getAllByRole('listitem');
    expect(items).toHaveLength(hud.serverStatus.length);
    hud.serverStatus.forEach((s, i) => expect(items[i]).toHaveTextContent(`${s.label} ${s.state}`));
    const gps = screen.getByRole('region', { name: 'GPS_DATA' });
    expect(within(gps).getAllByRole('term').map((t) => t.textContent)).toEqual(hud.gps.map((g) => g.label));
    expect(within(gps).getAllByRole('definition').map((d) => d.textContent)).toEqual(hud.gps.map((g) => g.value));
    const log = screen.getByRole('region', { name: 'SERVER_DATA' });
    expect(within(log).getAllByRole('listitem').map((li) => li.textContent)).toEqual(hud.serverLog);
    const force = screen.getByRole('region', { name: 'FORCE' });
    hud.force.forEach((v) => expect(force).toHaveTextContent(String(v)));
    const stream = screen.getByRole('region', { name: 'DATA_STREAM' });
    hud.stream.forEach((line) => expect(stream).toHaveTextContent(line));
    expect(screen.getByRole('region', { name: 'SIGNAL_STRENGTH' })).toHaveTextContent(String(hud.signal.value));
    const loss = screen.getByRole('region', { name: 'PACKET_LOSS' });
    // in a <dl> each name (dt) comes before its value (dd)
    loss.querySelectorAll('dl > div').forEach((pair) => {
      expect([...pair.children].map((c) => c.tagName)).toEqual(['DT', 'DD']);
    });
    expect(within(loss).getAllByRole('term').map((t) => t.textContent)).toEqual([hud.packetLoss.labelA, hud.packetLoss.labelB]);
    expect(within(loss).getAllByRole('definition').map((d) => d.textContent)).toEqual([hud.packetLoss.flowA, hud.packetLoss.flowB]);
  });

  it('labels come from the sample data, not the components', () => {
    const { container } = render(<Hud />);
    expect(container.querySelector('.hud-tag')).toHaveTextContent(hud.streamTag);
    expect([...container.querySelectorAll('.hud-caption span')].map((s) => s.textContent)).toEqual(hud.transmission.labels);
    for (const f of ['Gps', 'PacketLoss', 'DataStream']) {
      const src = readFileSync(`src/home/hud/panels/${f}.tsx`, 'utf8');
      expect(src).not.toMatch(/LONGITUDE|LATITUDE|FLOW [AB]|IMPORT_DATA/);
    }
    expect(readFileSync('src/home/hud/Hud.tsx', 'utf8')).not.toMatch(/ACTIVE 0/);
  });

  it('below 1024 px the scene is one window tall at the top, the floor colour continues below', () => {
    const { container } = render(<Hud />);
    expect(container.querySelector('svg.hud-scene')?.getAttribute('style') ?? '').toBe('');
    const css = readFileSync('src/styles/index.css', 'utf8');
    const narrow = css.slice(css.indexOf('@media (max-width: 1023.98px)'));
    expect(narrow).toMatch(/\.hud-scene\s*\{[^}]*height:\s*100vh/);
    expect(narrow).toMatch(/\.hud-section\s*\{[^}]*background:\s*#ececee/);
  });

  it('text stays readable: >= 10 px in the frame, >= 11 px in the single column', () => {
    const css = readFileSync('src/styles/index.css', 'utf8');
    const block = css.slice(css.indexOf('/* Systems HUD'));
    const sizes = [...block.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    sizes.forEach((px) => expect(px).toBeGreaterThanOrEqual(10));
    const narrow = block.slice(block.indexOf('@media (max-width: 1023.98px)'));
    expect(narrow).toMatch(/font-size:\s*11px/);
  });

  it('below 1024 px the panels follow reading order', () => {
    render(<Hud />);
    const names = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(names).toEqual(ORDER);
    const css = readFileSync('src/styles/index.css', 'utf8');
    expect(css).toMatch(/grid-template-columns:\s*97fr 123fr 77fr 120fr 75fr 80fr 144fr 46fr/);
    expect(css).toMatch(/@media \(max-width: 1023\.98px\)/);
    expect(css).toMatch(/@supports not \(\(backdrop-filter/);
  });
});

/* ------------------------------------------------------------------ boot clock */

let queue: FrameRequestCallback[] = [];
let now = 0;
/** Run the shared loop for `ms`, one frame every 50 ms (the loop clamps dt at 100). */
const run = (ms: number) =>
  act(() => {
    for (const end = now + ms; now < end; ) {
      now += 50;
      const q = queue;
      queue = [];
      for (const cb of q) cb(now);
    }
  });
/** The section is one 800 px window tall, 1000 px down the page. */
const BOX = { top: 1000, h: 800 };
const scrollTo = (y: number) => vi.spyOn(window, 'scrollY', 'get').mockReturnValue(y);
const mount = () =>
  render(
    <section id="hud">
      <Hud />
    </section>,
  );
const section = () => document.getElementById('hud') as HTMLElement;
const title = () => section().querySelector('.hud-title-text')!.textContent;
const bootP = (sel: string) => (section().querySelector(sel) as HTMLElement).style.getPropertyValue('--p');
const ringOpacity = () => section().querySelector('[data-rings]')!.getAttribute('opacity');
const spins = () => [...section().querySelectorAll('[data-widget="ring"] [data-spin]')].map((g) => g.getAttribute('transform'));
const lookupNums = () => [...section().querySelectorAll('.hud-lookup td.num')].map((td) => td.textContent);

describe('Hud boot', () => {
  beforeEach(() => {
    queue = [];
    now = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (queue.push(cb), queue.length));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
    vi.spyOn(layout, 'box').mockImplementation((id) => (id === 'hud' ? BOX : { top: 0, h: 0 }));
    layout.vh = 800;
    scrollTo(0);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders at t = 0: nothing typed, panels and rows hidden, widgets at 0', () => {
    mount();
    expect(title()).toBe('');
    expect(section().querySelector('.hud')).toHaveClass('is-booting');
    expect(bootP('[data-boot="lookup"]')).toBe('0');
    expect(bootP('.hud-lookup tr')).toBe('0');
    expect(lookupNums().every((n) => n === '0')).toBe(true);
    expect(ringOpacity()).toBe('0');
  });

  it('the boot starts at 40% in view, freezes off-screen, resumes on return', () => {
    mount();
    scrollTo(300); // 12.5% in view
    run(1000);
    expect(title()).toBe('');
    scrollTo(520); // 40%
    run(700);
    const typedSoFar = title()!;
    expect(typedSoFar.length).toBeGreaterThan(0);
    expect(typedSoFar).not.toBe(hud.title);
    expect(section()).not.toHaveClass('off');

    scrollTo(3000); // gone
    run(2000);
    expect(title()).toBe(typedSoFar);
    expect(section()).toHaveClass('off');

    scrollTo(1000);
    run(300);
    expect(section()).not.toHaveClass('off');
    expect(title()!.length).toBeGreaterThan(typedSoFar.length);
    run(6000);
    expect(title()).toBe(hud.title);
    expect(section().querySelector('.hud')).not.toHaveClass('is-booting');
    expect(bootP('[data-boot="lookup"]')).toBe('');
    expect(ringOpacity()).toBe('1');
    expect(lookupNums()).toEqual(hud.lookup.map((r) => String(r.value)));
  });

  it('does not run while the page is covered', () => {
    mount();
    scrollTo(1000);
    act(() => setShell({ covered: true }));
    run(1000);
    expect(title()).toBe('');
    act(() => setShell({ covered: false }));
    run(500);
    expect(title()).not.toBe('');
  });

  it('the rings start turning as soon as they are drawn, not when the whole boot ends', () => {
    mount();
    scrollTo(1000);
    run(2600); // the ring finishes drawing in at 2400 ms; the boot runs to 6000 ms
    const s0 = spins();
    run(800);
    expect(spins()).not.toEqual(s0);
  });

  it('idles after the boot: rings turn, two lookup numbers tick every 2 s, only in view', () => {
    mount();
    scrollTo(1000);
    run(6100);
    const s0 = spins();
    run(1000);
    const s1 = spins();
    expect(s1).not.toEqual(s0);
    // alternating directions
    const deg = s1.map((t) => Number(/rotate\((-?[\d.]+)\)/.exec(t!)![1]));
    expect(Math.sign(deg[deg.length - 1])).not.toBe(Math.sign(deg[deg.length - 2]));

    const base = hud.lookup.map((r) => String(r.value));
    run(2100);
    const ticked = lookupNums();
    const changed = ticked.filter((n, i) => n !== base[i]);
    expect(changed).toHaveLength(2);

    scrollTo(3000);
    run(100);
    const frozen = [spins(), lookupNums()];
    run(5000);
    expect([spins(), lookupNums()]).toEqual(frozen);
  });

  it('calm after idle puts the ticked numbers back on their data values', () => {
    mount();
    scrollTo(1000);
    run(6100 + 2100);
    expect(lookupNums()).not.toEqual(hud.lookup.map((r) => String(r.value)));
    act(() => setCalm(true));
    expect(lookupNums()).toEqual(hud.lookup.map((r) => String(r.value)));
  });

  it('is aria-busy while booting, not after', () => {
    mount();
    expect(section().querySelector('.hud')).toHaveAttribute('aria-busy', 'true');
    scrollTo(1000);
    run(6100);
    expect(section().querySelector('.hud')).not.toHaveAttribute('aria-busy');
  });

  it('calm: all at the end state at once, no frame task work', () => {
    setCalm(true);
    mount();
    expect(title()).toBe(hud.title);
    expect(section().querySelector('.hud')).not.toHaveClass('is-booting');
    expect(ringOpacity()).toBe('1');
    scrollTo(1000);
    const s0 = spins();
    run(3000);
    expect(spins()).toEqual(s0);
    expect(lookupNums()).toEqual(hud.lookup.map((r) => String(r.value)));
  });

  it('calm switched on mid-boot jumps everything to the end', () => {
    mount();
    scrollTo(1000);
    run(1000);
    expect(title()).not.toBe(hud.title);
    act(() => setCalm(true));
    expect(title()).toBe(hud.title);
    expect(ringOpacity()).toBe('1');
    expect(bootP('[data-boot="lookup"]')).toBe('');
    expect(section().querySelector('.hud')).not.toHaveClass('is-booting');
    expect(lookupNums()).toEqual(hud.lookup.map((r) => String(r.value)));
  });

  it('leaving Home mid-boot leaves no frame task or timer behind', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] });
    const { unmount } = mount();
    scrollTo(1000);
    run(1000);
    unmount();
    run(100);
    expect(queue).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
