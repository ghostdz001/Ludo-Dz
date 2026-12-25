import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { createGame } from '../game/engine';
import type { MatchPayload, RoomTransport, ScoresPayload } from '../online/transport';
import { RemoteGameScreen } from '../screens/RemoteGameScreen';
import { RoomLobbyScreen } from '../screens/RoomLobbyScreen';
import { LeaderboardScreen } from '../screens/LeaderboardScreen';
import {
  createRoomState,
  joinSeatToRoom,
  type OnlineRoom,
} from '../online/rooms';

/**
 * Phase 3.7L — online points + leaderboard client behaviour.
 * Server-side awarding is covered live by server/smoke-scores.mjs;
 * here we verify the leaderboard screen, the lobby points chip,
 * and the winner-screen points chip.
 */

const USER = 'user-test-37l';

interface FakeOpts {
  room?: OnlineRoom | null;
  payload?: MatchPayload | null;
  scores?: ScoresPayload;
}

function makeFake({ room = null, payload = null, scores = { me: null, top: [] } }: FakeOpts = {}) {
  const transport: RoomTransport = {
    kind: 'socket',
    sessionUserId: () => USER,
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
  setStake: () => undefined,
  spendWallet: async () => ({ ok: false }),
  };
  return { transport };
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
    matchId: 'm-37l',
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

beforeEach(() => {
  localStorage.clear();
});

describe('Phase 3.7L — leaderboard screen', () => {
  it('renders ranked rows, my card and the "you" highlight', async () => {
    const scores: ScoresPayload = {
      me: { userId: USER, name: 'Host', points: 250, wins: 2, games: 5, rank: 2, wallet: 1500 },
      top: [
        { userId: 'u9', name: 'ChampionZ', points: 400, wins: 4, games: 6, wallet: 2000 },
        { userId: USER, name: 'Host', points: 250, wins: 2, games: 5, wallet: 1500 },
        { userId: 'u2', name: 'Guest2', points: 90, wins: 1, games: 3, wallet: 800 },
      ],
    };
    const fake = makeFake({ scores });
    render(
      <LeaderboardScreen t={ar} transport={fake.transport} onBack={() => undefined} onPlayOnline={() => undefined} />,
    );
    await waitFor(() => expect(screen.getByText('ChampionZ')).toBeTruthy());
    expect(screen.getAllByText(ar.youLabel).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('250').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(ar.leaderboardTitle)).toBeTruthy();
  });

  it('empty state invites playing an online match', async () => {
    const onPlayOnline = vi.fn();
    const fake = makeFake({ scores: { me: null, top: [] } });
    render(
      <LeaderboardScreen t={ar} transport={fake.transport} onBack={() => undefined} onPlayOnline={onPlayOnline} />,
    );
    await waitFor(() => expect(screen.getByText(ar.noScoresYet)).toBeTruthy());
    screen.getByRole('button', { name: new RegExp(ar.onlineTitle) }).click();
    expect(onPlayOnline).toHaveBeenCalled();
  });
});

describe('Phase 3.7L — points chips', () => {
  it('lobby shows my points chip when I have scored', async () => {
    const fake = makeFake({
      room: fourSeatRoom(),
      scores: { me: { userId: USER, name: 'Host', points: 250, wins: 2, games: 5, rank: 2, wallet: 1500 }, top: [] },
    });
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
    await waitFor(() => expect(screen.getByText(new RegExp(ar.myPointsLabel))).toBeTruthy());
    expect(screen.getAllByText('250').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/1,500/)).toBeTruthy();
  });

  it('winner screen shows my earned points chip', async () => {
    const payload = finishedPayload({ pointsByColor: { green: 140, red: 40 } });
    const fake = makeFake({ payload });
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="m-37l"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(/\+140/)).toBeTruthy());
  });

  it('no points chip when I earned nothing this match', async () => {
    const payload = finishedPayload({ pointsByColor: { red: 40 } });
    const fake = makeFake({ payload });
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="m-37l"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(ar.winnerTitle)).toBeTruthy());
    expect(screen.queryByText(/\+40/)).toBeNull();
  });
});
