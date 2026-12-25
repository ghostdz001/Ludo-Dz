import { PLAYER_COLOR_ORDER, type PlayerColor } from '../lib/types';

/**
 * Phase 3.7B — online room model (pure logic).
 *
 * A room is seats around a table: a host, a short join code, a target
 * player count (2–4), ready flags and connection freshness. These
 * helpers are transport-agnostic pure functions over plain JSON state —
 * the local transport uses them today, the Supabase transport will
 * reuse them unchanged (see docs/PHASE-3.7-ARCHITECTURE.md §5).
 */

export const ROOM_CODE_LENGTH = 6;
/** Unambiguous alphabet (no 0/O, 1/I) so codes survive being read aloud. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A seat is considered connected if seen within this window. */
export const CONNECTED_WINDOW_MS = 8_000;

export function generateRoomCode(rand: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.min(CODE_ALPHABET.length - 1, Math.max(0, Math.floor(rand() * CODE_ALPHABET.length)));
    code += CODE_ALPHABET[idx];
  }
  return code;
}

/** Trim/clean user-typed codes: alphanumerics only, uppercase, max length. */
export function normalizeRoomCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, ROOM_CODE_LENGTH);
}

/**
 * Phase 3.7D — room chat message (shared client/server shape).
 * `system` messages carry a kind instead of free text so every
 * locale renders them properly.
 */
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

export interface OnlineSeat {
  userId: string;
  name: string;
  characterId: string;
  color: PlayerColor;
  ready: boolean;
  /** Bot-filled seats (host opted to complete the table with AI). */
  isBot: boolean;
  joinedAt: number;
  lastSeenAt: number;
}

/** Phase 3.7G — knockout bracket state (4 seats, server-driven). */
export interface TournamentInfo {
  stage: 'sf1' | 'sf2' | 'final' | 'done';
  sf1Winner: PlayerColor | null;
  sf2Winner: PlayerColor | null;
  champion: PlayerColor | null;
  currentMatchId: string | null;
}

export interface OnlineRoom {
  code: string;
  hostUserId: string;
  targetPlayers: number;
  status: 'waiting' | 'playing';
  createdAt: number;
  seats: OnlineSeat[];
  /** Phase 3.7C: server match id while playing (socket transport). */
  matchId?: string | null;
  /** Phase 3.7G: knockout bracket when tournament mode is enabled. */
  tournament?: TournamentInfo | null;
  /** Phase 3.7M: wager per match (online). */
  stake?: number;
}

export interface SeatInput {
  userId: string;
  name: string;
  characterId: string;
}

function clone(room: OnlineRoom): OnlineRoom {
  return { ...room, seats: room.seats.map((s) => ({ ...s })) };
}

function makeSeat(room: OnlineRoom, input: SeatInput, isBot: boolean, now: number): OnlineSeat {
  return {
    userId: input.userId,
    name: input.name,
    characterId: input.characterId,
    color: PLAYER_COLOR_ORDER[room.seats.length],
    ready: isBot,
    isBot,
    joinedAt: now,
    lastSeenAt: now,
  };
}

export function createRoomState(
  code: string,
  targetPlayers: number,
  host: SeatInput,
  now: number,
): OnlineRoom {
  const room: OnlineRoom = {
    code,
    hostUserId: host.userId,
    targetPlayers,
    status: 'waiting',
    createdAt: now,
    seats: [],
  };
  room.seats.push(makeSeat(room, host, false, now));
  return room;
}

/**
 * Add (or refresh) a seat. Returns null when the room is full.
 * Re-joining with the same userId updates name/character/freshness
 * instead of duplicating the seat.
 */
export function joinSeatToRoom(room: OnlineRoom, input: SeatInput, now: number): OnlineRoom | null {
  const next = clone(room);
  const existing = next.seats.find((s) => s.userId === input.userId);
  if (existing) {
    existing.name = input.name;
    existing.characterId = input.characterId;
    existing.lastSeenAt = now;
    return next;
  }
  if (next.seats.length >= next.targetPlayers) return null;
  next.seats.push(makeSeat(next, input, false, now));
  return next;
}

/** Remove a seat; host role migrates to the earliest remaining seat. */
export function leaveRoomSeat(room: OnlineRoom, userId: string): OnlineRoom {
  const next = clone(room);
  next.seats = next.seats.filter((s) => s.userId !== userId);
  if (next.hostUserId === userId && next.seats.length > 0) {
    next.hostUserId = next.seats[0].userId;
  }
  return next;
}

export function setSeatReady(room: OnlineRoom, userId: string, ready: boolean, now: number): OnlineRoom {
  const next = clone(room);
  const seat = next.seats.find((s) => s.userId === userId);
  if (seat) {
    seat.ready = ready;
    seat.lastSeenAt = now;
  }
  return next;
}

export function touchSeat(room: OnlineRoom, userId: string, now: number): OnlineRoom {
  const next = clone(room);
  const seat = next.seats.find((s) => s.userId === userId);
  if (seat) seat.lastSeenAt = now;
  return next;
}

/** Fill every empty seat with a hosted bot (displayed honestly as AI). */
export function fillRoomWithBots(
  room: OnlineRoom,
  bots: readonly { name: string; characterId: string }[],
  now: number,
): OnlineRoom {
  const next = clone(room);
  let i = 0;
  while (next.seats.length < next.targetPlayers && i < bots.length) {
    const bot = bots[i++];
    next.seats.push(
      makeSeat(next, { userId: `bot-${next.seats.length}-${bot.characterId}`, name: bot.name, characterId: bot.characterId }, true, now),
    );
  }
  return next;
}

export function isSeatConnected(seat: OnlineSeat, now: number): boolean {
  if (seat.isBot) return true;
  return now - seat.lastSeenAt <= CONNECTED_WINDOW_MS;
}

/** The effective host: the recorded host while connected, else earliest connected seat. */
export function roomHostSeat(room: OnlineRoom, now: number): OnlineSeat | undefined {
  const host = room.seats.find((s) => s.userId === room.hostUserId);
  if (host && isSeatConnected(host, now)) return host;
  return room.seats.find((s) => isSeatConnected(s, now)) ?? room.seats[0];
}

export function isRoomHost(room: OnlineRoom, userId: string, now: number): boolean {
  return roomHostSeat(room, now)?.userId === userId;
}

/**
 * The host may start once at least two seats are filled and every
 * human seat is ready (bots are always ready).
 */
export function canStartRoom(room: OnlineRoom): boolean {
  if (room.status !== 'waiting') return false;
  if (room.seats.length < 2) return false;
  return room.seats.every((s) => s.isBot || s.ready);
}

export interface RoomStartSeat {
  color: PlayerColor;
  name: string;
  characterId: string;
  kind: 'human' | 'ai';
}

/** Seat order → match plan (consumed by the existing match launcher). */
export function roomStartPlan(room: OnlineRoom): RoomStartSeat[] {
  return room.seats.map((s) => ({
    color: s.color,
    name: s.name,
    characterId: s.characterId,
    kind: s.isBot ? 'ai' : 'human',
  }));
}

/** Mark the room as playing (host action right before launch). */
export function markRoomPlaying(room: OnlineRoom): OnlineRoom {
  const next = clone(room);
  next.status = 'playing';
  return next;
}
