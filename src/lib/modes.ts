import type { Translations } from '../i18n/translations';
import type { IconName } from '../components/Icon';
import type { ScreenId } from './types';

export interface GameMode {
  id: 'local' | 'cpu' | 'ladder' | 'online';
  icon: IconName;
  title: string;
  desc: string;
  /** Only local setup exists in Phase 1. Everything else is honestly labelled coming-soon. */
  available: boolean;
  badge: string;
  target?: ScreenId;
}

/**
 * Single source of truth for game modes, used by Home and Modes screens.
 * Phase 1 shipped local setup only. Phase 3 makes CPU seats real (configure
 * them in the setup screen); online remains a disabled coming-soon mode.
 */
export function getModes(t: Translations): GameMode[] {
  return [
    {
      id: 'local',
      icon: 'users',
      title: t.modeLocalTitle,
      desc: t.modeLocalDesc,
      available: true,
      badge: t.modeLocalBadge,
      target: 'setup',
    },
    {
      id: 'cpu',
      icon: 'cpu',
      title: t.modeCpuTitle,
      desc: t.modeCpuDesc,
      available: true,
      badge: t.modeLocalBadge,
      target: 'setup',
    },
    {
      id: 'ladder',
      icon: 'target',
      title: t.modeLadderTitle,
      desc: t.modeLadderDesc,
      available: true,
      badge: t.modeLadderBadge,
      target: 'ladder',
    },
    {
      id: 'online',
      icon: 'globe',
      title: t.modeOnlineTitle,
      desc: t.modeOnlineDesc,
      available: true,
      badge: t.modeOnlineBadge,
      target: 'online',
    },
  ];
}
