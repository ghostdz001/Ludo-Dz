import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ar, type Translations } from '../i18n/translations';
import {
  canStartRoom,
  createRoomState,
  fillRoomWithBots,
  generateRoomCode,
  isSeatConnected,
  joinSeatToRoom,
  leaveRoomSeat,
  normalizeRoomCode,
  roomHostSeat,
  roomStartPlan,
  setSeatReady,
  touchSeat,
  type OnlineRoom,
} from '../online/rooms';
import {
  createLocalRoom,
  joinLocalRoom,
  localLeave,
  readLocalRoom,
} from '../online/localTransport';
import { OnlineScreen } from '../screens/OnlineScreen';
import { RoomLobbyScreen } from '../screens/RoomLobbyScreen';

const t = ar as unknown as Translations;
const NOW = 1_700_000_000_000;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('Phase 3.7B — room codes', () => {
  it('generates 6-char codes from the unambiguous alphabet', () => {
    const code = generateRoomCode(seeded(42));
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect(code).not.toMatch(/[01OI]/);
    // Deterministic for a seeded RNG, different across seeds.
    expect(generateRoomCode(seeded(42))).toBe(code);
    expect(generateRoomCode(seeded(7))).not.toBe(code);
  });

  it('normalizes typed codes (case, symbols, length)', () => {
    expect(normalizeRoomCode(' dz-7k92 ')).toBe('DZ7K92');
    expect(normalizeRoomCode('abcdefg')).toBe('ABCDEF');
    expect(normalizeRoomCode('!!')).toBe('');
  });
});

describe('Phase 3.7B — pure room logic', () => {
  const host = { userId: 'u-host', name: 'Host', characterId: 'fares-alger' };
  const guest = { userId: 'u-guest', name: 'Guest', characterId: 'yasmin' };

  it('creates a room with the host seated first', () => {
    const room = createRoomState('ABC234', 4, host, NOW);
    expect(room.code).toBe('ABC234');
    expect(room.targetPlayers).toBe(4);
    expect(room.seats).toHaveLength(1);
    expect(room.seats[0]).toMatchObject({ userId: 'u-host', color: 'green', ready: false, isBot: false });
    expect(room.hostUserId).toBe('u-host');
  });

  it('joins seats in colour order, refreshes duplicates, rejects overflow', () => {
    let room = createRoomState('ABC234', 2, host, NOW);
    const joined = joinSeatToRoom(room, guest, NOW + 1);
    expect(joined).not.toBeNull();
    room = joined!;
    expect(room.seats[1]).toMatchObject({ userId: 'u-guest', color: 'red' });

    // Same user re-joining refreshes instead of duplicating.
    const refreshed = joinSeatToRoom(room, { ...guest, name: 'Guest2' }, NOW + 2);
    expect(refreshed!.seats).toHaveLength(2);
    expect(refreshed!.seats[1].name).toBe('Guest2');

    // Room is full (2/2): a third distinct user is rejected.
    expect(joinSeatToRoom(room, { userId: 'u-third', name: 'Third', characterId: 'yasmin' }, NOW + 3)).toBeNull();
  });

  it('migrates host to the earliest remaining seat on leave', () => {
    let room = createRoomState('ABC234', 4, host, NOW);
    room = joinSeatToRoom(room, guest, NOW + 1)!;
    const after = leaveRoomSeat(room, 'u-host');
    expect(after.hostUserId).toBe('u-guest');
    expect(after.seats).toHaveLength(1);
  });

  it('tracks ready flags and start eligibility', () => {
    let room = createRoomState('ABC234', 2, host, NOW);
    expect(canStartRoom(room)).toBe(false); // only one seat

    room = joinSeatToRoom(room, guest, NOW + 1)!;
    expect(canStartRoom(room)).toBe(false); // nobody ready

    room = setSeatReady(room, 'u-host', true, NOW + 2);
    expect(canStartRoom(room)).toBe(false); // guest not ready
    room = setSeatReady(room, 'u-guest', true, NOW + 3);
    expect(canStartRoom(room)).toBe(true);

    const touched = touchSeat(room, 'u-host', NOW + 99);
    expect(touched.seats[0].lastSeenAt).toBe(NOW + 99);
  });

  it('fills empty seats with ready bots and builds the start plan', () => {
    let room = createRoomState('ABC234', 4, host, NOW);
    room = fillRoomWithBots(
      room,
      [
        { name: 'Bot One', characterId: 'el-rahal' },
        { name: 'Bot Two', characterId: 'el-hakawati' },
        { name: 'Bot Three', characterId: 'najma-algeria' },
      ],
      NOW + 1,
    );
    expect(room.seats).toHaveLength(4);
    expect(room.seats.slice(1).every((s) => s.isBot && s.ready)).toBe(true);
    expect(new Set(room.seats.map((s) => s.userId)).size).toBe(4);

    const plan = roomStartPlan(room);
    expect(plan.map((p) => p.kind)).toEqual(['human', 'ai', 'ai', 'ai']);
    expect(plan.map((p) => p.color)).toEqual(['green', 'red', 'blue', 'yellow']);

    // Host ready + bots ready → startable.
    expect(canStartRoom(setSeatReady(room, 'u-host', true, NOW + 2))).toBe(true);
  });

  it('falls back to the earliest connected seat when the host goes stale', () => {
    let room = createRoomState('ABC234', 4, host, NOW);
    room = joinSeatToRoom(room, guest, NOW + 1_000)!;
    // Guest is still fresh at +9s from join; host last seen at NOW (stale).
    const later = NOW + 9_000;
    expect(isSeatConnected(room.seats[0], later)).toBe(false);
    expect(isSeatConnected(room.seats[1], later)).toBe(true);
    expect(roomHostSeat(room, later)?.userId).toBe('u-guest');
    // While host is fresh he stays host.
    expect(roomHostSeat(room, NOW + 1_000)?.userId).toBe('u-host');
  });
});

describe('Phase 3.7B — local transport (cross-tab storage)', () => {
  it('creates, joins by code from a second session, and rejects bad codes', () => {
    const created = createLocalRoom({ name: 'Host', characterId: 'fares-alger', targetPlayers: 2 });
    expect(readLocalRoom()?.code).toBe(created.code);

    // Simulate a second tab: fresh session identity.
    sessionStorage.clear();
    expect(joinLocalRoom('ZZZZZZ', { name: 'Guest', characterId: 'yasmin' })).toEqual({
      ok: false,
      error: 'invalid',
    });

    const joined = joinLocalRoom(created.code.toLowerCase(), { name: 'Guest', characterId: 'yasmin' });
    expect(joined.ok).toBe(true);
    if (joined.ok) expect(joined.room.seats).toHaveLength(2);

    // Third session cannot overflow the 2-player room.
    sessionStorage.clear();
    expect(joinLocalRoom(created.code, { name: 'Third', characterId: 'el-rahal' })).toEqual({
      ok: false,
      error: 'full',
    });
  });

  it('clears storage when the last seat leaves', () => {
    const created = createLocalRoom({ name: 'Solo', characterId: 'fares-alger', targetPlayers: 2 });
    const userId = readLocalRoom()!.seats[0].userId;
    localLeave(created.code, userId);
    expect(readLocalRoom()).toBeNull();
  });
});

describe('Phase 3.7B — screens smoke', () => {
  it('online hub creates a room and reports its code', async () => {
    const onRoomReady = vi.fn();
    render(
      <OnlineScreen
        t={t}
        profileName="Host"
        characterId="fares-alger"
        onRoomReady={onRoomReady}
        onBack={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.onlineCreateButton) }));
    await waitFor(() => expect(onRoomReady).toHaveBeenCalledTimes(1));
    const code = onRoomReady.mock.calls[0][0] as string;
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(readLocalRoom()?.code).toBe(code);
  });

  it('lobby shows the private-room banner, code, and empty seats', () => {
    const room: OnlineRoom = createLocalRoom({ name: 'Hosty', characterId: 'fares-alger', targetPlayers: 4 });
    render(
      <RoomLobbyScreen
        t={t}
        lang="ar"
        code={room.code}
        onStartMatch={() => undefined}
        onExitRoom={() => undefined}
      />,
    );
    expect(screen.getAllByText(t.onlinePrivateRoom).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(room.code)).toBeTruthy();
    expect(screen.getByText(t.onlineHostBadge)).toBeTruthy();
    expect(screen.getAllByText(t.onlineWaitingSeat).length).toBeGreaterThanOrEqual(3);
  });
});
