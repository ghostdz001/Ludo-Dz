import type { AIDifficulty } from '../lib/types';
import { isSafeTrackIndex, trackDistance, trackIndexForProgress } from './board';
import { LAST_TRACK_PROGRESS } from './constants';
import { legalMoves } from './engine';
import { tokensAtTrackIndex } from './selectors';
import type { GameState, Move, Rng } from './types';

/**
 * AI opponents (Phase 3). Only ever returns legal moves.
 * - easy:   uniform random legal move.
 * - medium: captures, deploying, finishing, safe landings, progress.
 * - hard:   medium priorities + danger evaluation (escapes threats,
 *           avoids landing where a rival can capture next roll),
 *           blockade-aware stacking, victim-progress value.
 */
export function isThreatened(state: GameState, color: Move['color'], trackIndex: number): boolean {
  for (const p of state.players) {
    if (p.color === color) continue;
    for (const t of p.tokens) {
      if (t.progress < 0 || t.progress > LAST_TRACK_PROGRESS) continue;
      const d = trackDistance(trackIndexForProgress(t.color, t.progress), trackIndex);
      if (d >= 1 && d <= 6) return true;
    }
  }
  return false;
}

export function scoreMove(state: GameState, move: Move, difficulty: AIDifficulty): number {
  const player = state.players.find((p) => p.color === move.color);
  if (!player) return 0;
  const victimProgress = move.captures.reduce((sum, c) => {
    const v = state.players.find((p) => p.color === c.color)?.tokens[c.tokenIndex];
    return sum + (v ? Math.max(0, v.progress) : 0);
  }, 0);
  const progressGain = move.entersBoard ? 1 : Math.max(0, move.to - move.from);

  let score = 0;
  score += move.captures.length * (difficulty === 'hard' ? 140 : 100);
  score += victimProgress * (difficulty === 'hard' ? 0.7 : 0.25);
  if (move.reachesFinish) score += difficulty === 'hard' ? 130 : 90;
  if (move.entersBoard) score += 45;
  if (move.entersHomeLane) score += difficulty === 'hard' ? 45 : 25;
  score += progressGain * 1.2 + Math.max(0, move.to) * 0.35;
  if (state.diceValue === 6) score += 12;

  const onTrack = move.to >= 0 && move.to <= LAST_TRACK_PROGRESS;
  if (onTrack) {
    const landingIdx = trackIndexForProgress(move.color, move.to);
    if (isSafeTrackIndex(landingIdx)) score += difficulty === 'hard' ? 35 : 20;
    // Forming / joining your own stack protects tokens from capture.
    const ownThere = tokensAtTrackIndex(state, landingIdx).filter((t) => t.color === move.color).length;
    if (ownThere >= 1 && difficulty !== 'easy') score += 16;
    if (difficulty === 'hard' && !isSafeTrackIndex(landingIdx) && isThreatened(state, move.color, landingIdx)) {
      score -= 60;
    }
  }

  if (difficulty === 'hard' && move.from >= 0 && move.from <= LAST_TRACK_PROGRESS) {
    const fromIdx = trackIndexForProgress(move.color, move.from);
    if (!isSafeTrackIndex(fromIdx) && isThreatened(state, move.color, fromIdx)) {
      score += 65; // escape!
    }
  }
  return score;
}

export function chooseAIMove(state: GameState, rng: Rng = Math.random): Move | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;
  const player = state.players[state.currentPlayerIndex];
  const difficulty: AIDifficulty = player.aiDifficulty ?? 'medium';

  if (difficulty === 'easy') {
    return moves[Math.floor(rng() * moves.length)] ?? moves[0];
  }
  let best = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const s = scoreMove(state, move, difficulty);
    if (s > bestScore) {
      bestScore = s;
      best = move;
    }
  }
  return best;
}
