import { readFileSync } from 'node:fs';
import { hud } from './hud';

describe('hud sample data', () => {
  it('says it is sample data to be replaced by the v3 source', () => {
    expect(readFileSync('src/content/hud.ts', 'utf8')).toMatch(/SAMPLE DATA — replaced by the v3 source later/);
  });

  it('the sample data has every series at its stated length', () => {
    expect(hud.title).toBe('://CIRILO_DATA_NODE');
    expect(hud.badge).toBe('NODE-672');
    expect(hud.serverStatus).toHaveLength(4);
    expect(hud.lookup.map((r) => r.code)).toEqual(['LND', 'SYD', 'NYC', 'GER', 'IAL', 'LAX', 'DAC', 'PEW']);
    expect(hud.matrix).toHaveLength(4);
    hud.matrix.forEach((row) => expect(row).toHaveLength(4));
    expect(hud.packetFlow.a).toHaveLength(12);
    expect(hud.packetFlow.b).toHaveLength(12);
    expect(hud.serverLog).toHaveLength(8);
    expect(hud.treeDepth).toHaveLength(6);
    expect(hud.force).toHaveLength(5);
    expect(hud.transmission.a).toHaveLength(18);
    expect(hud.transmission.b).toHaveLength(18);
    expect(hud.wave).toHaveLength(160);
    expect(hud.nodes).toHaveLength(3);
    expect(hud.stream.length).toBeGreaterThan(0);
    expect(hud.signal.series.length).toBeGreaterThan(1);
    expect(hud.packetLoss.segments.length).toBeGreaterThan(1);
    expect(hud.gps.map((g) => g.label)).toEqual(['LONGITUDE', 'LATITUDE']);
    expect(hud.transmission.labels).toEqual(['ACTIVE 01', 'ACTIVE 02']);
    expect([hud.packetLoss.labelA, hud.packetLoss.labelB]).toEqual(['FLOW A', 'FLOW B']);
    expect(hud.streamTag).toBe('IMPORT_DATA');
  });

  it('server states are ONLINE or OFFLINE and series are finite numbers', () => {
    hud.serverStatus.forEach((s) => expect(['ONLINE', 'OFFLINE']).toContain(s.state));
    const series = [
      ...hud.lookup.flatMap((r) => [r.value, ...r.bars]),
      ...hud.matrix.flat(),
      ...hud.packetFlow.a,
      ...hud.packetFlow.b,
      ...hud.treeDepth,
      ...hud.force,
      ...hud.transmission.a,
      ...hud.transmission.b,
      ...hud.wave,
      ...hud.signal.series,
      ...hud.packetLoss.segments,
      ...hud.nodes.flatMap((n) => [n.x, n.y]),
    ];
    series.forEach((v) => expect(Number.isFinite(v)).toBe(true));
  });
});
