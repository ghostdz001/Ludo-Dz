import { useState } from 'react';
import type { Translations } from '../i18n/translations';
import { LADDER_STAGES } from '../lib/ladder';
import { Icon } from '../components/Icon';
import { GhostButton, GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

/**
 * Phase 3.6C — CPU ladder: six escalating stages against the AI.
 * A stage unlocks when every previous stage is cleared; progress is
 * persisted (`ludo-dz:ladder:v1`). The engine rules are untouched —
 * stages only describe seat plans fed into the normal match flow.
 */
export function LadderScreen({
  t,
  cleared,
  onStartStage,
  onReset,
  onBack,
}: {
  t: Translations;
  /** Stages cleared so far (0..LADDER_STAGES.length). */
  cleared: number;
  onStartStage: (stageIndex: number) => void;
  onReset: () => void;
  onBack: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const total = LADDER_STAGES.length;
  const done = Math.min(Math.max(cleared, 0), total);
  const allDone = done >= total;

  const difficultyLabel = (d: 'easy' | 'medium' | 'hard') =>
    d === 'easy' ? t.difficultyEasy : d === 'medium' ? t.difficultyMedium : t.difficultyHard;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <ScreenHeader
        title={t.ladderTitle}
        subtitle={t.ladderSubtitle}
        icon={<Icon name="target" className="h-7 w-7" />}
        onBack={onBack}
        backLabel={t.back}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-full border border-gold-400/40 bg-gold-400/10 px-4 py-1.5 text-sm font-black text-gold-400">
          <span className="dz-ltr">{done}/{total}</span>
          {' · '}
          {t.ladderProgress.replace('{done}', String(done)).replace('{total}', String(total))}
        </span>
        <GhostButton
          className="px-3 py-1.5 text-sm"
          onClick={() => (confirmReset ? (onReset(), setConfirmReset(false)) : setConfirmReset(true))}
        >
          <Icon name="chev" className="h-4 w-4 -rotate-180" />
          {confirmReset ? t.ladderResetConfirm : t.ladderReset}
        </GhostButton>
      </div>

      {allDone ? (
        <Panel className="dz-pop-in border-gold-400/50 p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop">
            <Icon name="trophy" className="h-8 w-8" />
          </span>
          <p className="mt-3 text-lg font-black text-cream-50">{t.ladderCompleted}</p>
        </Panel>
      ) : null}

      <div className="grid gap-4">
        {LADDER_STAGES.map((stage, i) => {
          const isCleared = i < done;
          const isCurrent = i === done;
          const isLocked = i > done;
          const seats = 1 + stage.aiDifficulties.length;
          return (
            <Panel
              key={stage.id}
              className={cn('p-5', isCleared && 'border-gold-400/40', isLocked && 'opacity-55')}
            >
              <div className="animate-fade-up flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-4" style={{ animationDelay: `${i * 70}ms` }}>
              <div className="flex min-w-0 flex-1 items-center gap-3 min-[480px]:gap-4">
              <span
                className={cn(
                  'grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-lg font-black min-[480px]:h-12 min-[480px]:w-12',
                  isCleared
                    ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900'
                    : isCurrent
                      ? 'bg-cream-100/15 text-cream-50'
                      : 'bg-cream-100/8 text-cream-200/50',
                )}
              >
                {isCleared ? (
                  <Icon name="check" className="h-6 w-6" />
                ) : isLocked ? (
                  <Icon name="lock" className="h-5 w-5" />
                ) : (
                  <span className="dz-ltr">{i + 1}</span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-black text-cream-50">{t[stage.titleKey]}</h2>
                <p className="mt-0.5 text-sm leading-relaxed text-cream-200/70">{t[stage.descKey]}</p>
                <p className="mt-1 text-xs font-bold text-cream-200/50">
                  {seats} {t.ladderPlayers}
                  {' · '}
                  {stage.aiDifficulties.map(difficultyLabel).join(' · ')}
                </p>
              </div>
              </div>
              {isLocked ? null : isCleared ? (
                <GhostButton className="shrink-0 self-start px-3 py-2.5 text-sm min-[480px]:self-center" onClick={() => onStartStage(i)}>
                  <Icon name="play" className="h-4 w-4" filled />
                  {t.ladderReplay}
                </GhostButton>
              ) : (
                <GoldButton className="shrink-0 self-start px-4 py-2.5 text-sm min-[480px]:self-center" onClick={() => onStartStage(i)}>
                  <Icon name="play" className="h-4 w-4" filled />
                  {t.ladderPlay}
                </GoldButton>
              )}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
