import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { createGame } from '../game/engine';
import type { GameEvent, MatchResult } from '../game/types';
import type { MatchPayload, RoomTransport } from '../online/transport';
import { localRoomTransport } from '../online/transport';
import { useRemoteMatch } from '../online/useRemoteMatch';
import { RemoteGameScreen } from '../screens/RemoteGameScreen';
import { readLocalRoom } from '../online/localTransport';

/**
 * Phase 3.7C — client transport + remote hook/screen tests.
 * The server itself is covered by server/smoke.mjs (two real clients
 * playing a full match); here we verify the client-side wiring:
 * local transport conforms to the RoomTransport contract, the remote
 * hook renders server broadcasts, and wrong-turn intents never leave.
 */

const USER = 'user-test-37c';

function makePayload(overrides: Partial<MatchPayload> = {}): MatchPayload {
  const state = createGame(
    [
      { color: 'green', name: 'Host', kind: 'human', characterId: 'fares-alger' },
      { color: 'red', name: 'Guest', kind: 'human', characterId: 'amira-annaba' },
    ],
    1_700_000_000_000,
  );
  return {
    matchId: 'match-37c',
    version: 1,
    state,
    events: [] as GameEvent[],
    seats: [
      { color: 'green', userId: USER, isBot: false, name: 'Host', characterId: 'fares-alger' },
      { color: 'red', userId: 'user-other', isBot: false, name: 'Guest', characterId: 'amira-annaba' },
    ],
    ...overrides,
  };
}

/** In-memory fake transport driving the hook with scripted payloads. */
function makeFakeTransport(initial: MatchPayload) {
  const listeners = new Set<(p: MatchPayload) => void>();
  let current = initial;
  const sent: { kind: string; args: unknown[] }[] = [];
  const transport: RoomTransport = {
    kind: 'socket',
    sessionUserId: () => USER,
    create: async () => 'ABC123',
    join: async () => ({ ok: true, code: 'ABC123' }),
    subscribeRoom: () => () => undefined,
    cachedRoom: () => null,
    setReady: () => undefined,
    ping: () => undefined,
    fillBots: () => undefined,
    leave: () => undefined,
    start: async () => null,
    onMatchPayload: (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    cachedSnapshot: () => current,
    awaitSnapshot: async () => current,
    sendRoll: (matchId) => {
      sent.push({ kind: 'roll', args: [matchId] });
    },
    sendMove: (matchId, tokenIndex) => {
      sent.push({ kind: 'move', args: [matchId, tokenIndex] });
    },
    restartMatch: (matchId) => {
      sent.push({ kind: 'restart', args: [matchId] });
    },
    resync: () => undefined,
    sendChat: () => undefined,
    onChat: () => () => undefined,
    onChatHistory: () => () => undefined,
    requestChatHistory: () => undefined,
    spectate: async () => ({ ok: true as const, matchId: 'match-37c' }),
    setTournament: () => undefined,
    getScores: async () => ({ me: null, top: [] }),
    onScoresUpdated: () => () => undefined,
  setStake: () => undefined,
  spendWallet: async () => ({ ok: false }),
  };
  return {
    transport,
    sent,
    emit(p: MatchPayload) {
      current = p;
      listeners.forEach((cb) => cb(p));
    },
  };
}

function HookProbe({ transport, matchId }: { transport: RoomTransport; matchId: string }) {
  const remote = useRemoteMatch(transport, matchId, USER, 'ar');
  return (
    <div>
      <span data-testid="version">{remote.payload?.version ?? 'none'}</span>
      <span data-testid="loading">{remote.loading ? 'loading' : 'ready'}</span>
      <span data-testid="dice">{remote.payload?.state.diceValue ?? '—'}</span>
      <span data-testid="message-key">{remote.messageKey ?? 'none'}</span>
      <button type="button" onClick={remote.rollDice}>
        roll
      </button>
      <button type="button" onClick={() => remote.pickToken(0)}>
        move0
      </button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('Phase 3.7C — local transport contract', () => {
  it('local transport creates/joins/subscribes like the socket one', async () => {
    const code = await localRoomTransport.create({
      name: 'Host',
      characterId: 'fares-alger',
      targetPlayers: 2,
    });
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(localRoomTransport.cachedRoom()?.code).toBe(code);
    const seen: string[] = [];
    const unsubscribe = localRoomTransport.subscribeRoom((room) => {
      if (room) seen.push(String(room.seats.length));
    });
    localRoomTransport.setReady(code, true);
    expect(readLocalRoom()?.seats[0].ready).toBe(true);
    unsubscribe();
    localRoomTransport.leave(code);
    expect(readLocalRoom()).toBeNull();
  });

  it('local transport start yields a local plan', async () => {
    const code = await localRoomTransport.create({
      name: 'Host',
      characterId: 'fares-alger',
      targetPlayers: 2,
    });
    localRoomTransport.fillBots(code, [{ name: 'Bot', characterId: 'amira-annaba' }]);
    const outcome = await localRoomTransport.start(code);
    expect(outcome?.kind).toBe('local');
    if (outcome?.kind === 'local') {
      expect(outcome.plan).toHaveLength(2);
      expect(outcome.plan[0].kind).toBe('human');
      expect(outcome.plan[1].kind).toBe('ai');
    }
  });
});

describe('Phase 3.7C — useRemoteMatch', () => {
  it('loads the cached snapshot and exposes version/state', async () => {
    const fake = makeFakeTransport(makePayload());
    render(<HookProbe transport={fake.transport} matchId="match-37c" />);
    await waitFor(() => expect(screen.getByTestId('version').textContent).toBe('1'));
    expect(screen.getByTestId('loading').textContent).toBe('ready');
  });

  it('sends a roll intent only on my turn during roll phase', async () => {
    const fake = makeFakeTransport(makePayload());
    render(<HookProbe transport={fake.transport} matchId="match-37c" />);
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('ready'));
    act(() => {
      screen.getByText('roll').click();
    });
    expect(fake.sent).toEqual([{ kind: 'roll', args: ['match-37c'] }]);
    // A move intent during roll phase is dropped client-side.
    act(() => {
      screen.getByText('move0').click();
    });
    expect(fake.sent).toHaveLength(1);
  });

  it('never sends intents for the opponent turn', async () => {
    const payload = makePayload();
    // Flip the turn to red (the guest) by advancing currentPlayerIndex.
    const flipped: MatchPayload = {
      ...payload,
      state: { ...payload.state, currentPlayerIndex: 1 },
    };
    const fake = makeFakeTransport(flipped);
    render(<HookProbe transport={fake.transport} matchId="match-37c" />);
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('ready'));
    act(() => {
      screen.getByText('roll').click();
    });
    act(() => {
      screen.getByText('move0').click();
    });
    expect(fake.sent).toHaveLength(0);
  });

  it('derives burst messages from server events', async () => {
    const fake = makeFakeTransport(makePayload());
    render(<HookProbe transport={fake.transport} matchId="match-37c" />);
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('ready'));
    const base = makePayload({ version: 2 });
    act(() => {
      fake.emit({
        ...base,
        events: [{ type: 'rolled', color: 'green', value: 6 }],
      });
    });
    await waitFor(() => expect(screen.getByTestId('message-key').textContent).toBe('msgSix'));
    expect(screen.getByTestId('version').textContent).toBe('2');
  });

  it('fires onFinished exactly once with the server result', async () => {
    const onFinished = vi.fn();
    const fake = makeFakeTransport(makePayload());
    function Probe() {
      useRemoteMatch(fake.transport, 'match-37c', USER, 'ar', { onFinished });
      return null;
    }
    render(<Probe />);
    await waitFor(() => expect(onFinished).not.toHaveBeenCalled());
    const result: MatchResult = {
      winnerColor: 'green',
      rankings: ['green', 'red'],
      players: [],
      durationMs: 1000,
      pointsForFirstHuman: 100,
    } as unknown as MatchResult;
    act(() => {
      fake.emit({ ...makePayload({ version: 9 }), result });
    });
    expect(onFinished).toHaveBeenCalledTimes(1);
    act(() => {
      fake.emit({ ...makePayload({ version: 10 }), result });
    });
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 3.7C — RemoteGameScreen pause exit', () => {
  it('pause menu back-home invokes onExit exactly once', async () => {
    const onExit = vi.fn();
    const fake = makeFakeTransport(makePayload());
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="match-37c"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onExit={onExit}
      />,
    );
    await waitFor(() =>
      expect(document.querySelector('[data-player-chip="green"]')).not.toBeNull(),
    );
    act(() => {
      screen.getByText(ar.pauseGame).click();
    });
    act(() => {
      screen.getByText(ar.backHome).click();
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 3.7C — RemoteGameScreen', () => {
  it('shows the connecting state before the first snapshot', async () => {
    const fake = makeFakeTransport(makePayload());
    fake.transport.awaitSnapshot = () => new Promise(() => undefined);
    fake.transport.cachedSnapshot = () => null;
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="match-37c"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    expect(screen.getByText('ABC123')).toBeTruthy();
  });

  it('renders the board with the Arabic turn header once loaded', async () => {
    const fake = makeFakeTransport(makePayload());
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="match-37c"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() =>
      expect(document.querySelector('[data-player-chip="green"]')).not.toBeNull(),
    );
    expect(screen.getAllByText(/Host/).length).toBeGreaterThan(0);
    expect(document.querySelector('[data-player-chip="red"]')).not.toBeNull();
  });
});
