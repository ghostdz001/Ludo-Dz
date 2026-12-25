import type { Translations } from '../i18n/translations';
import { getModes } from '../lib/modes';
import type { Lang, ScreenId } from '../lib/types';
import { getCharacterById, type GameCharacter } from '../data/characters';
import { getEnvironment } from '../data/environments';
import { BoardPreview } from '../components/BoardPreview';
import { CharacterArt } from '../components/CharacterArt';
import { EnvironmentArt } from '../components/EnvironmentArt';
import { DzFlagStrip } from '../components/BrandLogo';
import { Icon } from '../components/Icon';
import { Badge, GoldButton, GhostButton, Panel } from '../components/ui';
import { getDailyMissions, missionValue, type DailyMissionsState } from '../lib/missions';
import { InstallAppButton } from '../components/InstallAppButton';
import { cn } from '../lib/cn';

/** Purely decorative die shown in the hero (not a game control). */
function HeroDice({ className }: { className?: string }) {
  const dots = [
    'top-[16%] start-[16%]',
    'top-[16%] end-[16%]',
    'top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2',
    'bottom-[16%] start-[16%]',
    'bottom-[16%] end-[16%]',
  ];
  return (
    <div
      className={cn('animate-dice-tumble relative rounded-[22%] shadow-dz-glow', className)}
      style={{ background: 'var(--theme-dice-bg, #FFFDF6)' }}
      aria-hidden="true"
    >
      {dots.map((pos) => (
        <span
          key={pos}
          className={`absolute h-[19%] w-[19%] rounded-full shadow-inner ${pos}`}
          style={{ background: 'var(--theme-dice-dot, #D21034)' }}
        />
      ))}
    </div>
  );
}

/**
 * App-style home screen (Phase 3.7I redesign): one focused column —
 * big logo, giant PLAY, online entry with the tournament badge, mode
 * menu rows, then board preview / character / features below. All
 * previous destinations and texts are preserved.
 */
export function HomeScreen({
  t,
  lang = 'ar',
  character = getCharacterById('fares-alger'),
  onNavigate,
  hasSavedMatch = false,
  onContinueMatch,
  daily = null,
  onClaimMission,
}: {
  t: Translations;
  lang?: Lang;
  character?: GameCharacter;
  onNavigate: (s: ScreenId) => void;
  hasSavedMatch?: boolean;
  onContinueMatch?: () => void;
  /** Phase 3.10: today's missions state (card hidden when absent). */
  daily?: DailyMissionsState | null;
  onClaimMission?: (id: string) => void;
}) {
  const modes = getModes(t);
  const features = [
    { icon: 'users' as const, title: t.featLocalTitle, desc: t.featLocalDesc },
    { icon: 'save' as const, title: t.featSavedTitle, desc: t.featSavedDesc },
    { icon: 'book' as const, title: t.featRulesTitle, desc: t.featRulesDesc },
  ];
  const chipIcons = ['users', 'sparkles', 'globe'] as const;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-7 pb-2">
      {/* ---------------- Logo hero ---------------- */}
      <section className="animate-fade-up dz-hero-glow relative rounded-[2rem] px-2 pb-4 pt-5 text-center">
        <div className="animate-float-slow pointer-events-none absolute -top-1 start-0 sm:start-4" aria-hidden="true">
          <HeroDice className="h-14 w-14 -rotate-12 sm:h-20 sm:w-20" />
        </div>
        <div
          className="animate-float-slow pointer-events-none absolute top-16 end-0 sm:end-4"
          style={{ animationDelay: '1.4s' }}
          aria-hidden="true"
        >
          <HeroDice className="h-10 w-10 rotate-12 opacity-90 sm:h-14 sm:w-14" />
        </div>

        <Badge tone="gold">
          <Icon name="sparkles" className="h-3.5 w-3.5" />
          {t.heroPhaseBadge}
        </Badge>
        <p className="mt-4 text-sm font-extrabold tracking-wide text-emerald-300">{t.heroWelcome}</p>
        <h1 className="mt-1 text-6xl font-black leading-[1.1] tracking-tight sm:text-7xl">
          <span className="bg-gradient-to-b from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent">
            {t.brandName}
          </span>
          <span className="dz-ltr mt-1.5 block text-xl font-black tracking-[0.34em] text-cream-100/90 sm:text-2xl">
            {t.heroTitle}
          </span>
        </h1>
        <DzFlagStrip className="mx-auto mt-4 w-44! opacity-80" />
        <p className="mx-auto mt-3.5 max-w-md text-[15px] leading-relaxed text-cream-200/85">{t.heroSubtitle}</p>
      </section>

      {/* ---------------- Main actions ---------------- */}
      <section className="animate-fade-up mx-auto flex w-full max-w-sm flex-col gap-3" aria-label={t.brandSub}>
        {hasSavedMatch && onContinueMatch ? (
          <GoldButton onClick={onContinueMatch} className="dz-btn-shine w-full py-4! text-lg!">
            <Icon name="play" className="h-6 w-6" filled />
            {t.continueMatch}
          </GoldButton>
        ) : null}

        <GoldButton
          onClick={() => onNavigate('modes')}
          className="dz-btn-shine w-full rounded-[1.7rem]! px-8! py-5! text-2xl! shadow-dz-glow"
        >
          <Icon name="play" className="h-7 w-7" filled />
          {t.heroCtaPlay}
        </GoldButton>

        <div className="relative mt-1.5">
          <span className="absolute -top-2.5 start-5 z-10 rotate-[-2deg] rounded-full bg-dzred-500 px-2.5 py-0.5 text-[10px] font-black text-white shadow-dz-pop">
            {t.tournamentMode}
          </span>
          <GhostButton
            onClick={() => onNavigate('online')}
            className="w-full rounded-[1.4rem]! border-dz-300/40! bg-gradient-to-b! from-dz-500/30! to-dz-600/10! px-6! py-4! text-lg! font-black hover:border-dz-300/70!"
          >
            <Icon name="globe" className="h-6 w-6 text-dz-300" />
            {t.onlineTitle}
          </GhostButton>
        </div>

        <div className="flex gap-3">
          <GhostButton onClick={() => onNavigate('howto')} className="flex-1 py-3.5!">
            <Icon name="book" className="h-5 w-5 text-gold-400" />
            {t.heroCtaRules}
          </GhostButton>
          <GhostButton onClick={() => onNavigate('shop')} className="flex-1 py-3.5!">
            <Icon name="bag" className="h-5 w-5" />
            {t.navShop}
          </GhostButton>
          <GhostButton onClick={() => onNavigate('leaderboard')} className="flex-1 py-3.5!">
            <Icon name="trophy" className="h-5 w-5 text-gold-400" />
            {t.navLeaderboard}
          </GhostButton>
        </div>
        {/* Phase 3.12: install lives on its own full-width row — the long
            label wrapped into a tall block inside the 4-button row. */}
        <InstallAppButton t={t} className="w-full py-3.5!" />
      </section>

      {/* ---------------- Daily missions (Phase 3.10) ---------------- */}
      {daily && onClaimMission ? (
        <section aria-label={t.missionsTitle} className="animate-fade-up dz-stagger-1 mx-auto w-full max-w-md">
          <Panel className="p-4">
            <div className="flex items-center gap-2">
              <Icon name="target" className="h-5 w-5 text-gold-400" />
              <h2 className="text-base font-black text-cream-50">{t.missionsTitle}</h2>
            </div>
            <p className="mt-1 text-xs font-bold text-cream-200/60">{t.missionsSub}</p>
            <ul className="mt-3 space-y-2.5">
              {getDailyMissions(daily.date).map((def) => {
                const value = missionValue(daily, def);
                const done = value >= def.target;
                const claimed = daily.claimed.includes(def.id);
                return (
                  <li key={def.id} className="rounded-2xl border border-cream-100/10 bg-night-950/45 p-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-400/15 text-gold-300">
                        <Icon name={def.icon} className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black text-cream-50">{t[def.titleKey]}</p>
                        <p className="truncate text-[11px] font-bold text-cream-200/60">
                          {t[def.descKey].replace('{target}', String(def.target))}
                        </p>
                      </div>
                      {claimed ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1.5 text-xs font-black text-emerald-300">
                          <Icon name="check" className="h-3.5 w-3.5" />
                          {t.claimedLabel}
                        </span>
                      ) : done ? (
                        <GoldButton
                          onClick={() => onClaimMission(def.id)}
                          className="shrink-0 px-3.5! py-2! text-xs!"
                        >
                          <Icon name="star" className="h-3.5 w-3.5" />
                          {t.claimLabel} +{def.reward}
                        </GoldButton>
                      ) : (
                        <span className="dz-ltr shrink-0 text-xs font-black text-cream-200/70">
                          {value}/{def.target}
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-cream-100/10">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          done ? 'bg-emerald-400' : 'bg-[var(--theme-accent)]',
                        )}
                        style={{ width: `${(value / def.target) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </section>
      ) : null}

      {/* ---------------- Feature chips ---------------- */}
      <ul className="flex flex-wrap items-center justify-center gap-2.5" aria-label={t.brandSub}>
        {['chipLocal', 'chipOffline', 'chipArabic'].map((key, i) => (
          <li
            key={key}
            className="inline-flex items-center gap-2 rounded-full border border-cream-100/12 bg-night-850/80 px-4 py-2 text-[13px] font-bold text-cream-200"
          >
            <Icon name={chipIcons[i]} className="h-4 w-4 text-gold-400" />
            {t[key as 'chipLocal' | 'chipOffline' | 'chipArabic']}
          </li>
        ))}
      </ul>

      {/* ---------------- Modes menu ---------------- */}
      <section aria-labelledby="home-modes-title" className="animate-fade-up dz-stagger-1">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <h2 id="home-modes-title" className="text-2xl font-black text-cream-50">{t.homeModesTitle}</h2>
            <p className="mt-1 text-sm text-cream-200/75">{t.homeModesSub}</p>
          </div>
          <GhostButton className="px-4! py-2.5! text-sm!" onClick={() => onNavigate('modes')}>
            {t.navModes}
            <Icon name="chev" className="h-4 w-4 rtl:-scale-x-100" />
          </GhostButton>
        </div>

        <div className="divide-y divide-cream-100/10 overflow-hidden rounded-3xl border border-cream-100/10 bg-night-850/85 shadow-dz-card">
          {modes.map((mode) => {
            const rowInner = (
              <>
                <span
                  className={cn(
                    'grid h-12 w-12 shrink-0 place-items-center rounded-2xl shadow-dz-pop transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110',
                    mode.available ? 'bg-gradient-to-b from-dz-400 to-dz-600 text-white' : 'bg-cream-100/10 text-cream-200/70',
                  )}
                >
                  <Icon name={mode.icon} className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-black text-cream-50">{mode.title}</span>
                  <span className="mt-0.5 block truncate text-[13px] leading-snug text-cream-200/70">{mode.desc}</span>
                </span>
                <Badge tone={mode.available ? 'green' : 'muted'}>
                  {!mode.available ? <Icon name="lock" className="h-3.5 w-3.5" /> : null}
                  {mode.badge}
                </Badge>
                {mode.available && mode.target ? (
                  <span className="hidden shrink-0 items-center gap-1 text-[13px] font-extrabold text-gold-400 sm:inline-flex">
                    {t.openSetup}
                    <Icon name="chev" className="h-4 w-4 rtl:-scale-x-100" />
                  </span>
                ) : null}
              </>
            );
            return mode.available && mode.target ? (
              <button
                key={mode.id}
                type="button"
                onClick={() => onNavigate(mode.target!)}
                className="group flex w-full items-center gap-3.5 px-4 py-3.5 text-start transition hover:bg-cream-100/5 active:scale-[0.99]"
              >
                {rowInner}
              </button>
            ) : (
              <div key={mode.id} className="flex w-full items-center gap-3.5 px-4 py-3.5 opacity-70">
                {rowInner}
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------------- Board preview ---------------- */}
      <section className="animate-fade-up dz-stagger-2 mx-auto w-full max-w-md" aria-label={t.boardPreviewLabel}>
        <Panel className="p-4 transition-transform duration-300 hover:rotate-[-0.4deg] sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-black text-cream-100">{t.boardPreviewLabel}</h2>
            <Badge tone="green">{t.heroPhaseBadge}</Badge>
          </div>
          <BoardPreview />
          <p className="mt-3 text-center text-[13px] font-semibold text-cream-200/70">{t.boardPreviewNote}</p>
        </Panel>
      </section>

      {/* ---------------- Current character ---------------- */}
      <Panel className="animate-fade-up dz-stagger-3 p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full shadow-dz-pop ring-2 ring-gold-400/70 transition-transform duration-300 hover:scale-105 sm:h-24 sm:w-24">
            <CharacterArt character={character} />
          </div>
          <div className="min-w-0 flex-1">
            <Badge tone="gold">
              <Icon name="sparkles" className="h-3.5 w-3.5" />
              {t.currentCharacterTitle}
            </Badge>
            <h2 className="mt-1.5 truncate text-xl font-black text-cream-50 sm:text-2xl">{character.name[lang]}</h2>
            <p className="text-[13px] font-bold text-[var(--theme-accent)]">
              {getEnvironment(character.envId).name[lang]} · {character.wilayaLabel[lang]}
            </p>
            <p className="mt-1 line-clamp-2 max-w-md text-sm leading-relaxed text-cream-200/75">{character.personality[lang]}</p>
          </div>
          <div className="relative hidden h-24 w-40 shrink-0 overflow-hidden rounded-2xl border border-cream-100/12 md:block">
            <EnvironmentArt envId={character.envId} />
          </div>
          <GoldButton onClick={() => onNavigate('characters')} className="shrink-0 py-3! max-md:hidden">
            <Icon name="sparkles" className="h-5 w-5" />
            {t.chooseCharacterCta}
          </GoldButton>
        </div>
        <GoldButton onClick={() => onNavigate('characters')} className="mt-4 w-full py-3! md:hidden">
          <Icon name="sparkles" className="h-5 w-5" />
          {t.chooseCharacterCta}
        </GoldButton>
      </Panel>

      {/* ---------------- Features ---------------- */}
      <section className="animate-fade-up dz-stagger-4 grid grid-cols-3 gap-3" aria-label={t.brandSub}>
        {features.map((f) => (
          <Panel key={f.title} className="p-3.5 text-center sm:p-4">
            <span className="mx-auto mb-2.5 grid h-11 w-11 place-items-center rounded-2xl bg-gold-400/15 text-gold-400">
              <Icon name={f.icon} className="h-5 w-5" />
            </span>
            <h3 className="text-sm font-extrabold text-cream-50">{f.title}</h3>
            <p className="mt-1 hidden text-xs leading-relaxed text-cream-200/70 sm:block sm:line-clamp-3">{f.desc}</p>
          </Panel>
        ))}
      </section>

      {/* ---------------- Phase status (slim) ---------------- */}
      <Panel className="animate-fade-up dz-stagger-5 border-gold-400/25 bg-gradient-to-l from-night-800/90 to-night-850/80 p-4">
        <div className="flex items-center gap-3.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold-400 text-night-900">
            <Icon name="check" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-black text-cream-50">{t.phase1Title}</h2>
            <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-cream-200/80">{t.phase1Desc}</p>
          </div>
          <Badge tone="gold">
            <span className="dz-ltr">PHASE 1 / 5</span>
          </Badge>
        </div>
      </Panel>

      {/* ---------------- Footer ---------------- */}
      <div className="animate-fade-up dz-stagger-5 pt-1 text-center">
        <DzFlagStrip className="mx-auto w-52! opacity-60" />
        <p className="mt-2.5 text-xs font-semibold text-cream-200/55">{t.homeFooter}</p>
      </div>
    </div>
  );
}
