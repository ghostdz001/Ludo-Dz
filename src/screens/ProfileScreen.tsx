import { useEffect, useState } from 'react';
import type { Translations } from '../i18n/translations';
import { WILAYAS } from '../data/wilayas';
import { DEFAULT_STATS, PLAYER_COLOR_ORDER, type Lang, type MatchStats, type PlayerColor, type PlayerProfile, type ScreenId } from '../lib/types';
import { getCharacterById, type GameCharacter } from '../data/characters';
import { getEnvironment } from '../data/environments';
import { CharacterArt } from '../components/CharacterArt';
import { Icon } from '../components/Icon';
import { GoldButton, Panel, ScreenHeader, TokenDot, colorHex } from '../components/ui';
import { cn } from '../lib/cn';
import { ACHIEVEMENTS, ACHIEVEMENT_METRIC_LABEL_KEYS, achievementProgress } from '../lib/achievements';

const COLOR_LABEL: Record<PlayerColor, keyof Translations> = {
  green: 'colorGreen',
  red: 'colorRed',
  blue: 'colorBlue',
  yellow: 'colorYellow',
};

function formatMs(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function initials(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 2).toUpperCase() : 'DZ';
}

const inputCls =
  'w-full rounded-2xl border border-cream-100/15 bg-night-950/70 px-4 py-3 text-base font-bold text-cream-50 placeholder:text-cream-200/40 focus:border-gold-400';

export function ProfileScreen({
  t,
  lang = 'ar',
  character = getCharacterById('fares-alger'),
  stats = DEFAULT_STATS,
  achievements = [],
  profile,
  onSave,
  onNavigate,
}: {
  t: Translations;
  lang?: Lang;
  character?: GameCharacter;
  stats?: MatchStats;
  achievements?: string[];
  profile: PlayerProfile;
  onSave: (p: PlayerProfile) => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const [draft, setDraft] = useState<PlayerProfile>(profile);
  const [savedFlash, setSavedFlash] = useState(false);

  // Keep the form in sync when local data is reset from Settings.
  useEffect(() => setDraft(profile), [profile]);

  const save = () => {
    onSave({ ...draft, name: draft.name.trim() });
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2600);
  };

  const statRows = [
    { label: t.statMatches, value: stats.matches, icon: 'play' as const },
    { label: t.statWins, value: stats.wins, icon: 'trophy' as const },
    { label: t.statPoints, value: stats.points, icon: 'star' as const },
    { label: t.statCaptures, value: stats.captures ?? 0, icon: 'target' as const },
    {
      label: t.statWinRate,
      value: `${stats.matches > 0 ? Math.round((stats.wins / stats.matches) * 100) : 0}%`,
      icon: 'chev' as const,
    },
    { label: t.statBestStreak, value: stats.bestStreak ?? 0, icon: 'sparkles' as const },
    {
      label: t.statFastestWin,
      value: stats.fastestWinMs ? formatMs(stats.fastestWinMs) : '—',
      icon: 'download' as const,
    },
  ];

  const unlockedSet = new Set(achievements);
  const unlockedCount = ACHIEVEMENTS.filter((d) => unlockedSet.has(d.id)).length;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <ScreenHeader
        title={t.profileTitle}
        subtitle={t.profileSubtitle}
        icon={<Icon name="user" className="h-7 w-7" />}
        onBack={() => onNavigate('home')}
        backLabel={t.back}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Panel className="animate-fade-up p-6">
          <div className="mb-6 flex items-center gap-4">
            <span className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 text-xl font-black text-night-900 shadow-dz-glow">
              {initials(draft.name)}
              <TokenDot color={draft.favoriteColor} className="absolute -bottom-1 -end-1 h-6 w-6 border-night-900" />
            </span>
            <div>
              <p className="text-lg font-black text-cream-50">{draft.name.trim() || t.profileTitle}</p>
              <p className="text-sm font-semibold text-cream-200/70">
                {draft.wilaya} · {t[COLOR_LABEL[draft.favoriteColor]]}
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <label htmlFor="profile-name" className="mb-2 block text-sm font-extrabold text-cream-100">
                {t.profileNameLabel}
              </label>
              <input
                id="profile-name"
                type="text"
                value={draft.name}
                maxLength={32}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })}
                placeholder={t.profileNamePlaceholder}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="profile-wilaya" className="mb-2 block text-sm font-extrabold text-cream-100">
                {t.profileWilayaLabel}
              </label>
              <select
                id="profile-wilaya"
                value={draft.wilaya}
                onChange={(e) => setDraft({ ...draft, wilaya: e.target.value })}
                className={cn(inputCls, 'appearance-none')}
              >
                {WILAYAS.map((w) => (
                  <option key={w} value={w} className="bg-night-900 text-cream-50">
                    {w}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs font-semibold text-cream-200/50">
                <span className="dz-ltr">58</span> {t.profileWilayaLabel}
              </p>
            </div>

            <fieldset>
              <legend className="mb-2.5 text-sm font-extrabold text-cream-100">{t.profileColorLabel}</legend>
              <div className="flex flex-wrap gap-3" role="radiogroup" aria-label={t.profileColorLabel}>
                {PLAYER_COLOR_ORDER.map((color) => {
                  const selected = draft.favoriteColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={t[COLOR_LABEL[color]]}
                      onClick={() => setDraft({ ...draft, favoriteColor: color })}
                      className={cn(
                        'flex flex-col items-center gap-1.5 rounded-2xl border px-4 py-3 transition',
                        selected
                          ? 'border-gold-400 bg-gold-400/10 shadow-dz-glow'
                          : 'border-cream-100/12 bg-night-900/60 hover:border-cream-100/30',
                      )}
                    >
                      <TokenDot color={color} className="h-8 w-8" />
                      <span className="text-xs font-extrabold" style={{ color: colorHex(color) }}>
                        {t[COLOR_LABEL[color]]}
                      </span>
                      {selected ? <Icon name="check" className="h-3.5 w-3.5 text-gold-400" /> : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <GoldButton onClick={save}>
              <Icon name="save" className="h-5 w-5" />
              {t.profileSave}
            </GoldButton>
            {savedFlash ? (
              <span className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-300" role="status">
                <Icon name="check" className="h-4 w-4" />
                {t.profileSaved}
              </span>
            ) : null}
          </div>
        </Panel>

        <Panel className="animate-fade-up h-fit p-6">
          <h2 className="mb-4 flex items-center gap-2 font-black text-cream-50">
            <Icon name="trophy" className="h-5 w-5 text-gold-400" />
            {t.statsTitle}
          </h2>
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-3">
            {statRows.map((s) => (
              <div key={s.label} className="rounded-2xl border border-cream-100/10 bg-night-900/70 px-2 py-4">
                <Icon name={s.icon} className="mx-auto h-5 w-5 text-gold-400" />
                <p className="mt-1.5 text-2xl font-black text-cream-50">
                  <span className="dz-ltr">{s.value}</span>
                </p>
                <p className="text-xs font-bold text-cream-200/65">{s.label}</p>
              </div>
            ))}
          </div>
          {stats.matches === 0 ? (
            <p className="mt-4 text-sm leading-relaxed text-cream-200/70">{t.statsEmptyNote}</p>
          ) : null}

          {/* Phase 2: selected character presented on the profile */}
          <div className="mt-5 flex items-center gap-3 border-t border-cream-100/10 pt-5">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[var(--theme-line)] shadow-dz-pop">
              <CharacterArt character={character} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black tracking-wide text-[var(--theme-accent)]">{t.currentCharacterTitle}</p>
              <p className="truncate font-black text-cream-50">{character.name[lang]}</p>
              <p className="truncate text-[13px] font-semibold text-cream-200/65">
                {getEnvironment(character.envId).name[lang]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('characters')}
              className="shrink-0 rounded-xl border border-cream-100/20 bg-cream-100/5 px-3.5 py-2 text-[13px] font-extrabold text-cream-100 transition hover:bg-cream-100/10"
            >
              {t.changeCharacter}
            </button>
          </div>
        </Panel>

        {/* Phase 3.6: achievements */}
        <Panel className="animate-fade-up h-fit p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-black text-cream-50">
              <Icon name="trophy" className="h-5 w-5 text-gold-400" />
              {t.achievementsTitle}
            </h2>
            <span className="rounded-full border border-cream-100/12 bg-night-950/40 px-3 py-1 text-xs font-black text-cream-200/80">
              {t.achievementsProgress
                .replace('{done}', String(unlockedCount))
                .replace('{total}', String(ACHIEVEMENTS.length))}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {ACHIEVEMENTS.map((def) => {
              const unlocked = unlockedSet.has(def.id);
              const progress = achievementProgress(def, stats);
              return (
                <div
                  key={def.id}
                  className={cn(
                    'rounded-2xl border p-3.5 text-center',
                    unlocked
                      ? 'border-gold-400/45 bg-gold-400/10'
                      : 'border-cream-100/10 bg-night-900/70',
                  )}
                >
                  <span
                    className={cn(
                      'mx-auto grid h-11 w-11 place-items-center rounded-full',
                      unlocked
                        ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop'
                        : 'bg-cream-100/10 text-cream-200/45',
                    )}
                  >
                    <Icon name={unlocked ? def.icon : 'lock'} className="h-5 w-5" />
                  </span>
                  <p className={cn('mt-2 text-sm font-black', unlocked ? 'text-cream-50' : 'text-cream-200/70')}>
                    {t[def.titleKey]}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-cream-200/60">{t[def.descKey]}</p>
                  {!unlocked && progress && def.metric !== 'fastestWinMs' ? (
                    <p className="mt-1.5 text-[11px] font-bold text-cream-200/50">
                      {t[ACHIEVEMENT_METRIC_LABEL_KEYS[def.metric]]}:{' '}
                      <span className="dz-ltr">{progress.current}/{progress.target}</span>
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
