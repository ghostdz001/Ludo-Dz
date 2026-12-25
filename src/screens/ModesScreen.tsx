import type { Translations } from '../i18n/translations';
import { getModes } from '../lib/modes';
import { QUICK_PRESETS } from '../lib/ladder';
import type { ScreenId } from '../lib/types';
import { Icon } from '../components/Icon';
import { Badge, GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

export function ModesScreen({
  t,
  onNavigate,
  onQuickMatch,
}: {
  t: Translations;
  onNavigate: (s: ScreenId) => void;
  /** Phase 3.6C: launch a preset match directly (no setup detour). */
  onQuickMatch?: (presetId: string) => void;
}) {
  const modes = getModes(t);
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <ScreenHeader
        title={t.modesTitle}
        subtitle={t.modesSubtitle}
        icon={<Icon name="play" className="h-7 w-7" filled />}
        onBack={() => onNavigate('home')}
        backLabel={t.back}
      />

      <div className="grid gap-5">
        {modes.map((mode, i) => (
          <Panel
            key={mode.id}
            className={cn(
              'animate-fade-up p-5 transition sm:p-7',
              mode.available ? 'border-dz-300/35' : 'opacity-75',
            )}
          >
            <div style={{ animationDelay: `${i * 90}ms` }} className="flex flex-col gap-4">
              <div className="flex items-center gap-3 sm:gap-4">
              <span
                className={cn(
                  'grid h-14 w-14 shrink-0 place-items-center rounded-3xl sm:h-16 sm:w-16',
                  mode.available
                    ? 'bg-gradient-to-b from-dz-400 to-dz-600 text-white shadow-dz-pop'
                    : 'bg-cream-100/10 text-cream-200/60',
                )}
              >
                <Icon name={mode.icon} className="h-7 w-7 sm:h-8 sm:w-8" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-black text-cream-50 sm:text-xl">{mode.title}</h2>
                  <Badge tone={mode.available ? 'green' : 'muted'}>
                    {!mode.available ? <Icon name="lock" className="h-3.5 w-3.5" /> : <Icon name="check" className="h-3.5 w-3.5" />}
                    {mode.badge}
                  </Badge>
                </div>
              </div>
              </div>
              <p className="leading-relaxed text-cream-200/80">{mode.desc}</p>
              {mode.available && mode.target ? (
                <GoldButton onClick={() => onNavigate(mode.target!)} className="w-full sm:w-auto sm:self-end">
                  <Icon name="users" className="h-5 w-5" />
                  {mode.id === 'ladder' ? t.ladderOpen : mode.id === 'online' ? t.onlineOpen : t.openSetup}
                </GoldButton>
              ) : (
                <span
                  className="inline-flex w-full shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-2xl border border-cream-100/15 bg-night-800 px-5 py-3 text-sm font-bold text-cream-200/50 sm:w-auto sm:self-end"
                  aria-disabled="true"
                >
                  <Icon name="lock" className="h-4 w-4" />
                  {t.comingSoon}
                </span>
              )}
            </div>
          </Panel>
        ))}
      </div>

      {onQuickMatch ? (
        <section className="animate-fade-up">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-black text-cream-50">
            <Icon name="dice" className="h-6 w-6 text-gold-400" />
            {t.quickPresetsTitle}
          </h2>
          <div className="grid gap-4">
            {QUICK_PRESETS.map((preset) => (
              <Panel key={preset.id} className="flex flex-col p-5">
                <h3 className="font-black text-cream-50">{t[preset.titleKey]}</h3>
                <p className="mt-1 flex-1 text-sm leading-relaxed text-cream-200/70">{t[preset.descKey]}</p>
                <GoldButton className="mt-4 px-4 py-2.5 text-sm" onClick={() => onQuickMatch(preset.id)}>
                  <Icon name="play" className="h-4 w-4" filled />
                  {t.ladderPlay}
                </GoldButton>
              </Panel>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
