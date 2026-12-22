import type { PlayerColor } from '../lib/types';
import { finishedCount, legalMoves, totalProgress } from './engine';
import { trackIndexForProgress } from './board';
import { LAST_TRACK_PROGRESS } from './constants';
import type { GameState, MatchResult, PlayerState, TokenState } from './types';

export { legalMoves };

export function playerByColor(state: GameState, color: PlayerColor): PlayerState | undefined {
  return state.players.find((p) => p.color === color);
}

export function movableTokenIndices(state: GameState): number[] {
  return legalMoves(state).map((m) => m.tokenIndex);
}

/** All tokens (any player) standing on a shared-track cell. */
export function tokensAtTrackIndex(state: GameState, trackIndex: number): TokenState[] {
  const out: TokenState[] = [];
  for (const p of state.players) {
    for (const t of p.tokens) {
      if (
        t.progress >= 0 &&
        t.progress <= LAST_TRACK_PROGRESS &&
        trackIndexForProgress(t.color, t.progress) === trackIndex
      ) {
        out.push(t);
      }
    }
  }
  return out;
}

/** True when 2+ tokens of one opponent colour block landing on this cell. */
export function isBlockadeAt(state: GameState, color: PlayerColor, trackIndex: number): boolean {
  const counts = new Map<PlayerColor, number>();
  for (const t of tokensAtTrackIndex(state, trackIndex)) {
    if (t.color === color) continue;
    counts.set(t.color, (counts.get(t.color) ?? 0) + 1);
  }
  return [...counts.values()].some((n) => n >= 2);
}

/** Points earned by the first human seat (device owner) in a finished match. */
export function pointsForFirstHuman(state: GameState): number {
  const firstHuman = state.players.find((p) => p.kind === 'human');
  if (!firstHuman) return 0;
  const winBonus = state.winnerColor === firstHuman.color ? 100 : 0;
  return firstHuman.captures * 15 + finishedCount(firstHuman) * 25 + winBonus;
}

export function isFinished(state: GameState): boolean {
  return state.phase === 'finished' && state.winnerColor !== null;
}

export function matchResult(state: GameState, durationMs: number): MatchResult | null {
  if (!isFinished(state) || !state.winnerColor) return null;
  return {
    winnerColor: state.winnerColor,
    rankings: state.rankings,
    durationMs: Math.max(0, Math.floor(durationMs)),
    pointsForFirstHuman: pointsForFirstHuman(state),
    players: state.players.map((p) => ({
      color: p.color,
      name: p.name,
      characterId: p.characterId,
      kind: p.kind,
      captures: p.captures,
      finishedTokens: finishedCount(p),
      rolls: p.rolls,
    })),
  };
}

export function tokensInBase(player: PlayerState): number {
  return player.tokens.filter((t) => t.progress === -1).length;
}

export function playerProgressLabel(player: PlayerState): number {
  return totalProgress(player);
}
