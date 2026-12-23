import { useCallback, useEffect, useRef, useState } from 'react';
import type { OnlineRoom } from './rooms';
import {
  getSessionUserId,
  localFillBots,
  localLeave,
  localMarkPlaying,
  localSetReady,
  localTouch,
  readLocalRoom,
  subscribeLocalRoom,
} from './localTransport';

/**
 * React binding for the local room transport (Phase 3.7B).
 * Subscribes to cross-tab room updates and heartbeats this tab's seat
 * so other tabs see it as connected.
 */
export function useOnlineRoom(code: string | null) {
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const userIdRef = useRef<string>('');

  useEffect(() => {
    userIdRef.current = getSessionUserId();
  }, []);

  useEffect(() => {
    if (!code) {
      setRoom(null);
      return undefined;
    }
    const unsubscribe = subscribeLocalRoom((next) => {
      setRoom(next && next.code === code ? next : null);
    });
    setRoom((prev) => {
      const stored = readLocalRoom();
      return stored && stored.code === code ? stored : prev?.code === code ? prev : null;
    });

    const heartbeat = window.setInterval(() => {
      localTouch(code, userIdRef.current);
    }, 3_000);

    return () => {
      unsubscribe();
      window.clearInterval(heartbeat);
    };
  }, [code]);

  const setReady = useCallback(
    (ready: boolean) => {
      if (code) localSetReady(code, userIdRef.current, ready);
    },
    [code],
  );

  const leave = useCallback(() => {
    if (code) localLeave(code, userIdRef.current);
  }, [code]);

  const fillBots = useCallback(
    (bots: readonly { name: string; characterId: string }[]) => {
      if (code) localFillBots(code, bots);
    },
    [code],
  );

  const markPlaying = useCallback(() => {
    if (code) localMarkPlaying(code);
  }, [code]);

  return { room, userId: userIdRef.current, setReady, leave, fillBots, markPlaying };
}
