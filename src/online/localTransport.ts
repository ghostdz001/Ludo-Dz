import {
  createRoomState,
  generateRoomCode,
  joinSeatToRoom,
  leaveRoomSeat,
  normalizeRoomCode,
  setSeatReady,
  touchSeat,
  fillRoomWithBots,
  markRoomPlaying,
  type OnlineRoom,
  type SeatInput,
} from './rooms';

/**
 * Phase 3.7B — local room transport.
 *
 * Rooms live in this device's localStorage and sync live between tabs
 * of the same browser (storage events + polling). This is the working
 * lobby today: create by code, join by code/link, ready states, bot
 * fill, host start. Cross-device rooms arrive with the Supabase
 * transport (same interface, see docs/PHASE-3.7-ARCHITECTURE.md §5) —
 * the UI labels this transport honestly as a local preview until then.
 */

export const ONLINE_TRANSPORT = 'local' as const;

const ROOM_KEY = 'ludo-dz:online-room:v1';
const SESSION_KEY = 'ludo-dz:online-session';
const POLL_MS = 1_200;

type Listener = (room: OnlineRoom | null) => void;
const listeners = new Set<Listener>();
let pollTimer: number | null = null;
let lastSerialized = '';

function serialize(room: OnlineRoom | null): string {
  return room ? JSON.stringify(room) : '';
}

function notify(room: OnlineRoom | null): void {
  lastSerialized = serialize(room);
  listeners.forEach((l) => l(room));
}

export function readLocalRoom(): OnlineRoom | null {
  try {
    const raw = window.localStorage.getItem(ROOM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlineRoom;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.seats)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalRoom(room: OnlineRoom | null): void {
  try {
    if (room) window.localStorage.setItem(ROOM_KEY, JSON.stringify(room));
    else window.localStorage.removeItem(ROOM_KEY);
  } catch {
    /* storage blocked — room lives in memory for this tab only */
  }
  notify(room);
}

/** Stable per-tab identity for lobby seats (sessionStorage; survives reload in the tab). */
export function getSessionUserId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const fresh = `u-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    window.sessionStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    return `u-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function createLocalRoom(input: {
  name: string;
  characterId: string;
  targetPlayers: number;
}): OnlineRoom {
  const now = Date.now();
  const room = createRoomState(generateRoomCode(), input.targetPlayers, {
    userId: getSessionUserId(),
    name: input.name,
    characterId: input.characterId,
  }, now);
  writeLocalRoom(room);
  return room;
}

export type JoinResult =
  | { ok: true; room: OnlineRoom }
  | { ok: false; error: 'invalid' | 'full' };

export function joinLocalRoom(codeRaw: string, input: { name: string; characterId: string }): JoinResult {
  const code = normalizeRoomCode(codeRaw);
  const room = readLocalRoom();
  if (!room || room.code !== code) return { ok: false, error: 'invalid' };
  const joined = joinSeatToRoom(
    room,
    { userId: getSessionUserId(), name: input.name, characterId: input.characterId },
    Date.now(),
  );
  if (!joined) return { ok: false, error: 'full' };
  writeLocalRoom(joined);
  return { ok: true, room: joined };
}

/** Apply a pure room mutation to the stored room (if it still matches). */
export function mutateLocalRoom(
  code: string,
  mutate: (room: OnlineRoom) => OnlineRoom,
): OnlineRoom | null {
  const room = readLocalRoom();
  if (!room || room.code !== code) return null;
  const next = mutate(room);
  writeLocalRoom(next);
  return next;
}

export function localSetReady(code: string, userId: string, ready: boolean): void {
  mutateLocalRoom(code, (r) => setSeatReady(r, userId, ready, Date.now()));
}

export function localTouch(code: string, userId: string): void {
  mutateLocalRoom(code, (r) => touchSeat(r, userId, Date.now()));
}

export function localLeave(code: string, userId: string): void {
  const room = readLocalRoom();
  if (!room || room.code !== code) return;
  const next = leaveRoomSeat(room, userId);
  writeLocalRoom(next.seats.length === 0 ? null : next);
}

export function localFillBots(
  code: string,
  bots: readonly { name: string; characterId: string }[],
): void {
  mutateLocalRoom(code, (r) => fillRoomWithBots(r, bots, Date.now()));
}

export function localMarkPlaying(code: string): void {
  mutateLocalRoom(code, (r) => markRoomPlaying(r));
}

/**
 * Subscribe to room changes: same-tab mutations, other-tab writes
 * (storage events) and a light poll as a safety net.
 */
export function subscribeLocalRoom(listener: Listener): () => void {
  listeners.add(listener);
  lastSerialized = serialize(readLocalRoom());
  listener(readLocalRoom());

  const onStorage = (e: StorageEvent) => {
    if (e.key !== ROOM_KEY) return;
    const room = readLocalRoom();
    if (serialize(room) !== lastSerialized) notify(room);
  };
  window.addEventListener('storage', onStorage);

  if (pollTimer === null) {
    pollTimer = window.setInterval(() => {
      const room = readLocalRoom();
      if (serialize(room) !== lastSerialized) notify(room);
    }, POLL_MS);
  }

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    if (listeners.size === 0 && pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };
}

export type { OnlineRoom, SeatInput };

/* ------------------------------------------------------------------ */
/* Phase 3.7D — local (cross-tab) room chat                            */
/* ------------------------------------------------------------------ */

const CHAT_EVENT = 'ludo-dz:chat';

function chatKey(code: string): string {
  return `ludo-dz:chat:v1:${code}`;
}

export function readLocalChat(code: string): import('./rooms').ChatMessage[] {
  try {
    const raw = localStorage.getItem(chatKey(code));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as import('./rooms').ChatMessage[]) : [];
  } catch {
    return [];
  }
}

export function sendLocalChat(code: string, message: import('./rooms').ChatMessage): void {
  try {
    const log = readLocalChat(code);
    log.push(message);
    if (log.length > 120) log.splice(0, log.length - 120);
    localStorage.setItem(chatKey(code), JSON.stringify(log));
  } catch {
    /* storage unavailable: same-tab event below still notifies */
  }
  window.dispatchEvent(new CustomEvent(CHAT_EVENT, { detail: { code } }));
}

export function subscribeLocalChat(code: string, cb: () => void): () => void {
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<{ code?: string }>).detail;
    if (!detail || detail.code === code) cb();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === chatKey(code)) cb();
  };
  window.addEventListener(CHAT_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHAT_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
