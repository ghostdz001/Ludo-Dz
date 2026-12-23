import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameSpeed, PlayerColor } from '../lib/types';
import { chooseAIMove } from './ai';
import { trackIndexForProgress } from './board';
import { applyMove, applyRoll, advanceTurn, createGame, legalMoves, rollDice } from './engine';
import { matchResult } from './selectors';
import type { AnimToken } from '../components/LudoBoard';
import type { GameState, MatchResult, PlayerConfigInput } from './types';
import { playCapture, playClick, playDice, playHome, playStep, playWin } from '../lib/sound';

export type MessageKey = 'msgSix' | 'msgCapture' | 'msgFinish' | 'msgThreeSix' | 'msgNoMoves' | null;

/** Animation pacing multiplier per speed setting (Phase 3.5B). */
export function speedFactorFor(speed: GameSpeed): number {
  return speed === 'slow' ? 1.5 : speed === 'fast' ? 0.5 : 1;
}

export interface LastMovedToken {
  color: PlayerColor;
  tokenIndex: number;
}

interface UseLudoGameOptions {
  config: PlayerConfigInput[];
  initialState?: GameState | null;
  sound: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  /** Phase 3.5B pacing; reduced-motion timings stay minimal regardless. */
  speed?: GameSpeed;
  paused: boolean;
  onFinish: (result: MatchResult) => void;
  onSave: (state: GameState | null) => void;
}

/**
 * Game controller: owns turn flow, dice-roll and step-by-step movement
 * animation, AI scheduling and stable-state persistence. The pure engine
 * (engine.ts) never changes during animation — moves are committed only
 * after the token animation finishes, and busy/generation guards make
 * double-actions and stale timers impossible.
 */
export function useLudoGame({ config, initialState, sound, haptics, reducedMotion, speed = 'normal', paused, onFinish, onSave }: UseLudoGameOptions) {
  const [state, setState] = useState<GameState>(() => initialState ?? createGame(config));
  const [busy, setBusy] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [displayDice, setDisplayDice] = useState<number | null>(initialState?.diceValue ?? null);
  const [selectedToken, setSelectedToken] = useState<number | null>(null);
  const [animToken, setAnimToken] = useState<AnimToken | null>(null);
  const [captureFlash, setCaptureFlash] = useState<number | null>(null);
  const [lastMoved, setLastMoved] = useState<LastMovedToken | null>(null);
  const [messageKey, setMessageKey] = useState<MessageKey>(null);

  const stateRef = useRef(state);
  const busyRef = useRef(false);
  const pausedRef = useRef(paused);
  const generationRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const diceIntervalRef = useRef<number | undefined>(undefined);
  const finishedReportedRef = useRef(state.phase === 'finished');
  const sessionStartRef = useRef(Date.now());
  const configRef = useRef(config);
  const finishRef = useRef(onFinish);
  const saveRef = useRef(onSave);
  const soundRef = useRef(sound);
  const hapticsRef = useRef(haptics);
  const reducedRef = useRef(reducedMotion);
  const speedRef = useRef(speed);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { configRef.current = config; }, [config]);
  useEffect(() => { finishRef.current = onFinish; }, [onFinish]);
  useEffect(() => { saveRef.current = onSave; }, [onSave]);
  useEffect(() => { soundRef.current = sound; }, [sound]);
  useEffect(() => { hapticsRef.current = haptics; }, [haptics]);
  useEffect(() => { reducedRef.current = reducedMotion; }, [reducedMotion]);
  useEffect(() => { speedRef.current = speed; }, [speed]);

  const commit = useCallback((next: GameState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const wait = useCallback((ms: number) => new Promise<void>((resolve) => {
    later(resolve, ms);
  }), [later]);

  const setBusyBoth = useCallback((v: boolean) => {
    busyRef.current = v;
    setBusy(v);
  }, []);

  /* Persist only stable (non-animating) states; clear on finish. */
  useEffect(() => {
    if (busy) return;
    if (state.phase === 'finished') saveRef.current(null);
    else saveRef.current(state);
  }, [state, busy]);

  useEffect(() => () => {
    generationRef.current += 1;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    if (diceIntervalRef.current) window.clearInterval(diceIntervalRef.current);
  }, []);

  const doRoll = useCallback(async (_byAI: boolean) => {
    if (busyRef.current || pausedRef.current) return;
    const s = stateRef.current;
    if (s.phase !== 'roll') return;
    const gen = generationRef.current;
    setBusyBoth(true);
    setRolling(true);
    setSelectedToken(null);
    setMessageKey(null);
    const finalValue = rollDice(Math.random);

    if (!reducedRef.current) {
      const cycleMs = Math.max(45, Math.round(85 * speedFactorFor(speedRef.current)));
      diceIntervalRef.current = window.setInterval(() => {
        setDisplayDice(1 + Math.floor(Math.random() * 6));
      }, cycleMs);
    }
    await wait(reducedRef.current ? 220 : Math.round(650 * speedFactorFor(speedRef.current)));
    if (diceIntervalRef.current) {
      window.clearInterval(diceIntervalRef.current);
      diceIntervalRef.current = undefined;
    }
    if (gen !== generationRef.current) return;
    setDisplayDice(finalValue);
    setRolling(false);
    if (soundRef.current) playDice();

    const res = applyRoll(stateRef.current, finalValue);
    commit(res.state);
    if (res.events.some((e) => e.type === 'three-six-forfeit')) setMessageKey('msgThreeSix');
    else if (res.events.some((e) => e.type === 'no-legal-move')) setMessageKey('msgNoMoves');
    else if (finalValue === 6) setMessageKey('msgSix');
    setBusyBoth(false);
  }, [commit, setBusyBoth, wait]);

  const executeMove = useCallback(async (tokenIndex: number) => {
    if (busyRef.current || pausedRef.current) return;
    const s = stateRef.current;
    if (s.phase !== 'move') return;
    const move = legalMoves(s).find((m) => m.tokenIndex === tokenIndex);
    if (!move) return;

    const res = applyMove(s, tokenIndex); // computed now, committed after animation
    const gen = generationRef.current;
    setBusyBoth(true);
    setMessageKey(null);

    const steps: number[] = [];
    if (move.entersBoard) steps.push(0);
    else for (let p = move.from + 1; p <= move.to; p++) steps.push(p);

    for (const p of steps) {
      if (gen !== generationRef.current) return;
      setAnimToken({ color: move.color, tokenIndex, progress: p });
      if (soundRef.current) playStep();
      await wait(reducedRef.current ? 50 : Math.round(185 * speedFactorFor(speedRef.current)));
      if (gen !== generationRef.current) return;
    }

    if (move.captures.length > 0 && move.to <= 50) {
      setCaptureFlash(trackIndexForProgress(move.color, move.to));
      if (soundRef.current) playCapture();
      if (hapticsRef.current) {
        try { navigator.vibrate?.(35); } catch { /* unsupported */ }
      }
      later(() => setCaptureFlash(null), Math.round(650 * speedFactorFor(speedRef.current)));
    }
    if (move.reachesFinish && soundRef.current) playHome();

    setAnimToken(null);
    setSelectedToken(null);
    commit(res.state);
    setLastMoved({ color: move.color, tokenIndex });

    if (res.state.phase === 'finished' && res.state.winnerColor) {
      if (soundRef.current) playWin();
      if (!finishedReportedRef.current) {
        finishedReportedRef.current = true;
        const result = matchResult(res.state, Date.now() - sessionStartRef.current);
        if (result) later(() => finishRef.current(result), Math.round(450 * speedFactorFor(speedRef.current)));
      }
    } else if (move.captures.length > 0) {
      setMessageKey('msgCapture');
    } else if (move.reachesFinish) {
      setMessageKey('msgFinish');
    } else if (res.events.some((e) => e.type === 'extra-turn')) {
      setMessageKey('msgSix');
    }
    setBusyBoth(false);
  }, [commit, later, setBusyBoth, wait]);

  const rollRef = useRef(doRoll);
  const moveRef = useRef(executeMove);
  useEffect(() => { rollRef.current = doRoll; }, [doRoll]);
  useEffect(() => { moveRef.current = executeMove; }, [executeMove]);

  /* Automatic flows: AI turns and no-legal-move pass. Paused-aware. */
  useEffect(() => {
    if (paused || busy || state.phase === 'finished') return;
    const current = state.players[state.currentPlayerIndex];
    if (state.phase === 'move' && legalMoves(state).length === 0) {
      const id = window.setTimeout(() => {
        if (pausedRef.current || busyRef.current) return;
        const res = advanceTurn(stateRef.current);
        commit(res.state);
      }, Math.round(850 * speedFactorFor(speedRef.current)));
      return () => window.clearTimeout(id);
    }
    if (current.kind !== 'ai') return;
    if (state.phase === 'roll') {
      const id = window.setTimeout(() => {
        if (!pausedRef.current) void rollRef.current(true);
      }, Math.round(750 * speedFactorFor(speedRef.current)));
      return () => window.clearTimeout(id);
    }
    if (state.phase === 'move') {
      const id = window.setTimeout(() => {
        if (pausedRef.current || busyRef.current) return;
        const choice = chooseAIMove(stateRef.current);
        if (choice) void moveRef.current(choice.tokenIndex);
      }, Math.round(600 * speedFactorFor(speedRef.current)));
      return () => window.clearTimeout(id);
    }
  }, [state, busy, paused, commit]);

  const clickToken = useCallback((color: PlayerColor, tokenIndex: number) => {
    if (busyRef.current || pausedRef.current) return;
    const s = stateRef.current;
    if (s.phase !== 'move') return;
    if (s.players[s.currentPlayerIndex].color !== color) return;
    if (!legalMoves(s).some((m) => m.tokenIndex === tokenIndex)) return;
    if (selectedToken === tokenIndex) {
      void executeMove(tokenIndex);
    } else {
      setSelectedToken(tokenIndex);
      if (soundRef.current) playClick();
    }
  }, [executeMove, selectedToken]);

  const clickDestination = useCallback((tokenIndex: number) => {
    if (busyRef.current || pausedRef.current) return;
    if (selectedToken === null) {
      setSelectedToken(tokenIndex);
      if (soundRef.current) playClick();
      return;
    }
    if (selectedToken === tokenIndex) void executeMove(tokenIndex);
    else setSelectedToken(tokenIndex);
  }, [executeMove, selectedToken]);

  const moveDirectly = useCallback((tokenIndex: number) => {
    if (busyRef.current || pausedRef.current) return;
    void executeMove(tokenIndex);
  }, [executeMove]);

  const restart = useCallback(() => {
    generationRef.current += 1;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    if (diceIntervalRef.current) {
      window.clearInterval(diceIntervalRef.current);
      diceIntervalRef.current = undefined;
    }
    finishedReportedRef.current = false;
    sessionStartRef.current = Date.now();
    setRolling(false);
    setAnimToken(null);
    setCaptureFlash(null);
    setSelectedToken(null);
    setLastMoved(null);
    setMessageKey(null);
    setDisplayDice(null);
    setBusyBoth(false);
    commit(createGame(configRef.current, Date.now()));
  }, [commit, setBusyBoth]);

  const current = state.players[state.currentPlayerIndex];
  const movableIndices = state.phase === 'move' && !busy && current.kind === 'human'
    ? legalMoves(state).map((m) => m.tokenIndex)
    : [];

  return {
    state,
    current,
    busy,
    rolling,
    displayDice,
    selectedToken,
    animToken,
    captureFlash,
    lastMoved,
    messageKey,
    movableIndices,
    isHumanTurn: current.kind === 'human',
    canRoll: state.phase === 'roll' && current.kind === 'human' && !busy && !paused,
    roll: useCallback(() => { void doRoll(false); }, [doRoll]),
    clickToken,
    clickDestination,
    moveDirectly,
    restart,
  };
}
