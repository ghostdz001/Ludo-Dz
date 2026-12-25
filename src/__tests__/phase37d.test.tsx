import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { createGame } from '../game/engine';
import type { ChatMessage, MatchPayload, RoomTransport } from '../online/transport';
import { localRoomTransport } from '../online/transport';
import { useRoomChat } from '../online/useRoomChat';
import { RoomChat } from '../components/RoomChat';
import { RemoteGameScreen } from '../screens/RemoteGameScreen';
import {
  readLocalChat,
  sendLocalChat,
  subscribeLocalChat,
} from '../online/localTransport';

/**
 * Phase 3.7D — room chat, spectators, local chat transport.
 * (Server persistence / grace takeover are covered end-to-end by
 * server/smoke-grace.mjs + server/smoke-persist.mjs against a real
 * server process; here we verify the client wiring.)
 */

const USER = 'user-test-37d';

function chatMsg(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: `m-${Math.random().toString(36).slice(2, 8)}`,
    code: 'ABC123',
    userId: 'other-user',
    name: 'Guest',
    color: 'red',
    text: 'مرحبا!',
    ts: Date.now(),
    kind: 'chat',
    ...overrides,
  };
}

function makeFakeTransport(history: ChatMessage[] = []) {
  const live = new Set<(m: ChatMessage) => void>();
  const hist = new Set<(msgs: ChatMessage[]) => void>();
  const sentChats: { code: string; text: string }[] = [];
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
    onMatchPayload: () => () => undefined,
    cachedSnapshot: () => null,
    awaitSnapshot: async () => {
      throw new Error('no snapshot in fake');
    },
    sendRoll: () => undefined,
    sendMove: () => undefined,
    restartMatch: () => undefined,
    resync: () => undefined,
    sendChat: (code, text) => {
      sentChats.push({ code, text });
    },
    onChat: (cb) => {
      live.add(cb);
      return () => {
        live.delete(cb);
      };
    },
    onChatHistory: (cb) => {
      hist.add(cb);
      return () => {
        hist.delete(cb);
      };
    },
    requestChatHistory: () => {
      hist.forEach((cb) => cb(history));
    },
    spectate: async () => ({ ok: true as const, matchId: 'match-37d' }),
    setTournament: () => undefined,
    getScores: async () => ({ me: null, top: [] }),
    onScoresUpdated: () => () => undefined,
  setStake: () => undefined,
  spendWallet: async () => ({ ok: false }),
  };
  return {
    transport,
    sentChats,
    emit(m: ChatMessage) {
      live.forEach((cb) => cb(m));
    },
  };
}

function ChatProbe({ transport }: { transport: RoomTransport }) {
  const chat = useRoomChat(transport, 'ABC123');
  return (
    <div>
      <span data-testid="count">{chat.messages.length}</span>
      <span data-testid="last">{chat.messages[chat.messages.length - 1]?.text ?? 'none'}</span>
      <button type="button" onClick={() => chat.send('  hi there  ')}>
        send-hi
      </button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
});

describe('Phase 3.7D — local chat transport', () => {
  it('round-trips messages through storage and notifies subscribers', () => {
    const seen: string[] = [];
    const off = subscribeLocalChat('ABC123', () => {
      seen.push(readLocalChat('ABC123').length ? 'hit' : 'empty');
    });
    sendLocalChat('ABC123', chatMsg({ text: 'one' }));
    sendLocalChat('ABC123', chatMsg({ text: 'two' }));
    off();
    expect(readLocalChat('ABC123').map((m) => m.text)).toEqual(['one', 'two']);
    expect(seen.length).toBeGreaterThan(0);
  });

  it('localRoomTransport.sendChat stamps the active seat identity', async () => {
    const code = await localRoomTransport.create({
      name: 'Host',
      characterId: 'fares-alger',
      targetPlayers: 2,
    });
    localRoomTransport.sendChat(code, '  أهلا بالجميع  ');
    const log = readLocalChat(code);
    expect(log).toHaveLength(1);
    expect(log[0].text).toBe('أهلا بالجميع');
    expect(log[0].name).toBe('Host');
    expect(log[0].color).toBe('green');
    localRoomTransport.leave(code);
  });

  it('requestChatHistory delivers the stored log to history listeners', async () => {
    const code = await localRoomTransport.create({
      name: 'Host',
      characterId: 'fares-alger',
      targetPlayers: 2,
    });
    sendLocalChat(code, chatMsg({ code, text: 'seeded' }));
    const got: ChatMessage[][] = [];
    const off = localRoomTransport.onChatHistory((msgs) => got.push(msgs));
    localRoomTransport.requestChatHistory(code);
    off();
    expect(got).toHaveLength(1);
    expect(got[0][0].text).toBe('seeded');
    localRoomTransport.leave(code);
  });
});

describe('Phase 3.7D — useRoomChat hook', () => {
  it('seeds from history, appends live, dedupes by id', async () => {
    const first = chatMsg({ id: 'h1', text: 'history one' });
    const fake = makeFakeTransport([first]);
    render(<ChatProbe transport={fake.transport} />);
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));
    act(() => {
      fake.emit(chatMsg({ id: 'l1', text: 'live one' }));
      fake.emit(chatMsg({ id: 'l1', text: 'live dup' }));
      fake.emit(chatMsg({ id: 'h1', text: 'history dup' }));
    });
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('2'));
    expect(screen.getByTestId('last').textContent).toBe('live one');
  });

  it('send() trims and forwards to the transport', async () => {
    const fake = makeFakeTransport([]);
    render(<ChatProbe transport={fake.transport} />);
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('0'));
    act(() => {
      screen.getByText('send-hi').click();
    });
    expect(fake.sentChats).toEqual([{ code: 'ABC123', text: 'hi there' }]);
  });
});

describe('Phase 3.7D — RoomChat component', () => {
  it('renders bubbles and localized system messages; submit forwards text', () => {
    const onSend = vi.fn();
    const messages: ChatMessage[] = [
      chatMsg({ id: 'a', kind: 'system', system: 'join', name: 'Sara', text: '' }),
      chatMsg({ id: 'b', userId: 'other-user', name: 'Guest', color: 'red', text: 'hello room' }),
      chatMsg({ id: 'c', userId: USER, name: 'Me', color: 'green', text: 'my reply' }),
    ];
    render(<RoomChat t={ar} messages={messages} currentUserId={USER} onSend={onSend} />);
    expect(screen.getByText('Sara انضم إلى الغرفة')).toBeTruthy();
    expect(screen.getByText('hello room')).toBeTruthy();
    expect(screen.getByText('Guest')).toBeTruthy();
    expect(screen.getByText('my reply')).toBeTruthy();
    const input = screen.getByPlaceholderText(ar.chatPlaceholder);
    fireEvent.change(input, { target: { value: '  سلام  ' } });
    fireEvent.click(screen.getByRole('button', { name: ar.chatSend }));
    expect(onSend).toHaveBeenCalledWith('سلام');
  });

  it('shows the empty state when there are no messages', () => {
    render(<RoomChat t={ar} messages={[]} currentUserId={USER} onSend={() => undefined} />);
    expect(screen.getByText(ar.chatEmpty)).toBeTruthy();
  });
});

describe('Phase 3.7D — spectator in RemoteGameScreen', () => {
  it('renders read-only with watching status and room chat', async () => {
    const state = createGame(
      [
        { color: 'green', name: 'Host', kind: 'human', characterId: 'fares-alger' },
        { color: 'red', name: 'Guest', kind: 'human', characterId: 'amira-annaba' },
      ],
      1_700_000_000_000,
    );
    const payload: MatchPayload = {
      matchId: 'match-37d',
      version: 1,
      state,
      events: [],
      seats: [
        { color: 'green', userId: 'host-1', isBot: false, name: 'Host', characterId: 'fares-alger' },
        { color: 'red', userId: 'guest-1', isBot: false, name: 'Guest', characterId: 'amira-annaba' },
      ],
    };
    const fake = makeFakeTransport([]);
    fake.transport.cachedSnapshot = () => payload;
    fake.transport.awaitSnapshot = async () => payload;
    render(
      <RemoteGameScreen
        t={ar}
        lang="ar"
        transport={fake.transport}
        matchId="match-37d"
        roomCode="ABC123"
        myUserId={USER}
        isHost={false}
        reducedMotion
        onFinish={() => undefined}
        onExit={() => undefined}
      />,
    );
    await waitFor(() => expect(document.querySelector('[data-player-chip="green"]')).not.toBeNull());
    expect(screen.getByText(/تشاهد هذه المباراة الآن/)).toBeTruthy();
    expect(screen.getByText(ar.chatTitle)).toBeTruthy();
  });
});
