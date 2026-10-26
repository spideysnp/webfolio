import { H, HORIZON, RINGS, TOWERS, W } from './sceneModel';

const RIBBONS = [
  'M -50 120 C 300 -60 560 40 820 200 S 1250 330 1700 150',
  'M -50 330 C 250 200 520 260 800 330 S 1300 400 1700 280',
];

/** Arc: peaks at 54% of the height, sweeps the full width. */
const arc = (gap: number) => {
  const peak = H * 0.54 + gap;
  return `M -20 ${peak + 60} Q ${W / 2} ${peak - 60} ${W + 20} ${peak + 60}`;
};

function TowerShape({ i, mirror }: { i: number; mirror?: boolean }) {
  const t = TOWERS[i];
  const x = t.x * W;
  const w = t.w * W;
  const h = t.h * H;
  const y = HORIZON - h;
  const side = w * 0.08;
  const props = mirror ? { 'data-tower-mirror': i } : { 'data-tower': i };
  return (
    <g {...props}>
      <rect x={x} y={y} width={w} height={h} rx={5} fill="url(#hud-glass)" />
      <rect x={x + w - side} y={y + 4} width={side} height={h - 4} fill="#9fc2e2" opacity={0.75} />
      <rect x={x} y={y} width={w} height={9} rx={4.5} fill="#fff" opacity={0.95} />
      <rect x={x} y={y + 4} width={1} height={h - 4} fill="#fff" opacity={0.9} />
    </g>
  );
}

export function HudScene() {
  const idx = TOWERS.map((_, i) => i);
  return (
    <svg
      className="hud-scene"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
    >
      <defs>
        <linearGradient id="hud-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9cc8f2" />
          <stop offset="0.55" stopColor="#d9ecfb" />
          <stop offset="0.62" stopColor="#fff" />
        </linearGradient>
        <pattern id="hud-dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r="6" fill="#fff" fillOpacity="0.12" />
        </pattern>
        <linearGradient id="hud-dotfade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.45" stopColor="#fff" />
          <stop offset="0.5" stopColor="#000" />
        </linearGradient>
        <mask id="hud-dotmask">
          <rect width={W} height={H} fill="url(#hud-dotfade)" />
        </mask>
        <linearGradient id="hud-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eaf4fc" />
          <stop offset="0.6" stopColor="#c6dff4" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient id="hud-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hud-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2f2f4" />
          <stop offset="1" stopColor="#ececee" />
        </linearGradient>
        <linearGradient id="hud-mirrorfade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id="hud-mirrormask" maskUnits="userSpaceOnUse" x="0" y={HORIZON} width={W} height={150}>
          <rect x="0" y={HORIZON} width={W} height={150} fill="url(#hud-mirrorfade)" />
        </mask>
        <filter id="hud-soft" x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur stdDeviation="1.5" />
        </filter>
        <filter id="hud-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <rect width={W} height={H} fill="url(#hud-sky)" />
      <rect width={W} height={H} fill="url(#hud-dots)" mask="url(#hud-dotmask)" />

      <g filter="url(#hud-soft)" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="10" strokeLinecap="round">
        {RIBBONS.map((d, i) => (
          <path key={i} className="hud-ribbon" d={d} strokeDasharray="900 60" />
        ))}
      </g>

      {RINGS.map((r, i) => (
        <g key={i} className={`hud-ring hud-ring-${i}`} fill="none" stroke="#fff">
          <circle cx={r.x} cy={r.y} r={r.r} strokeWidth="10" filter="url(#hud-glow)" opacity="0.8" />
          <circle cx={r.x} cy={r.y} r={r.r} strokeWidth="10" />
        </g>
      ))}

      <rect y={HORIZON} width={W} height={H - HORIZON} fill="url(#hud-floor)" />

      <g mask="url(#hud-mirrormask)">
        <g opacity="0.18" transform={`translate(0 ${2 * HORIZON}) scale(1 -1)`}>
          {idx.map((i) => (
            <TowerShape key={i} i={i} mirror />
          ))}
        </g>
      </g>

      {idx.map((i) => (
        <TowerShape key={i} i={i} />
      ))}

      <rect y={HORIZON - 40} width={W} height={80} fill="url(#hud-haze)" />

      <g fill="none" stroke="#8fb2ea" strokeWidth="3">
        <path d={arc(0)} />
        <path d={arc(13)} />
      </g>
    </svg>
  );
}
