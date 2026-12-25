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
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { Server, type Socket } from 'socket.io';
import {
  createGame,
  applyRoll,
  applyMove,
  advanceTurn,
  legalMoves,
  finishedCount,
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
  type RoomStartSeat,
} from '../src/online/rooms.ts';
import { loadState, saveState, storeBackend, type PersistedData, type ScoreEntry } from './store.ts';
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

type TournamentLeg = 'sf1' | 'sf2' | 'final';

interface TournamentState {
  stage: TournamentLeg | 'done';
  sf1Winner: PlayerColor | null;
  sf2Winner: PlayerColor | null;
  champion: PlayerColor | null;
  currentMatchId: string | null;
}

interface ServerRoom extends Omit<OnlineRoom, 'seats'> {
  seats: ServerSeat[];
  matchId: string | null;
  /** Phase 3.7G knockout bracket (4 seats): sf1 → sf2 → final. */
  tournament?: TournamentState | null;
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
  /** Tournament leg this match belongs to (undefined = friendly match). */
  leg?: TournamentLeg;
  /** Phase 3.7M wagering: room stake snapshot + collected pot. */
  stake?: number;
  pot?: number;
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
/* Phase 3.7E — session tokens + rate limiting (production hardening)  */
/* ------------------------------------------------------------------ */

/** userId → sha256(token). Tokens are issued by the server and must be
 *  presented on later connections, so knowing a userId alone no longer
 *  allows impersonation. (Real accounts/OAuth remain future work.) */
const userTokens = new Map<string, string>();
const STARTING_WALLET = 1000;
const STAKE_OPTIONS: readonly number[] = [0, 50, 100, 250];

const scores = new Map<string, ScoreEntry>();

/** Phase 3.7M: make sure a player has a wallet (welcome grant / refill at 0). */
function ensureWallet(userId: string, name: string): ScoreEntry {
  let e = scores.get(userId);
  if (!e) {
    e = { name: name || userId, points: 0, wins: 0, games: 0, wallet: STARTING_WALLET, updatedAt: Date.now() };
    scores.set(userId, e);
  } else if (e.wallet <= 0) {
    e.wallet = STARTING_WALLET;
    e.updatedAt = Date.now();
  }
  return e;
}

/** Phase 3.7M: collect the room stake from every human seat at launch. */
function collectStakes(match: ServerMatch): void {
  const room = rooms.get(match.roomCode);
  const stake = room?.stake ?? 0;
  match.stake = stake;
  match.pot = 0;
  if (stake <= 0) return;
  for (const input of match.inputs) {
    const uid = match.seatUserByColor[input.color];
    if (!uid) continue;
    const entry = ensureWallet(uid, input.name);
    if (entry.wallet >= stake) {
      entry.wallet -= stake;
      match.pot = (match.pot ?? 0) + stake;
    }
  }
}

/** Phase 3.7L: leaderboard rows, best first (points, then wins, then name). */
function topScores(limit = 20): Array<ScoreEntry & { userId: string }> {
  return [...scores.entries()]
    .map(([userId, e]) => ({ userId, ...e }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function awardScore(userId: string, name: string, pts: number, isWin: boolean): void {
  const prev = scores.get(userId) ?? { name, points: 0, wins: 0, games: 0, wallet: STARTING_WALLET, updatedAt: 0 };
  scores.set(userId, {
    name: name || prev.name,
    points: prev.points + Math.max(0, Math.floor(pts)),
    wins: prev.wins + (isWin ? 1 : 0),
    games: prev.games + 1,
    wallet: prev.wallet ?? STARTING_WALLET,
    updatedAt: Date.now(),
  });
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const rateBuckets = new Map<string, { tokens: number; last: number }>();

/** Token-bucket limiter. Returns false when the bucket is empty. */
function rateAllow(key: string, cap: number, refillPerSec: number): boolean {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket) {
    bucket = { tokens: cap, last: now };
    rateBuckets.set(key, bucket);
  }
  bucket.tokens = Math.min(cap, bucket.tokens + ((now - bucket.last) / 1000) * refillPerSec);
  bucket.last = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

/** Failed room-code guesses (join/spectate) throttle the socket. */
function joinThrottled(socket: Socket): boolean {
  const data = socket.data as { joinBlockedUntil?: number };
  return Boolean(data.joinBlockedUntil && Date.now() < data.joinBlockedUntil);
}

function recordJoinFail(socket: Socket): void {
  const data = socket.data as { joinFails?: number[]; joinBlockedUntil?: number };
  const now = Date.now();
  data.joinFails = (data.joinFails ?? []).filter((t) => now - t < 60_000);
  data.joinFails.push(now);
  if (data.joinFails.length >= 5) {
    data.joinBlockedUntil = now + 30_000;
    data.joinFails = [];
  }
}

function cleanName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 32) || 'Player' : 'Player';
}

function cleanCharacterId(value: unknown): string {
  return typeof value === 'string' && value ? value.slice(0, 64) : 'fares-alger';
}

/** Wrap a socket handler so a malformed payload can never crash the process. */
function safeOn(socket: Socket, event: string, handler: (...args: never[]) => void): void {
  socket.on(event, (...args: unknown[]) => {
    try {
      (handler as (...a: unknown[]) => void)(...args);
    } catch (err) {
      const ack = args[args.length - 1];
      if (typeof ack === 'function') {
        try {
          (ack as Ack)({ ok: false, error: 'bad-request' });
        } catch {
          /* socket already gone */
        }
      }
      // eslint-disable-next-line no-console
      console.error(`[ludo-dz server] handler error on ${event}:`, err);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Persistence (Phase 3.7F: Supabase Postgres when configured,        */
/* JSON file otherwise — see server/store.ts + docs/SUPABASE-SETUP.md) */
/* ------------------------------------------------------------------ */

const GRACE_MS = Math.max(0, Number(process.env.LUDO_GRACE_MS ?? 120_000));
/** AI step delay (drills can lower it via LUDO_AI_DELAY_MS). */
const AI_DELAY_MS = Math.max(0, Number(process.env.LUDO_AI_DELAY_MS ?? 650));

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistSoon(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistNow();
  }, 200);
}

function snapshotState(): PersistedData {
  return {
    matchCounter,
    rooms: [...rooms.values()],
    matches: [...matches.values()].map((m) => ({
      ...m,
      processed: [...m.processed].slice(-1000),
      aiTimer: null,
    })),
    tokens: Object.fromEntries(userTokens),
    scores: Object.fromEntries(scores),
  };
}

function persistNow(): void {
  // Fire-and-forget with in-flight coalescing inside the store;
  // gameplay continues in memory even if storage hiccups.
  void saveState(snapshotState()).catch((err) => {
    // eslint-disable-next-line no-console
    console.warn('[ludo-dz server] persist failed:', err);
  });
}

async function loadPersisted(): Promise<void> {
  try {
    const data = await loadState();
    if (!data) return;
    for (const [userId, hash] of Object.entries(data.tokens ?? {})) {
      if (typeof hash === 'string') userTokens.set(userId, hash);
    }
    for (const [userId, entry] of Object.entries(data.scores ?? {})) {
      const e = entry as Partial<ScoreEntry>;
      scores.set(userId, {
        name: typeof e.name === 'string' && e.name ? e.name : userId,
        points: Math.max(0, Math.floor(Number(e.points) || 0)),
        wins: Math.max(0, Math.floor(Number(e.wins) || 0)),
        games: Math.max(0, Math.floor(Number(e.games) || 0)),
        wallet:
          typeof e.wallet === 'number' && Number.isFinite(e.wallet) && e.wallet >= 0
            ? Math.floor(e.wallet)
            : STARTING_WALLET,
        updatedAt: Number(e.updatedAt) || Date.now(),
      });
    }
    matchCounter = Number(data.matchCounter ?? 0);
    for (const room of data.rooms as ServerRoom[]) {
      room.seats = room.seats.map((seat) => ({ ...seat, connected: seat.isBot ? true : false }));
      rooms.set(room.code, room);
    }
    for (const saved of data.matches as Array<
      Omit<ServerMatch, 'processed' | 'aiTimer'> & { processed?: string[] }
    >) {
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
    /* first boot or unreadable store: start empty */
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

/* Phase 3.11: single-service deployment — when a production build
   exists in dist/, serve the PWA from this same origin (frontend +
   game server + sockets on one URL). No-op in dev (Vite serves UI). */
const DIST_DIR = join(process.cwd(), 'dist');
const DIST_INDEX = join(DIST_DIR, 'index.html');
const STATIC_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (!existsSync(DIST_INDEX)) return false;
  try {
    const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    const rel = normalize(urlPath).replace(/^(\.\.[\\/])+/g, '');
    const filePath = join(DIST_DIR, rel);
    if (!filePath.startsWith(DIST_DIR)) return false;
    const target =
      existsSync(filePath) && statSync(filePath).isFile() ? filePath : DIST_INDEX;
    res.writeHead(200, {
      'content-type': STATIC_MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
      'cache-control':
        target === DIST_INDEX ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    if (req.method === 'HEAD') {
      res.end();
      return true;
    }
    res.end(readFileSync(target));
    return true;
  } catch {
    return false;
  }
}

const httpServer = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        ok: true,
        rooms: rooms.size,
        matches: matches.size,
        uptimeSec: Math.round(process.uptime()),
      }),
    );
    return;
  }
  if (serveStatic(req, res)) return;
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('LUDO DZ realtime server — connect via Socket.IO at /socket.io');
});

const ALLOWED_ORIGINS = (process.env.LUDO_ALLOWED_ORIGINS ?? '*')
  .split(',')
  .map((part) => part.trim())
  .filter(Boolean);
if (ALLOWED_ORIGINS.length === 1 && ALLOWED_ORIGINS[0] === '*') {
  // eslint-disable-next-line no-console
  console.warn('[ludo-dz server] WARNING: LUDO_ALLOWED_ORIGINS=* allows any website to connect; set explicit origins in production');
}

const io = new Server(httpServer, {
  cors: { origin: ALLOWED_ORIGINS.length === 1 && ALLOWED_ORIGINS[0] === '*' ? '*' : ALLOWED_ORIGINS },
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
    tournament: room.tournament ?? null,
    stake: room.stake ?? 0,
  };
}

function broadcastRoom(room: ServerRoom): void {
  io.to(`room:${room.code}`).emit('room:updated', publicRoom(room));
}

function matchPayload(
  match: ServerMatch,
  events: GameEvent[],
  extra?: { nextMatchId?: string; champion?: PlayerColor | null; pointsByColor?: Partial<Record<PlayerColor, number>> | null; pot?: number | null },
) {
  return {
    matchId: match.id,
    leg: match.leg ?? null,
    nextMatchId: extra?.nextMatchId ?? null,
    champion: extra?.champion ?? null,
    pointsByColor: extra?.pointsByColor ?? null,
    pot: extra?.pot ?? null,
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

function planForColors(room: ServerRoom, colors: PlayerColor[]): RoomStartSeat[] {
  return colors.map((color) => {
    const seat = room.seats.find((x) => x.color === color);
    return {
      color,
      name: seat?.name ?? 'Player',
      characterId: seat?.characterId ?? 'fares-alger',
      kind: seat?.isBot ? ('ai' as const) : ('human' as const),
    };
  });
}

/** Create (but do not announce) a match for the given seat plan. */
function createLegMatch(room: ServerRoom, plan: RoomStartSeat[], leg?: TournamentLeg): ServerMatch {
  const inputs: PlayerConfigInput[] = plan.map((seat) => ({
    color: seat.color,
    name: seat.name,
    kind: seat.kind === 'ai' ? 'ai' : 'human',
    characterId: seat.characterId,
    aiDifficulty: seat.kind === 'ai' ? 'medium' : undefined,
  }));
  const seatUserByColor: Partial<Record<PlayerColor, string>> = {};
  room.seats.forEach((seat) => {
    if (!seat.isBot && plan.some((x) => x.color === seat.color)) seatUserByColor[seat.color] = seat.userId;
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
    leg,
  };
  matches.set(matchId, match);
  return match;
}

/** Announce a created match to the room and start driving it. */
function launchLeg(room: ServerRoom, match: ServerMatch): void {
  collectStakes(match);
  room.status = 'playing';
  room.matchId = match.id;
  if (room.tournament && match.leg) {
    room.tournament.stage = match.leg;
    room.tournament.currentMatchId = match.id;
  }
  broadcastRoom(room);
  io.to(`room:${room.code}`).emit('match:snapshot', matchPayload(match, []));
  persistSoon();
  scheduleNext(match);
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
    const winnerColor = match.state.winnerColor;
    const room = rooms.get(match.roomCode);

    // Tournament advancement: prepare the next leg (if any) so its id
    // can ride along with the finished payload.
    let nextMatch: ServerMatch | null = null;
    let champion: PlayerColor | null = null;
    if (room?.tournament && match.leg) {
      const t = room.tournament;
      if (match.leg === 'sf1') {
        t.sf1Winner = winnerColor;
        const plan = roomStartPlan(room as OnlineRoom);
        nextMatch = createLegMatch(room, planForColors(room, [plan[2].color, plan[3].color]), 'sf2');
      } else if (match.leg === 'sf2') {
        t.sf2Winner = winnerColor;
        if (t.sf1Winner) {
          nextMatch = createLegMatch(room, planForColors(room, [t.sf1Winner, winnerColor]), 'final');
        }
      } else if (match.leg === 'final') {
        t.champion = winnerColor;
        t.stage = 'done';
        t.currentMatchId = null;
        champion = winnerColor;
      }
    }

    // Phase 3.7L: online scoring — same formula as local points
    // (captures×15 + finished tokens×25 + win bonus 100), plus a
    // +50 champion bonus on a tournament final. Every human seat
    // scores; season totals persist with the snapshot below.
    const pointsByColor: Partial<Record<PlayerColor, number>> = {};
    for (const input of match.inputs) {
      const uid = match.seatUserByColor[input.color];
      if (!uid) continue;
      const p = match.state.players.find((x) => x.color === input.color);
      if (!p) continue;
      const isWin = input.color === winnerColor;
      let pts = p.captures * 15 + finishedCount(p) * 25 + (isWin ? 100 : 0);
      if (match.leg === 'final' && isWin) pts += 50;
      pointsByColor[input.color] = pts;
      awardScore(uid, input.name, pts, isWin);
    }
    // Phase 3.7M: the winner takes the collected pot (if a human).
    const pot = match.pot ?? 0;
    if (pot > 0) {
      const wUid = match.seatUserByColor[winnerColor];
      const wInput = match.inputs.find((x) => x.color === winnerColor);
      if (wUid && wInput) {
        const entry = ensureWallet(wUid, wInput.name);
        entry.wallet += pot;
        entry.updatedAt = Date.now();
      }
    }
    io.emit('scores:updated', { top: topScores() });

    io.to(`room:${match.roomCode}`).emit('match:finished', {
      ...matchPayload(match, [...events, { type: 'winner', color: winnerColor }], {
        nextMatchId: nextMatch?.id,
        champion,
        pointsByColor,
        pot,
      }),
      result,
    });
    if (room) {
      pushSystem(room, 'finish');
      if (nextMatch) {
        launchLeg(room, nextMatch);
      } else {
        room.status = 'waiting';
        room.matchId = null;
        room.seats.forEach((s) => {
          s.ready = s.isBot;
        });
        broadcastRoom(room);
      }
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
  }, AI_DELAY_MS);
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
  // Only turn-owner intents consume budget (probes by others are
  // already rejected above); generous caps still stop floods.
  if (!rateAllow(`intent:${userId}`, 60, 20)) {
    return reply({ ok: false, error: 'rate-limited' });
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
  // Phase 3.7E: session-token gate. First contact for a userId issues
  // a token ('auth:issued'); later contacts must present it.
  const rawAuth = (socket.handshake.auth ?? {}) as { userId?: unknown; token?: unknown };
  const claimedUser = typeof rawAuth.userId === 'string' && rawAuth.userId ? rawAuth.userId : null;
  if (claimedUser) {
    const knownHash = userTokens.get(claimedUser);
    const presented = typeof rawAuth.token === 'string' ? rawAuth.token : '';
    if (knownHash) {
      if (!presented || hashToken(presented) !== knownHash) {
        socket.emit('auth:rejected', { error: 'bad-token' });
        socket.disconnect(true);
        return;
      }
    } else {
      const token = randomBytes(24).toString('hex');
      userTokens.set(claimedUser, hashToken(token));
      socket.emit('auth:issued', { userId: claimedUser, token });
      persistSoon();
    }
  }

  const initialUser = getUserId(socket);
  if (initialUser) bindUser(socket, initialUser);

  safeOn(socket, 'room:create', (payload: { name?: string; characterId?: string; targetPlayers?: number }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    if (!userId) return reply({ ok: false, error: 'no-user' });
    const target = [2, 3, 4].includes(payload?.targetPlayers ?? 0) ? (payload.targetPlayers as number) : 4;
    let code = generateRoomCode();
    while (rooms.has(code)) code = generateRoomCode();
    const base = createRoomState(code, target, {
      userId,
      name: cleanName(payload?.name),
      characterId: cleanCharacterId(payload?.characterId),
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

  safeOn(socket, 'room:join', (payload: { code?: string; name?: string; characterId?: string }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    if (!userId) return reply({ ok: false, error: 'no-user' });
    if (joinThrottled(socket)) return reply({ ok: false, error: 'throttled' });
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room) {
      recordJoinFail(socket);
      return reply({ ok: false, error: 'invalid' });
    }
    const wasPresent = room.seats.some((x) => x.userId === userId);
    const joined = joinSeatToRoom(room as OnlineRoom, {
      userId,
      name: cleanName(payload?.name),
      characterId: cleanCharacterId(payload?.characterId),
    }, Date.now());
    if (!joined) {
      recordJoinFail(socket);
      return reply({ ok: false, error: 'full' });
    }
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
      pushSystem(room, 'join', cleanName(payload?.name));
    }
    if (room.matchId) {
      const match = matches.get(room.matchId);
      if (match) clearTakeoverForUser(match, userId);
    }
    persistSoon();
  });

  safeOn(socket, 'room:ping', (payload: { code?: string }) => {
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (userId && room) touchSeatOf(room, userId);
  });

  safeOn(socket, 'room:ready', (payload: { code?: string; ready?: boolean }, ack?: Ack) => {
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

  safeOn(socket, 'room:fillBots', (payload: { code?: string; bots?: { name: string; characterId: string }[] }, ack?: Ack) => {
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

  safeOn(socket, 'room:start', (payload: { code?: string }, ack?: Ack) => {
    const userId = getUserId(socket);
    const reply = (d: unknown) => ack?.(d);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return reply({ ok: false, error: 'not-found' });
    if (!isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    if (!canStartRoom(room as OnlineRoom)) return reply({ ok: false, error: 'not-ready' });

    const plan = roomStartPlan(room as OnlineRoom);

    // Tournament mode: 4 seats, knockout legs auto-advance server-side.
    if (room.tournament) {
      if (plan.length !== 4) return reply({ ok: false, error: 'tournament-needs-4' });
      if (room.tournament.stage === 'done') {
        room.tournament = {
          stage: 'sf1',
          sf1Winner: null,
          sf2Winner: null,
          champion: null,
          currentMatchId: null,
        };
      }
      const match = createLegMatch(room, planForColors(room, [plan[0].color, plan[1].color]), 'sf1');
      reply({ ok: true, matchId: match.id });
      pushSystem(room, 'start');
      launchLeg(room, match);
      return;
    }

    const match = createLegMatch(room, plan);
    reply({ ok: true, matchId: match.id });
    pushSystem(room, 'start');
    launchLeg(room, match);
  });

  safeOn(socket, 'room:tournament', (payload: { code?: string; enabled?: boolean }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return reply({ ok: false, error: 'not-found' });
    if (!isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    if (room.status !== 'waiting') return reply({ ok: false, error: 'already-playing' });
    if (payload.enabled) {
      if (room.seats.length !== 4) return reply({ ok: false, error: 'needs-4-seats' });
      room.tournament = {
        stage: 'sf1',
        sf1Winner: null,
        sf2Winner: null,
        champion: null,
        currentMatchId: null,
      };
    } else {
      room.tournament = null;
    }
    reply({ ok: true });
    broadcastRoom(room);
    persistSoon();
  });

  /* Phase 3.7M: host sets the wager for upcoming matches. */
  safeOn(socket, 'room:stake', (payload: { code?: string; stake?: number }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const userId = getUserId(socket);
    const room = payload?.code ? rooms.get(payload.code) : undefined;
    if (!userId || !room) return reply({ ok: false, error: 'not-found' });
    if (!isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    if (room.status === 'playing') return reply({ ok: false, error: 'already-playing' });
    const stake = Number(payload?.stake ?? 0);
    if (!STAKE_OPTIONS.includes(stake)) return reply({ ok: false, error: 'bad-stake' });
    room.stake = stake;
    reply({ ok: true, stake });
    broadcastRoom(room);
    persistSoon();
  });

  /* Phase 3.8: shop purchases spend from the online wallet. */
  safeOn(socket, 'wallet:spend', (payload: { amount?: number; name?: string }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const userId = getUserId(socket);
    if (!userId) return reply({ ok: false, error: 'no-user' });
    const amount = Math.floor(Number(payload?.amount ?? 0));
    if (!Number.isFinite(amount) || amount <= 0) return reply({ ok: false, error: 'bad-amount' });
    const entry = ensureWallet(
      userId,
      typeof payload?.name === 'string' && payload.name ? payload.name.slice(0, 24) : userId,
    );
    if (entry.wallet < amount) return reply({ ok: false, error: 'insufficient', wallet: entry.wallet });
    entry.wallet -= amount;
    entry.updatedAt = Date.now();
    reply({ ok: true, wallet: entry.wallet });
    io.emit('scores:updated', { top: topScores() });
    persistSoon();
  });

  /* Phase 3.7L: online points + leaderboard snapshot. */
  safeOn(socket, 'scores:list', (_payload: unknown, ack?: Ack) => {
    const userId = getUserId(socket);
    const top = topScores();
    let me: (ScoreEntry & { userId: string; rank: number }) | null = null;
    if (userId) {
      const entry = scores.get(userId);
      if (entry) {
        const rank = topScores(100000).findIndex((e) => e.userId === userId) + 1;
        me = { userId, ...entry, rank: rank > 0 ? rank : top.length + 1 };
      }
    }
    ack?.({ ok: true, me, top });
  });

  safeOn(socket, 'match:roll', (payload: { matchId?: string; intentId?: string }, ack?: Ack) => {
    handleIntent(socket, payload ?? {}, ack, 'roll');
  });

  safeOn(socket, 'match:move', (payload: { matchId?: string; intentId?: string; tokenIndex?: number }, ack?: Ack) => {
    handleIntent(socket, payload ?? {}, ack, 'move');
  });

  safeOn(socket, 'match:restart', (payload: { matchId?: string }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const userId = getUserId(socket);
    const match = payload?.matchId ? matches.get(payload.matchId) : undefined;
    if (!userId || !match) return reply({ ok: false, error: 'not-found' });
    const room = rooms.get(match.roomCode);
    if (!room || !isHost(room, userId)) return reply({ ok: false, error: 'not-host' });
    if (match.leg) return reply({ ok: false, error: 'tournament-match' });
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

  safeOn(socket, 'match:resync', (payload: { matchId?: string }) => {
    const match = payload?.matchId ? matches.get(payload.matchId) : undefined;
    if (!match) return;
    socket.join(`room:${match.roomCode}`);
    const userId = getUserId(socket);
    if (userId) clearTakeoverForUser(match, userId);
    socket.emit('match:snapshot', matchPayload(match, []));
  });

  safeOn(socket, 'match:spectate', (payload: { code?: string }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    if (joinThrottled(socket)) return reply({ ok: false, error: 'throttled' });
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room) {
      recordJoinFail(socket);
      return reply({ ok: false, error: 'invalid' });
    }
    const match = room.matchId ? matches.get(room.matchId) : undefined;
    if (!room.matchId || !match || room.status !== 'playing') {
      recordJoinFail(socket);
      return reply({ ok: false, error: 'not-playing' });
    }
    socket.join(`room:${code}`);
    reply({ ok: true, matchId: room.matchId });
    socket.emit('match:snapshot', matchPayload(match, []));
  });

  safeOn(socket, 'chat:send', (payload: { code?: string; text?: string; name?: string }, ack?: Ack) => {
    const reply = (d: unknown) => ack?.(d);
    const userId = getUserId(socket);
    const code = normalizeRoomCode(payload?.code ?? '');
    const room = rooms.get(code);
    if (!room || !socket.rooms.has(`room:${code}`)) return reply({ ok: false, error: 'not-in-room' });
    if (!rateAllow(`chat:${userId ?? socket.id}`, 8, 2)) {
      return reply({ ok: false, error: 'rate-limited' });
    }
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
    reply({ ok: true });
  });

  safeOn(socket, 'chat:history', (payload: { code?: string }) => {
    const code = normalizeRoomCode(payload?.code ?? '');
    socket.emit('chat:history', chatLog.get(code) ?? []);
  });

  safeOn(socket, 'room:leave', (payload: { code?: string }) => {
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

  safeOn(socket, 'disconnect', () => {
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

const PORT = Number(process.env.PORT ?? 4000);

void (async () => {
  await loadPersisted();
  matches.forEach((match) => {
    if (!match.finished) scheduleNext(match);
  });
  // eslint-disable-next-line no-console
  console.log(`[ludo-dz server] storage backend: ${storeBackend()}`);
  httpServer.listen(PORT, '0.0.0.0', () => {
    // eslint-disable-next-line no-console
    console.log(`[ludo-dz server] listening on :${PORT}`);
  });
})();
