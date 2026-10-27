import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import { hud } from '../../content/hud';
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

describe('Hud', () => {
  it('has the sr-only Systems heading and the scene behind, aria-hidden', () => {
    const { container } = render(<Hud />);
    const h2 = screen.getByRole('heading', { level: 2, name: 'Systems' });
    expect(h2.id).toBe('hud-title');
    expect(h2).toHaveClass('sr-only');
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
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
