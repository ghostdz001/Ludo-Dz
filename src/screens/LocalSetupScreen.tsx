import { useEffect, useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import {
  PLAYER_COLOR_ORDER,
  type Lang,
  type LocalMatchConfig,
  type PlayerColor,
  type ScreenId,
} from '../lib/types';
import { getCharacterById, type GameCharacter } from '../data/characters';
import { CharacterArt } from '../components/CharacterArt';
import { Icon } from '../components/Icon';
import { BoardPreview } from '../components/BoardPreview';
import { Badge, GhostButton, Panel, ScreenHeader, TokenDot, colorHex } from '../components/ui';
import { cn } from '../lib/cn';

const COUNTS = [2, 3, 4] as const;
const COLOR_LABEL: Record<PlayerColor, keyof Translations> = {
  green: 'colorGreen',
  red: 'colorRed',
  blue: 'colorBlue',
  yellow: 'colorYellow',
};

export function LocalSetupScreen({
  t,
  lang = 'ar',
  hostCharacter = getCharacterById('fares-alger'),
  config,
  onConfigChange,
  onNavigate,
}: {
  t: Translations;
  lang?: Lang;
  hostCharacter?: GameCharacter;
  config: LocalMatchConfig;
  onConfigChange: (c: LocalMatchConfig) => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const [savedFlash, setSavedFlash] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flashSaved = () => {
    setSavedFlash(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSavedFlash(false), 2600);
  };

  const setCount = (count: (typeof COUNTS)[number]) => {
    const byColor = new Map(config.players.map((p) => [p.color, p]));
    const players = PLAYER_COLOR_ORDER.slice(0, count).map((color, i) => {
      const existing = byColor.get(color);
      return {
        id: `p-${color}`,
        color,
        name: existing?.name?.trim() ? existing.name : `${t.playerNamePlaceholder} ${i + 1}`,
        kind: 'human' as const,
      };
    });
    onConfigChange({ playerCount: count, players });
  };

  const setName = (color: PlayerColor, name: string) => {
    onConfigChange({
      ...config,
      players: config.players.map((p) => (p.color === color ? { ...p, name } : p)),
    });
  };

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
                      ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop'
                      : 'text-cream-200/75 hover:bg-cream-100/10 hover:text-cream-50',
                  )}
                >
                  <span className="dz-ltr">{count}</span>
                </button>
              ))}
            </div>

            <h2 className="mb-4 mt-7 text-base font-black text-cream-50">{t.setupNamesLabel}</h2>
            <ul className="space-y-3">
              {config.players.map((player, i) => (
                <li
                  key={player.id}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-cream-100/10 bg-night-900/60 px-4 py-3.5"
                >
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
                      onChange={(e) => setName(player.color, e.target.value)}
                      placeholder={t.playerNamePlaceholder}
                      className="w-full rounded-xl border border-cream-100/15 bg-night-950/70 px-3.5 py-2.5 font-bold text-cream-50 placeholder:text-cream-200/40 focus:border-gold-400"
                    />
                  </div>
                  <span className="text-sm font-extrabold" style={{ color: colorHex(player.color) }}>
                    {t[COLOR_LABEL[player.color]]}
                  </span>
                  <Badge tone="muted">
                    <Icon name="users" className="h-3.5 w-3.5" />
                    {t.setupHuman}
                  </Badge>
                </li>
              ))}
            </ul>

            <p className="mt-5 flex items-start gap-2 text-sm leading-relaxed text-cream-200/70">
              <Icon name="sparkles" className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />
              {t.setupNote}
            </p>
          </Panel>

          <div className="flex flex-wrap items-center gap-3">
            <GhostButton
              onClick={() => {
                onConfigChange(config); // persist current state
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

          {/* Honest Phase-2 gate: the match engine does not exist yet */}
          <Panel className="border-dashed border-gold-400/40 p-6">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled
                aria-disabled="true"
                title={t.setupStartNote}
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-2xl bg-night-800 px-6 py-3.5 font-black text-cream-200/50"
              >
                <Icon name="lock" className="h-5 w-5" />
                {t.setupStartSoon}
              </button>
              <p className="min-w-52 flex-1 text-sm leading-relaxed text-cream-200/75">{t.setupStartNote}</p>
            </div>
          </Panel>
        </div>

        {/* Summary + board */}
        <div className="space-y-5">
          <Panel className="p-5">
            <h2 className="mb-3 text-sm font-black text-cream-100">{t.boardPreviewLabel}</h2>
            <BoardPreview />
          </Panel>
          <Panel className="p-5">
            <h2 className="mb-3 text-sm font-black text-cream-100">{t.setupNamesLabel}</h2>
            <ul className="space-y-2.5">
              {config.players.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-sm font-bold text-cream-200">
                  <TokenDot color={p.color} />
                  <span className="truncate">{p.name.trim() || t.playerNamePlaceholder}</span>
                </li>
              ))}
            </ul>
            {/* Phase 2: device host hero */}
            <div className="mt-4 flex items-center gap-3 border-t border-cream-100/10 pt-4">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[var(--theme-line)]">
                <CharacterArt character={hostCharacter} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black tracking-wide text-[var(--theme-accent)]">{t.setupHostLabel}</p>
                <p className="truncate text-sm font-extrabold text-cream-50">{hostCharacter.name[lang]}</p>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
