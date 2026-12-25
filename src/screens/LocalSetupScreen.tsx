import { useEffect, useMemo, useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import {
  type AIDifficulty,
  type Lang,
  type LocalMatchConfig,
  type LocalPlayerConfig,
  type PlayerColor,
  type ScreenId,
  type SeatKind,
  STAKE_OPTIONS,
} from '../lib/types';
import { CHARACTERS, getCharacterById, isValidCharacterId } from '../data/characters';
import { SETUP_COLORS } from '../game/constants';
import { CharacterArt } from '../components/CharacterArt';
import { Icon } from '../components/Icon';
import { BoardPreview } from '../components/BoardPreview';
import { Badge, GhostButton, GoldButton, Panel, ScreenHeader, TokenDot, colorHex } from '../components/ui';
import { cn } from '../lib/cn';

const COUNTS = [2, 3, 4] as const;
const DIFFICULTIES: AIDifficulty[] = ['easy', 'medium', 'hard'];
const COLOR_LABEL: Record<PlayerColor, keyof Translations> = {
  green: 'colorGreen',
  red: 'colorRed',
  blue: 'colorBlue',
  yellow: 'colorYellow',
};

const selectCls =
  'w-full appearance-none rounded-xl border border-cream-100/15 bg-night-950/70 px-3 py-2.5 text-base font-bold text-cream-50 focus:border-[var(--theme-accent)] disabled:opacity-50';

export function LocalSetupScreen({
  t,
  lang = 'ar',
  hostCharacter = getCharacterById('fares-alger'),
  unlockedIds = [],
  selectedCharacterId = 'fares-alger',
  config,
  wallet,
  onConfigChange,
  onStartMatch,
  onNavigate,
}: {
  t: Translations;
  lang?: Lang;
  hostCharacter?: GameCharacterLike;
  unlockedIds?: string[];
  selectedCharacterId?: string;
  config: LocalMatchConfig;
  /** Phase 3.7M: local wallet balance (stake affordability). */
  wallet: number;
  onConfigChange: (c: LocalMatchConfig) => void;
  onStartMatch: (players: LocalPlayerConfig[]) => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const [savedFlash, setSavedFlash] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /**
   * Effective seats: colours follow SETUP_COLORS (2P = opposite corners);
   * each seat's character must be unlocked — otherwise the device hero
   * (seat 1) or the first unused unlocked hero is assigned.
   */
  const players = useMemo<LocalPlayerConfig[]>(() => {
    const pool = unlockedIds.length > 0 ? unlockedIds : [selectedCharacterId];
    const used = new Set<string>();
    return config.players.map((p, i) => {
      const color = SETUP_COLORS[config.playerCount][i] ?? p.color;
      let characterId = p.characterId && isValidCharacterId(p.characterId) && pool.includes(p.characterId)
        ? p.characterId
        : i === 0 && pool.includes(selectedCharacterId)
          ? selectedCharacterId
          : pool.find((id) => !used.has(id)) ?? pool[0] ?? 'fares-alger';
      used.add(characterId);
      return {
        id: `p-${color}`,
        color,
        name: p.name,
        kind: p.kind === 'ai' ? 'ai' : 'human',
        aiDifficulty: p.aiDifficulty ?? 'medium',
        characterId,
      };
    });
  }, [config, unlockedIds, selectedCharacterId]);

  const effectiveConfig: LocalMatchConfig = { playerCount: config.playerCount, players };

  const flashSaved = () => {
    setSavedFlash(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSavedFlash(false), 2600);
  };

  const setCount = (count: (typeof COUNTS)[number]) => {
    const colors = SETUP_COLORS[count];
    const nextPlayers = colors.map((color, i) => {
      const prev = players[i];
      return {
        id: `p-${color}`,
        color,
        name: prev?.name?.trim() ? prev.name : `${t.playerNamePlaceholder} ${i + 1}`,
        kind: prev?.kind ?? 'human',
        aiDifficulty: prev?.aiDifficulty ?? 'medium',
        characterId: prev?.characterId,
      };
    });
    onConfigChange({ playerCount: count, players: nextPlayers });
  };

  const patchSeat = (index: number, patch: Partial<LocalPlayerConfig>) => {
    onConfigChange({
      playerCount: config.playerCount,
      players: players.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    });
  };

  const start = () => {
    onStartMatch(
      players.map((p, i) => ({
        ...p,
        name: p.name.trim() || `${t.playerNamePlaceholder} ${i + 1}`,
      })),
    );
  };

  const difficultyLabel = (d: AIDifficulty) =>
    d === 'easy' ? t.difficultyEasy : d === 'hard' ? t.difficultyHard : t.difficultyMedium;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <ScreenHeader
        title={t.setupTitle}
        subtitle={t.setupSubtitle}
        icon={<Icon name="users" className="h-7 w-7" />}
        onBack={() => onNavigate('modes')}
        backLabel={t.back}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Panel className="p-6">
            <h2 className="mb-4 text-base font-black text-cream-50">{t.setupCountLabel}</h2>
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-night-900/80 p-1.5" role="radiogroup" aria-label={t.setupCountLabel}>
              {COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  role="radio"
                  aria-checked={config.playerCount === count}
                  onClick={() => setCount(count)}
                  className={cn(
                    'rounded-xl py-3 text-lg font-black transition',
                    config.playerCount === count
                      ? 'dz-btn-accent shadow-dz-pop'
                      : 'text-cream-200/75 hover:bg-cream-100/10 hover:text-cream-50',
                  )}
                >
                  <span className="dz-ltr">{count}</span>
                </button>
              ))}
            </div>

            <h2 className="mb-4 mt-7 text-base font-black text-cream-50">{t.setupNamesLabel}</h2>
            <ul className="space-y-4">
              {players.map((player, i) => {
                const hero = getCharacterById(player.characterId ?? 'fares-alger');
                return (
                  <li key={player.id} className="rounded-2xl border border-cream-100/10 bg-night-900/60 px-4 py-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2" style={{ borderColor: colorHex(player.color) }}>
                        <CharacterArt character={hero} />
                      </span>
                      <TokenDot color={player.color} className="h-7 w-7 shrink-0" />
                      <div className="min-w-40 flex-1">
                        <label htmlFor={`player-${player.color}`} className="sr-only">
                          {t.playerNamePlaceholder} {i + 1} — {t[COLOR_LABEL[player.color]]}
                        </label>
                        <input
                          id={`player-${player.color}`}
                          type="text"
                          value={player.name}
                          maxLength={24}
                          onChange={(e) => patchSeat(i, { name: e.target.value })}
                          onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })}
                          placeholder={t.playerNamePlaceholder}
                          className="w-full rounded-xl border border-cream-100/15 bg-night-950/70 px-3.5 py-2.5 text-base font-bold text-cream-50 placeholder:text-cream-200/40 focus:border-[var(--theme-accent)]"
                        />
                      </div>
                      <span className="text-sm font-extrabold" style={{ color: colorHex(player.color) }}>
                        {t[COLOR_LABEL[player.color]]}
                      </span>
                    </div>

                    <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="mb-1.5 text-xs font-black tracking-wide text-cream-200/60">{t.setupKindLabel}</p>
                        <div className="grid grid-cols-2 gap-1 rounded-xl bg-night-950/60 p-1" role="radiogroup" aria-label={t.setupKindLabel}>
                          {(['human', 'ai'] as SeatKind[]).map((kind) => (
                            <button
                              key={kind}
                              type="button"
                              role="radio"
                              aria-checked={player.kind === kind}
                              onClick={() => patchSeat(i, { kind })}
                              className={cn(
                                'inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[13px] font-extrabold transition',
                                player.kind === kind
                                  ? 'dz-btn-primary text-white'
                                  : 'text-cream-200/70 hover:bg-cream-100/10 hover:text-cream-50',
                              )}
                            >
                              <Icon name={kind === 'ai' ? 'cpu' : 'user'} className="h-4 w-4" />
                              {kind === 'ai' ? t.aiLabel : t.humanLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label htmlFor={`hero-${player.color}`} className="mb-1.5 block text-xs font-black tracking-wide text-cream-200/60">
                          {t.seatCharacterLabel}
                        </label>
                        <select
                          id={`hero-${player.color}`}
                          value={player.characterId ?? hero.id}
                          onChange={(e) => patchSeat(i, { characterId: e.target.value })}
                          className={selectCls}
                        >
                          {CHARACTERS.map((c) => {
                            const locked = !unlockedIds.includes(c.id);
                            return (
                              <option key={c.id} value={c.id} disabled={locked} className="bg-night-900 text-cream-50">
                                {c.name[lang]}{locked ? ` — ${t.lockedBadge}` : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {player.kind === 'ai' ? (
                      <div className="mt-3">
                        <p className="mb-1.5 text-xs font-black tracking-wide text-cream-200/60">{t.aiDifficultyLabel}</p>
                        <div className="grid grid-cols-3 gap-1 rounded-xl bg-night-950/60 p-1" role="radiogroup" aria-label={t.aiDifficultyLabel}>
                          {DIFFICULTIES.map((d) => (
                            <button
                              key={d}
                              type="button"
                              role="radio"
                              aria-checked={(player.aiDifficulty ?? 'medium') === d}
                              onClick={() => patchSeat(i, { aiDifficulty: d })}
                              className={cn(
                                'rounded-lg px-2 py-2 text-[13px] font-extrabold transition',
                                (player.aiDifficulty ?? 'medium') === d
                                  ? 'dz-btn-accent'
                                  : 'text-cream-200/70 hover:bg-cream-100/10 hover:text-cream-50',
                              )}
                            >
                              {difficultyLabel(d)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <p className="mt-5 flex items-start gap-2 text-sm leading-relaxed text-cream-200/70">
              <Icon name="sparkles" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--theme-accent)]" />
              {t.setupNote}
            </p>
          </Panel>

          <div className="flex flex-wrap items-center gap-3">
            <GhostButton
              onClick={() => {
                onConfigChange(effectiveConfig);
                flashSaved();
              }}
            >
              <Icon name="save" className="h-5 w-5" />
              {t.setupSave}
            </GhostButton>
            {savedFlash ? (
              <span className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-300" role="status">
                <Icon name="check" className="h-4 w-4" />
                {t.setupSaved}
              </span>
            ) : null}
          </div>

          {players.some((pl) => pl.kind === 'ai') ? (
            <Panel className="border-gold-400/25 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-black text-cream-100">
                  <Icon name="star" className="h-4 w-4 text-gold-400" />
                  {t.stakeLabel}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-400/15 px-3 py-1 text-sm font-black text-gold-300">
                  {t.myCoinsLabel}: <span className="dz-ltr">{wallet.toLocaleString()}</span>
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {STAKE_OPTIONS.map((amt) => {
                  const active = (config.stake ?? 0) === amt;
                  const unaffordable = amt > 0 && wallet > 0 && amt > wallet;
                  return (
                    <button
                      key={amt}
                      type="button"
                      disabled={unaffordable}
                      aria-pressed={active}
                      onClick={() => onConfigChange({ ...config, stake: amt })}
                      className={cn(
                        'rounded-full px-4 py-2 text-sm font-black transition disabled:cursor-not-allowed disabled:opacity-40',
                        active
                          ? 'bg-gradient-to-b from-gold-300 to-gold-500 text-night-900 shadow-dz-pop'
                          : 'border border-cream-100/20 bg-cream-100/5 text-cream-100 hover:bg-cream-100/10',
                      )}
                    >
                      {amt === 0 ? t.stakeFree : `${amt} ${t.coinsLabel}`}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs font-bold leading-relaxed text-cream-200/60">{t.stakeHint}</p>
            </Panel>
          ) : null}

          <Panel className="border-[var(--theme-line)] p-6">
            <div className="flex flex-wrap items-center gap-4">
              <GoldButton onClick={start} className="px-7">
                <Icon name="play" className="h-5 w-5" filled />
                {t.startMatch}
              </GoldButton>
              <p className="min-w-52 flex-1 text-sm leading-relaxed text-cream-200/75">{t.startMatchNote}</p>
            </div>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel className="p-5">
            <h2 className="mb-3 text-sm font-black text-cream-100">{t.boardPreviewLabel}</h2>
            <BoardPreview />
          </Panel>
          <Panel className="p-5">
            <h2 className="mb-3 text-sm font-black text-cream-100">{t.setupNamesLabel}</h2>
            <ul className="space-y-2.5">
              {players.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-sm font-bold text-cream-200">
                  <TokenDot color={p.color} />
                  <span className="truncate">{p.name.trim() || t.playerNamePlaceholder}</span>
                  <Badge tone="muted">{p.kind === 'ai' ? t.aiLabel : t.humanLabel}</Badge>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center gap-3 border-t border-cream-100/10 pt-4">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[var(--theme-line)]">
                <CharacterArt character={hostCharacter} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-wide text-[var(--theme-accent)]">{t.setupHostLabel}</p>
                <p className="truncate text-sm font-extrabold text-cream-50">{hostCharacter.name[lang]}</p>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

type GameCharacterLike = ReturnType<typeof getCharacterById>;
