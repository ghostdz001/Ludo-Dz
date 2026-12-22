import type { Translations } from '../i18n/translations';
import { getModes } from '../lib/modes';
import type { ScreenId } from '../lib/types';
import { Icon } from '../components/Icon';
import { Badge, GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

export function ModesScreen({
  t,
  onNavigate,
}: {
  t: Translations;
  onNavigate: (s: ScreenId) => void;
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
              'animate-fade-up p-6 transition sm:p-7',
              mode.available ? 'border-dz-300/35' : 'opacity-75',
            )}
          >
            <div style={{ animationDelay: `${i * 90}ms` }} className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <span
                className={cn(
                  'grid h-16 w-16 shrink-0 place-items-center rounded-3xl',
                  mode.available
                    ? 'bg-gradient-to-b from-dz-400 to-dz-600 text-white shadow-dz-pop'
                    : 'bg-cream-100/10 text-cream-200/60',
                )}
              >
                <Icon name={mode.icon} className="h-8 w-8" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-black text-cream-50">{mode.title}</h2>
                  <Badge tone={mode.available ? 'green' : 'muted'}>
                    {!mode.available ? <Icon name="lock" className="h-3.5 w-3.5" /> : <Icon name="check" className="h-3.5 w-3.5" />}
                    {mode.badge}
                  </Badge>
                </div>
                <p className="mt-1.5 leading-relaxed text-cream-200/80">{mode.desc}</p>
              </div>
              {mode.available && mode.target ? (
                <GoldButton onClick={() => onNavigate(mode.target!)} className="shrink-0">
                  <Icon name="users" className="h-5 w-5" />
                  {t.openSetup}
                </GoldButton>
              ) : (
                <span
                  className="inline-flex shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-2xl border border-cream-100/15 bg-night-800 px-5 py-3 text-sm font-bold text-cream-200/50"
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
    </div>
  );
}
