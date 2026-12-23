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
 *
 * Run: npm run server   (tsx server/server.ts, PORT env, default 4000)
 * Dev: Vite proxies /socket.io to this port (see vite.config.ts).
 */
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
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
}

type Ack = (data: unknown) => void;

const rooms = new Map<string, ServerRoom>();
const matches = new Map<string, ServerMatch>();
let matchCounter = 0;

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
      isBot: match.seatUserByColor[input.color] === undefined,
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
      broadcastRoom(room);
    }
    return;
  }

  broadcastMatch(match, events);
  scheduleNext(match);
}

function scheduleNext(match: ServerMatch): void {
  clearAiTimer(match);
  if (match.finished) return;
  const current = currentPlayer(match.state);
  const owner = match.seatUserByColor[current.color];
  if (owner !== undefined) return; // human seat: wait for an intent
  const token = ++match.scheduleToken;
  match.aiTimer = setTimeout(() => {
    if (token !== match.scheduleToken || match.finished) return;
    aiStep(match);
  }, 650);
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
  });

  socket.on('room:join', (payload: { code?: string; name?: string; characterId?: string }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    if (!userId) return reply({ ok: false, error: 'no-user' });
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room) return reply({ ok: false, error: 'invalid' });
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
    };
    matches.set(matchId, match);
    room.status = 'playing';
    room.matchId = matchId;

    reply({ ok: true, matchId });
    broadcastRoom(room);
    io.to(`room:${room.code}`).emit('match:snapshot', matchPayload(match, []));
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
    match.version += 1;
    reply({ ok: true });
    io.to(`room:${match.roomCode}`).emit('match:snapshot', matchPayload(match, []));
    scheduleNext(match);
  });

  socket.on('match:resync', (payload: { matchId?: string }) => {
    const match = payload?.matchId ? matches.get(payload.matchId) : undefined;
    if (match) socket.emit('match:snapshot', matchPayload(match, []));
  });

  socket.on('room:leave', (payload: { code?: string }) => {
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return;
    const next = leaveRoomSeat(room as OnlineRoom, userId);
    room.seats = next.seats.map((s) => {
      const prev = room.seats.find((x) => x.userId === s.userId);
      return { ...s, connected: prev?.connected ?? false };
    });
    room.hostUserId = next.hostUserId;
    socket.leave(`room:${room.code}`);
    if (room.seats.length === 0 && room.status === 'waiting') {
      rooms.delete(room.code);
      return;
    }
    broadcastRoom(room);
  });

  socket.on('disconnect', () => {
    const userId = getUserId(socket);
    if (!userId) return;
    rooms.forEach((room) => {
      const seat = room.seats.find((s) => s.userId === userId);
      if (seat && !seat.isBot) {
        seat.connected = false;
        broadcastRoom(room);
      }
    });
  });
});

const PORT = Number(process.env.PORT ?? 4000);
httpServer.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[ludo-dz server] listening on :${PORT}`);
});
