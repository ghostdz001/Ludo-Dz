import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import type { ScreenId } from '../lib/types';
import type { Translations } from '../i18n/translations';
import { BrandWordmark, DzFlagStrip } from './BrandLogo';
import { Icon, type IconName } from './Icon';
import { TokenDot } from './ui';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: IconName;
}

function navItems(t: Translations): NavItem[] {
  return [
    { id: 'home', label: t.navHome, icon: 'home' },
    { id: 'modes', label: t.navModes, icon: 'play' },
    { id: 'characters', label: t.navCharacters, icon: 'sparkles' },
    { id: 'howto', label: t.navHowto, icon: 'book' },
    { id: 'profile', label: t.navProfile, icon: 'user' },
    { id: 'leaderboard', label: t.navLeaderboard, icon: 'trophy' },
    { id: 'shop', label: t.navShop, icon: 'bag' },
    { id: 'settings', label: t.navSettings, icon: 'gear' },
  ];
}

function initials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'DZ';
  return trimmed.slice(0, 2).toUpperCase();
}

export function Layout({
  screen,
  onNavigate,
  t,
  profileName,
  profileColor,
  patternClass = 'dz-pattern-algiers',
  previewLabel,
  onExitPreview,
  children,
}: {
  screen: ScreenId;
  onNavigate: (s: ScreenId) => void;
  t: Translations;
  profileName: string;
  profileColor: string;
  /** Phase 2: environment pattern class of the active theme. */
  patternClass?: string;
  /** Phase 2: when set, a theme-preview banner is shown above the content. */
  previewLabel?: string | null;
  onExitPreview?: () => void;
  children: ReactNode;
}) {
  const items = navItems(t);
  const go = (s: ScreenId) => {
    onNavigate(s);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={cn('dz-backdrop min-h-dvh', screen === 'game' && 'ludo-in-game')}>
      <div className="dz-dotgrid pointer-events-none fixed inset-0" aria-hidden="true" />
      <div
        key={patternClass}
        className={cn('animate-fade-up pointer-events-none fixed inset-0 opacity-60', patternClass)}
        aria-hidden="true"
      />

      <div className="relative mx-auto flex w-full max-w-7xl">
        {/* ---------- Desktop sidebar ---------- */}
        <aside className="dz-bar ludo-app-aside sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-6 border-e border-cream-100/10 px-5 py-6 backdrop-blur md:flex">
          <button type="button" onClick={() => go('home')} className="text-start" aria-label={t.brandSub}>
            <BrandWordmark t={t} />
          </button>
          <DzFlagStrip />

          <nav className="flex flex-col gap-1.5" aria-label={t.brandName}>
            {items.map((item) => {
              const active = screen === item.id || (item.id === 'modes' && screen === 'setup');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl px-4 py-3 text-start text-[15px] font-bold transition',
                    active
                      ? 'dz-nav-active text-white shadow-dz-pop'
                      : 'text-cream-200/85 hover:bg-cream-100/10 hover:text-cream-50',
                  )}
                >
                  <Icon name={item.icon} className="h-5 w-5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-4">
            <button
              type="button"
              onClick={() => go('profile')}
              className="flex w-full items-center gap-3 rounded-2xl border border-cream-100/10 bg-night-850 px-4 py-3 text-start transition hover:bg-night-800"
            >
              <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 text-sm font-black text-night-900">
                {initials(profileName)}
                <TokenDot color={profileColor} className="absolute -bottom-0.5 -end-0.5 h-4 w-4 border-night-900" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold text-cream-50">
                  {profileName.trim() || t.navProfile}
                </span>
                <span className="dz-ltr block text-xs font-bold tracking-[0.25em] text-gold-400">{t.brandSub}</span>
              </span>
            </button>
            <p className="px-1 text-xs leading-relaxed text-cream-200/50">{t.footerNote}</p>
          </div>
        </aside>

        {/* ---------- Main column ---------- */}
        <div className="min-w-0 flex-1">
          {/* Mobile top bar */}
          <header className="dz-bar ludo-app-mobileheader sticky top-0 z-30 flex items-center justify-between gap-3 dz-safe-top border-b border-cream-100/10 px-4 pb-3 backdrop-blur md:hidden">
            <button type="button" onClick={() => go('home')} aria-label={t.brandSub} className="text-start">
              <BrandWordmark t={t} compact />
            </button>
            <button
              type="button"
              onClick={() => go('profile')}
              className="relative grid h-10 w-10 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 text-xs font-black text-night-900"
              aria-label={t.navProfile}
            >
              {initials(profileName)}
              <TokenDot color={profileColor} className="absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 border-night-900" />
            </button>
          </header>

          {previewLabel ? (
            <div className="dz-pop-in mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--theme-line)] bg-[var(--theme-surface2)] px-4 py-3 sm:mx-6 md:mx-10" role="status">
              <p className="flex items-center gap-2 text-sm font-extrabold text-cream-50">
                <Icon name="sparkles" className="h-4 w-4 text-[var(--theme-accent)]" />
                {previewLabel}
              </p>
              <button
                type="button"
                onClick={onExitPreview}
                className="dz-btn-accent rounded-xl px-4 py-2 text-sm font-black transition hover:brightness-105 active:scale-[0.98]"
              >
                {t.exitPreview}
              </button>
            </div>
          ) : null}
          <main className="ludo-app-main px-4 pb-28 pt-6 sm:px-6 md:px-10 md:pb-16 md:pt-10">{children}</main>
        </div>
      </div>

      {/* ---------- Mobile bottom navigation ---------- */}
      <nav
        className="dz-bar ludo-app-bottomnav fixed inset-x-0 bottom-0 z-40 border-t border-cream-100/10 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label={t.brandName}
      >
        <DzFlagStrip className="h-1 rounded-none opacity-80" />
        <div className="grid grid-cols-6">
          {items.map((item) => {
            const active = screen === item.id || (item.id === 'modes' && screen === 'setup');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-1 px-1 py-2.5 text-xs font-bold transition',
                  active ? 'text-[var(--theme-accent)]' : 'text-cream-200/70 hover:text-cream-50',
                )}
              >
                <span className={cn('grid h-9 w-12 place-items-center rounded-xl', active && 'bg-[var(--theme-primary)]/25')}>
                  <Icon name={item.icon} className="h-5 w-5" />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
