import { useMemo } from 'react';
import { PLAYER_COLOR_ORDER, type PlayerColor } from '../lib/types';
import {
  CENTER_COORD,
  FINISH_SLOTS,
  HOME_LANE_COORDS,
  SAFE_STAR_COORDS,
  START_COORDS,
  TRACK,
  positionForProgress,
  type Coord,
} from '../game/board';
import { PLAYER_HEX } from '../game/constants';
import { legalMoves } from '../game/engine';
import type { GameState } from '../game/types';
import { BOARD_HIT_RADIUS_UNITS } from '../lib/responsive';
import { cn } from '../lib/cn';

const CELL = 40;
const SIZE = 600;
const coordKey = ([x, y]: Coord) => `${x},${y}`;
const cellCenter = ([x, y]: Coord) => ({ cx: x * CELL + CELL / 2, cy: y * CELL + CELL / 2 });

const START_BY_COORD = new Map<PlayerColor, Coord>(
  PLAYER_COLOR_ORDER.map((c) => [c, START_COORDS[c]]),
);
const STAR_KEYS = new Set(SAFE_STAR_COORDS.map(coordKey));

function starPolygon(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * Shared-cell mini cluster offsets (visual only). Kept tight so that
 * offset + shrunk token radius (10) never exceeds the 20-unit cell
 * half-size — tokens on a shared cell stay inside their own cell.
 */
export const CLUSTER_OFFSETS: Array<[number, number]> = [
  [0, 0], [-7, -6], [7, -6], [-7, 6], [7, 6], [0, -8], [-8, 1], [8, 1], [0, 8],
];

/**
 * Visual base (home-yard) token spots — Phase 3.5A.1.
 * The engine's BASE_SLOTS (grid coordinates) are untouched; these
 * unit-space centres place the four white yard circles and the four
 * tokens well inside the yard's inner panel (48..192 local units):
 * every spot keeps a full slot radius (20) plus margin from the panel
 * edge, so no token or slot circle protrudes outside the yard panel.
 */
export const BASE_TOKEN_RADIUS = 14;
export const BASE_SLOT_RADIUS = 20;

const YARD_ORIGIN: Record<PlayerColor, readonly [number, number]> = {
  red: [0, 0],
  green: [360, 0],
  blue: [0, 360],
  yellow: [360, 360],
};

const BASE_SPOT_LOCAL: ReadonlyArray<readonly [number, number]> = [
  [72, 72], [168, 72], [72, 168], [168, 168],
];

export function visualBaseSpot(color: PlayerColor, tokenIndex: number): { x: number; y: number } {
  const [ox, oy] = YARD_ORIGIN[color];
  const [lx, ly] = BASE_SPOT_LOCAL[tokenIndex] ?? BASE_SPOT_LOCAL[0];
  return { x: ox + lx, y: oy + ly };
}

export interface AnimToken {
  color: PlayerColor;
  tokenIndex: number;
  progress: number;
}

export function LudoBoard({
  state,
  selectedTokenIndex,
  animToken,
  captureFlashTrackIndex,
  lastMovedToken,
  tokenLabel,
  onTokenClick,
  className,
}: {
  state: GameState;
  selectedTokenIndex: number | null;
  animToken: AnimToken | null;
  captureFlashTrackIndex: number | null;
  /** Phase 3.5B: token moved last (gold dashed ring), any player. */
  lastMovedToken?: { color: PlayerColor; tokenIndex: number } | null;
  tokenLabel: string;
  onTokenClick: (color: PlayerColor, tokenIndex: number) => void;
  className?: string;
}) {
  const current = state.players[state.currentPlayerIndex];
  const moves = useMemo(() => legalMoves(state), [state]);
  const movable = useMemo(() => new Set(moves.map((m) => m.tokenIndex)), [moves]);

  const destinations = useMemo(() => {
    const seen = new Map<string, { cx: number; cy: number; tokenIndex: number }>();
    for (const m of moves) {
      const pos = positionForProgress(m.color, m.tokenIndex, m.to);
      const key = `${pos.zone}:${coordKey(pos.coord)}`;
      if (!seen.has(key)) seen.set(key, { ...cellCenter(pos.coord), tokenIndex: m.tokenIndex });
    }
    return [...seen.values()];
  }, [moves]);

  // Cluster tokens sharing a cell so every token stays visible/clickable.
  const tokenLayout = useMemo(() => {
    type Entry = { color: PlayerColor; tokenIndex: number; x: number; y: number; r: number };
    const groups = new Map<string, Entry[]>();
    const entries: Entry[] = [];
    for (const player of state.players) {
      for (const token of player.tokens) {
        const progress =
          animToken && animToken.color === token.color && animToken.tokenIndex === token.tokenIndex
            ? animToken.progress
            : token.progress;
        const pos = positionForProgress(token.color, token.tokenIndex, progress);
        const baseSpot = pos.zone === 'base' ? visualBaseSpot(token.color, token.tokenIndex) : null;
        const { cx, cy } = baseSpot ? { cx: baseSpot.x, cy: baseSpot.y } : cellCenter(pos.coord);
        const key = `${pos.zone}:${coordKey(pos.coord)}`;
        const list = groups.get(key) ?? [];
        const slot = list.length;
        const [dx, dy] = CLUSTER_OFFSETS[Math.min(slot, CLUSTER_OFFSETS.length - 1)];
        const shared = pos.zone === 'track' || pos.zone === 'homeLane';
        const entry: Entry = {
          color: token.color,
          tokenIndex: token.tokenIndex,
          x: cx + (shared ? dx : 0),
          y: cy + (shared ? dy : 0),
          r: pos.zone === 'base' ? BASE_TOKEN_RADIUS : pos.zone === 'finished' ? 11 : 15,
        };
        list.push(entry);
        groups.set(key, list);
        entries.push(entry);
      }
    }
    for (const list of groups.values()) {
      if (list.length > 1) for (const e of list) e.r = Math.min(e.r, 10);
    }
    return entries;
  }, [state, animToken]);

  const startColorByKey = useMemo(() => {
    const m = new Map<string, PlayerColor>();
    for (const c of PLAYER_COLOR_ORDER) m.set(coordKey(START_COORDS[c]), c);
    return m;
  }, []);

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className={cn('h-auto w-full select-none [touch-action:manipulation]', className)}
      role="img"
      aria-label="Ludo board"
    >
      <rect x={4} y={4} width={SIZE - 8} height={SIZE - 8} rx={26} fill="#FFF6E5" />
      <rect
        x={4} y={4} width={SIZE - 8} height={SIZE - 8} rx={26} fill="none" strokeWidth={7}
        style={{ stroke: PLAYER_HEX[current.color].main }}
      />

      {/* Bases */}
      {PLAYER_COLOR_ORDER.map((color) => {
        const isRight = color === 'green' || color === 'yellow';
        const isBottom = color === 'blue' || color === 'yellow';
        const bx = isRight ? 360 : 0;
        const by = isBottom ? 360 : 0;
        return (
          <g key={color}>
            <rect x={bx} y={by} width={240} height={240} fill={PLAYER_HEX[color].main} />
            <rect x={bx + 48} y={by + 48} width={144} height={144} rx={20} fill="#FFFDF6" stroke="#B8A77E" strokeWidth={1.5} />
            {[0, 1, 2, 3].map((slot) => {
              const spot = visualBaseSpot(color, slot);
              return (
                <circle key={slot} cx={spot.x} cy={spot.y} r={BASE_SLOT_RADIUS} fill={PLAYER_HEX[color].soft} stroke={PLAYER_HEX[color].dark} strokeWidth={2} />
              );
            })}
          </g>
        );
      })}

      {/* Shared track */}
      {TRACK.map((coord) => {
        const key = coordKey(coord);
        const startColor = startColorByKey.get(key);
        const isStar = STAR_KEYS.has(key);
        return (
          <g key={key}>
            <rect
              x={coord[0] * CELL} y={coord[1] * CELL} width={CELL} height={CELL}
              fill={startColor ? PLAYER_HEX[startColor].main : isStar ? '#FBE9B7' : '#FFFDF6'}
              stroke="#C9B78A" strokeWidth={1}
            />
            {isStar ? (
              <polygon points={starPolygon(coord[0] * CELL + 20, coord[1] * CELL + 20, 13)} fill="#C99327" stroke="#8A6A14" strokeWidth={1} />
            ) : null}
          </g>
        );
      })}

      {/* Home lanes */}
      {PLAYER_COLOR_ORDER.map((color) =>
        HOME_LANE_COORDS[color].map(([gx, gy]) => (
          <rect
            key={`${color}-${gx}-${gy}`}
            x={gx * CELL} y={gy * CELL} width={CELL} height={CELL}
            fill={PLAYER_HEX[color].main} stroke={PLAYER_HEX[color].dark} strokeWidth={1}
          />
        )),
      )}

      {/* Centre */}
      <g stroke="#8A7A52" strokeWidth={1.5}>
        <polygon points="240,240 360,240 300,300" fill={PLAYER_HEX.green.main} />
        <polygon points="360,240 360,360 300,300" fill={PLAYER_HEX.yellow.main} />
        <polygon points="360,360 240,360 300,300" fill={PLAYER_HEX.blue.main} />
        <polygon points="240,360 240,240 300,300" fill={PLAYER_HEX.red.main} />
      </g>
      <circle cx={300} cy={300} r={17} fill="#FFFDF6" strokeWidth={2} style={{ stroke: 'var(--theme-accent, #C99327)' }} />
      <polygon points={starPolygon(300, 300, 10)} style={{ fill: 'var(--theme-primary2, #006233)' }} />

      {/* Capture flash */}
      {captureFlashTrackIndex !== null ? (
        (() => {
          const [gx, gy] = TRACK[captureFlashTrackIndex];
          const fx = gx * CELL + 20;
          const fy = gy * CELL + 20;
          return (
            <>
              <circle
                cx={fx} cy={fy} r={27} fill="#D21034" opacity={0.3}
                stroke="#D21034" strokeWidth={4} className="animate-pulse" pointerEvents="none"
              />
              <g className="ludo-capture-burst" pointerEvents="none">
                <polygon
                  points={starPolygon(fx, fy, 30)}
                  fill="#FFC857" opacity={0.9} stroke="#D21034" strokeWidth={2}
                />
              </g>
            </>
          );
        })()
      ) : null}

      {/* Destination highlights */}
      {destinations.map((d) => (
        <circle
          key={`${d.cy}-${d.cx}`}
          cx={d.cx} cy={d.cy} r={21} fill="#FFC857" opacity={0.35}
          stroke="#C99327" strokeWidth={3.5} strokeDasharray="6 5" className="animate-pulse" pointerEvents="none"
        />
      ))}

      {/* Tokens */}
      {tokenLayout.map((entry) => {
        const hex = PLAYER_HEX[entry.color];
        const isMovable = entry.color === current.color && movable.has(entry.tokenIndex) && state.phase === 'move';
        const isSelected = isMovable && selectedTokenIndex === entry.tokenIndex;
        const isLastMoved =
          !!lastMovedToken && lastMovedToken.color === entry.color && lastMovedToken.tokenIndex === entry.tokenIndex;
        return (
          <g
            key={`${entry.color}-${entry.tokenIndex}`}
            transform={`translate(${entry.x} ${entry.y})`}
            style={{
              transition: 'transform 180ms ease-in-out',
              cursor: isMovable ? 'pointer' : 'default',
            }}
            role={isMovable ? 'button' : undefined}
            tabIndex={isMovable ? 0 : undefined}
            aria-label={isMovable ? `${tokenLabel} ${entry.tokenIndex + 1}` : undefined}
            onClick={
              isMovable
                ? (e) => {
                    e.stopPropagation();
                    onTokenClick(entry.color, entry.tokenIndex);
                  }
                : undefined
            }
            onKeyDown={
              isMovable
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onTokenClick(entry.color, entry.tokenIndex);
                    }
                  }
                : undefined
            }
          >
            {isLastMoved ? (
              <circle
                r={entry.r + 6} fill="none" stroke="#FFD23F" strokeWidth={4}
                strokeDasharray="5 4" className="ludo-last-moved-ring" pointerEvents="none"
              />
            ) : null}
            {isMovable ? (
              <circle r={entry.r + 5} fill="none" stroke="#C99327" strokeWidth={isSelected ? 5 : 3.5} className="animate-pulse" />
            ) : null}
            <circle cy={3} r={entry.r} fill="#000" opacity={0.18} />
            <circle r={entry.r} fill={hex.main} stroke={hex.dark} strokeWidth={2.6} />
            <circle r={entry.r * 0.58} fill="#FFFDF6" opacity={0.92} />
            <circle r={entry.r * 0.3} fill={hex.dark} />
            <text
              y={entry.r * 0.38} textAnchor="middle" fontSize={entry.r * 0.85} fontWeight={800}
              fill="#FFFDF6" stroke={hex.dark} strokeWidth={0.6} pointerEvents="none"
            >
              {entry.tokenIndex + 1}
            </text>
            {isMovable ? <circle r={BOARD_HIT_RADIUS_UNITS} fill="transparent" /> : null}
          </g>
        );
      })}

    </svg>
  );
}

export { CENTER_COORD, FINISH_SLOTS, START_BY_COORD };
