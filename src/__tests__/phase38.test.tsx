import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { CHARACTERS } from '../data/characters';
import { STARTER_CHARACTER_ID } from '../data/shop';
import { planPayment } from '../lib/shop';
import { loadDiceSkinState, saveDiceSkinState } from '../lib/storage';
import type { RoomTransport } from '../online/transport';
import { ShopScreen } from '../screens/ShopScreen';

/**
 * Phase 3.8 — shop client behaviour + split-payment planner +
 * dice-skin storage. Server-side wallet:spend is covered live by
 * server/smoke-wallet.mjs; App.purchaseWithCoins wires the plan to
 * the local stats wallet and the server deduction.
 */

function makeFake({ onlineWallet = null as number | null } = {}) {
  const transport: RoomTransport = {
    kind: 'socket',
    sessionUserId: () => 'user-test-38',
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
    awaitSnapshot: async () => null as never,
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
    getScores: async () => ({
      me:
        onlineWallet === null
          ? null
          : { userId: 'user-test-38', name: 'Host', points: 0, wins: 0, games: 0, wallet: onlineWallet, rank: 1 },
      top: [],
    }),
    onScoresUpdated: () => () => undefined,
    setStake: () => undefined,
    spendWallet: async () => ({ ok: true, wallet: 0 }),
  };
  return { transport };
}

function renderShop(overrides: Partial<Parameters<typeof ShopScreen>[0]> = {}) {
  const fake = makeFake({ onlineWallet: 500 });
  const props = {
    t: ar,
    lang: 'ar' as const,
    wallet: 1000,
    transport: fake.transport,
    ownedCharacterIds: [] as string[],
    selectedCharacterId: STARTER_CHARACTER_ID,
    onSelectCharacter: vi.fn(),
    onBuyCharacter: vi.fn(async () => true),
    ownedSkinIds: [] as string[],
    equippedSkinId: null as string | null,
    onBuySkin: vi.fn(async () => true),
    onEquipSkin: vi.fn(),
    onEarnCoins: vi.fn(),
    ...overrides,
  };
  const utils = render(<ShopScreen {...props} />);
  return { ...props, ...utils };
}

function charCard(name: string): HTMLElement {
  const el = screen.getByText(name).closest('li');
  if (!el) throw new Error(`card not found for ${name}`);
  return el as HTMLElement;
}

beforeEach(() => {
  localStorage.clear();
});

describe('Phase 3.8 — shop screen', () => {
  it('shows local + online balances', async () => {
    renderShop();
    expect(screen.getAllByText('1,000').length).toBeGreaterThanOrEqual(1);
    const onlineChip = screen.getByText(new RegExp(ar.onlineCoinsLabel)).closest('span');
    await waitFor(() => expect(onlineChip?.textContent).toContain('500'));
  });

  it('buying a legendary character calls onBuyCharacter with its id', async () => {
    const { onBuyCharacter } = renderShop();
    const legendary = CHARACTERS.find((c) => c.id === 'najma-algeria')!;
    fireEvent.click(within(charCard(legendary.name.ar)).getByRole('button', { name: /شراء/ }));
    await waitFor(() => expect(onBuyCharacter).toHaveBeenCalledWith('najma-algeria'));
  });

  it('disables buys beyond the combined balance and shows the earn hint', async () => {
    const { transport } = makeFake({ onlineWallet: null });
    renderShop({ wallet: 100, transport });
    const legendary = CHARACTERS.find((c) => c.id === 'najma-algeria')!;
    const btn = within(charCard(legendary.name.ar)).getByRole('button', { name: /شراء/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText(new RegExp(ar.notEnoughCoins.slice(0, 12)))).toBeTruthy();
  });

  it('owned+selected character shows the selected badge; starter can be selected', async () => {
    const { onSelectCharacter } = renderShop({
      ownedCharacterIds: ['yasmin'],
      selectedCharacterId: 'yasmin',
    });
    const yasmin = CHARACTERS.find((c) => c.id === 'yasmin')!;
    expect(within(charCard(yasmin.name.ar)).getByText(ar.selectedCharLabel)).toBeTruthy();
    expect(within(charCard(yasmin.name.ar)).queryByRole('button', { name: /شراء/ })).toBeNull();

    const starter = CHARACTERS.find((c) => c.id === STARTER_CHARACTER_ID)!;
    fireEvent.click(within(charCard(starter.name.ar)).getByRole('button', { name: new RegExp(ar.selectCharLabel) }));
    expect(onSelectCharacter).toHaveBeenCalledWith(STARTER_CHARACTER_ID);
  });

  it('skin: buy when unowned, equip when owned, badge + unequip when equipped', async () => {
    const { onBuySkin, onEquipSkin, rerender, ...rest } = renderShop({
      ownedSkinIds: ['gold'],
    });
    // unowned skin (rose, 300) -> buy
    fireEvent.click(within(charCard('وردي')).getByRole('button', { name: /شراء/ }));
    await waitFor(() => expect(onBuySkin).toHaveBeenCalledWith('rose'));
    // owned skin (gold) -> equip
    fireEvent.click(within(charCard('ذهبي ملكي')).getByRole('button', { name: new RegExp(ar.equipLabel) }));
    expect(onEquipSkin).toHaveBeenCalledWith('gold');

    rerender(<ShopScreen {...rest} onBuySkin={onBuySkin} onEquipSkin={onEquipSkin} equippedSkinId="gold" />);
    expect(within(charCard('ذهبي ملكي')).getByText(ar.equippedLabel)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(ar.unequipLabel) }));
    expect(onEquipSkin).toHaveBeenCalledWith(null);
  });
});

describe('Phase 3.8 — planPayment', () => {
  it('prefers local, splits the remainder online, and rejects uncovered prices', () => {
    expect(planPayment(1000, 0, 300)).toEqual({ localPart: 300, onlinePart: 0 });
    expect(planPayment(100, 500, 300)).toEqual({ localPart: 100, onlinePart: 200 });
    expect(planPayment(100, 100, 300)).toBeNull();
    expect(planPayment(0, 0, 0)).toEqual({ localPart: 0, onlinePart: 0 });
    expect(planPayment(50, 50, 100)).toEqual({ localPart: 50, onlinePart: 50 });
  });
});

describe('Phase 3.8 — dice skin storage', () => {
  it('defaults empty and sanitizes unknown ids / unowned equipped', () => {
    expect(loadDiceSkinState()).toEqual({ owned: [], equipped: null });
    localStorage.setItem(
      'ludo-dz:dice-skin:v1',
      JSON.stringify({ owned: ['gold', 'bogus', 'gold'], equipped: 'night' }),
    );
    expect(loadDiceSkinState()).toEqual({ owned: ['gold'], equipped: null });
    saveDiceSkinState({ owned: ['rose'], equipped: 'rose' });
    expect(loadDiceSkinState()).toEqual({ owned: ['rose'], equipped: 'rose' });
  });
});
