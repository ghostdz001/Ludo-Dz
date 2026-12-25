import { useEffect, useRef } from 'react';
import { playCapture, playHome, playStep, playWin } from './sound';

/**
 * Phase 3.7K — sound cues for the ONLINE game screen.
 *
 * The local game already plays the same cues inside useLudoGame
 * (driven by its `sound` option); the remote screen was silent, so
 * this hook mirrors them from the remote match stream: a step tick
 * on token move, a capture pop, a finish-token chime, and the
 * victory fanfare — always respecting the user's sound setting.
 */
export function useRemoteGameSounds(opts: {
  enabled: boolean;
  messageKey: string | null | undefined;
  lastMoved: unknown;
  finished: boolean;
}): void {
  const { enabled, messageKey, lastMoved, finished } = opts;
  const prevMsg = useRef<string | null>(null);
  const prevMoved = useRef<unknown>(null);
  const movedReady = useRef(false);
  const prevFinished = useRef(false);

  useEffect(() => {
    const key = messageKey ?? null;
    const changed = key !== prevMsg.current;
    prevMsg.current = key;
    if (!changed || !enabled) return;
    if (key === 'msgCapture') playCapture();
    else if (key === 'msgFinish') playHome();
  }, [enabled, messageKey]);

  useEffect(() => {
    if (!movedReady.current) {
      movedReady.current = true;
      prevMoved.current = lastMoved;
      return;
    }
    const moved = Boolean(lastMoved) && lastMoved !== prevMoved.current;
    prevMoved.current = lastMoved;
    if (moved && enabled) playStep();
  }, [enabled, lastMoved]);

  useEffect(() => {
    const was = prevFinished.current;
    prevFinished.current = finished;
    if (finished && !was && enabled) playWin();
  }, [enabled, finished]);
}
