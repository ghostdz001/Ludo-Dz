import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { createGame } from '../game/engine';
import type { LocalMatchConfig } from '../lib/types';
import type { MatchPayload, RoomTransport, ScoresPayload } from '../online/transport';
import { createRoomState, joinSeatToRoom, type OnlineRoom } from '../online/rooms';
import { LocalSetupScreen } from '../screens/LocalSetupScreen';
import { RoomLobbyScreen } from '../screens/RoomLobbyScreen';
import { RemoteGameScreen } from '../screens/RemoteGameScreen';
import { LeaderboardScreen } from '../screens/LeaderboardScreen';

/**
 * Phase 3.7M — coin wagers client behaviour.
 * Server-side pot settlement is covered live by server/smoke-betting.mjs;
 * vs-AI settlement happens in App (deduct at start, house pays 2x on
 * a win) and is verified by inspection + the setup selector tests here.
 */

const USER = 'user-test-37m';

interface FakeOpts {
  room?: OnlineRoom | null;
  payload?: MatchPayload | null;
  scores?: ScoresPayload;
  userId?: string;
}

function makeFake({ room = null, payload = null, scores = { me: null, top: [] }, userId = USER }: FakeOpts = {}) {
  const setStake = vi.fn();
  const transport: RoomTransport = {
    kind: 'socket',
    sessionUserId: () => userId,
    create: async () => 'ABC123',
    join: async () => ({ ok: true, code: 'ABC123' }),
    subscribeRoom: (cb) => {
      if (room) cb(room);
      return () => undefined;
    },
    cachedRoom: () => room,
    setReady: () => undefined,
    ping: () => undefined,
    fillBots: () => undefined,
    leave: () => undefined,
    start: async () => null,
    onMatchPayload: () => () => undefined,
    cachedSnapshot: () => payload,
    awaitSnapshot: async () => payload as MatchPayload,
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
    getScores: async () => scores,
    onScoresUpdated: () => () => undefined,
    setStake,
    spendWallet: async () => ({ ok: false }),
  };
  return { transport, setStake };
}

function fourSeatRoom(): OnlineRoom {
  let room = createRoomState('ABC123', 4, { userId: USER, name: 'Host', characterId: 'fares-alger' }, 1000);
  room = joinSeatToRoom(room, { userId: 'u2', name: 'Guest2', characterId: 'amira-annaba' }, 1001) ?? room;
  room = joinSeatToRoom(room, { userId: 'u3', name: 'BotA', characterId: 'fares-alger' }, 1002) ?? room;
  room = joinSeatToRoom(room, { userId: 'u4', name: 'BotB', characterId: 'amira-annaba' }, 1003) ?? room;
  return room;
}

function finishedPayload(overrides: Partial<MatchPayload> = {}): MatchPayload {
  const state = createGame(
    [
      { color: 'green', name: 'Host', kind: 'human', characterId: 'fares-alger' },
      { color: 'red', name: 'Guest2', kind: 'human', characterId: 'amira-annaba' },
    ],
    1_700_000_000_000,
  );
  return {
    matchId: 'm-37m',
    version: 42,
    state: { ...state, phase: 'finished', winnerColor: 'green' },
    events: [],
    seats: [
      { color: 'green', userId: USER, isBot: false, name: 'Host', characterId: 'fares-alger' },
      { color: 'red', userId: 'u2', isBot: false, name: 'Guest2', characterId: 'amira-annaba' },
    ],
    result: {
      winnerColor: 'green',
      rankings: ['green', 'red'],
      players: [
        { color: 'green', name: 'Host', characterId: 'fares-alger', kind: 'human', finishedTokens: 4, captures: 1, rolls: 20 },
        { color: 'red', name: 'Guest2', characterId: 'amira-annaba', kind: 'human', finishedTokens: 1, captures: 0, rolls: 18 },
      ],
      durationMs: 60000,
      pointsForFirstHuman: 100,
    } as MatchPayload['result'],
    ...overrides,
  };
}

const vsAiConfig: LocalMatchConfig = {
  playerCount: 2,
  players: [
    { id: 'p1', color: 'green', name: 'You', kind: 'human', characterId: 'fares-alger' },
    { id: 'p2', color: 'red', name: 'CPU', kind: 'ai', aiDifficulty: 'medium', characterId: 'amira-annaba' },
  ],
};

beforeEach(() => {
  localStorage.clear();
});

describe('Phase 3.7M — vs-AI stake selector', () => {
  it('shows stake options when an AI seat is present and reports the choice', async () => {
    const onConfigChange = vi.fn();
    render(
      <LocalSetupScreen
        t={ar}
        lang="ar"
        config={vsAiConfig}
        wallet={1000}
        onConfigChange={onConfigChange}
        onStartMatch={() => undefined}
        onNavigate={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '100 عملة' }));
    expect(onConfigChange).toHaveBeenCalledWith(expect.objectContaining({ stake: 100 }));
  });

  it('disables stakes the wallet cannot cover but always allows free play', async () => {
    render(
      <LocalSetupScreen
        t={ar}
        lang="ar"
        config={vsAiConfig}
        wallet={40}
        onConfigChange={() => undefined}
        onStartMatch={() => undefined}
        onNavigate={() => undefined}
      />,
    );
    const b100 = screen.getByRole('button', { name: '100 عملة' }) as HTMLButtonElement;
    const bFree = screen.getByRole('button', { name: ar.stakeFree }) as HTMLButtonElement;
    expect(b100.disabled).toBe(true);
    expect(bFree.disabled).toBe(false);
  });
});

describe('Phase 3.7M — online lobby stake', () => {
  it('host picks a stake in the lobby', async () => {
    const fake = makeFake({ room: fourSeatRoom() });
    render(
      <RoomLobbyScreen
        t={ar}
        lang="ar"
        code="ABC123"
        transport={fake.transport}
        onStartMatch={() => undefined}
        onExitRoom={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '100' }));
    expect(fake.setStake).toHaveBeenCalledWith('ABC123', 100);
  });

  it('guest sees a read-only stake chip, not the selector', async () => {
    const room = { ...fourSeatRoom(), stake: 100 };
    const fake = makeFake({ room, userId: 'u2' });
    render(
      <RoomLobbyScreen
        t={ar}
        lang="ar"
        code="ABC123"
        transport={fake.transport}
        onStartMatch={() => undefined}
        onExitRoom={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(new RegExp(ar.stakeLabel))).toBeTruthy());
    expect(screen.queryByRole('button', { name: '100' })).toBeNull();
  });
});

describe('Phase 3.7M — pot payout display', () => {
  it('winner screen shows the pot won', async () => {
    const payload = finishedPayload({ pot: 200 });
    const fake = makeFake({ payload });
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="m-37m"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(/\+200/)).toBeTruthy());
  });

  it('loser does not see a pot chip', async () => {
    const payload = finishedPayload({ pot: 200 });
    const fake = makeFake({ payload, userId: 'u2' });
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="m-37m"
        roomCode="ABC123"
        myUserId="u2"
        isHost={false}
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(ar.winnerTitle)).toBeTruthy());
    expect(screen.queryByText(/\+200/)).toBeNull();
  });

  it('leaderboard my-card shows the wallet balance', async () => {
    const scores: ScoresPayload = {
      me: { userId: USER, name: 'Host', points: 250, wins: 2, games: 5, wallet: 1500, rank: 1 },
      top: [{ userId: USER, name: 'Host', points: 250, wins: 2, games: 5, wallet: 1500 }],
    };
    const fake = makeFake({ scores });
    render(
      <LeaderboardScreen t={ar} transport={fake.transport} onBack={() => undefined} onPlayOnline={() => undefined} />,
    );
    await waitFor(() => expect(screen.getByText(/1,500/)).toBeTruthy());
  });
});
