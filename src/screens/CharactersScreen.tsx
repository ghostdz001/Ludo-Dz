import { useEffect, useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import {
  CHARACTERS,
  RARITY_ORDER,
  ACCESSORY_NAMES,
  getCharacterById,
  type GameCharacter,
  type Rarity,
} from '../data/characters';
import { getEnvironment } from '../data/environments';
import type { Lang, ScreenId } from '../lib/types';
import { CharacterArt } from '../components/CharacterArt';
import { EnvironmentArt } from '../components/EnvironmentArt';
import { Icon } from '../components/Icon';
import { Badge, GhostButton, GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

const RARITY_COLOR: Record<Rarity, string> = {
  common: '#8FCB9B',
  rare: '#6CB8E8',
  epic: '#C79BF2',
  legendary: '#FFC857',
};

function RarityBadge({ rarity, t }: { rarity: Rarity; t: Translations }) {
  const label = { common: t.rarityCommon, rare: t.rarityRare, epic: t.rarityEpic, legendary: t.rarityLegendary }[rarity];
  const c = RARITY_COLOR[rarity];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-black"
      style={{ color: c, borderColor: c + '66', backgroundColor: c + '1F' }}
    >
      <Icon name="star" className="h-3 w-3" />
      {label}
    </span>
  );
}

export function CharactersScreen({
  t,
  lang,
  selectedId,
  unlockedIds,
  onSelect,
  onPreview,
  onNavigate,
}: {
  t: Translations;
  lang: Lang;
  selectedId: string;
  unlockedIds: string[];
  onSelect: (id: string) => void;
  /** Applies a temporary theme preview (not persisted). */
  onPreview: (id: string) => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const [filter, setFilter] = useState<Rarity | 'all'>('all');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmFlash, setConfirmFlash] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!detailId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailId]);

  const visible = CHARACTERS.filter((c) => filter === 'all' || c.rarity === filter);
  const detail: GameCharacter | null = detailId ? getCharacterById(detailId) : null;
  const detailEnv = detail ? getEnvironment(detail.envId) : null;
  const detailUnlocked = detail ? unlockedIds.includes(detail.id) : false;
  const detailSelected = detail?.id === selectedId;

  const handleSelect = (id: string) => {
    onSelect(id);
    setConfirmFlash(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setConfirmFlash(false), 2800);
  };

  const filters: Array<{ id: Rarity | 'all'; label: string }> = [
    { id: 'all', label: t.filterAll },
    ...RARITY_ORDER.map((r) => ({
      id: r as Rarity | 'all',
      label: { common: t.rarityCommon, rare: t.rarityRare, epic: t.rarityEpic, legendary: t.rarityLegendary }[r],
    })),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <ScreenHeader
        title={t.charactersTitle}
        subtitle={t.charactersSubtitle}
        icon={<Icon name="sparkles" className="h-7 w-7" />}
        onBack={() => onNavigate('home')}
        backLabel={t.back}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t.charactersTitle}>
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'rounded-full border px-4 py-2 text-sm font-extrabold transition',
                filter === f.id
                  ? 'dz-btn-accent border-transparent'
                  : 'border-cream-100/15 bg-cream-100/5 text-cream-200/80 hover:bg-cream-100/10',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Badge tone="gold">
          <Icon name="check" className="h-3.5 w-3.5" />
          <span className="dz-ltr">{unlockedIds.length}/12</span>
          {t.unlockedLabel}
        </Badge>
      </div>

      {confirmFlash ? (
        <p className="dz-pop-in inline-flex items-center gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-400/10 px-4 py-2.5 text-sm font-extrabold text-emerald-200" role="status">
          <Icon name="check" className="h-4 w-4" />
          {t.selectedConfirm}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((char, i) => {
          const unlocked = unlockedIds.includes(char.id);
          const selected = char.id === selectedId;
          const env = getEnvironment(char.envId);
          return (
            <button
              key={char.id}
              type="button"
              onClick={() => setDetailId(char.id)}
              aria-label={char.name[lang]}
              className="dz-pop-in group text-start"
              style={{ animationDelay: `${Math.min(i, 11) * 45}ms` }}
            >
              <Panel
                className={cn(
                  'h-full overflow-hidden p-3 transition duration-300 group-hover:-translate-y-1',
                  selected && 'shadow-dz-glow',
                )}
              >
                <span className="relative block overflow-hidden rounded-2xl">
                  <CharacterArt character={char} className={cn('transition duration-500 group-hover:scale-[1.04]', !unlocked && 'saturate-[0.45]')} />
                  {selected ? (
                    <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-[var(--theme-accent)] px-2.5 py-1 text-xs font-black text-[var(--theme-accent-ink)] shadow">
                      <Icon name="check" className="h-3 w-3" />
                      {t.selectedBadge}
                    </span>
                  ) : null}
                  {!unlocked ? (
                    <span className="absolute inset-0 grid place-items-center bg-night-950/45">
                      <span className="grid h-12 w-12 place-items-center rounded-full border border-cream-100/30 bg-night-900/85 text-cream-100">
                        <Icon name="lock" className="h-5 w-5" />
                      </span>
                    </span>
                  ) : null}
                </span>
                <span className="mt-3 block px-1 pb-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[15px] font-black text-cream-50">{char.name[lang]}</span>
                    <RarityBadge rarity={char.rarity} t={t} />
                  </span>
                  <span className="mt-1 block truncate text-[13px] font-semibold text-cream-200/65">
                    {env.name[lang]}
                    {!unlocked ? ` · ${t.lockedBadge}` : ''}
                  </span>
                </span>
              </Panel>
            </button>
          );
        })}
      </div>

      {/* ------- Detail dialog ------- */}
      {detail && detailEnv ? (
        <div className="dz-safe-bottom fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={detail.name[lang]}>
          <button
            type="button"
            aria-label={t.closeLabel}
            onClick={() => setDetailId(null)}
            className="absolute inset-0 bg-night-950/75 backdrop-blur-sm"
          />
          <div className="dz-surface dz-pop-in dz-scroll relative max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border p-5 shadow-dz-card sm:p-7">
            <button
              type="button"
              onClick={() => setDetailId(null)}
              aria-label={t.closeLabel}
              className="absolute end-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-cream-100/20 bg-night-900/80 text-cream-100 transition hover:bg-night-800"
            >
              <Icon name="chev" className="h-5 w-5 rotate-90" />
            </button>

            <div className="grid gap-6 sm:grid-cols-[240px_1fr]">
              <div>
                <CharacterArt character={detail} className={cn('mx-auto max-w-60', !detailUnlocked && 'saturate-[0.5]')} />
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <RarityBadge rarity={detail.rarity} t={t} />
                  {detailSelected ? <Badge tone="gold">{t.selectedBadge}</Badge> : null}
                  {!detailUnlocked ? <Badge tone="muted"><Icon name="lock" className="h-3 w-3" />{t.lockedBadge}</Badge> : null}
                </div>
              </div>

              <div>
                <h2 className="pe-12 text-3xl font-black text-cream-50">{detail.name[lang]}</h2>
                <p className="mt-1 text-sm font-bold text-[var(--theme-accent)]">
                  {detailEnv.name[lang]} · {detail.wilayaLabel[lang]}
                </p>
                <p className="mt-3 leading-relaxed text-cream-200/85">{detail.desc[lang]}</p>

                <dl className="mt-4 space-y-2.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-32 shrink-0 font-extrabold text-cream-200/70">{t.personalityLabel}</dt>
                    <dd className="font-bold text-cream-100">{detail.personality[lang]}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-32 shrink-0 font-extrabold text-cream-200/70">{t.accessoryLabel}</dt>
                    <dd className="font-bold text-cream-100">{ACCESSORY_NAMES[detail.accessory][lang]}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="w-32 shrink-0 font-extrabold text-cream-200/70">{t.paletteLabel}</dt>
                    <dd className="flex gap-1.5" aria-hidden="true">
                      {[detail.ui.primary, detail.ui.accent, detail.palette.garment, detail.palette.secondary, detail.ui.surface].map((hex, idx) => (
                        <span key={idx} className="h-6 w-6 rounded-full border border-white/40 shadow" style={{ backgroundColor: hex }} />
                      ))}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 overflow-hidden rounded-2xl border border-cream-100/12">
                  <div className="h-28">
                    <EnvironmentArt envId={detail.envId} />
                  </div>
                  <p className="bg-night-950/60 px-4 py-2.5 text-[13px] font-semibold leading-relaxed text-cream-200/80">
                    <span className="font-black text-cream-100">{t.environmentLabel}: </span>
                    {detailEnv.desc[lang]}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-cream-100/10 pt-5">
              {detailUnlocked ? (
                <GoldButton onClick={() => handleSelect(detail.id)} disabled={detailSelected} className="flex-1 sm:flex-none">
                  <Icon name="check" className="h-5 w-5" />
                  {detailSelected ? t.alreadySelected : t.selectCharacter}
                </GoldButton>
              ) : (
                <span className="inline-flex flex-1 items-center gap-2 rounded-2xl border border-cream-100/15 bg-night-800/80 px-4 py-3 text-sm font-bold text-cream-200/75 sm:flex-none">
                  <Icon name="lock" className="h-4 w-4 shrink-0 text-gold-400" />
                  {t.unlockByWilaya} — <span className="font-black text-cream-50">{detail.wilayaLabel[lang]}</span>
                </span>
              )}
              <GhostButton
                onClick={() => {
                  onPreview(detail.id);
                  setDetailId(null);
                }}
              >
                <Icon name="sparkles" className="h-5 w-5" />
                {t.previewTheme}
              </GhostButton>
              {!detailUnlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    setDetailId(null);
                    onNavigate('profile');
                  }}
                  className="text-sm font-extrabold text-[var(--theme-accent)] underline-offset-4 hover:underline"
                >
                  {t.navProfile}
                </button>
              ) : null}
            </div>
            <p className="mt-3 text-[13px] font-semibold text-cream-200/55">{t.previewNote}</p>
            {confirmFlash && detailSelected ? (
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-300" role="status">
                <Icon name="check" className="h-4 w-4" /> {t.selectedConfirm}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
