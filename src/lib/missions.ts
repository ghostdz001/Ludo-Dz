import type { TranslationKey } from '../i18n/translations';
import type { IconName } from '../components/Icon';
import type { MatchResult } from '../game/types';

/**
 * Phase 3.10 — daily missions & coin rewards.
 * Three missions are picked deterministically from the pool by the
 * local date (same phone, same missions all day; they rotate daily).
 * Progress folds in at every finished match (App.handleFinishMatch);
 * claiming a completed mission pays coins into the local wallet.
 */

export type DailyMetric = 'games' | 'wins' | 'captures' | 'points' | 'finished' | 'rolls';

export interface DailyMissionDef {
  id: string;
  metric: DailyMetric;
  target: number;
  reward: number;
  icon: IconName;
  titleKey: TranslationKey;
  descKey: TranslationKey;
}

export const MISSION_POOL: DailyMissionDef[] = [
  { id: 'play-3', metric: 'games', target: 3, reward: 50, icon: 'play', titleKey: 'missionPlay3', descKey: 'missionDescGames' },
  { id: 'win-1', metric: 'wins', target: 1, reward: 100, icon: 'trophy', titleKey: 'missionWin1', descKey: 'missionDescWins' },
  { id: 'captures-6', metric: 'captures', target: 6, reward: 75, icon: 'target', titleKey: 'missionCaptures6', descKey: 'missionDescCaptures' },
  { id: 'points-200', metric: 'points', target: 200, reward: 75, icon: 'star', titleKey: 'missionPoints200', descKey: 'missionDescPoints' },
  { id: 'finished-4', metric: 'finished', target: 4, reward: 75, icon: 'home', titleKey: 'missionFinished4', descKey: 'missionDescFinished' },
  { id: 'rolls-30', metric: 'rolls', target: 30, reward: 50, icon: 'dice', titleKey: 'missionRolls30', descKey: 'missionDescRolls' },
  { id: 'win-2', metric: 'wins', target: 2, reward: 150, icon: 'trophy', titleKey: 'missionWin2', descKey: 'missionDescWins' },
  { id: 'captures-12', metric: 'captures', target: 12, reward: 150, icon: 'target', titleKey: 'missionCaptures12', descKey: 'missionDescCaptures' },
  { id: 'points-400', metric: 'points', target: 400, reward: 150, icon: 'star', titleKey: 'missionPoints400', descKey: 'missionDescPoints' },
];

export interface DailyProgress {
  games: number;
  wins: number;
  captures: number;
  points: number;
  finished: number;
  rolls: number;
}

export interface DailyMissionsState {
  /** Local YYYY-MM-DD the progress belongs to. */
  date: string;
  progress: DailyProgress;
  claimed: string[];
}

export const EMPTY_DAILY_PROGRESS: DailyProgress = {
  games: 0,
  wins: 0,
  captures: 0,
  points: 0,
  finished: 0,
  rolls: 0,
};

/** Local calendar day key (YYYY-MM-DD). */
export function todayKey(d: Date = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function hashDate(dateKey: string): number {
  let h = 5381;
  for (let i = 0; i < dateKey.length; i++) {
    h = ((h * 33) ^ dateKey.charCodeAt(i)) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 3 missions for a given day (deterministic per date). */
export function getDailyMissions(dateKey: string): DailyMissionDef[] {
  const rnd = mulberry32(hashDate(dateKey));
  const pool = [...MISSION_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export function emptyDailyState(dateKey: string): DailyMissionsState {
  return { date: dateKey, progress: { ...EMPTY_DAILY_PROGRESS }, claimed: [] };
}

/** Same-day state passes through untouched; a new day resets progress. */
export function refreshDailyState(state: DailyMissionsState, dateKey: string = todayKey()): DailyMissionsState {
  return state.date === dateKey ? state : emptyDailyState(dateKey);
}

/** Fold one finished match into today's progress (first human seat). */
export function applyMatchToDaily(
  state: DailyMissionsState,
  result: MatchResult,
  dateKey: string = todayKey(),
): DailyMissionsState {
  const fresh = refreshDailyState(state, dateKey);
  const firstHuman = result.players.find((pl) => pl.kind === 'human');
  const won = firstHuman !== undefined && result.winnerColor === firstHuman.color;
  const add = (v: number) => Math.max(0, Math.floor(v) || 0);
  return {
    ...fresh,
    progress: {
      games: fresh.progress.games + 1,
      wins: fresh.progress.wins + (won ? 1 : 0),
      captures: fresh.progress.captures + (firstHuman ? add(firstHuman.captures) : 0),
      points: fresh.progress.points + add(result.pointsForFirstHuman),
      finished: fresh.progress.finished + (firstHuman ? add(firstHuman.finishedTokens) : 0),
      rolls: fresh.progress.rolls + (firstHuman ? add(firstHuman.rolls) : 0),
    },
  };
}

export function missionValue(state: DailyMissionsState, def: DailyMissionDef): number {
  return Math.min(Math.max(0, state.progress[def.metric] || 0), def.target);
}

export function isMissionComplete(state: DailyMissionsState, def: DailyMissionDef): boolean {
  return (state.progress[def.metric] || 0) >= def.target;
}

/**
 * Claim a completed mission once. Returns the next state + coin
 * reward, or null (incomplete / already claimed / stale day / not
 * one of today's missions).
 */
export function claimMission(
  state: DailyMissionsState,
  missionId: string,
  dateKey: string = todayKey(),
): { state: DailyMissionsState; reward: number } | null {
  const fresh = refreshDailyState(state, dateKey);
  if (fresh !== state) return null; // day rolled over — progress reset
  const def = getDailyMissions(dateKey).find((m) => m.id === missionId);
  if (!def || fresh.claimed.includes(def.id) || !isMissionComplete(fresh, def)) return null;
  return { state: { ...fresh, claimed: [...fresh.claimed, def.id] }, reward: def.reward };
}
