import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { RoomLobbyScreen } from '../screens/RoomLobbyScreen';
import { createRoomState, type OnlineRoom } from '../online/rooms';
import type { RoomTransport } from '../online/transport';
import { resetResolvedTransport } from '../online/transport';
import { SOCKET_CONNECT_DEADLINE_MS } from '../online/socketTransport';

/**
 * Phase 3.17 — playing with friends must survive a sleeping server.
 * The invite-link flow (lobby share modal → friend opens #/join/CODE
 * → auto-join) already existed but was hard to find, and the socket
 * connect gave up after 2.5s / first error — a free-tier Render
 * dyno asleep for 15min needs up to ~60s to wake, so an installed
 * PWA cold-open permanently fell back to the per-device transport.
 */

const USER = 'user-test-317';

function makeFake(room: OnlineRoom) {
  const transport: RoomTransport = {
    kind: 'socket',
    sessionUserId: () => USER,
    create: async () => 'ABC123',
    join: async () => ({ ok: true, code: 'ABC123' }),
    subscribeRoom: (cb) => {
      cb(room);
      return () => undefined;
    },
    cachedRoom: () => room,
    setReady: () => undefined,
    ping: () => undefined,
    fillBots: () => undefined,
    leave: () => undefined,
    start: async () => null,
    onMatchPayload: () => () => undefined,
    cachedSnapshot: () => null,
    awaitSnapshot: async () => {
      throw new Error('no snapshot in fake');
    },
    sendRoll: () => undefined,
    sendMove: () => undefined,
    restartMatch: () => undefined,
    resync: () => undefined,
    sendChat: () => undefined,
    onChat: () => () => undefined,
    onChatHistory: () => () => undefined,
    requestChatHistory: () => undefined,
    spectate: async () => ({ ok: false }),
    setTournament: () => undefined,
    getScores: async () => ({ me: null, top: [] }),
    onScoresUpdated: () => () => undefined,
    setStake: () => undefined,
    spendWallet: async () => ({ ok: false }),
  };
  return transport;
}

describe('Phase 3.17 — friend invites + cold-start tolerance', () => {
  it('socket connect allows a full cold-start window before giving up', () => {
    expect(SOCKET_CONNECT_DEADLINE_MS).toBeGreaterThanOrEqual(60_000);
    expect(typeof resetResolvedTransport).toBe('function');
  });

  it('lobby banner has a prominent share button that opens the invite modal', async () => {
    const room = createRoomState('ABC123', 2, { userId: USER, name: 'Host', characterId: 'fares-alger' }, 1000);
    render(
      <RoomLobbyScreen
        t={ar}
        lang="ar"
        code="ABC123"
        transport={makeFake(room)}
        onStartMatch={() => undefined}
        onExitRoom={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getAllByText(ar.onlinePrivateRoom).length).toBeGreaterThanOrEqual(1));

    const shareButtons = screen.getAllByRole('button', { name: new RegExp(ar.onlineShareLink) });
    // Exactly one button carries the share label: the new banner one
    // (the action-bar invite button uses the invite-title label).
    expect(shareButtons.length).toBe(1);

    // The banner button (first in DOM) opens the invite modal.
    fireEvent.click(shareButtons[0]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: new RegExp(ar.onlineCopyLink) })).toBeTruthy(),
    );
  });
});
