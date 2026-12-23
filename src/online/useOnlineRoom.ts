import { useCallback, useEffect, useState } from 'react';
import type { OnlineRoom } from './rooms';
import type { RoomTransport } from './transport';
import { localRoomTransport } from './transport';

/**
 * React binding for a room transport (Phase 3.7B/C).
 * Subscribes to live room updates and heartbeats this device's seat
 * so peers see it as connected. Works with either transport
 * (socket server or local cross-tab preview).
 */
export function useOnlineRoom(transport: RoomTransport, code: string | null) {
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const userId = transport.sessionUserId();

  useEffect(() => {
    if (!code) {
      setRoom(null);
      return undefined;
    }
    const cached = transport.cachedRoom();
    if (cached && cached.code === code) setRoom(cached);
    const unsubscribe = transport.subscribeRoom((next) => {
      setRoom(next && next.code === code ? next : null);
    });

    const heartbeat = window.setInterval(() => {
      transport.ping(code);
    }, 3_000);

    return () => {
      unsubscribe();
      window.clearInterval(heartbeat);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transport, code]);

  const setReady = useCallback(
    (ready: boolean) => {
      if (code) transport.setReady(code, ready);
    },
    [transport, code],
  );

  const leave = useCallback(() => {
    if (code) transport.leave(code);
  }, [transport, code]);

  const fillBots = useCallback(
    (bots: readonly { name: string; characterId: string }[]) => {
      if (code) transport.fillBots(code, bots);
    },
    [transport, code],
  );

  return { room, userId, setReady, leave, fillBots };
}

/** Convenience binding pinned to the local (preview) transport. */
export function useLocalOnlineRoom(code: string | null) {
  return useOnlineRoom(localRoomTransport, code);
}
