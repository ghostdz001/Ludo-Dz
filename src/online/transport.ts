import type { GameEvent, GameState, MatchResult } from '../game/types';
import type { PlayerColor } from '../lib/types';
import type { ChatMessage, OnlineRoom, RoomStartSeat } from './rooms';
import { roomStartPlan } from './rooms';
import {
  createLocalRoom,
  getSessionUserId,
  joinLocalRoom,
  localFillBots,
  localLeave,
  localMarkPlaying,
  localSetReady,
  localTouch,
  readLocalChat,
  readLocalRoom,
  sendLocalChat,
  subscribeLocalChat,
  subscribeLocalRoom,
} from './localTransport';

/**
 * Phase 3.7B/C — room transport abstraction.
 *
 * Two implementations behind one interface:
 * - `socket` — the authoritative Node server (server/server.ts) over
 *   Socket.IO on the same origin (Vite proxies /socket.io in dev).
 * - `local` — device-local rooms synced across browser tabs (honest
 *   preview mode used whenever the server is unreachable).
 *
 * `resolveRoomTransport()` prefers the socket and falls back to local
 * automatically, so the lobby never dead-ends. Match methods are
 * socket-only (local rooms launch a local match from the seat plan).
 */

export type RoomTransportKind = 'socket' | 'local';

export type TransportJoinResult =
  | { ok: true; code: string }
  | { ok: false; error: 'invalid' | 'full' };

export type TransportStartOutcome =
  | { kind: 'local'; plan: RoomStartSeat[] }
  | { kind: 'socket'; matchId: string; plan: RoomStartSeat[] };

export interface MatchSeatMeta {
  color: PlayerColor;
  userId: string | null;
  isBot: boolean;
  name?: string;
  characterId?: string;
}

export interface MatchPayload {
  matchId: string;
  /** Phase 3.7G: tournament leg ('sf1'|'sf2'|'final') or null. */
  leg?: string | null;
  /** Phase 3.7G: next leg's match id, present on finished payloads. */
  nextMatchId?: string | null;
  /** Phase 3.7G: champion colour on the final's finished payload. */
  champion?: PlayerColor | null;
  /** Phase 3.7L: online points earned per colour on finished payloads. */
  pointsByColor?: Partial<Record<PlayerColor, number>> | null;
  /** Phase 3.7M: total pot collected for this match (winner takes it). */
  pot?: number | null;
  version: number;
  state: GameState;
  events: GameEvent[];
  seats: MatchSeatMeta[];
  result?: MatchResult | null;
}

/** Phase 3.7L: one leaderboard row (online season totals). */
export interface ScoreEntry {
  userId: string;
  name: string;
  points: number;
  wins: number;
  games: number;
  wallet: number;
}

/** Phase 3.7L: leaderboard snapshot with the caller's own rank. */
export interface ScoresPayload {
  me: (ScoreEntry & { rank: number }) | null;
  top: ScoreEntry[];
}

export interface RoomTransport {
  readonly kind: RoomTransportKind;
  sessionUserId(): string;
  create(input: { name: string; characterId: string; targetPlayers: number }): Promise<string>;
  join(
    code: string,
    input: { name: string; characterId: string },
  ): Promise<TransportJoinResult>;
  subscribeRoom(cb: (room: OnlineRoom | null) => void): () => void;
  cachedRoom(): OnlineRoom | null;
  setReady(code: string, ready: boolean): void;
  ping(code: string): void;
  fillBots(code: string, bots: readonly { name: string; characterId: string }[]): void;
  leave(code: string): void;
  start(code: string): Promise<TransportStartOutcome | null>;
  /* Match channel (socket transport only; local methods are no-ops). */
  onMatchPayload(cb: (payload: MatchPayload) => void): () => void;
  cachedSnapshot(matchId: string): MatchPayload | null;
  awaitSnapshot(matchId: string): Promise<MatchPayload>;
  sendRoll(matchId: string): void;
  sendMove(matchId: string, tokenIndex: number): void;
  restartMatch(matchId: string): void;
  resync(matchId: string): void;
  /* Phase 3.7D: room chat + spectators. */
  sendChat(code: string, text: string): void;
  onChat(cb: (message: ChatMessage) => void): () => void;
  onChatHistory(cb: (messages: ChatMessage[]) => void): () => void;
  requestChatHistory(code: string): void;
  spectate(code: string): Promise<{ ok: true; matchId: string } | { ok: false }>;
  /** Phase 3.7G: enable/disable knockout tournament (host, socket only). */
  setTournament(code: string, enabled: boolean): void;
  /** Phase 3.7M: host sets the wager for upcoming matches (socket only). */
  setStake(code: string, stake: number): void;
  /** Phase 3.7L: online leaderboard snapshot + live updates. */
  getScores(): Promise<ScoresPayload>;
  /** Phase 3.8: spend online coins (shop); socket-only — local stub fails. */
  spendWallet(amount: number, name?: string): Promise<{ ok: boolean; wallet?: number; error?: string }>;
  onScoresUpdated(cb: (top: ScoreEntry[]) => void): () => void;
}

export type { ChatMessage };

const noop = (): void => undefined;

const localHistoryListeners = new Set<(messages: ChatMessage[]) => void>();

/** Local (same-device, cross-tab) transport implementation. */
export const localRoomTransport: RoomTransport = {
  kind: 'local',
  sessionUserId: () => getSessionUserId(),
  async create(input) {
    return createLocalRoom(input).code;
  },
  async join(code, input) {
    const result = joinLocalRoom(code, input);
    return result.ok ? { ok: true, code: result.room.code } : { ok: false, error: result.error };
  },
  subscribeRoom(cb) {
    return subscribeLocalRoom(cb);
  },
  cachedRoom: () => readLocalRoom(),
  setReady(code, ready) {
    localSetReady(code, getSessionUserId(), ready);
  },
  ping(code) {
    localTouch(code, getSessionUserId());
  },
  fillBots(code, bots) {
    localFillBots(code, bots);
  },
  leave(code) {
    localLeave(code, getSessionUserId());
  },
  async start(code) {
    const room = readLocalRoom();
    if (!room || room.code !== code) return null;
    localMarkPlaying(code);
    return { kind: 'local', plan: roomStartPlan(room) };
  },
  onMatchPayload: () => noop,
  cachedSnapshot: () => null,
  awaitSnapshot: () => Promise.reject(new Error('local transport has no match channel')),
  sendRoll: noop,
  sendMove: noop,
  restartMatch: noop,
  resync: noop,
  sendChat(code, text) {
    const room = readLocalRoom();
    const seat = room?.seats.find((x) => x.userId === getSessionUserId());
    sendLocalChat(code, {
      id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      code,
      userId: getSessionUserId(),
      name: seat?.name ?? 'Player',
      color: seat?.color ?? null,
      text: text.trim().slice(0, 280),
      ts: Date.now(),
      kind: 'chat',
    });
  },
  onChat(cb) {
    // Local transport: subscribe to the active room's chat log and
    // replay any unseen tail (same-tab + cross-tab via storage).
    const active = readLocalRoom();
    const code = active?.code ?? '';
    if (!code) return noop;
    let seen = readLocalChat(code).length;
    return subscribeLocalChat(code, () => {
      const log = readLocalChat(code);
      if (log.length < seen) seen = 0;
      for (let i = seen; i < log.length; i += 1) cb(log[i]);
      seen = log.length;
    });
  },
  onChatHistory(cb) {
    localHistoryListeners.add(cb);
    return () => {
      localHistoryListeners.delete(cb);
    };
  },
  requestChatHistory(code) {
    const log = readLocalChat(code);
    localHistoryListeners.forEach((cb) => cb(log));
  },
  async spectate() {
    return { ok: false };
  },
  setTournament: noop,
  setStake: noop,
  async getScores() {
    return { me: null, top: [] };
  },
  onScoresUpdated: () => () => undefined,
  spendWallet: async () => ({ ok: false, error: 'offline' }),
};

let resolved: Promise<RoomTransport> | null = null;

/**
 * Resolve the active transport once per session: try the Socket.IO
 * server (same origin), fall back to the local transport when it is
 * unreachable so the lobby always works.
 */
export function resolveRoomTransport(): Promise<RoomTransport> {
  if (!resolved) {
    resolved = (async () => {
      try {
        const { connectSocketTransport } = await import('./socketTransport');
        return await connectSocketTransport();
      } catch {
        return localRoomTransport;
      }
    })();
  }
  return resolved;
}

/**
 * Phase 3.17: forget the memoized resolution so the next
 * resolveRoomTransport() makes a fresh connection attempt. Used by
 * App's background retry when the server was still waking up
 * (sleeping free-tier dyno) during the first attempt.
 */
export function resetResolvedTransport(): void {
  resolved = null;
}

/** Synchronous access for code paths that already resolved the transport. */
export function peekRoomTransport(): RoomTransport | null {
  // The resolver caches its promise; callers that need immediacy use
  // resolveRoomTransport() instead. Kept for symmetry with tests.
  return null;
}
