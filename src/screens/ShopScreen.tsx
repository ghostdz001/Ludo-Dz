import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { CHARACTERS, type Rarity } from '../data/characters';
import { DICE_SKINS, STARTER_CHARACTER_ID, priceForCharacter, type DiceSkinDef } from '../data/shop';
import type { RoomTransport } from '../online/transport';
import type { Translations } from '../i18n/translations';
import type { Lang } from '../lib/types';
import { CharacterArt } from '../components/CharacterArt';
import { Dice } from '../components/Dice';
import { Icon } from '../components/Icon';
import { GhostButton, GoldButton, Panel } from '../components/ui';
import { cn } from '../lib/cn';

const RARITY_STYLE: Record<Rarity, string> = {
  common: 'bg-cream-100/10 text-cream-200/80',
  rare: 'bg-sky-500/20 text-sky-300',
  epic: 'bg-violet-500/20 text-violet-300',
  legendary: 'bg-amber-400/20 text-amber-300',
};

/**
 * Phase 3.8 — the shop (mobile-app layout: one column, full-width
 * rows, thumb-sized actions; the column stays phone-width so it
 * never stretches into a desktop web page).
 *
 * Characters are bought with coins (price by rarity; the starter is
 * always owned and the wilaya unlock remains a free alternative).
 * Dice skins recolor the die everywhere. Payment is split by
 * App.purchaseWithCoins: local wallet first, then the online wallet.
 */
export function ShopScreen({
  t,
  lang = 'ar',
  wallet,
  transport,
  ownedCharacterIds,
  selectedCharacterId,
  onSelectCharacter,
  onBuyCharacter,
  ownedSkinIds,
  equippedSkinId,
  onBuySkin,
  onEquipSkin,
  onEarnCoins,
}: {
  t: Translations;
  lang?: Lang;
  /** Local wallet balance (stats.wallet). */
  wallet: number;
  transport: RoomTransport;
  /** Permanently unlocked character ids (stored + wilaya). */
  ownedCharacterIds: string[];
  selectedCharacterId: string;
  onSelectCharacter: (id: string) => void;
  onBuyCharacter: (id: string) => Promise<boolean>;
  ownedSkinIds: string[];
  equippedSkinId: string | null;
  onBuySkin: (id: string) => Promise<boolean>;
  onEquipSkin: (id: string | null) => void;
  onEarnCoins: () => void;
}) {
  const [onlineWallet, setOnlineWallet] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refreshOnline = useCallback(async () => {
    try {
      const s = await transport.getScores();
      setOnlineWallet(s.me?.wallet ?? null);
    } catch {
      /* keep last known balance */
    }
  }, [transport]);

  useEffect(() => {
    void refreshOnline();
    const off = transport.onScoresUpdated(() => void refreshOnline());
    return off;
  }, [refreshOnline, transport]);

  const total = wallet + (onlineWallet ?? 0);
  const rarityLabel: Record<Rarity, string> = {
    common: t.rarityCommon,
    rare: t.rarityRare,
    epic: t.rarityEpic,
    legendary: t.rarityLegendary,
  };

  const buyCharacter = async (id: string) => {
    setBusy(id);
    try {
      await onBuyCharacter(id);
    } finally {
      setBusy(null);
      void refreshOnline();
    }
  };

  const buySkin = async (id: string) => {
    setBusy(id);
    try {
      await onBuySkin(id);
    } finally {
      setBusy(null);
      void refreshOnline();
    }
  };

  /* Full-width thumb target (the `!` overrides the base button padding,
     since cn() does not merge conflicting utilities). */
  const priceButton = (price: number, busyNow: boolean, onBuy: () => void) => (
    <GoldButton disabled={total < price || busyNow} onClick={onBuy} className="w-full px-4! py-3! text-sm!">
      <Icon name="star" className="h-4 w-4" />
      {t.buyLabel}
      <span aria-hidden="true">·</span>
      <span className="dz-ltr">{price.toLocaleString()}</span>
      {t.coinsLabel}
    </GoldButton>
  );

  const skinCard = (s: DiceSkinDef) => {
    const owned = ownedSkinIds.includes(s.id);
    const equipped = equippedSkinId === s.id;
    return (
      <li key={s.id} className="rounded-2xl border border-cream-100/10 bg-night-950/45 p-3.5 text-center">
        <div
          className="mx-auto w-fit"
          style={{ '--theme-dice-bg': s.bg, '--theme-dice-dot': s.dot } as CSSProperties}
        >
          <Dice value={5} label="" disabled />
        </div>
        <p className="mt-2.5 text-sm font-black text-cream-50">{s.name[lang]}</p>
        <div className="mt-2.5">
          {!owned ? (
            priceButton(s.price, busy === s.id, () => void buySkin(s.id))
          ) : equipped ? (
            <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-emerald-500/20 py-3! text-sm font-black text-emerald-300">
              <Icon name="check" className="h-4 w-4" />
              {t.equippedLabel}
            </span>
          ) : (
            <GhostButton onClick={() => onEquipSkin(s.id)} className="w-full px-4! py-3! text-sm!">
              {t.equipLabel}
            </GhostButton>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-cream-50">
          <Icon name="bag" className="h-7 w-7 text-gold-400" />
          {t.shopTitle}
        </h1>
        <p className="mt-1 text-sm font-bold leading-relaxed text-cream-200/70">{t.shopSub}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-400/15 px-3.5 py-1.5 text-sm font-black text-gold-300">
            <Icon name="star" className="h-4 w-4" />
            {t.myCoinsLabel}: <span className="dz-ltr">{wallet.toLocaleString()}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-night-950/50 px-3.5 py-1.5 text-sm font-black text-sky-300">
            <Icon name="globe" className="h-4 w-4" />
            {t.onlineCoinsLabel}:{' '}
            <span className="dz-ltr">{onlineWallet === null ? '—' : onlineWallet.toLocaleString()}</span>
          </span>
        </div>
      </div>

      {total < 150 ? (
        <p className="rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm font-bold leading-relaxed text-amber-200">
          {t.notEnoughCoins}
        </p>
      ) : null}

      <Panel className="p-4 sm:p-5">
        <h2 className="mb-3.5 flex items-center gap-2 text-base font-black text-cream-100">
          <Icon name="sparkles" className="h-5 w-5 text-gold-400" />
          {t.shopCharacters}
        </h2>
        <ul className="space-y-3">
          {CHARACTERS.map((c) => {
            const owned = c.id === STARTER_CHARACTER_ID || ownedCharacterIds.includes(c.id);
            const selected = selectedCharacterId === c.id;
            const price = priceForCharacter(c);
            return (
              <li
                key={c.id}
                className={cn(
                  'rounded-2xl border p-3.5',
                  selected ? 'border-gold-400/40 bg-gold-400/10' : 'border-cream-100/10 bg-night-950/45',
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-cream-100/15">
                    <CharacterArt character={c} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-black leading-snug text-cream-50">{c.name[lang]}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold text-cream-200/60">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 font-black',
                          RARITY_STYLE[c.rarity] ?? RARITY_STYLE.common,
                        )}
                      >
                        {rarityLabel[c.rarity]}
                      </span>
                      <span className="whitespace-nowrap">
                        {t.fromLabel}: {c.homeWilaya}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  {owned ? (
                    selected ? (
                      <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-emerald-500/20 py-3! text-sm font-black text-emerald-300">
                        <Icon name="check" className="h-4 w-4" />
                        {t.selectedCharLabel}
                      </span>
                    ) : (
                      <GhostButton
                        onClick={() => onSelectCharacter(c.id)}
                        className="w-full px-4! py-3! text-sm!"
                      >
                        {t.selectCharLabel}
                      </GhostButton>
                    )
                  ) : (
                    priceButton(price, busy === c.id, () => void buyCharacter(c.id))
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel className="p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-black text-cream-100">
            <Icon name="dice" className="h-5 w-5 text-gold-400" />
            {t.shopDiceSkins}
          </h2>
          {equippedSkinId ? (
            <GhostButton onClick={() => onEquipSkin(null)} className="px-3.5! py-1.5! text-xs!">
              {t.unequipLabel}
            </GhostButton>
          ) : null}
        </div>
        <ul className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-3">
          {DICE_SKINS.map(skinCard)}
        </ul>
      </Panel>

      <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="flex items-start gap-2 text-sm leading-relaxed text-cream-200/75">
          <Icon name="star" className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
          {t.earnCoinsHint}
        </p>
        <GoldButton onClick={onEarnCoins} className="w-full shrink-0 px-5! py-3! text-sm! sm:w-auto">
          {t.earnCoinsButton}
        </GoldButton>
      </Panel>
    </div>
  );
}
