import { io, type Socket } from 'socket.io-client';
import type { ChatMessage, OnlineRoom, RoomStartSeat } from './rooms';
import { roomStartPlan } from './rooms';
import { getSessionUserId } from './localTransport';
import type {
  MatchPayload,
  ScoreEntry,
  ScoresPayload,
  RoomTransport,
  TransportJoinResult,
  TransportStartOutcome,
} from './transport';

/**
 * Phase 3.7C — Socket.IO room/match transport (same-origin; Vite
 * proxies /socket.io to server/server.ts in dev). Falls back to the
 * local transport via resolveRoomTransport() when unreachable.
 *
 * The server is authoritative: this client only sends intents
 * (roll/move with UUIDs) and renders broadcast snapshots/events.
 * On reconnect it re-joins the current room and resyncs the match.
 */

type RoomListener = (room: OnlineRoom | null) => void;
type MatchListener = (payload: MatchPayload) => void;

interface ServerPublicRoom {
  tournament?: import('./rooms').TournamentInfo | null;
  stake?: number;
  code: string;
  hostUserId: string;
  targetPlayers: number;
  status: 'waiting' | 'playing';
  matchId: string | null;
  createdAt: number;
  seats: OnlineRoom['seats'];
}

let socket: Socket | null = null;
let connectPromise: Promise<Socket> | null = null;
let currentCode: string | null = null;
let lastJoinInput: { name: string; characterId: string } | null = null;
let lastMatchId: string | null = null;
let cachedRoom: OnlineRoom | null = null;
let heartbeatTimer: number | null = null;

const roomListeners = new Set<RoomListener>();
const matchListeners = new Set<MatchListener>();
const chatListeners = new Set<(m: ChatMessage) => void>();
const chatHistoryListeners = new Set<(msgs: ChatMessage[]) => void>();
const snapshots = new Map<string, MatchPayload>();
const snapshotWaiters = new Map<string, Set<(p: MatchPayload) => void>>();

function toOnlineRoom(room: ServerPublicRoom): OnlineRoom {
  return {
    code: room.code,
    hostUserId: room.hostUserId,
    targetPlayers: room.targetPlayers,
    status: room.status,
    matchId: room.matchId ?? null,
    tournament: room.tournament ?? null,
    stake: room.stake ?? 0,
    createdAt: room.createdAt,
    seats: room.seats.map((s) => ({
      userId: s.userId,
      name: s.name,
      characterId: s.characterId,
      color: s.color,
      ready: s.ready,
      isBot: s.isBot,
      joinedAt: s.joinedAt,
      lastSeenAt: s.lastSeenAt,
    })),
  };
}

function handleMatchPayload(raw: unknown): void {
  const p = raw as MatchPayload;
  if (!p?.matchId || typeof p.version !== 'number') return;
  const prev = snapshots.get(p.matchId);
  if (prev && prev.version >= p.version && !p.result) return;
  snapshots.set(p.matchId, p);
  lastMatchId = p.matchId;
  const waiters = snapshotWaiters.get(p.matchId);
  if (waiters) {
    waiters.forEach((resolve) => resolve(p));
    snapshotWaiters.delete(p.matchId);
  }
  matchListeners.forEach((cb) => cb(p));
}

const TOKEN_STORE_KEY = 'ludo-dz:online-token:v1';

function loadStoredToken(userId: string): string | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    return typeof parsed?.[userId] === 'string' ? parsed[userId] : null;
  } catch {
    return null;
  }
}

function storeToken(userId: string, token: string): void {
  try {
    const raw = localStorage.getItem(TOKEN_STORE_KEY);
    const parsed = (raw ? (JSON.parse(raw) as Record<string, string>) : {}) ?? {};
    parsed[userId] = token;
    localStorage.setItem(TOKEN_STORE_KEY, JSON.stringify(parsed));
  } catch {
    /* storage unavailable */
  }
}

function ensureSocket(): Socket {
  if (socket) return socket;
  const userId = getSessionUserId();
  const storedToken = loadStoredToken(userId);
  socket = io({
    auth: storedToken ? { userId, token: storedToken } : { userId },
    transports: ['polling', 'websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    timeout: 4000,
  });

  socket.on('auth:issued', (data: { userId?: string; token?: string }) => {
    if (data?.userId && data?.token) storeToken(data.userId, data.token);
  });

  socket.on('room:updated', (room: ServerPublicRoom) => {
    if (!room || room.code !== currentCode) return;
    cachedRoom = toOnlineRoom(room);
    roomListeners.forEach((cb) => cb(cachedRoom));
  });
  socket.on('match:snapshot', handleMatchPayload);
  socket.on('match:events', handleMatchPayload);
  socket.on('match:finished', handleMatchPayload);
  socket.on('chat:message', (msg: ChatMessage) => {
    if (msg && msg.code) chatListeners.forEach((cb) => cb(msg));
  });
  socket.on('chat:history', (msgs: ChatMessage[]) => {
    if (Array.isArray(msgs)) chatHistoryListeners.forEach((cb) => cb(msgs));
  });

  socket.on('connect', () => {
    if (currentCode && lastJoinInput) {
      socket?.emit('room:join', { code: currentCode, ...lastJoinInput });
    }
    if (lastMatchId) {
      socket?.emit('match:resync', { matchId: lastMatchId });
    }
  });

  if (heartbeatTimer === null) {
    heartbeatTimer = window.setInterval(() => {
      if (currentCode && socket?.connected) {
        socket.emit('room:ping', { code: currentCode });
      }
    }, 3_000);
  }

  return socket;
}

function newIntentId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `i-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const socketRoomTransport: RoomTransport = {
  kind: 'socket',
  sessionUserId: () => getSessionUserId(),

  async create(input) {
    const s = ensureSocket();
    const ack = (await s.timeout(6000).emitWithAck('room:create', input)) as
      | { ok: true; room: ServerPublicRoom }
      | { ok: false; error: string };
    if (!ack.ok) throw new Error(ack.error);
    currentCode = ack.room.code;
    lastJoinInput = { name: input.name, characterId: input.characterId };
    cachedRoom = toOnlineRoom(ack.room);
    return ack.room.code;
  },

  async join(code, input): Promise<TransportJoinResult> {
    const s = ensureSocket();
    const ack = (await s.timeout(6000).emitWithAck('room:join', { code, ...input })) as
      | { ok: true; room: ServerPublicRoom }
      | { ok: false; error: string };
    if (!ack.ok) {
      return { ok: false, error: ack.error === 'full' ? 'full' : 'invalid' };
    }
    currentCode = ack.room.code;
    lastJoinInput = { name: input.name, characterId: input.characterId };
    cachedRoom = toOnlineRoom(ack.room);
    if (ack.room.matchId) lastMatchId = ack.room.matchId;
    return { ok: true, code: ack.room.code };
  },

  subscribeRoom(cb) {
    roomListeners.add(cb);
    if (cachedRoom && cachedRoom.code === currentCode) cb(cachedRoom);
    return () => {
      roomListeners.delete(cb);
    };
  },

  cachedRoom: () => cachedRoom,

  setReady(code, ready) {
    ensureSocket().emit('room:ready', { code, ready });
  },

  ping(code) {
    ensureSocket().emit('room:ping', { code });
  },

  fillBots(code, bots) {
    ensureSocket().emit('room:fillBots', { code, bots });
  },

  leave(code) {
    ensureSocket().emit('room:leave', { code });
    if (currentCode === code) {
      currentCode = null;
      cachedRoom = null;
    }
  },

  async start(code): Promise<TransportStartOutcome | null> {
    const s = ensureSocket();
    const ack = (await s.timeout(6000).emitWithAck('room:start', { code })) as
      | { ok: true; matchId: string }
      | { ok: false; error: string };
    if (!ack.ok) return null;
    lastMatchId = ack.matchId;
    const plan: RoomStartSeat[] = cachedRoom ? roomStartPlan(cachedRoom) : [];
    return { kind: 'socket', matchId: ack.matchId, plan };
  },

  onMatchPayload(cb) {
    matchListeners.add(cb);
    return () => {
      matchListeners.delete(cb);
    };
  },

  cachedSnapshot(matchId) {
    return snapshots.get(matchId) ?? null;
  },

  awaitSnapshot(matchId) {
    const cached = snapshots.get(matchId);
    if (cached) return Promise.resolve(cached);
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        snapshotWaiters.get(matchId)?.delete(resolve);
        reject(new Error('match snapshot timeout'));
      }, 8_000);
      const wrapped = (p: MatchPayload) => {
        window.clearTimeout(timer);
        resolve(p);
      };
      const set = snapshotWaiters.get(matchId) ?? new Set();
      set.add(wrapped);
      snapshotWaiters.set(matchId, set);
      ensureSocket().emit('match:resync', { matchId });
    });
  },

  sendRoll(matchId) {
    void ensureSocket()
      .timeout(4000)
      .emitWithAck('match:roll', { matchId, intentId: newIntentId() })
      .catch(() => undefined);
  },

  sendMove(matchId, tokenIndex) {
    void ensureSocket()
      .timeout(4000)
      .emitWithAck('match:move', { matchId, intentId: newIntentId(), tokenIndex })
      .catch(() => undefined);
  },

  restartMatch(matchId) {
    ensureSocket().emit('match:restart', { matchId });
  },

  resync(matchId) {
    ensureSocket().emit('match:resync', { matchId });
  },

  sendChat(code, text) {
    const trimmed = text.trim().slice(0, 280);
    if (!trimmed) return;
    ensureSocket().emit('chat:send', { code, text: trimmed });
  },

  onChat(cb) {
    chatListeners.add(cb);
    return () => {
      chatListeners.delete(cb);
    };
  },

  onChatHistory(cb) {
    chatHistoryListeners.add(cb);
    return () => {
      chatHistoryListeners.delete(cb);
    };
  },

  requestChatHistory(code) {
    ensureSocket().emit('chat:history', { code });
  },

  setTournament(code, enabled) {
    void ensureSocket()
      .timeout(4000)
      .emitWithAck('room:tournament', { code, enabled })
      .catch(() => undefined);
  },

  setStake(code, stake) {
    void ensureSocket()
      .timeout(4000)
      .emitWithAck('room:stake', { code, stake })
      .catch(() => undefined);
  },

  async getScores() {
    try {
      const ack = (await ensureSocket().timeout(4000).emitWithAck('scores:list', {})) as ScoresPayload;
      return { me: ack?.me ?? null, top: ack?.top ?? [] };
    } catch {
      return { me: null, top: [] };
    }
  },

  async spendWallet(amount: number, name?: string) {
    try {
      const res = (await ensureSocket()
        .timeout(4000)
        .emitWithAck('wallet:spend', { amount, name })) as {
        ok?: boolean;
        wallet?: number;
        error?: string;
      };
      return { ok: !!res?.ok, wallet: res?.wallet, error: res?.error };
    } catch {
      return { ok: false, error: 'timeout' as const };
    }
  },

  onScoresUpdated(cb) {
    const s = ensureSocket();
    const handler = (p: { top?: ScoreEntry[] }) => cb(p?.top ?? []);
    s.on('scores:updated', handler);
    return () => {
      s.off('scores:updated', handler);
    };
  },

  async spectate(code) {
    const s = ensureSocket();
    try {
      const ack = (await s.timeout(6000).emitWithAck('match:spectate', { code })) as
        | { ok: true; matchId: string }
        | { ok: false; error: string };
      if (!ack.ok) return { ok: false };
      lastMatchId = ack.matchId;
      currentCode = code;
      return { ok: true, matchId: ack.matchId };
    } catch {
      return { ok: false };
    }
  },
};

/**
 * Connect (once) and return the socket transport. Rejects when the
 * server is unreachable or local transport is forced via env, so
 * resolveRoomTransport() can fall back cleanly.
 */
/** Phase 3.17: cold-start allowance for sleeping free-tier servers. */
export const SOCKET_CONNECT_DEADLINE_MS = 60_000;

export function connectSocketTransport(): Promise<RoomTransport> {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  if (env?.VITE_ONLINE_TRANSPORT === 'local') {
    return Promise.reject(new Error('local transport forced'));
  }
  if (socket?.connected) return Promise.resolve(socketRoomTransport);
  if (!connectPromise) {
    const s = ensureSocket();
    connectPromise = new Promise<Socket>((resolve, reject) => {
      /* Phase 3.17: a sleeping free-tier server (Render) can take up
         to ~60s to wake, and early polls often error while it spins
         up — so never reject on the first connect_error. Socket.IO
         keeps reconnecting in the background; we only give up after
         the deadline, and App retries in the background after that. */
      const timer = window.setTimeout(() => {
        s.off('connect', onConnect);
        reject(new Error('connect timeout'));
      }, SOCKET_CONNECT_DEADLINE_MS);
      const onConnect = () => {
        window.clearTimeout(timer);
        resolve(s);
      };
      s.once('connect', onConnect);
    }).catch((e) => {
      // Allow a later retry to re-attempt the connection.
      connectPromise = null;
      throw e;
    });
  }
  return connectPromise.then(() => socketRoomTransport);
}
