import { useState } from 'react';
import type { Translations } from '../i18n/translations';
import { useInstallPrompt } from '../lib/useInstallPrompt';
import { GhostButton, GoldButton } from './ui';
import { Icon } from './Icon';
import { cn } from '../lib/cn';

/**
 * In-app PWA install entry point (Phase 3.5B).
 * - When the browser offers a native prompt: one tap installs.
 * - On iOS Safari (no native prompt): explains Share → Add to Home Screen.
 * - When already installed/standalone, or no prompt is available yet
 *   on this browser, renders nothing (never a dead button).
 */
export function InstallAppButton({
  t,
  className,
}: {
  t: Translations;
  className?: string;
}) {
  const { canPrompt, promptInstall, standalone, ios } = useInstallPrompt();
  const [showIosHelp, setShowIosHelp] = useState(false);

  if (standalone) return null;

  if (canPrompt) {
    return (
      <GoldButton onClick={() => void promptInstall()} className={className}>
        <Icon name="download" className="h-5 w-5" />
        {t.installApp}
      </GoldButton>
    );
  }

  if (ios) {
    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <GhostButton
          onClick={() => setShowIosHelp((v) => !v)}
          aria-expanded={showIosHelp}
        >
          <Icon name="download" className="h-5 w-5" />
          {t.installApp}
        </GhostButton>
        {showIosHelp ? (
          <p
            role="note"
            className="dz-pop-in max-w-xs rounded-2xl border border-[var(--theme-line)] bg-[var(--theme-surface2)] px-4 py-3 text-sm leading-relaxed text-cream-200/85"
          >
            {t.installIosHint}
          </p>
        ) : null}
      </div>
    );
  }

  return null;
}
