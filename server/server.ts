/**
 * LUDO DZ — Phase 3.7 realtime game server (Node + Socket.IO).
 *
 * Authoritative multiplayer backend:
 * - Rooms: create/join by 6-char code, ready flags, host migration,
 *   bot fill, presence (connected), leave.
 * - Matches: the server owns the GameState and runs the EXACT same
 *   engine as the client (`src/game/*` — pure TS, imported verbatim).
 *   Clients send intents only (`match:roll`, `match:move` with a UUID
 *   `intentId`); the server rolls the dice (crypto RNG), validates
 *   turn/phase/legality via the engine, bumps a monotonic `version`,
 *   and broadcasts the new state + engine events to the room.
 *   Duplicate intentIds are acknowledged without re-applying.
 * - AI seats (bot-filled seats) are driven by the server with the
 *   shared `chooseAIMove`.
 * - Reconnect: clients re-join with their stable session userId and
 *   request `match:resync` to receive the latest snapshot.
 * - Phase 3.7D: rooms/matches persist to a JSON data file (survives
 *   restarts), room chat (chat:send/history), spectators
 *   (match:spectate), and a disconnect grace period
 *   (LUDO_GRACE_MS, default 120000) after which the server AI takes
 *   over the missing player's seat until they resync.
 *
 * Run: npm run server   (tsx server/server.ts, PORT env, default 4000)
 * Dev: Vite proxies /socket.io to this port (see vite.config.ts).
 */
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import {
  createGame,
  applyRoll,
  applyMove,
  advanceTurn,
  legalMoves,
  rollDice,
  currentPlayer,
} from '../src/game/engine.ts';
import { matchResult } from '../src/game/selectors.ts';
import { chooseAIMove } from '../src/game/ai.ts';
import {
  createRoomState,
  joinSeatToRoom,
  leaveRoomSeat,
  setSeatReady,
  touchSeat,
  fillRoomWithBots,
  canStartRoom,
  roomStartPlan,
  generateRoomCode,
  normalizeRoomCode,
  type OnlineRoom,
  type OnlineSeat,
} from '../src/online/rooms.ts';
import type {
  ApplyResult,
  GameEvent,
  GameState,
  MatchResult,
  PlayerColor,
  PlayerConfigInput,
} from '../src/game/types.ts';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface ServerSeat extends OnlineSeat {
  connected: boolean;
}

interface ServerRoom extends Omit<OnlineRoom, 'seats'> {
  seats: ServerSeat[];
  matchId: string | null;
}

interface ServerMatch {
  id: string;
  roomCode: string;
  inputs: PlayerConfigInput[];
  state: GameState;
  version: number;
  startedAt: number;
  finished: boolean;
  processed: Set<string>;
  /** colour → userId for human seats (absent = bot/AI seat). */
  seatUserByColor: Partial<Record<PlayerColor, string>>;
  aiTimer: ReturnType<typeof setTimeout> | null;
  scheduleToken: number;
  /** Colours currently driven by the AI after a disconnect takeover. */
  takeover: PlayerColor[];
  /** Colour → timestamp since the human owner was last seen connected. */
  missingSince: Partial<Record<PlayerColor, number>>;
}

export interface ChatMessage {
  id: string;
  code: string;
  userId: string;
  name: string;
  color: PlayerColor | null;
  text: string;
  ts: number;
  kind: 'chat' | 'system';
  system?: 'join' | 'leave' | 'start' | 'finish' | 'takeover';
}

type Ack = (data: unknown) => void;

const rooms = new Map<string, ServerRoom>();
const matches = new Map<string, ServerMatch>();
const chatLog = new Map<string, ChatMessage[]>();
let matchCounter = 0;

/* ------------------------------------------------------------------ */
/* Persistence (JSON file; no external services required)              */
/* ------------------------------------------------------------------ */

const DATA_FILE = process.env.LUDO_DATA_FILE
  ? path.resolve(process.env.LUDO_DATA_FILE)
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'data.json');
const GRACE_MS = Math.max(0, Number(process.env.LUDO_GRACE_MS ?? 120_000));

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistSoon(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistNow();
  }, 200);
}

function persistNow(): void {
  try {
    const data = {
      matchCounter,
      rooms: [...rooms.values()],
      matches: [...matches.values()].map((m) => ({
        ...m,
        processed: [...m.processed].slice(-1000),
        aiTimer: null,
      })),
    };
    const tmp = `${DATA_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(data));
    renameSync(tmp, DATA_FILE);
  } catch {
    /* storage is best-effort; gameplay continues in memory */
  }
}

function loadPersisted(): void {
  try {
    const raw = readFileSync(DATA_FILE, 'utf-8');
    const data = JSON.parse(raw) as {
      matchCounter?: number;
      rooms?: ServerRoom[];
      matches?: Array<Omit<ServerMatch, 'processed' | 'aiTimer'> & { processed?: string[] }>;
    };
    matchCounter = Number(data.matchCounter ?? 0);
    for (const room of data.rooms ?? []) {
      room.seats = room.seats.map((seat) => ({ ...seat, connected: seat.isBot ? true : false }));
      rooms.set(room.code, room);
    }
    for (const saved of data.matches ?? []) {
      const match: ServerMatch = {
        ...saved,
        processed: new Set(saved.processed ?? []),
        aiTimer: null,
        scheduleToken: 0,
        takeover: saved.takeover ?? [],
        missingSince: {},
      };
      matches.set(match.id, match);
    }
    if (rooms.size > 0 || matches.size > 0) {
      // eslint-disable-next-line no-console
      console.log(`[ludo-dz server] restored ${rooms.size} room(s), ${matches.size} match(es)`);
    }
  } catch {
    /* first boot or unreadable file: start empty */
  }
}

function pushChat(room: ServerRoom, msg: ChatMessage): void {
  const log = chatLog.get(room.code) ?? [];
  log.push(msg);
  if (log.length > 120) log.splice(0, log.length - 120);
  chatLog.set(room.code, log);
  io.to(`room:${room.code}`).emit('chat:message', msg);
}

function pushSystem(room: ServerRoom, system: NonNullable<ChatMessage['system']>, name = ''): void {
  pushChat(room, {
    id: `sys-${Date.now().toString(36)}-${randomInt(0, 1_000_000_000).toString(36)}`,
    code: room.code,
    userId: '',
    name,
    color: null,
    text: '',
    ts: Date.now(),
    kind: 'system',
    system,
  });
}

const httpServer = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('LUDO DZ realtime server — connect via Socket.IO at /socket.io');
});

const io = new Server(httpServer, {
  cors: { origin: '*' },
  transports: ['polling', 'websocket'],
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function publicRoom(room: ServerRoom) {
  return {
    code: room.code,
    hostUserId: room.hostUserId,
    targetPlayers: room.targetPlayers,
    status: room.status,
    matchId: room.matchId,
    createdAt: room.createdAt,
    seats: room.seats.map((s) => ({ ...s })),
  };
}

function broadcastRoom(room: ServerRoom): void {
  io.to(`room:${room.code}`).emit('room:updated', publicRoom(room));
}

function matchPayload(match: ServerMatch, events: GameEvent[]) {
  return {
    matchId: match.id,
    version: match.version,
    state: match.state,
    events,
    seats: match.inputs.map((input) => ({
      color: input.color,
      userId: match.seatUserByColor[input.color] ?? null,
      isBot: match.seatUserByColor[input.color] === undefined || match.takeover.includes(input.color),
      takenOver: match.takeover.includes(input.color),
      name: input.name,
      characterId: input.characterId,
    })),
  };
}

function broadcastMatch(match: ServerMatch, events: GameEvent[]): void {
  io.to(`room:${match.roomCode}`).emit('match:events', matchPayload(match, events));
}

function cryptoFloat(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

function getUserId(socket: Socket): string | null {
  const fromAuth = (socket.handshake.auth as { userId?: string } | undefined)?.userId;
  const fromData = (socket.data as { userId?: string }).userId;
  return fromData ?? fromAuth ?? null;
}

function bindUser(socket: Socket, userId: string): void {
  (socket.data as { userId: string }).userId = userId;
}

function touchSeatOf(room: ServerRoom, userId: string): void {
  const touched = touchSeat(room as OnlineRoom, userId, Date.now());
  const seat = touched.seats.find((s) => s.userId === userId);
  if (seat) seat.lastSeenAt = Date.now();
}

function isHost(room: ServerRoom, userId: string): boolean {
  return room.hostUserId === userId;
}

/* ------------------------------------------------------------------ */
/* Match engine driving                                                */
/* ------------------------------------------------------------------ */

function clearAiTimer(match: ServerMatch): void {
  if (match.aiTimer) {
    clearTimeout(match.aiTimer);
    match.aiTimer = null;
  }
}

/** Apply an engine transition, handle no-legal-move pass + finish, broadcast. */
function commitTransition(match: ServerMatch, result: ApplyResult): void {
  match.state = result.state;
  const events: GameEvent[] = [...result.events];
  match.version += 1;

  // No-legal-move pass (same rule the local controller enforces).
  for (let guard = 0; guard < 4; guard += 1) {
    if (match.state.phase !== 'move' || legalMoves(match.state).length > 0) break;
    const adv = advanceTurn(match.state);
    match.state = adv.state;
    events.push(...adv.events);
  }

  if (match.state.phase === 'finished' && match.state.winnerColor) {
    match.finished = true;
    clearAiTimer(match);
    const result: MatchResult | null = matchResult(match.state, Date.now() - match.startedAt);
    io.to(`room:${match.roomCode}`).emit('match:finished', {
      ...matchPayload(match, [...events, { type: 'winner', color: match.state.winnerColor }]),
      result,
    });
    const room = rooms.get(match.roomCode);
    if (room) {
      room.status = 'waiting';
      room.matchId = null;
      room.seats.forEach((s) => {
        s.ready = s.isBot;
      });
      pushSystem(room, 'finish');
      broadcastRoom(room);
    }
    persistSoon();
    return;
  }

  broadcastMatch(match, events);
  persistSoon();
  scheduleNext(match);
}

function seatConnected(match: ServerMatch, userId: string): boolean {
  const room = rooms.get(match.roomCode);
  const seat = room?.seats.find((s) => s.userId === userId);
  return seat?.connected ?? false;
}

function scheduleNext(match: ServerMatch): void {
  clearAiTimer(match);
  if (match.finished) return;
  const current = currentPlayer(match.state);
  const owner = match.seatUserByColor[current.color];
  const takenOver = match.takeover.includes(current.color);
  if (owner !== undefined && !takenOver) {
    // Human seat owns the turn. If they are disconnected, arm the
    // grace timer; on expiry the AI takes over this seat (reversibly).
    if (!seatConnected(match, owner)) {
      if (!match.missingSince[current.color]) match.missingSince[current.color] = Date.now();
      const remaining = GRACE_MS - (Date.now() - match.missingSince[current.color]);
      const token = ++match.scheduleToken;
      const color = current.color;
      match.aiTimer = setTimeout(() => {
        if (token !== match.scheduleToken || match.finished) return;
        const nowCurrent = currentPlayer(match.state);
        if (nowCurrent.color !== color) return;
        if (!seatConnected(match, owner) && !match.takeover.includes(color)) {
          match.takeover.push(color);
          const room = rooms.get(match.roomCode);
          const seat = room?.seats.find((s) => s.userId === owner);
          if (room) pushSystem(room, 'takeover', seat?.name ?? '');
          broadcastMatch(match, []);
          persistSoon();
        }
        scheduleNext(match);
      }, Math.max(50, remaining));
    }
    return; // wait for a human intent (or the grace takeover above)
  }
  const token = ++match.scheduleToken;
  match.aiTimer = setTimeout(() => {
    if (token !== match.scheduleToken || match.finished) return;
    aiStep(match);
  }, 650);
}

/** A reconnected owner regains their seat (clears takeover + missing). */
function clearTakeoverForUser(match: ServerMatch, userId: string): void {
  const color = (Object.keys(match.seatUserByColor) as PlayerColor[]).find(
    (c) => match.seatUserByColor[c] === userId,
  );
  if (!color) return;
  const hadTakeover = match.takeover.includes(color);
  delete match.missingSince[color];
  if (hadTakeover) {
    match.takeover = match.takeover.filter((c) => c !== color);
    broadcastMatch(match, []);
    persistSoon();
    scheduleNext(match);
  }
}

function aiStep(match: ServerMatch): void {
  try {
    if (match.state.phase === 'roll') {
      const value = rollDice(cryptoFloat);
      commitTransition(match, applyRoll(match.state, value));
      return;
    }
    if (match.state.phase === 'move') {
      const choice = chooseAIMove(match.state);
      if (!choice) {
        commitTransition(match, advanceTurn(match.state));
        return;
      }
      commitTransition(match, applyMove(match.state, choice.tokenIndex));
    }
  } catch {
    scheduleNext(match);
  }
}

function handleIntent(
  socket: Socket,
  payload: { matchId?: string; intentId?: string; tokenIndex?: number },
  ack: Ack | undefined,
  kind: 'roll' | 'move',
): void {
  const reply = (data: unknown) => ack?.(data);
  const userId = getUserId(socket);
  const match = payload.matchId ? matches.get(payload.matchId) : undefined;
  if (!userId || !match) return reply({ ok: false, error: 'not-found' });
  if (match.finished) return reply({ ok: false, error: 'finished' });
  if (payload.intentId && match.processed.has(payload.intentId)) {
    return reply({ ok: true, duplicate: true });
  }
  const current = currentPlayer(match.state);
  if (match.seatUserByColor[current.color] !== userId) {
    return reply({ ok: false, error: 'not-your-turn' });
  }
  if (match.takeover.includes(current.color)) {
    return reply({ ok: false, error: 'taken-over' });
  }
  delete match.missingSince[current.color];
  try {
    if (kind === 'roll') {
      if (match.state.phase !== 'roll') return reply({ ok: false, error: 'bad-phase' });
      const value = rollDice(cryptoFloat);
      commitTransition(match, applyRoll(match.state, value));
    } else {
      if (typeof payload.tokenIndex !== 'number') return reply({ ok: false, error: 'bad-token' });
      const tokenIndex = payload.tokenIndex;
      commitTransition(match, applyMove(match.state, tokenIndex));
    }
  } catch {
    return reply({ ok: false, error: 'illegal' });
  }
  if (payload.intentId) match.processed.add(payload.intentId);
  reply({ ok: true });
}

/* ------------------------------------------------------------------ */
/* Socket handlers                                                     */
/* ------------------------------------------------------------------ */

io.on('connection', (socket) => {
  const initialUser = getUserId(socket);
  if (initialUser) bindUser(socket, initialUser);

  socket.on('room:create', (payload: { name?: string; characterId?: string; targetPlayers?: number }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    if (!userId) return reply({ ok: false, error: 'no-user' });
    const target = [2, 3, 4].includes(payload?.targetPlayers ?? 0) ? (payload.targetPlayers as number) : 4;
    let code = generateRoomCode();
    while (rooms.has(code)) code = generateRoomCode();
    const base = createRoomState(code, target, {
      userId,
      name: payload?.name?.trim() || 'Player',
      characterId: payload?.characterId ?? 'fares-alger',
    }, Date.now());
    const room: ServerRoom = {
      ...base,
      seats: base.seats.map((s) => ({ ...s, connected: true })),
      matchId: null,
    };
    rooms.set(code, room);
    bindUser(socket, userId);
    socket.join(`room:${code}`);
    reply({ ok: true, room: publicRoom(room) });
    broadcastRoom(room);
    persistSoon();
  });

  socket.on('room:join', (payload: { code?: string; name?: string; characterId?: string }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    if (!userId) return reply({ ok: false, error: 'no-user' });
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room) return reply({ ok: false, error: 'invalid' });
    const wasPresent = room.seats.some((x) => x.userId === userId);
    const joined = joinSeatToRoom(room as OnlineRoom, {
      userId,
      name: payload?.name?.trim() || 'Player',
      characterId: payload?.characterId ?? 'fares-alger',
    }, Date.now());
    if (!joined) return reply({ ok: false, error: 'full' });
    room.seats = joined.seats.map((s) => {
      const prev = room.seats.find((x) => x.userId === s.userId);
      return { ...s, connected: s.userId === userId ? true : (prev?.connected ?? false) };
    });
    room.hostUserId = joined.hostUserId;
    bindUser(socket, userId);
    socket.join(`room:${code}`);
    reply({ ok: true, room: publicRoom(room) });
    broadcastRoom(room);
    if (!wasPresent) {
      pushSystem(room, 'join', payload?.name?.trim() || 'Player');
    }
    if (room.matchId) {
      const match = matches.get(room.matchId);
      if (match) clearTakeoverForUser(match, userId);
    }
    persistSoon();
  });

  socket.on('room:ping', (payload: { code?: string }) => {
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (userId && room) touchSeatOf(room, userId);
  });

  socket.on('room:ready', (payload: { code?: string; ready?: boolean }, ack?: Ack) => {
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) {
      ack?.({ ok: false, error: 'not-found' });
      return;
    }
    const next = setSeatReady(room as OnlineRoom, userId, Boolean(payload.ready), Date.now());
    room.seats = next.seats.map((s) => {
      const prev = room.seats.find((x) => x.userId === s.userId);
      return { ...s, connected: prev?.connected ?? false };
    });
    ack?.({ ok: true });
    broadcastRoom(room);
    persistSoon();
  });

  socket.on('room:fillBots', (payload: { code?: string; bots?: { name: string; characterId: string }[] }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return reply({ ok: false, error: 'not-found' });
    if (!isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    const filled = fillRoomWithBots(room as OnlineRoom, payload.bots ?? [], Date.now());
    room.seats = filled.seats.map((s) => {
      const prev = room.seats.find((x) => x.userId === s.userId);
      return { ...s, connected: prev?.connected ?? s.isBot };
    });
    reply({ ok: true });
    broadcastRoom(room);
    persistSoon();
  });

  socket.on('room:start', (payload: { code?: string }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return reply({ ok: false, error: 'not-found' });
    if (!isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    if (!canStartRoom(room as OnlineRoom)) return reply({ ok: false, error: 'not-ready' });

    const plan = roomStartPlan(room as OnlineRoom);
    const inputs: PlayerConfigInput[] = plan.map((seat) => ({
      color: seat.color,
      name: seat.name,
      kind: seat.kind === 'ai' ? 'ai' : 'human',
      characterId: seat.characterId,
      aiDifficulty: seat.kind === 'ai' ? 'medium' : undefined,
    }));
    const seatUserByColor: Partial<Record<PlayerColor, string>> = {};
    room.seats.forEach((seat) => {
      if (!seat.isBot) seatUserByColor[seat.color] = seat.userId;
    });

    const matchId = `m-${room.code}-${++matchCounter}`;
    const match: ServerMatch = {
      id: matchId,
      roomCode: room.code,
      inputs,
      state: createGame(inputs, Date.now()),
      version: 1,
      startedAt: Date.now(),
      finished: false,
      processed: new Set(),
      seatUserByColor,
      aiTimer: null,
      scheduleToken: 0,
      takeover: [],
      missingSince: {},
    };
    matches.set(matchId, match);
    room.status = 'playing';
    room.matchId = matchId;

    reply({ ok: true, matchId });
    pushSystem(room, 'start');
    broadcastRoom(room);
    io.to(`room:${room.code}`).emit('match:snapshot', matchPayload(match, []));
    persistSoon();
    scheduleNext(match);
  });

  socket.on('match:roll', (payload: { matchId?: string; intentId?: string }, ack?: Ack) => {
    handleIntent(socket, payload ?? {}, ack, 'roll');
  });

  socket.on('match:move', (payload: { matchId?: string; intentId?: string; tokenIndex?: number }, ack?: Ack) => {
    handleIntent(socket, payload ?? {}, ack, 'move');
  });

  socket.on('match:restart', (payload: { matchId?: string }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const userId = getUserId(socket);
    const match = payload?.matchId ? matches.get(payload.matchId) : undefined;
    if (!userId || !match) return reply({ ok: false, error: 'not-found' });
    const room = rooms.get(match.roomCode);
    if (!room || !isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    clearAiTimer(match);
    match.state = createGame(match.inputs, Date.now());
    match.finished = false;
    match.startedAt = Date.now();
    match.processed.clear();
    match.takeover = [];
    match.missingSince = {};
    match.version += 1;
    reply({ ok: true });
    io.to(`room:${match.roomCode}`).emit('match:snapshot', matchPayload(match, []));
    persistSoon();
    scheduleNext(match);
  });

  socket.on('match:resync', (payload: { matchId?: string }) => {
    const match = payload?.matchId ? matches.get(payload.matchId) : undefined;
    if (!match) return;
    socket.join(`room:${match.roomCode}`);
    const userId = getUserId(socket);
    if (userId) clearTakeoverForUser(match, userId);
    socket.emit('match:snapshot', matchPayload(match, []));
  });

  socket.on('match:spectate', (payload: { code?: string }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room) return reply({ ok: false, error: 'invalid' });
    const match = room.matchId ? matches.get(room.matchId) : undefined;
    if (!room.matchId || !match || room.status !== 'playing') {
      return reply({ ok: false, error: 'not-playing' });
    }
    socket.join(`room:${code}`);
    reply({ ok: true, matchId: room.matchId });
    socket.emit('match:snapshot', matchPayload(match, []));
  });

  socket.on('chat:send', (payload: { code?: string; text?: string; name?: string }) => {
    const userId = getUserId(socket);
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room || !socket.rooms.has(`room:${code}`)) return;
    const text = String(payload?.text ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim()
      .slice(0, 280);
    if (!text) return;
    const seat = userId ? room.seats.find((x) => x.userId === userId) : undefined;
    pushChat(room, {
      id: `c-${Date.now().toString(36)}-${randomInt(0, 1_000_000_000).toString(36)}`,
      code,
      userId: userId ?? 'spectator',
      name: seat?.name ?? (payload?.name?.trim().slice(0, 24) || 'Spectator'),
      color: seat?.color ?? null,
      text,
      ts: Date.now(),
      kind: 'chat',
    });
  });

  socket.on('chat:history', (payload: { code?: string }) => {
    const code = normalizeRoomCode(payload?.code ?? '');
    socket.emit('chat:history', chatLog.get(code) ?? []);
  });

  socket.on('room:leave', (payload: { code?: string }) => {
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return;
    const leavingSeat = room.seats.find((x) => x.userId === userId);
    const next = leaveRoomSeat(room as OnlineRoom, userId);
    room.seats = next.seats.map((s) => {
      const prev = room.seats.find((x) => x.userId === s.userId);
      return { ...s, connected: prev?.connected ?? false };
    });
    room.hostUserId = next.hostUserId;
    socket.leave(`room:${room.code}`);
    if (room.seats.length === 0 && room.status === 'waiting') {
      rooms.delete(room.code);
      chatLog.delete(room.code);
      persistSoon();
      return;
    }
    if (leavingSeat && !leavingSeat.isBot) pushSystem(room, 'leave', leavingSeat.name);
    broadcastRoom(room);
    persistSoon();
  });

  socket.on('disconnect', () => {
    const userId = getUserId(socket);
    if (!userId) return;
    rooms.forEach((room) => {
      const seat = room.seats.find((s) => s.userId === userId);
      if (seat && !seat.isBot) {
        seat.connected = false;
        broadcastRoom(room);
        const match = room.matchId ? matches.get(room.matchId) : undefined;
        if (match && !match.finished) {
          if (!match.missingSince[seat.color]) match.missingSince[seat.color] = Date.now();
          const current = currentPlayer(match.state);
          if (current.color === seat.color) scheduleNext(match);
        }
      }
    });
    persistSoon();
  });
});

loadPersisted();
matches.forEach((match) => {
  if (!match.finished) scheduleNext(match);
});

const PORT = Number(process.env.PORT ?? 4000);
httpServer.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[ludo-dz server] listening on :${PORT}`);
});
