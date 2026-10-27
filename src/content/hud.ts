/*
 * SAMPLE DATA — replaced by the v3 source later.
 * Everything the Systems HUD shows comes from here; panels never hard-code values.
 * Labels and shapes follow the fui-dash reference; the numbers are made up.
 */

export type ServerState = 'ONLINE' | 'OFFLINE';

export type HudData = {
  title: string;
  sub: string;
  badge: string;
  serverStatus: { label: string; state: ServerState }[];
  lookup: { code: string; value: number; bars: number[] }[];
  /** The reference's GPS block, in its on-screen order and with its own labels. */
  gps: { label: string; value: string }[];
  streamTag: string;
  stream: string[];
  signal: { value: number; series: number[] };
  matrix: number[][];
  packetFlow: { a: number[]; b: number[] };
  packetLoss: { segments: number[]; flowA: string; flowB: string; labelA: string; labelB: string };
  serverLog: string[];
  treeDepth: number[];
  force: number[];
  /** Small text block under FORCE (the reference's "computer grid" strings). */
  grid: string[];
  transmission: { a: number[]; b: number[]; labels: string[] };
  wave: number[];
  /** VIEW strip: a readout and the marker levels (0..1) on its rules. */
  view: { value: string; levels: number[] };
  /** SLIDERS: knob positions, 0..1. */
  sliders: number[];
  nodes: { name: string; ip: string; x: number; y: number }[];
};

/** A smooth, repeatable 0..1 series (no Math.random, so renders and tests are stable). */
const wave = Array.from({ length: 160 }, (_, i) => {
  const v = 0.5 + 0.28 * Math.sin(i * 0.37) + 0.14 * Math.sin(i * 1.13 + 1) + 0.08 * Math.sin(i * 2.71 + 2);
  return Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
});

export const hud: HudData = {
  title: '://CIRILO_DATA_NODE',
  sub: 'SERVER 12-D / LEVEL 3 / P3NWBSHG251.SHR.PROD.PHX3.SECURESERVER.NET',
  badge: 'NODE-672',
  serverStatus: [
    { label: 'SERVER 1', state: 'ONLINE' },
    { label: 'SERVER 2', state: 'ONLINE' },
    { label: 'SERVER 3', state: 'ONLINE' },
    { label: 'SERVER 4', state: 'OFFLINE' },
  ],
  lookup: [
    { code: 'LND', value: 787, bars: [0.8, 0.5] },
    { code: 'SYD', value: 556, bars: [0.6, 0.4] },
    { code: 'NYC', value: 19, bars: [0.5, 0.7] },
    { code: 'GER', value: 421, bars: [0.4, 0.6] },
    { code: 'IAL', value: 676, bars: [0.3, 0.2] },
    { code: 'LAX', value: 977, bars: [0.2, 0.5] },
    { code: 'DAC', value: 454, bars: [0.7, 0.3] },
    { code: 'PEW', value: 227, bars: [0.4, 0.6] },
  ],
  gps: [
    { label: 'LONGITUDE', value: 'N 51° 30\' 0.5486"' },
    { label: 'LATITUDE', value: 'W 0° 7\' 34.4503"' },
  ],
  streamTag: 'IMPORT_DATA',
  stream: [
    '>>> IMPORT SOCKET',
    '>>> IMPORT STRUCT',
    '>>> SOCKET.INET_NTOA(PACK)',
    '197.38.59.143',
    '>>> DISPLAYING DATA MATRIX',
    '7ANF8XAR HRDKRAE6 K9E7D2JL',
    '27N02L2L KWKJTLKF Q8MNWZE',
    'J9D9WAUZ S6SKCKS2 U9E2PC3P',
    'DJ3XFFAJ PQ8DM27C VVPYHB8',
    'UFUPH7HU 87Q4K9H4 B4BJW8YG',
    'K53SJUH3 J9SBJ8BS 8XC9',
    'MTEN PDCE2ESF JKVFXJAY N9UBRPEZ',
  ],
  signal: { value: 81, series: [0.3, 0.5, 0.4, 0.7, 0.6, 0.8, 0.55, 0.65, 0.45, 0.75, 0.6, 0.81] },
  matrix: [
    [0, 3, 3, 0],
    [9, 2, 4, 1],
    [0, 2, 4, 0],
    [0, 3, 3, 1],
  ],
  packetFlow: {
    a: [0.42, 0.55, 0.68, 0.9, 0.62, 0.78, 0.95, 0.7, 0.58, 0.82, 0.66, 0.5],
    b: [0.3, 0.48, 0.6, 0.72, 0.85, 0.52, 0.74, 0.88, 0.64, 0.7, 0.92, 0.44],
  },
  packetLoss: { segments: [0.22, 0.18, 0.1, 0.25, 0.25], flowA: '+175.08', flowB: '+127.05', labelA: 'FLOW A', labelB: 'FLOW B' },
  serverLog: [
    'SERVER1. MAINFRAME.LOG 217.146.191.18',
    'SERVER2. MAINFRAME.LOG 217.146.191.19',
    'SERVER3. MAINFRAME.LOG 87.248.125.48',
    'SERVER4. MAINFRAME.LOG 87.248.125.49',
    'SERVER5. MAINFRAME.LOG 98.136.63.35',
    'SERVER6. MAINFRAME.LOG 68.142.243.103',
    'SERVER7. MAINFRAME.LOG 98.139.134.96',
    'SERVER8. MAINFRAME.LOG 98.139.134.97',
  ],
  treeDepth: [0.9, 0.7, 0.55, 0.8, 0.4, 0.6],
  force: [78, 1, 10, 77, 15],
  grid: ['// COMPUTER GRID', 'STRING', 'CHAR', 'SZFORMATNAMEBUFFER25'],
  transmission: {
    a: [0.3, 0.35, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.35, 0.3],
    b: [0.28, 0.34, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.88, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.44, 0.36, 0.3],
    labels: ['ACTIVE 01', 'ACTIVE 02'],
  },
  wave,
  view: { value: '45.2', levels: [0.72, 0.38, 0.86, 0.5, 0.64, 0.28] },
  sliders: [0.62, 0.35, 0.8, 0.48],
  nodes: [
    { name: 'MAINFRAME A', ip: '12.34.32.34', x: 0.18, y: 0.32 },
    { name: 'MAINFRAME B', ip: '83.23.98.01', x: 0.66, y: 0.3 },
    { name: 'MAINFRAME C', ip: '54.32.88.65', x: 0.42, y: 0.78 },
  ],
};
