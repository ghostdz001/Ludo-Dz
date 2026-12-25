import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { createGame } from '../game/engine';
import type { MatchPayload, RoomTransport } from '../online/transport';
import { RemoteGameScreen } from '../screens/RemoteGameScreen';
import { RoomLobbyScreen } from '../screens/RoomLobbyScreen';
import {
  createRoomState,
  joinSeatToRoom,
  type OnlineRoom,
} from '../online/rooms';

/**
 * Phase 3.7G — tournament (knockout) client behaviour.
 * Server bracket advancement is covered end-to-end by
 * server/smoke-tournament.mjs; here we verify the lobby bracket UI,
 * the host toggle, and the winner-screen tournament states.
 */

const USER = 'user-test-37g';

interface FakeOpts {
  room?: OnlineRoom | null;
  payload?: MatchPayload | null;
}

function makeFake({ room = null, payload = null }: FakeOpts = {}) {
  const sentTournament: { code: string; enabled: boolean }[] = [];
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
    awaitSnapshot: async () => {
      if (!payload) throw new Error('no payload in fake');
      return payload;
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
    setTournament: (code, enabled) => {
      sentTournament.push({ code, enabled });
    },
    getScores: async () => ({ me: null, top: [] }),
    onScoresUpdated: () => () => undefined,
  setStake: () => undefined,
  spendWallet: async () => ({ ok: false }),
  };
  return { transport, sentTournament };
}

function fourSeatRoom(tournament: OnlineRoom['tournament']): OnlineRoom {
  let room = createRoomState('ABC123', 4, { userId: USER, name: 'Host', characterId: 'fares-alger' }, 1000);
  room = joinSeatToRoom(room, { userId: 'u2', name: 'Guest2', characterId: 'amira-annaba' }, 1001) ?? room;
  room = joinSeatToRoom(room, { userId: 'u3', name: 'BotA', characterId: 'fares-alger' }, 1002) ?? room;
  room = joinSeatToRoom(room, { userId: 'u4', name: 'BotB', characterId: 'amira-annaba' }, 1003) ?? room;
  return { ...room, tournament };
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
    matchId: 'm-sf1',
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

describe('Phase 3.7G — lobby bracket + toggle', () => {
  it('renders the bracket with semifinalists and final slots', async () => {
    const room = fourSeatRoom({
      stage: 'sf2',
      sf1Winner: 'green',
      sf2Winner: null,
      champion: null,
      currentMatchId: 'm-sf2',
    });
    const fake = makeFake({ room });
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
    await waitFor(() => expect(screen.getByText(ar.tournamentSf1)).toBeTruthy());
    expect(screen.getByText(ar.tournamentSf2)).toBeTruthy();
    expect(screen.getByText(ar.tournamentFinal)).toBeTruthy();
    // SF1 winner (Host, green) carries into the final slot.
    expect(screen.getAllByText('Host').length).toBeGreaterThan(1);
  });

  it('shows the champion banner when the bracket is done', async () => {
    const room = fourSeatRoom({
      stage: 'done',
      sf1Winner: 'green',
      sf2Winner: 'yellow',
      champion: 'yellow',
      currentMatchId: null,
    });
    const fake = makeFake({ room });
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
    await waitFor(() => expect(screen.getByText(new RegExp(ar.tournamentChampion))).toBeTruthy());
  });

  it('host toggle calls setTournament with the flipped flag', async () => {
    const room = fourSeatRoom(null);
    const fake = makeFake({ room });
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
    await waitFor(() => expect(screen.getByRole('button', { name: /وضع البطولة/ })).toBeTruthy());
    act(() => {
      screen.getByRole('button', { name: /وضع البطولة/ }).click();
    });
    expect(fake.sentTournament).toEqual([{ code: 'ABC123', enabled: true }]);
  });
});

describe('Phase 3.7G — RemoteGameScreen tournament legs', () => {
  it('semifinal finish: no Play Again (even for host), next-match note + onNextMatch', async () => {
    const onNextMatch = vi.fn();
    const payload = finishedPayload({ leg: 'sf1', nextMatchId: 'm-sf2', champion: null });
    const fake = makeFake({ payload });
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="m-sf1"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onNextMatch={onNextMatch}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(ar.winnerTitle)).toBeTruthy());
    expect(screen.queryByRole('button', { name: new RegExp(ar.playAgain) })).toBeNull();
    expect(screen.getByText(/المباراة التالية تبدأ بعد لحظات/)).toBeTruthy();
    await waitFor(() => expect(onNextMatch).toHaveBeenCalled());
    expect(onNextMatch.mock.calls[0][0].nextMatchId).toBe('m-sf2');
  });

  it('final finish: champion chip shown', async () => {
    const payload = finishedPayload({ leg: 'final', nextMatchId: null, champion: 'green' });
    const fake = makeFake({ payload });
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="m-final"
        roomCode="ABC123"
        myUserId={USER}
        isHost
        reducedMotion
        onFinish={() => undefined}
        onNextMatch={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(screen.getByText(new RegExp(ar.tournamentChampion))).toBeTruthy());
    expect(screen.queryByRole('button', { name: new RegExp(ar.playAgain) })).toBeNull();
  });
});
