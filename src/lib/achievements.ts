import type { TranslationKey } from '../i18n/translations';
import type { IconName } from '../components/Icon';
import type { MatchStats } from './types';

/**
 * Phase 3.6 achievements — derived purely from lifetime MatchStats.
 * No engine access: a match result is folded into stats first
 * (see nextStatsAfterMatch in storage.ts), then evaluated here.
 */

export type AchievementMetric =
  | 'matches'
  | 'wins'
  | 'captures'
  | 'points'
  | 'bestStreak'
  | 'fastestWinMs';

export interface AchievementDef {
  id: string;
  icon: IconName;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  metric: AchievementMetric;
  target: number;
}

/** Speedster: win a match faster than this (5 minutes). */
export const SPEEDSTER_TARGET_MS = 5 * 60 * 1000;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-match', icon: 'play', titleKey: 'achFirstMatch', descKey: 'achFirstMatchDesc', metric: 'matches', target: 1 },
  { id: 'first-win', icon: 'trophy', titleKey: 'achFirstWin', descKey: 'achFirstWinDesc', metric: 'wins', target: 1 },
  { id: 'champion', icon: 'target', titleKey: 'achChampion', descKey: 'achChampionDesc', metric: 'wins', target: 10 },
  { id: 'legend', icon: 'sparkles', titleKey: 'achLegend', descKey: 'achLegendDesc', metric: 'wins', target: 25 },
  { id: 'veteran', icon: 'users', titleKey: 'achVeteran', descKey: 'achVeteranDesc', metric: 'matches', target: 50 },
  { id: 'centurion', icon: 'globe', titleKey: 'achCenturion', descKey: 'achCenturionDesc', metric: 'matches', target: 100 },
  { id: 'hunter', icon: 'dice', titleKey: 'achHunter', descKey: 'achHunterDesc', metric: 'captures', target: 25 },
  { id: 'apex', icon: 'star', titleKey: 'achApex', descKey: 'achApexDesc', metric: 'captures', target: 100 },
  { id: 'points-vault', icon: 'save', titleKey: 'achPoints', descKey: 'achPointsDesc', metric: 'points', target: 1000 },
  { id: 'streak', icon: 'chev', titleKey: 'achStreak', descKey: 'achStreakDesc', metric: 'bestStreak', target: 5 },
  { id: 'speedster', icon: 'download', titleKey: 'achSpeedster', descKey: 'achSpeedsterDesc', metric: 'fastestWinMs', target: SPEEDSTER_TARGET_MS },
];

/** Translation key naming each monotonic metric (for progress labels). */
export const ACHIEVEMENT_METRIC_LABEL_KEYS: Record<
  Exclude<AchievementMetric, 'fastestWinMs'>,
  TranslationKey
> = {
  matches: 'statMatches',
  wins: 'statWins',
  captures: 'statCaptures',
  points: 'statPoints',
  bestStreak: 'statBestStreak',
};

export function getAchievement(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/** Whether this achievement's condition holds for the given stats. */
export function isAchievementUnlocked(def: AchievementDef, stats: MatchStats): boolean {
  const value = stats[def.metric];
  if (def.metric === 'fastestWinMs') return value > 0 && value <= def.target;
  return value >= def.target;
}

/** Ids of achievements newly satisfied by `stats` and not already owned. */
export function evaluateAchievements(stats: MatchStats, unlockedIds: readonly string[]): string[] {
  const owned = new Set(unlockedIds);
  return ACHIEVEMENTS.filter((d) => !owned.has(d.id) && isAchievementUnlocked(d, stats)).map(
    (d) => d.id,
  );
}

/**
 * Progress toward an achievement for display. Returns null for the
 * fastest-win metric (an inverse target — no meaningful "x/y" progress).
 */
export function achievementProgress(
  def: AchievementDef,
  stats: MatchStats,
): { current: number; target: number } | null {
  if (def.metric === 'fastestWinMs') return null;
  return { current: stats[def.metric], target: def.target };
}
