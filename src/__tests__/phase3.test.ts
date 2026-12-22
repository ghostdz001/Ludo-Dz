import { beforeEach, describe, expect, it } from 'vitest';
import type { PlayerColor } from '../lib/types';
import {
  HOME_LANE_COORDS,
  SAFE_STAR_COORDS,
  SAFE_TRACK_INDICES,
  START_COORDS,
  START_INDEX,
  TRACK,
  isSafeTrackIndex,
  positionForProgress,
  trackIndexForProgress,
  trackIndexOf,
} from '../game/board';
import { SETUP_COLORS, FINISH_PROGRESS } from '../game/constants';
import {
  advanceTurn,
  applyMove,
  applyRoll,
  createGame,
  currentPlayer,
  finishedCount,
  legalMoves,
  rollDice,
} from '../game/engine';
import { chooseAIMove, scoreMove } from '../game/ai';
import { matchResult, movableTokenIndices, pointsForFirstHuman } from '../game/selectors';
import { loadSavedGame, saveSavedGame } from '../lib/storage';
import type { GameState, PlayerConfigInput, Rng } from '../game/types';

/* ---------------- helpers ---------------- */

function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function players(colors: PlayerColor[], kind: 'human' | 'ai' = 'human'): PlayerConfigInput[] {
  return colors.map((color, i) => ({
    color,
    name: `P${i + 1}-${color}`,
    kind,
    aiDifficulty: 'hard',
  }));
}

/** Deep-clone a state and set token progresses: { green: [p0,p1,p2,p3], ... } */
function withProgress(state: GameState, map: Partial<Record<PlayerColor, number[]>>): GameState {
  const next = JSON.parse(JSON.stringify(state)) as GameState;
  for (const p of next.players) {
    const arr = map[p.color];
    if (arr) p.tokens.forEach((t, i) => (t.progress = arr[i] ?? t.progress));
  }
  return next;
}

/** Relative progress needed for `color` to stand on absolute track index. */
function relProgress(color: PlayerColor, trackIndex: number): number {
  return (((trackIndex - START_INDEX[color]) % 52) + 52) % 52;
}

function playFullGame(config: PlayerConfigInput[], rng: Rng, maxSteps = 40000): GameState {
  let state = createGame(config, 1000);
  let steps = 0;
  while (state.phase !== 'finished' && steps < maxSteps) {
    steps++;
    const roll = rollDice(rng);
    state = applyRoll(state, roll).state;
    if (state.phase !== 'move') continue;
    const moves = legalMoves(state);
    if (moves.length === 0) {
      state = advanceTurn(state).state;
      continue;
    }
    const current = currentPlayer(state);
    const chosen =
      current.kind === 'ai' ? chooseAIMove(state, rng) : moves[Math.floor(rng() * moves.length)];
    state = applyMove(state, chosen!.tokenIndex).state;
  }
  return state;
}

/* ---------------- board geometry ---------------- */

describe('Phase 3 board geometry', () => {
  it('track has 52 unique, contiguous cells on the 15x15 grid', () => {
    expect(TRACK).toHaveLength(52);
    expect(new Set(TRACK.map(([x, y]) => `${x},${y}`)).size).toBe(52);
    for (const [x, y] of TRACK) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(14);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(14);
    }
    for (let i = 0; i < 52; i++) {
      const [x1, y1] = TRACK[i];
      const [x2, y2] = TRACK[(i + 1) % 52];
      const manhattan = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      // Straight steps are 1; the four inner-arm corners turn diagonally (2).
      expect(manhattan === 1 || manhattan === 2).toBe(true);
      if (manhattan === 2) {
        expect(Math.abs(x2 - x1)).toBe(1);
        expect(Math.abs(y2 - y1)).toBe(1);
      }
    }
  });

  it('all four start cells are distinct and resolve to progress 0', () => {
    const starts = PLAYER_COLOR_ORDER_FOR_TEST.map((c) => START_INDEX[c]);
    expect(new Set(starts).size).toBe(4);
    for (const c of PLAYER_COLOR_ORDER_FOR_TEST) {
      const pos = positionForProgress(c, 0, 0);
      expect(pos.zone).toBe('track');
      if (pos.zone === 'track') {
        expect(pos.coord).toEqual(START_COORDS[c]);
        expect(pos.trackIndex).toBe(START_INDEX[c]);
      }
    }
  });

  it('progress 50 is each colour junction; 51 enters its own home lane; 56 finishes', () => {
    const junctions: Record<PlayerColor, [number, number]> = {
      red: [0, 7],
      green: [7, 0],
      yellow: [14, 7],
      blue: [7, 14],
    };
    for (const c of PLAYER_COLOR_ORDER_FOR_TEST) {
      expect(TRACK[trackIndexForProgress(c, 50)]).toEqual(junctions[c]);
      const lane = positionForProgress(c, 0, 51);
      expect(lane.zone).toBe('homeLane');
      if (lane.zone === 'homeLane') expect(lane.coord).toEqual(HOME_LANE_COORDS[c][0]);
      expect(positionForProgress(c, 0, 55).zone).toBe('homeLane');
      expect(positionForProgress(c, 0, FINISH_PROGRESS).zone).toBe('finished');
      expect(positionForProgress(c, 0, -1).zone).toBe('base');
    }
  });

  it('safe cells = 4 starts + 4 stars (8 total)', () => {
    expect(SAFE_TRACK_INDICES.size).toBe(8);
    for (const c of PLAYER_COLOR_ORDER_FOR_TEST) expect(isSafeTrackIndex(START_INDEX[c])).toBe(true);
    for (const coord of SAFE_STAR_COORDS) expect(isSafeTrackIndex(trackIndexOf(coord))).toBe(true);
  });
});

const PLAYER_COLOR_ORDER_FOR_TEST: PlayerColor[] = ['green', 'red', 'blue', 'yellow'];

/* ---------------- dice & movement rules ---------------- */

describe('Phase 3 dice and token movement', () => {
  it('rollDice maps injected rng into 1..6', () => {
    expect(rollDice(() => 0)).toBe(1);
    expect(rollDice(() => 0.999999)).toBe(6);
    expect(rollDice(() => 0.5)).toBe(4);
    const rng = mulberry32(42);
    for (let i = 0; i < 200; i++) {
      const v = rollDice(rng);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
  });

  it('a token leaves base only on a 6', () => {
    const base = createGame(players(['green', 'yellow']));
    const five = applyRoll(base, 5).state;
    expect(legalMoves(five)).toHaveLength(0);
    const six = applyRoll(base, 6).state;
    const moves = legalMoves(six);
    expect(moves).toHaveLength(4);
    expect(moves.every((m) => m.entersBoard && m.to === 0)).toBe(true);
  });

  it('normal movement advances by the dice value', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [10, -1, -1, -1] });
    s = applyRoll(s, 3).state;
    const move = legalMoves(s).find((m) => m.tokenIndex === 0)!;
    expect(move.from).toBe(10);
    expect(move.to).toBe(13);
    s = applyMove(s, 0).state;
    expect(s.players[0].tokens[0].progress).toBe(13);
  });

  it('enters own home lane after the shared track', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [49, 56, 56, 56] });
    s = applyRoll(s, 2).state;
    const move = legalMoves(s).find((m) => m.tokenIndex === 0)!;
    expect(move.to).toBe(51);
    expect(move.entersHomeLane).toBe(true);
    s = applyMove(s, 0).state;
    expect(positionForProgress('green', 0, s.players[0].tokens[0].progress).coord).toEqual(HOME_LANE_COORDS.green[0]);
  });

  it('overshooting the finish is illegal; exact roll finishes', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [54, 56, 56, 56] });
    const rolled3 = applyRoll(s, 3).state;
    expect(legalMoves(rolled3).some((m) => m.tokenIndex === 0)).toBe(false);
    const rolled2 = applyRoll(s, 2).state;
    const move = legalMoves(rolled2).find((m) => m.tokenIndex === 0)!;
    expect(move.reachesFinish).toBe(true);
    expect(move.to).toBe(FINISH_PROGRESS);
  });
});

/* ---------------- captures & protection ---------------- */

describe('Phase 3 capturing and protection', () => {
  it('landing on a vulnerable rival captures it, returns it to base, grants extra roll', () => {
    const victimIdx = trackIndexForProgress('green', 10);
    const attackerRel = relProgress('red', victimIdx - 3);
    expect(attackerRel).toBeLessThanOrEqual(50);
    let s = createGame(players(['red', 'green']));
    s = withProgress(s, { red: [attackerRel, -1, -1, -1], green: [10, -1, -1, -1] });
    s = applyRoll(s, 3).state;
    const move = legalMoves(s).find((m) => m.tokenIndex === 0)!;
    expect(move.captures).toEqual([{ color: 'green', tokenIndex: 0 }]);
    s = applyMove(s, 0).state;
    expect(s.players[1].tokens[0].progress).toBe(-1);
    expect(s.players[0].captures).toBe(1);
    expect(s.currentPlayerIndex).toBe(0); // extra roll
    expect(s.phase).toBe('roll');
  });

  it('safe start cells protect tokens from capture', () => {
    const startIdx = START_INDEX.green;
    const attackerRel = relProgress('red', startIdx - 2);
    let s = createGame(players(['red', 'green']));
    s = withProgress(s, { red: [attackerRel, -1, -1, -1], green: [0, -1, -1, -1] });
    s = applyRoll(s, 2).state;
    const move = legalMoves(s).find((m) => m.tokenIndex === 0)!;
    expect(move.captures).toEqual([]);
    s = applyMove(s, 0).state;
    expect(s.players[1].tokens[0].progress).toBe(0); // untouched
  });

  it('a blockade (2 rival tokens on one cell) cannot be landed on', () => {
    const victimIdx = trackIndexForProgress('green', 12);
    const attackerRel = relProgress('red', victimIdx - 4);
    let s = createGame(players(['red', 'green']));
    s = withProgress(s, { red: [attackerRel, -1, -1, -1], green: [12, 12, -1, -1] });
    s = applyRoll(s, 4).state;
    expect(legalMoves(s).some((m) => m.tokenIndex === 0)).toBe(false);
  });

  it('multiple single rival tokens on one cell are all captured', () => {
    // Search a cell where two rivals stand together and the attacker is 1..6 behind.
    let found: { idx: number; dice: number; attackerRel: number; rels: Partial<Record<PlayerColor, number>> } | null = null;
    outer: for (let idx = 0; idx < 52; idx++) {
      if (isSafeTrackIndex(idx)) continue;
      const rels: Partial<Record<PlayerColor, number>> = {};
      for (const c of ['green', 'blue'] as PlayerColor[]) {
        const r = relProgress(c, idx);
        if (r > 50) continue outer;
        rels[c] = r;
      }
      const attackerRel = relProgress('red', idx - 2);
      if (attackerRel > 50) continue;
      found = { idx, dice: 2, attackerRel, rels };
      break;
    }
    expect(found).not.toBeNull();
    let s = createGame(players(['red', 'green', 'blue']));
    s = withProgress(s, {
      red: [found!.attackerRel, -1, -1, -1],
      green: [found!.rels.green!, found!.rels.green!, -1, -1],
      blue: [found!.rels.blue!, -1, -1, -1],
    });
    // Two green tokens would be a blockade — keep only ONE green on the cell:
    s = withProgress(s, { green: [found!.rels.green!, -1, -1, -1] });
    s = applyRoll(s, found!.dice).state;
    const move = legalMoves(s).find((m) => m.tokenIndex === 0)!;
    expect(move.captures).toHaveLength(2);
    s = applyMove(s, 0).state;
    expect(s.players.find((p) => p.color === 'green')!.tokens[0].progress).toBe(-1);
    expect(s.players.find((p) => p.color === 'blue')!.tokens[0].progress).toBe(-1);
    expect(s.players[0].captures).toBe(2);
  });
});

/* ---------------- turns ---------------- */

describe('Phase 3 turns and extra rolls', () => {
  it('rolling a 6 grants an extra roll after moving', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [5, -1, -1, -1] });
    s = applyRoll(s, 6).state;
    s = applyMove(s, 0).state;
    expect(s.currentPlayerIndex).toBe(0);
    expect(s.phase).toBe('roll');
  });

  it('a normal non-six move passes the turn', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [5, -1, -1, -1] });
    s = applyRoll(s, 2).state;
    s = applyMove(s, 0).state;
    expect(s.currentPlayerIndex).toBe(1);
  });

  it('three consecutive sixes forfeit the turn', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [10, -1, -1, -1] });
    s = applyRoll(s, 6).state;
    s = applyMove(s, 0).state;
    s = applyRoll(s, 6).state;
    s = applyMove(s, 0).state;
    const third = applyRoll(s, 6);
    expect(third.events.some((e) => e.type === 'three-six-forfeit')).toBe(true);
    expect(third.state.currentPlayerIndex).toBe(1);
    expect(third.state.phase).toBe('roll');
    expect(third.state.consecutiveSixes).toBe(0);
  });

  it('finishing a token grants an extra roll', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [54, 5, -1, -1] });
    s = applyRoll(s, 2).state;
    s = applyMove(s, 0).state;
    expect(s.players[0].tokens[0].progress).toBe(FINISH_PROGRESS);
    expect(s.currentPlayerIndex).toBe(0);
    expect(s.phase).toBe('roll');
  });

  it('no legal move produces no moves and advanceTurn passes', () => {
    let s = createGame(players(['green', 'yellow']));
    const rolled = applyRoll(s, 4);
    expect(rolled.events.some((e) => e.type === 'no-legal-move')).toBe(true);
    expect(legalMoves(rolled.state)).toEqual([]);
    expect(movableTokenIndices(rolled.state)).toEqual([]);
    s = advanceTurn(rolled.state).state;
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.phase).toBe('roll');
    expect(s.diceValue).toBeNull();
  });

  it('illegal rolls and moves throw instead of corrupting state', () => {
    const s = createGame(players(['green', 'yellow']));
    expect(() => applyRoll(s, 7)).toThrow();
    expect(() => applyRoll(s, 0)).toThrow();
    expect(() => applyMove(s, 0)).toThrow();
    const rolled = applyRoll(s, 3).state;
    expect(() => applyMove(rolled, 0)).toThrow();
  });
});

/* ---------------- winning & statistics ---------------- */

describe('Phase 3 winning and match statistics', () => {
  it('finishing all four tokens wins the match with rankings', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), {
      green: [56, 56, 56, 54],
      yellow: [20, 10, -1, -1],
    });
    s = applyRoll(s, 2).state;
    const res = applyMove(s, 3);
    s = res.state;
    expect(res.events.some((e) => e.type === 'winner')).toBe(true);
    expect(s.phase).toBe('finished');
    expect(s.winnerColor).toBe('green');
    expect(s.rankings[0]).toBe('green');
    expect(s.rankings).toContain('yellow');
    expect(finishedCount(s.players[0])).toBe(4);

    const result = matchResult(s, 123400);
    expect(result).not.toBeNull();
    expect(result!.winnerColor).toBe('green');
    expect(result!.durationMs).toBe(123400);
    expect(pointsForFirstHuman(s)).toBe(4 * 25 + 100); // 4 finished + win bonus, 0 captures
  });

  it('statistics accumulate captures, rolls and finishes', () => {
    let s = withProgress(createGame(players(['green', 'yellow'])), { green: [54, 8, -1, -1] });
    s = applyRoll(s, 2).state;
    s = applyMove(s, 0).state;
    expect(s.players[0].rolls).toBe(1);
    expect(s.players[0].tokens[0].progress).toBe(FINISH_PROGRESS);
  });
});

/* ---------------- AI ---------------- */

describe('Phase 3 AI opponents', () => {
  it('always returns a legal move (easy/medium/hard, seeded states)', () => {
    const rng = mulberry32(7);
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const config: PlayerConfigInput[] = [
        { color: 'green', name: 'AI', kind: 'ai', aiDifficulty: difficulty },
        { color: 'yellow', name: 'Filler', kind: 'ai', aiDifficulty: 'easy' },
      ];
      let s = createGame(config, 5);
      let checked = 0;
      let steps = 0;
      const localRng = mulberry32(difficulty.length * 1000 + 17);
      while (s.phase !== 'finished' && steps < 6000 && checked < 60) {
        steps++;
        s = applyRoll(s, rollDice(localRng)).state;
        if (s.phase !== 'move') continue;
        const moves = legalMoves(s);
        if (moves.length === 0) {
          s = advanceTurn(s).state;
          continue;
        }
        const choice = chooseAIMove(s, rng);
        expect(choice).not.toBeNull();
        expect(moves.some((m) => m.tokenIndex === choice!.tokenIndex)).toBe(true);
        checked++;
        s = applyMove(s, choice!.tokenIndex).state;
      }
      expect(checked).toBeGreaterThan(10);
    }
  });

  it('medium AI takes an available capture', () => {
    const victimIdx = trackIndexForProgress('green', 10);
    const attackerRel = relProgress('red', victimIdx - 3);
    let s = createGame([
      { color: 'red', name: 'AI', kind: 'ai', aiDifficulty: 'medium' },
      { color: 'green', name: 'Human', kind: 'human' },
    ]);
    s = withProgress(s, { red: [attackerRel, 40, -1, -1], green: [10, -1, -1, -1] });
    s = applyRoll(s, 3).state;
    const choice = chooseAIMove(s, mulberry32(1));
    expect(choice!.tokenIndex).toBe(0);
    expect(choice!.captures).toHaveLength(1);
  });

  it('hard AI prefers finishing, and its capture move outscores a plain move', () => {
    let s = createGame([
      { color: 'green', name: 'AI', kind: 'ai', aiDifficulty: 'hard' },
      { color: 'yellow', name: 'Human', kind: 'human' },
    ]);
    s = withProgress(s, { green: [54, 20, -1, -1] });
    s = applyRoll(s, 2).state;
    const choice = chooseAIMove(s, mulberry32(2));
    expect(choice!.tokenIndex).toBe(0);
    expect(choice!.reachesFinish).toBe(true);

    const victimIdx = trackIndexForProgress('yellow', 12);
    const attackerRel = relProgress('green', victimIdx - 2);
    let s2 = createGame([
      { color: 'green', name: 'AI', kind: 'ai', aiDifficulty: 'hard' },
      { color: 'yellow', name: 'Human', kind: 'human' },
    ]);
    s2 = withProgress(s2, { green: [attackerRel, 8, -1, -1], yellow: [12, -1, -1, -1] });
    s2 = applyRoll(s2, 2).state;
    const moves = legalMoves(s2);
    const captureMove = moves.find((m) => m.captures.length > 0)!;
    const plainMove = moves.find((m) => m.captures.length === 0)!;
    expect(scoreMove(s2, captureMove, 'hard')).toBeGreaterThan(scoreMove(s2, plainMove, 'hard'));
  });
});

/* ---------------- full-match simulations ---------------- */

describe('Phase 3 full matches (2/3/4 players)', () => {
  it('setup colour tables cover 2, 3 and 4 players', () => {
    expect(SETUP_COLORS[2]).toHaveLength(2);
    expect(SETUP_COLORS[3]).toHaveLength(3);
    expect(SETUP_COLORS[4]).toHaveLength(4);
    expect(new Set(SETUP_COLORS[2]).size).toBe(2);
  });

  it('a complete 2-player AI match finishes with a winner', () => {
    const final = playFullGame(
      [
        { color: 'green', name: 'A', kind: 'ai', aiDifficulty: 'medium' },
        { color: 'yellow', name: 'B', kind: 'ai', aiDifficulty: 'easy' },
      ],
      mulberry32(123),
    );
    expect(final.phase).toBe('finished');
    expect(final.winnerColor).not.toBeNull();
    const winner = final.players.find((p) => p.color === final.winnerColor)!;
    expect(finishedCount(winner)).toBe(4);
    const result = matchResult(final, 60000);
    expect(result!.rankings).toHaveLength(2);
  });

  it('a complete 4-player AI match finishes with rankings for all', () => {
    const final = playFullGame(
      players(['green', 'red', 'blue', 'yellow'], 'ai').map((p) => ({ ...p, aiDifficulty: 'hard' as const })),
      mulberry32(999),
    );
    expect(final.phase).toBe('finished');
    expect(final.rankings).toHaveLength(4);
    expect(new Set(final.rankings).size).toBe(4);
    const winner = final.players.find((p) => p.color === final.winnerColor)!;
    expect(finishedCount(winner)).toBe(4);
  });

  it('a human (random legal moves) vs 3 AI match completes', () => {
    const final = playFullGame(
      [
        { color: 'green', name: 'You', kind: 'human' },
        { color: 'red', name: 'CPU1', kind: 'ai', aiDifficulty: 'easy' },
        { color: 'blue', name: 'CPU2', kind: 'ai', aiDifficulty: 'medium' },
        { color: 'yellow', name: 'CPU3', kind: 'ai', aiDifficulty: 'hard' },
      ],
      mulberry32(2024),
    );
    expect(final.phase).toBe('finished');
    const result = matchResult(final, 90000);
    expect(result).not.toBeNull();
    expect(result!.players).toHaveLength(4);
    expect(result!.players.every((p) => p.rolls >= 0 && p.captures >= 0)).toBe(true);
  });

  it('createGame validates player counts and duplicate colours', () => {
    expect(() => createGame(players(['green']))).toThrow();
    expect(() =>
      createGame([
        { color: 'green', name: 'A', kind: 'human' },
        { color: 'green', name: 'B', kind: 'human' },
      ]),
    ).toThrow();
  });
});

/* ---------------- persistence ---------------- */

describe('Phase 3 saved-game persistence', () => {
  beforeEach(() => window.localStorage.clear());

  it('round-trips a stable game state and rejects corrupt saves', () => {
    const s = applyRoll(createGame(players(['green', 'yellow'])), 6).state;
    saveSavedGame(s);
    const loaded = loadSavedGame();
    expect(loaded).not.toBeNull();
    expect(loaded!.players).toHaveLength(2);
    expect(loaded!.phase).toBe('move');
    expect(loaded!.diceValue).toBe(6);

    window.localStorage.setItem('ludo-dz:saved-game:v1', '{"players":[]}');
    expect(loadSavedGame()).toBeNull();
    saveSavedGame(null);
    expect(loadSavedGame()).toBeNull();
  });
});
