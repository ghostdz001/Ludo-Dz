import { cn } from '../lib/cn';

const CELL = 16;
const INK = '#8a7a52';

/** One track cell of the decorative preview board. */
function Cell({ x, y, fill = '#FFFDF6', children }: { x: number; y: number; fill?: string; children?: React.ReactNode }) {
  return (
    <g>
      <rect x={x} y={y} width={CELL} height={CELL} fill={fill} stroke={INK} strokeWidth={0.7} />
      {children}
    </g>
  );
}

function SafeStar({ x, y }: { x: number; y: number }) {
  return (
    <polygon
      transform={`translate(${x + 2.6} ${y + 2.2}) scale(0.68)`}
      points="8,0.8 10.1,5.9 15.6,6.4 11.3,9.9 12.7,15.3 8,12.2 3.3,15.3 4.7,9.9 0.4,6.4 5.9,5.9"
      fill="#C99327"
    />
  );
}

function Base({ x, y, color, dark }: { x: number; y: number; color: string; dark: string }) {
  const spots = [
    [24, 24],
    [72, 24],
    [24, 72],
    [72, 72],
  ] as const;
  return (
    <g>
      <rect x={x} y={y} width={96} height={96} fill={color} />
      <rect x={x + 12} y={y + 12} width={72} height={72} rx={10} fill="#FFFDF6" stroke={INK} strokeWidth={0.8} />
      {spots.map(([sx, sy]) => (
        <g key={`${sx}-${sy}`}>
          <circle cx={x + sx} cy={y + sy} r={x === 0 && y === 0 ? 0 : 11} fill="none" />
          <circle cx={x + sx} cy={y + sy} r={10.5} fill={color} stroke={dark} strokeWidth={2} />
          <circle cx={x + sx} cy={y + sy} r={4.2} fill="#FFFDF6" opacity={0.9} />
        </g>
      ))}
    </g>
  );
}

function TrackToken({ x, y, color, dark, animate = false, delay = '0s' }: { x: number; y: number; color: string; dark: string; animate?: boolean; delay?: string }) {
  return (
    <g
      className={animate ? 'animate-token-hop' : undefined}
      style={animate ? { transformBox: 'fill-box', transformOrigin: 'center', animationDelay: delay } : undefined}
    >
      <circle cx={x} cy={y + 2} r={9} fill="#000" opacity={0.18} />
      <circle cx={x} cy={y} r={9} fill={color} stroke={dark} strokeWidth={2.2} />
      <circle cx={x - 2.6} cy={y - 2.8} r={2.6} fill="#fff" opacity={0.85} />
    </g>
  );
}

/**
 * Decorative SVG preview of the final Ludo board (Phase 1 identity/aspect only).
 * It is intentionally NOT playable — the real engine arrives in Phase 2.
 */
export function BoardPreview({ className }: { className?: string }) {
  const topArm: React.ReactNode[] = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 3; c++) {
      const x = 96 + c * CELL;
      const y = r * CELL;
      const homeLane = c === 1 && r >= 1;
      topArm.push(
        <Cell key={`t-${r}-${c}`} x={x} y={y} fill={homeLane ? '#1DB954' : r === 1 && c === 0 ? '#E63B4E' : '#FFFDF6'}>
          {r === 2 && c === 2 ? <SafeStar x={x} y={y} /> : null}
        </Cell>,
      );
    }
  }
  const bottomArm: React.ReactNode[] = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 3; c++) {
      const x = 96 + c * CELL;
      const y = 144 + r * CELL;
      const homeLane = c === 1 && r <= 4;
      bottomArm.push(
        <Cell key={`b-${r}-${c}`} x={x} y={y} fill={homeLane ? '#2E7DE9' : r === 4 && c === 2 ? '#FFC21F' : '#FFFDF6'}>
          {r === 3 && c === 0 ? <SafeStar x={x} y={y} /> : null}
        </Cell>,
      );
    }
  }
  const leftArm: React.ReactNode[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const x = c * CELL;
      const y = 96 + r * CELL;
      const homeLane = r === 1 && c >= 1;
      leftArm.push(
        <Cell key={`l-${r}-${c}`} x={x} y={y} fill={homeLane ? '#E63B4E' : r === 2 && c === 1 ? '#2E7DE9' : '#FFFDF6'}>
          {r === 0 && c === 3 ? <SafeStar x={x} y={y} /> : null}
        </Cell>,
      );
    }
  }
  const rightArm: React.ReactNode[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const x = 144 + c * CELL;
      const y = 96 + r * CELL;
      const homeLane = r === 1 && c <= 4;
      rightArm.push(
        <Cell key={`r-${r}-${c}`} x={x} y={y} fill={homeLane ? '#FFC21F' : r === 0 && c === 4 ? '#1DB954' : '#FFFDF6'}>
          {r === 2 && c === 2 ? <SafeStar x={x} y={y} /> : null}
        </Cell>,
      );
    }
  }

  return (
    <svg viewBox="0 0 240 240" className={cn('h-auto w-full', className)} role="img" aria-label="Ludo board preview">
      <rect x={1} y={1} width={238} height={238} rx={14} fill="#FFF6E5" stroke="#C99327" strokeWidth={2.5} />
      <Base x={0} y={0} color="#E63B4E" dark="#B50D2C" />
      <Base x={144} y={0} color="#1DB954" dark="#0B7A38" />
      <Base x={0} y={144} color="#2E7DE9" dark="#1D5FB8" />
      <Base x={144} y={144} color="#FFC21F" dark="#C99327" />
      {topArm}
      {bottomArm}
      {leftArm}
      {rightArm}
      {/* Centre home */}
      <g stroke={INK} strokeWidth={0.8}>
        <polygon points="96,96 144,96 120,120" fill="#1DB954" />
        <polygon points="144,96 144,144 120,120" fill="#FFC21F" />
        <polygon points="144,144 96,144 120,120" fill="#2E7DE9" />
        <polygon points="96,144 96,96 120,120" fill="#E63B4E" />
      </g>
      <circle cx={120} cy={120} r={7} fill="#FFFDF6" strokeWidth={1.4} style={{ stroke: 'var(--theme-accent, #C99327)' }} />
      <path d="M120 115.2l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5Z" style={{ fill: 'var(--theme-primary2, #006233)' }} />
      {/* Travelling tokens on the track (decorative animation) */}
      <TrackToken x={128} y={40} color="#1DB954" dark="#0B7A38" animate delay="0s" />
      <TrackToken x={176} y={104} color="#FFC21F" dark="#C99327" animate delay="0.5s" />
      <TrackToken x={104} y={184} color="#2E7DE9" dark="#1D5FB8" animate delay="1s" />
      <TrackToken x={56} y={136} color="#E63B4E" dark="#B50D2C" animate delay="1.4s" />
    </svg>
  );
}
