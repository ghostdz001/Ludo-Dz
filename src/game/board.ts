import type { PlayerColor } from '../lib/types';
import { BASE_PROGRESS, FINISH_PROGRESS, HOME_LANE_START, LAST_TRACK_PROGRESS, TRACK_LENGTH } from './constants';

export type Coord = readonly [number, number];

/**
 * Shared 52-cell circuit in movement order (15×15 grid coordinates).
 * Built by walking the cross arms, then reversed so tokens travel
 * clockwise and each colour's junction cell sits exactly two cells
 * before its start cell (where its home lane branches off).
 */
function buildTrack(): Coord[] {
  const raw: Coord[] = [];
  for (let r = 0; r <= 5; r++) raw.push([6, r]); // top arm, left column ↓
  for (let c = 5; c >= 0; c--) raw.push([c, 6]); // left arm, top row ←
  raw.push([0, 7]); // left tip
  for (let c = 0; c <= 5; c++) raw.push([c, 8]); // left arm, bottom row →
  for (let r = 9; r <= 14; r++) raw.push([6, r]); // bottom arm, left column ↓
  raw.push([7, 14]); // bottom tip
  for (let r = 14; r >= 9; r--) raw.push([8, r]); // bottom arm, right column ↑
  for (let c = 9; c <= 14; c++) raw.push([c, 8]); // right arm, bottom row →
  raw.push([14, 7]); // right tip
  for (let c = 14; c >= 9; c--) raw.push([c, 6]); // right arm, top row ←
  for (let r = 5; r >= 0; r--) raw.push([8, r]); // top arm, right column ↑
  raw.push([7, 0]); // top tip
  return raw.reverse();
}

export const TRACK: readonly Coord[] = buildTrack();

/** Coloured start cell per player (progress 0). */
export const START_COORDS: Record<PlayerColor, Coord> = {
  red: [1, 6],
  green: [8, 1],
  yellow: [13, 8],
  blue: [6, 13],
};

/** Star safe cells (in addition to the four start cells). */
export const SAFE_STAR_COORDS: readonly Coord[] = [
  [6, 2],
  [12, 6],
  [8, 12],
  [2, 8],
];

/** Own 5-cell home lane per player, from the junction toward the centre. */
export const HOME_LANE_COORDS: Record<PlayerColor, readonly Coord[]> = {
  red: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  yellow: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};

/** Base token slot centres (grid units) per player. */
export const BASE_SLOTS: Record<PlayerColor, readonly Coord[]> = {
  red: [[2, 2], [4, 2], [2, 4], [4, 4]],
  green: [[10, 2], [12, 2], [10, 4], [12, 4]],
  blue: [[2, 10], [4, 10], [2, 12], [4, 12]],
  yellow: [[10, 10], [12, 10], [10, 12], [12, 12]],
};

/** Finished token slots inside the centre (grid units). */
export const FINISH_SLOTS: Record<PlayerColor, readonly Coord[]> = {
  red: [[6.1, 6.3], [6.1, 7], [6.1, 7.7], [5.6, 7]],
  green: [[6.3, 6.1], [7, 6.1], [7.7, 6.1], [7, 5.6]],
  yellow: [[7.9, 6.3], [7.9, 7], [7.9, 7.7], [8.4, 7]],
  blue: [[6.3, 7.9], [7, 7.9], [7.7, 7.9], [7, 8.4]],
};

export const CENTER_COORD: Coord = [7, 7];

function coordKey([x, y]: Coord): string {
  return `${x},${y}`;
}

const TRACK_INDEX_BY_COORD = new Map(TRACK.map((coord, i) => [coordKey(coord), i]));

export function trackIndexOf(coord: Coord): number {
  const idx = TRACK_INDEX_BY_COORD.get(coordKey(coord));
  if (idx === undefined) throw new Error(`Not a track cell: ${coord.join(',')}`);
  return idx;
}

export const START_INDEX: Record<PlayerColor, number> = {
  red: trackIndexOf(START_COORDS.red),
  green: trackIndexOf(START_COORDS.green),
  yellow: trackIndexOf(START_COORDS.yellow),
  blue: trackIndexOf(START_COORDS.blue),
};

/** All safe track indices: the 4 coloured starts + 4 star cells. */
export const SAFE_TRACK_INDICES: ReadonlySet<number> = new Set<number>([
  ...Object.values(START_INDEX),
  ...SAFE_STAR_COORDS.map((c) => trackIndexOf(c)),
]);

export function isSafeTrackIndex(trackIndex: number): boolean {
  return SAFE_TRACK_INDICES.has(((trackIndex % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH);
}

/** Absolute track index for a player's relative progress (0..50). */
export function trackIndexForProgress(color: PlayerColor, progress: number): number {
  return (((START_INDEX[color] + progress) % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

/** Forward distance along the circuit from one track index to another (0..51). */
export function trackDistance(fromIdx: number, toIdx: number): number {
  return (((toIdx - fromIdx) % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

export type TokenPosition =
  | { zone: 'base'; slot: number; coord: Coord }
  | { zone: 'track'; slot: number; coord: Coord; trackIndex: number }
  | { zone: 'homeLane'; slot: number; coord: Coord; laneIndex: number }
  | { zone: 'finished'; slot: number; coord: Coord };

/** Resolves the board coordinate for a token at a given progress. */
export function positionForProgress(color: PlayerColor, tokenIndex: number, progress: number): TokenPosition {
  if (progress === BASE_PROGRESS) {
    return { zone: 'base', slot: tokenIndex, coord: BASE_SLOTS[color][tokenIndex] };
  }
  if (progress > LAST_TRACK_PROGRESS && progress < FINISH_PROGRESS) {
    const laneIndex = progress - HOME_LANE_START;
    return { zone: 'homeLane', slot: tokenIndex, coord: HOME_LANE_COORDS[color][laneIndex], laneIndex };
  }
  if (progress === FINISH_PROGRESS) {
    return { zone: 'finished', slot: tokenIndex, coord: FINISH_SLOTS[color][tokenIndex] };
  }
  const trackIndex = trackIndexForProgress(color, progress);
  return { zone: 'track', slot: tokenIndex, coord: TRACK[trackIndex], trackIndex };
}
