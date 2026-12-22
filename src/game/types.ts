import type { AIDifficulty, PlayerColor, SeatKind } from '../lib/types';

/** Injectable randomness (tests pass deterministic sequences). */
export type Rng = () => number;

export type GamePhase = 'roll' | 'move' | 'finished';

export interface TokenRef {
  color: PlayerColor;
  tokenIndex: number;
}

export interface TokenState extends TokenRef {
  /**
   * -1      → in base
   * 0..50   → shared track, offset from this player's start cell
   * 51..55  → own 5-cell home lane
   * 56      → finished (reached the centre)
   */
  progress: number;
}

export interface PlayerConfigInput {
  color: PlayerColor;
  name: string;
  kind: SeatKind;
  characterId?: string;
  aiDifficulty?: AIDifficulty;
}

export interface PlayerState extends PlayerConfigInput {
  kind: SeatKind;
  aiDifficulty: AIDifficulty;
  tokens: TokenState[];
  captures: number;
  rolls: number;
  sixes: number;
}

export interface GameState {
  players: PlayerState[];
  currentPlayerIndex: number;
  diceValue: number | null;
  phase: GamePhase;
  /** Consecutive sixes rolled within the current turn sequence. */
  consecutiveSixes: number;
  winnerColor: PlayerColor | null;
  /** Winner first, then unfinished players by finished tokens / total progress. */
  rankings: PlayerColor[];
  turnNumber: number;
  startedAt: number;
}

export interface Move {
  color: PlayerColor;
  tokenIndex: number;
  from: number;
  to: number;
  captures: TokenRef[];
  entersBoard: boolean;
  entersHomeLane: boolean;
  reachesFinish: boolean;
}

export type GameEvent =
  | { type: 'rolled'; color: PlayerColor; value: number }
  | { type: 'entered-board'; color: PlayerColor; tokenIndex: number }
  | { type: 'moved'; color: PlayerColor; tokenIndex: number; from: number; to: number }
  | { type: 'captured'; color: PlayerColor; captured: TokenRef[] }
  | { type: 'token-finished'; color: PlayerColor; tokenIndex: number }
  | { type: 'entered-home-lane'; color: PlayerColor; tokenIndex: number }
  | { type: 'extra-turn'; color: PlayerColor }
  | { type: 'no-legal-move'; color: PlayerColor }
  | { type: 'three-six-forfeit'; color: PlayerColor }
  | { type: 'turn-changed'; color: PlayerColor }
  | { type: 'winner'; color: PlayerColor };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

export interface MatchResultPlayer {
  color: PlayerColor;
  name: string;
  characterId?: string;
  kind: SeatKind;
  captures: number;
  finishedTokens: number;
  rolls: number;
}

export interface MatchResult {
  winnerColor: PlayerColor;
  rankings: PlayerColor[];
  players: MatchResultPlayer[];
  durationMs: number;
  pointsForFirstHuman: number;
}
