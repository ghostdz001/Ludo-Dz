import type { PlayerColor } from '../lib/types';
import {
  BASE_PROGRESS,
  DICE_MAX,
  DICE_MIN,
  EXIT_DICE_VALUE,
  FINISH_PROGRESS,
  LAST_TRACK_PROGRESS,
  MAX_CONSECUTIVE_SIXES,
  TOKENS_PER_PLAYER,
} from './constants';
import { isSafeTrackIndex, trackIndexForProgress } from './board';
import type {
  ApplyResult,
  GameState,
  Move,
  PlayerConfigInput,
  PlayerState,
  Rng,
  TokenState,
} from './types';

/**
 * LUDO DZ rules engine (Phase 3) — pure, immutable, UI-independent.
 *
 * Explicit rules:
 * - A token leaves base only on a roll of EXIT_DICE_VALUE (6).
 * - Relative progress: -1 base · 0..50 shared track · 51..55 own home lane ·
 *   56 finished. Overshooting 56 is illegal; the centre needs an exact roll.
 * - Captures: landing on a non-safe track cell sends *all* opponent tokens
 *   there back to base — unless an opponent has 2+ tokens stacked there
 *   (a blockade), which makes the landing illegal. Safe cells (the four
 *   coloured starts + four stars) never allow captures. Passing over
 *   tokens is always allowed; your own tokens stack freely.
 * - Extra roll after: rolling a 6, a capture, or finishing a token.
 * - Three consecutive sixes in one turn sequence forfeit the turn.
 * - No legal move → the turn passes automatically (controller calls
 *   advanceTurn after a short delay so the rolled dice stays readable).
 * - The match ends when a player finishes all four tokens.
 */

export function rollDice(rng: Rng = Math.random): number {
  const v = Math.floor(rng() * (DICE_MAX - DICE_MIN + 1)) + DICE_MIN;
  return Math.min(DICE_MAX, Math.max(DICE_MIN, v));
}

export function createGame(inputs: PlayerConfigInput[], startedAt = Date.now()): GameState {
  if (inputs.length < 2 || inputs.length > 4) {
    throw new Error('Ludo needs 2, 3 or 4 players');
  }
  const colors = new Set<PlayerColor>();
  for (const p of inputs) {
    if (colors.has(p.color)) throw new Error(`Duplicate player colour: ${p.color}`);
    colors.add(p.color);
  }
  const players: PlayerState[] = inputs.map((p) => ({
    color: p.color,
    name: p.name.trim() || p.color,
    kind: p.kind,
    characterId: p.characterId,
    aiDifficulty: p.aiDifficulty ?? 'medium',
    captures: 0,
    rolls: 0,
    sixes: 0,
    tokens: Array.from({ length: TOKENS_PER_PLAYER }, (_, i) => ({
      color: p.color,
      tokenIndex: i,
      progress: BASE_PROGRESS,
    })),
  }));
  return {
    players,
    currentPlayerIndex: 0,
    diceValue: null,
    phase: 'roll',
    consecutiveSixes: 0,
    winnerColor: null,
    rankings: [],
    turnNumber: 1,
    startedAt,
  };
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      tokens: p.tokens.map((t) => ({ ...t })),
    })),
    rankings: [...state.rankings],
  };
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.currentPlayerIndex];
}

export function finishedCount(player: PlayerState): number {
  return player.tokens.filter((t) => t.progress === FINISH_PROGRESS).length;
}

export function totalProgress(player: PlayerState): number {
  return player.tokens.reduce((sum, t) => sum + Math.max(0, t.progress), 0);
}

function opponentTokensAt(state: GameState, color: PlayerColor, trackIndex: number): TokenState[] {
  const out: TokenState[] = [];
  for (const p of state.players) {
    if (p.color === color) continue;
    for (const t of p.tokens) {
      if (t.progress >= 0 && t.progress <= LAST_TRACK_PROGRESS && trackIndexForProgress(t.color, t.progress) === trackIndex) {
        out.push(t);
      }
    }
  }
  return out;
}

/** All legal moves for the current dice value (empty outside the move phase). */
export function legalMoves(state: GameState): Move[] {
  if (state.phase !== 'move' || state.diceValue === null) return [];
  const player = currentPlayer(state);
  const dice = state.diceValue;
  const moves: Move[] = [];

  for (const token of player.tokens) {
    const from = token.progress;
    if (from === FINISH_PROGRESS) continue;
    let to: number;
    if (from === BASE_PROGRESS) {
      if (dice !== EXIT_DICE_VALUE) continue;
      to = 0;
    } else {
      to = from + dice;
      if (to > FINISH_PROGRESS) continue; // exact roll required at the centre
    }

    let captures: Move['captures'] = [];
    if (to >= 0 && to <= LAST_TRACK_PROGRESS) {
      const trackIndex = trackIndexForProgress(player.color, to);
      if (!isSafeTrackIndex(trackIndex)) {
        const rivals = opponentTokensAt(state, player.color, trackIndex);
        const byColor = new Map<PlayerColor, number>();
        for (const r of rivals) byColor.set(r.color, (byColor.get(r.color) ?? 0) + 1);
        if ([...byColor.values()].some((n) => n >= 2)) continue; // blockade: landing illegal
        captures = rivals.map((r) => ({ color: r.color, tokenIndex: r.tokenIndex }));
      }
    }

    moves.push({
      color: player.color,
      tokenIndex: token.tokenIndex,
      from,
      to,
      captures,
      entersBoard: from === BASE_PROGRESS,
      entersHomeLane: from >= 0 && from <= LAST_TRACK_PROGRESS && to > LAST_TRACK_PROGRESS && to < FINISH_PROGRESS,
      reachesFinish: to === FINISH_PROGRESS,
    });
  }
  return moves;
}

function advanceInPlace(state: GameState, events: ApplyResult['events']): void {
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  state.diceValue = null;
  state.consecutiveSixes = 0;
  state.phase = 'roll';
  state.turnNumber += 1;
  events.push({ type: 'turn-changed', color: currentPlayer(state).color });
}

/** Rolls the dice. `value` comes from rollDice(rng) in the controller. */
export function applyRoll(state: GameState, value: number): ApplyResult {
  if (state.phase !== 'roll') throw new Error(`Cannot roll in phase ${state.phase}`);
  if (!Number.isInteger(value) || value < DICE_MIN || value > DICE_MAX) {
    throw new Error(`Illegal dice value: ${value}`);
  }
  const next = cloneState(state);
  const player = currentPlayer(next);
  const events: ApplyResult['events'] = [{ type: 'rolled', color: player.color, value }];
  player.rolls += 1;

  if (value === EXIT_DICE_VALUE) {
    player.sixes += 1;
    next.consecutiveSixes += 1;
  } else {
    next.consecutiveSixes = 0;
  }

  if (next.consecutiveSixes >= MAX_CONSECUTIVE_SIXES) {
    events.push({ type: 'three-six-forfeit', color: player.color });
    advanceInPlace(next, events);
    return { state: next, events };
  }

  next.diceValue = value;
  next.phase = 'move';
  if (legalMoves(next).length === 0) {
    events.push({ type: 'no-legal-move', color: player.color });
  }
  return { state: next, events };
}

/** Moves one token. Throws if the move is not legal for the rolled value. */
export function applyMove(state: GameState, tokenIndex: number): ApplyResult {
  if (state.phase !== 'move' || state.diceValue === null) {
    throw new Error('Cannot move outside the move phase');
  }
  const move = legalMoves(state).find((m) => m.tokenIndex === tokenIndex);
  if (!move) throw new Error(`Illegal move for token ${tokenIndex}`);

  const next = cloneState(state);
  const player = currentPlayer(next);
  const token = player.tokens[tokenIndex];
  const events: ApplyResult['events'] = [];
  token.progress = move.to;

  if (move.entersBoard) events.push({ type: 'entered-board', color: player.color, tokenIndex });
  if (!move.entersBoard) events.push({ type: 'moved', color: player.color, tokenIndex, from: move.from, to: move.to });
  if (move.entersHomeLane) events.push({ type: 'entered-home-lane', color: player.color, tokenIndex });
  if (move.reachesFinish) events.push({ type: 'token-finished', color: player.color, tokenIndex });

  if (move.captures.length > 0) {
    for (const cap of move.captures) {
      const victim = next.players.find((p) => p.color === cap.color);
      const victimToken = victim?.tokens[cap.tokenIndex];
      if (victimToken) victimToken.progress = BASE_PROGRESS;
    }
    player.captures += move.captures.length;
    events.push({ type: 'captured', color: player.color, captured: move.captures });
  }

  const dice = state.diceValue;
  const extraTurn = dice === EXIT_DICE_VALUE || move.captures.length > 0 || move.reachesFinish;

  if (finishedCount(player) === TOKENS_PER_PLAYER) {
    next.phase = 'finished';
    next.winnerColor = player.color;
    next.diceValue = dice;
    next.rankings = computeRankings(next, player.color);
    events.push({ type: 'winner', color: player.color });
    return { state: next, events };
  }

  if (extraTurn) {
    events.push({ type: 'extra-turn', color: player.color });
    next.phase = 'roll';
    next.diceValue = null;
  } else {
    advanceInPlace(next, events);
  }
  return { state: next, events };
}

/** Passes the turn (used when no legal move exists). No-op once finished. */
export function advanceTurn(state: GameState): ApplyResult {
  if (state.phase === 'finished') return { state, events: [] };
  const next = cloneState(state);
  const events: ApplyResult['events'] = [];
  advanceInPlace(next, events);
  return { state: next, events };
}

export function computeRankings(state: GameState, winnerColor: PlayerColor): PlayerColor[] {
  const rest = state.players
    .filter((p) => p.color !== winnerColor)
    .sort((a, b) => {
      const byFinished = finishedCount(b) - finishedCount(a);
      if (byFinished !== 0) return byFinished;
      const byProgress = totalProgress(b) - totalProgress(a);
      if (byProgress !== 0) return byProgress;
      return b.captures - a.captures;
    })
    .map((p) => p.color);
  return [winnerColor, ...rest];
}
