import type { Translations } from '../i18n/translations';
import type { ScreenId } from '../lib/types';
import { BoardPreview } from '../components/BoardPreview';
import { Icon } from '../components/Icon';
import { Panel, ScreenHeader } from '../components/ui';

export function HowToPlayScreen({
  t,
  onNavigate,
}: {
  t: Translations;
  onNavigate: (s: ScreenId) => void;
}) {
  const steps = [
    { title: t.step1Title, desc: t.step1Desc, icon: 'dice' as const },
    { title: t.step2Title, desc: t.step2Desc, icon: 'sparkles' as const },
    { title: t.step3Title, desc: t.step3Desc, icon: 'target' as const },
    { title: t.step4Title, desc: t.step4Desc, icon: 'star' as const },
    { title: t.step5Title, desc: t.step5Desc, icon: 'home' as const },
    { title: t.step6Title, desc: t.step6Desc, icon: 'trophy' as const },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <ScreenHeader
        title={t.howtoTitle}
        subtitle={t.howtoSubtitle}
        icon={<Icon name="book" className="h-7 w-7" />}
        onBack={() => onNavigate('home')}
        backLabel={t.back}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <ol className="grid gap-4 sm:grid-cols-2">
          {steps.map((step, i) => (
            <li key={step.title} className="animate-fade-up" style={{ animationDelay: `${i * 70}ms` }}>
              <Panel className="h-full p-5 transition hover:border-gold-400/30">
                <div className="mb-3 flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-dz-500/25 text-emerald-300">
                    <Icon name={step.icon} className="h-5 w-5" />
                  </span>
                  <span className="dz-ltr grid h-9 w-9 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 text-sm font-black text-night-900">
                    {i + 1}
                  </span>
                </div>
                <h2 className="font-black text-cream-50">{step.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-cream-200/78">{step.desc}</p>
              </Panel>
            </li>
          ))}
        </ol>

        <Panel className="h-fit p-5 lg:sticky lg:top-24">
          <h2 className="mb-3 text-sm font-black text-cream-100">{t.boardPreviewLabel}</h2>
          <BoardPreview />
          <p className="mt-3 text-center text-[13px] font-semibold leading-relaxed text-cream-200/70">
            {t.boardPreviewNote}
          </p>
        </Panel>
      </div>
    </div>
  );
}
