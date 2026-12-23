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
import { InstallAppButton } from '../components/InstallAppButton';
import { cn } from '../lib/cn';

/** Purely decorative die shown in the hero (not a game control). */
function HeroDice({ className }: { className?: string }) {
  const dots = [
    'top-3 start-3', 'top-3 end-3', 'top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2',
    'bottom-3 start-3', 'bottom-3 end-3',
  ];
  return (
    <div
      className={cn('animate-dice-tumble relative rounded-[1.4rem] shadow-dz-glow', className)}
      style={{ background: 'var(--theme-dice-bg, #FFFDF6)' }}
      aria-hidden="true"
    >
      {dots.map((pos) => (
        <span
          key={pos}
          className={`absolute h-3.5 w-3.5 rounded-full shadow-inner ${pos}`}
          style={{ background: 'var(--theme-dice-dot, #D21034)' }}
        />
      ))}
    </div>
  );
}

export function HomeScreen({
  t,
  lang = 'ar',
  character = getCharacterById('fares-alger'),
  onNavigate,
  hasSavedMatch = false,
  onContinueMatch,
}: {
  t: Translations;
  lang?: Lang;
  character?: GameCharacter;
  onNavigate: (s: ScreenId) => void;
  hasSavedMatch?: boolean;
  onContinueMatch?: () => void;
}) {
  const modes = getModes(t);
  const features = [
    { icon: 'users' as const, title: t.featLocalTitle, desc: t.featLocalDesc },
    { icon: 'save' as const, title: t.featSavedTitle, desc: t.featSavedDesc },
    { icon: 'book' as const, title: t.featRulesTitle, desc: t.featRulesDesc },
  ];
  const chipIcons = ['users', 'sparkles', 'globe'] as const;

  return (
    <div className="space-y-10">
      {/* ---------------- Hero ---------------- */}
      <section className="animate-fade-up grid items-center gap-8 lg:grid-cols-2">
        <div>
          <Badge tone="gold">
            <Icon name="sparkles" className="h-3.5 w-3.5" />
            {t.heroPhaseBadge}
          </Badge>
          <p className="mt-5 text-sm font-extrabold tracking-wide text-emerald-300">{t.heroWelcome}</p>
          <h1 className="mt-1 text-5xl font-black leading-[1.15] tracking-tight text-cream-50 sm:text-6xl">
            {t.brandName}
            <span className="dz-ltr mt-1 block text-2xl font-black tracking-[0.18em] text-gold-400 sm:text-3xl">
              {t.heroTitle}
            </span>
          </h1>
          <p className="mt-4 max-w-lg text-lg leading-relaxed text-cream-200/85">{t.heroSubtitle}</p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <GoldButton onClick={() => onNavigate('modes')}>
              <Icon name="play" className="h-5 w-5" filled />
              {t.heroCtaPlay}
            </GoldButton>
            <GhostButton onClick={() => onNavigate('howto')}>
              <Icon name="book" className="h-5 w-5" />
              {t.heroCtaRules}
            </GhostButton>
            <GhostButton onClick={() => onNavigate('online')}>
              <Icon name="globe" className="h-5 w-5" />
              {t.onlineTitle}
            </GhostButton>
            {hasSavedMatch && onContinueMatch ? (
              <GhostButton onClick={onContinueMatch}>
                <Icon name="play" className="h-5 w-5" filled />
                {t.continueMatch}
              </GhostButton>
            ) : null}
            <InstallAppButton t={t} />
          </div>

          <ul className="mt-8 flex flex-wrap gap-2.5" aria-label={t.brandSub}>
            {[t.chipLocal, t.chipOffline, t.chipArabic].map((chip, i) => (
              <li
                key={chip}
                className="inline-flex items-center gap-2 rounded-full border border-cream-100/12 bg-night-850/80 px-4 py-2 text-[13px] font-bold text-cream-200"
              >
                <Icon name={chipIcons[i]} className="h-4 w-4 text-gold-400" />
                {chip}
              </li>
            ))}
          </ul>
        </div>

        {/* Board preview card */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div className="animate-float-slow absolute -top-6 -end-2 z-10 sm:-end-6">
            <HeroDice className="h-20 w-20 sm:h-24 sm:w-24" />
          </div>
          <Panel className="overflow-hidden p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-black text-cream-100">{t.boardPreviewLabel}</h2>
              <Badge tone="green">{t.heroPhaseBadge}</Badge>
            </div>
            <BoardPreview />
            <p className="mt-3 text-center text-[13px] font-semibold text-cream-200/70">{t.boardPreviewNote}</p>
          </Panel>
        </div>
      </section>

      <DzFlagStrip className="opacity-70" />

      {/* ---------------- Modes preview ---------------- */}
      <section aria-labelledby="home-modes-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="home-modes-title" className="text-2xl font-black text-cream-50 sm:text-3xl">{t.homeModesTitle}</h2>
            <p className="mt-1 text-[15px] text-cream-200/75">{t.homeModesSub}</p>
          </div>
          <GhostButton className="!px-4 !py-2.5 text-sm" onClick={() => onNavigate('modes')}>
            {t.navModes}
            <Icon name="chev" className="h-4 w-4 scale-x-100 rtl:-scale-x-100" />
          </GhostButton>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {modes.map((mode) => (
            <article
              key={mode.id}
              className={cn(
                'rounded-3xl border p-5 shadow-dz-card transition',
                mode.available
                  ? 'border-dz-300/30 bg-night-850/90 hover:border-dz-300/60'
                  : 'border-cream-100/10 bg-night-900/60 opacity-80',
              )}
            >
              <div className="mb-4 flex items-center justify-between">
                <span
                  className={cn(
                    'grid h-12 w-12 place-items-center rounded-2xl',
                    mode.available ? 'bg-gradient-to-b from-dz-400 to-dz-600 text-white' : 'bg-cream-100/10 text-cream-200/70',
                  )}
                >
                  <Icon name={mode.icon} className="h-6 w-6" />
                </span>
                <Badge tone={mode.available ? 'green' : 'muted'}>
                  {!mode.available ? <Icon name="lock" className="h-3.5 w-3.5" /> : null}
                  {mode.badge}
                </Badge>
              </div>
              <h3 className="text-lg font-black text-cream-50">{mode.title}</h3>
              <p className="mt-1.5 min-h-16 text-sm leading-relaxed text-cream-200/75">{mode.desc}</p>
              {mode.available && mode.target ? (
                <button
                  type="button"
                  onClick={() => onNavigate(mode.target!)}
                  className="mt-4 inline-flex items-center gap-2 text-sm font-extrabold text-gold-400 transition hover:text-gold-500"
                >
                  <Icon name="users" className="h-4 w-4" />
                  {t.openSetup}
                  <Icon name="chev" className="h-4 w-4 rtl:-scale-x-100" />
                </button>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      {/* ---------------- Features ---------------- */}
      <section className="grid gap-4 sm:grid-cols-3" aria-label={t.brandSub}>
        {features.map((f) => (
          <Panel key={f.title} className="p-5">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-gold-400/15 text-gold-400">
              <Icon name={f.icon} className="h-5 w-5" />
            </span>
            <h3 className="font-extrabold text-cream-50">{f.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-cream-200/75">{f.desc}</p>
          </Panel>
        ))}
      </section>

      {/* ---------------- Current character (Phase 2) ---------------- */}
      <Panel className="animate-fade-up overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="h-28 w-28 shrink-0 overflow-hidden rounded-full shadow-dz-pop">
              <CharacterArt character={character} />
            </div>
            <div>
              <Badge tone="gold">
                <Icon name="sparkles" className="h-3.5 w-3.5" />
                {t.currentCharacterTitle}
              </Badge>
              <h2 className="mt-2 text-2xl font-black text-cream-50">{character.name[lang]}</h2>
              <p className="text-sm font-bold text-[var(--theme-accent)]">
                {getEnvironment(character.envId).name[lang]} · {character.wilayaLabel[lang]}
              </p>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-cream-200/75">{character.personality[lang]}</p>
            </div>
          </div>
          <div className="relative h-32 flex-1 overflow-hidden rounded-2xl border border-cream-100/12 max-md:order-3 md:min-w-52">
            <EnvironmentArt envId={character.envId} />
          </div>
          <GoldButton onClick={() => onNavigate('characters')} className="shrink-0 max-md:order-2">
            <Icon name="sparkles" className="h-5 w-5" />
            {t.chooseCharacterCta}
          </GoldButton>
        </div>
      </Panel>

      {/* ---------------- Phase 1 status ---------------- */}
      <Panel className="border-gold-400/25 bg-gradient-to-l from-night-800/90 to-night-850/80 p-6 sm:p-7">
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold-400 text-night-900">
            <Icon name="check" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-black text-cream-50">{t.phase1Title}</h2>
            <p className="mt-1.5 max-w-3xl leading-relaxed text-cream-200/80">{t.phase1Desc}</p>
          </div>
          <Badge tone="gold">
            <span className="dz-ltr">PHASE 1 / 5</span>
          </Badge>
        </div>
      </Panel>
    </div>
  );
}
