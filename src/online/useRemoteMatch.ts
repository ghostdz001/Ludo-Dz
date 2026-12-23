import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameEvent } from '../game/types';
import type { PlayerColor } from '../lib/types';
import type { Lang } from '../lib/types';
import type { MatchPayload, RoomTransport } from './transport';
import type { MessageKey } from '../game/useLudoGame';

export type { MessageKey };

/**
 * Phase 3.7C — remote (server-authoritative) match state.
 *
 * Subscribes to broadcast snapshots/events from the server and derives
 * everything the game screen needs without mutating state locally:
 * - token animation steps are derived from the `moved` events of each
 *   incoming broadcast (same pacing as the local hook).
 * - the dice shows the server-provided value once the roll lands.
 * - after a finished broadcast the local results/storage settle once.
 */

type MsgKey = 'msgSix' | 'msgCapture' | 'msgFinish' | 'msgThreeSix' | 'msgNoMoves';

export interface RemoteMatch {
  payload: MatchPayload | null;
  loading: boolean;
  error: string | null;
  animEvents: GameEvent[];
  animKey: number;
  message: string | null;
  messageKey: MsgKey | null;
  rollDice: () => void;
  pickToken: (tokenIndex: number) => void;
  restartMatch: () => void;
}

const MESSAGE_TEXT: Record<Exclude<MsgKey, never>, Record<Lang, string>> = {
  msgSix: { ar: 'ستة! دور إضافي', fr: 'Six ! Tour bonus', en: 'Six! Extra turn' },
  msgCapture: { ar: 'تمت الإطاحة!', fr: 'Capture !', en: 'Captured!' },
  msgFinish: { ar: 'وصل أحد القطع!', fr: 'Un pion fini !', en: 'A token finished!' },
  msgThreeSix: { ar: 'ثلاث ستات! يُفقد الدور', fr: 'Trois six ! Tour perdu', en: 'Three sixes! Turn lost' },
  msgNoMoves: { ar: 'لا توجد قطع متحركة', fr: 'Aucun pion mobile', en: 'No movable tokens' },
};

const SEAT_META: Record<PlayerColor, { name: string }> = {
  green: { name: 'Host' },
  red: { name: 'Guest' },
  yellow: { name: 'Guest 2' },
  blue: { name: 'Guest 3' },
};

function messageForEvent(ev: GameEvent, lang: Lang): string | null {
  const key: MsgKey | null =
    ev.type === 'rolled' && ev.value === 6
      ? 'msgSix'
      : ev.type === 'captured'
        ? 'msgCapture'
        : ev.type === 'token-finished'
          ? 'msgFinish'
          : ev.type === 'three-six-forfeit'
            ? 'msgThreeSix'
          : ev.type === 'no-legal-move'
            ? 'msgNoMoves'
            : null;
  if (!key) return null;
  return MESSAGE_TEXT[key][lang];
}

export function useRemoteMatch(
  transport: RoomTransport,
  matchId: string,
  myUserId: string,
  lang: Lang,
  opts: {
    onFinished?: (payload: MatchPayload) => void;
  } = {},
): RemoteMatch {
  const [payload, setPayload] = useState<MatchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [animEvents, setAnimEvents] = useState<GameEvent[]>([]);
  const [animKey, setAnimKey] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [messageKey, setMessageKey] = useState<MsgKey | null>(null);

  const payloadRef = useRef<MatchPayload | null>(null);
  payloadRef.current = payload;
  const finishedRef = useRef(false);
  const langRef = useRef(lang);
  langRef.current = lang;
  const onFinishedRef = useRef(opts.onFinished);
  onFinishedRef.current = opts.onFinished;
  const msgTimer = useRef<number | null>(null);

  // Initial snapshot + subscription.
  useEffect(() => {
    let alive = true;
    finishedRef.current = false;
    setLoading(true);
    setError(null);
    setPayload(null);

    const apply = (p: MatchPayload) => {
      if (!alive) return;
      const prev = payloadRef.current;
      payloadRef.current = p;
      setPayload(p);
      setLoading(false);
      setError(null);

      const movedEvents = (p.events ?? []).filter(
        (e) =>
          e.type === 'rolled' ||
          e.type === 'moved' ||
          e.type === 'entered-board' ||
          e.type === 'captured' ||
          e.type === 'token-finished',
      );
      if (prev && prev.version !== p.version && movedEvents.length > 0) {
        setAnimEvents(movedEvents);
        setAnimKey(p.version);
      }

      let nextMsg: string | null = null;
      let nextKey: MsgKey | null = null;
      for (const ev of p.events ?? []) {
        if (ev.type === 'rolled' && ev.value === 6) {
          nextKey = 'msgSix';
        } else if (ev.type === 'captured') {
          nextKey = 'msgCapture';
        } else if (ev.type === 'token-finished') {
          nextKey = 'msgFinish';
        } else if (ev.type === 'three-six-forfeit') {
          nextKey = 'msgThreeSix';
        } else if (ev.type === 'no-legal-move') {
          nextKey = 'msgNoMoves';
        }
      }
      if (nextKey) {
        nextMsg = MESSAGE_TEXT[nextKey][langRef.current];
        setMessageKey(nextKey);
        setMessage(nextMsg);
        if (msgTimer.current) window.clearTimeout(msgTimer.current);
        msgTimer.current = window.setTimeout(() => setMessage(null), 2400);
      }

      if (p.result && !finishedRef.current) {
        finishedRef.current = true;
        onFinishedRef.current?.(p);
      }
    };

    const unsubscribe = transport.onMatchPayload(apply);
    const cached = transport.cachedSnapshot(matchId);
    if (cached) apply(cached);
    transport
      .awaitSnapshot(matchId)
      .then(apply)
      .catch(() => {
        if (alive) {
          setLoading(false);
          setError('connection');
        }
      });
    transport.resync(matchId);

    return () => {
      alive = false;
      unsubscribe();
      if (msgTimer.current) window.clearTimeout(msgTimer.current);
    };
  }, [transport, matchId]);

  const rollDice = useCallback(() => {
    const p = payloadRef.current;
    if (!p) return;
    const turn = p.state.players[p.state.currentPlayerIndex]?.color;
    const mySeat = p.seats.find((s) => s.userId === myUserId);
    if (!mySeat || mySeat.color !== turn) return;
    if (p.state.phase !== 'roll') return;
    transport.sendRoll(matchId);
  }, [transport, matchId, myUserId]);

  const pickToken = useCallback(
    (tokenIndex: number) => {
      const p = payloadRef.current;
      if (!p) return;
      const turn = p.state.players[p.state.currentPlayerIndex]?.color;
      const mySeat = p.seats.find((s) => s.userId === myUserId);
      if (!mySeat || mySeat.color !== turn) return;
      if (p.state.phase !== 'move') return;
      transport.sendMove(matchId, tokenIndex);
    },
    [transport, matchId, myUserId],
  );

  const restartMatch = useCallback(() => {
    finishedRef.current = false;
    transport.restartMatch(matchId);
  }, [transport, matchId]);

  return {
    payload,
    loading,
    error,
    animEvents,
    animKey,
    message,
    messageKey,
    rollDice,
    pickToken,
    restartMatch,
  };
}

/** Display name for a remote seat (server-provided profile name). */
export function seatDisplayName(payload: MatchPayload, color: PlayerColor): string {
  const seat = payload.seats.find((s) => s.color === color);
  return seat?.name ?? SEAT_META[color].name;
}

export { messageForEvent };
