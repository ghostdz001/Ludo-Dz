import { DICE_SKINS } from '../data/shop';
import {
  MISSION_POOL,
  emptyDailyState,
  refreshDailyState,
  todayKey,
  type DailyMissionsState,
} from './missions';
import {
  DEFAULT_PROFILE,
  DEFAULT_SELECTION,
  DEFAULT_SETTINGS,
  defaultLocalConfig,
  type AppSettings,
  type Lang,
  type LocalMatchConfig,
  type PlayerColor,
  DEFAULT_STATS,
  STARTING_WALLET,
  STAKE_OPTIONS,
  type LadderProgress,
  type MatchStats,
  type PlayerProfile,
  type SelectionState,
} from './types';
import type { GameState, MatchResult } from '../game/types';
import { isValidCharacterId } from '../data/characters';

const DICE_SKIN_IDS = DICE_SKINS.map((s) => s.id);

const KEYS = {
  settings: 'ludo-dz:settings:v1',
  profile: 'ludo-dz:profile:v1',
  localConfig: 'ludo-dz:local-config:v1',
  selection: 'ludo-dz:selection:v1',
  stats: 'ludo-dz:stats:v1',
  savedGame: 'ludo-dz:saved-game:v1',
  achievements: 'ludo-dz:achievements:v1',
  ladder: 'ludo-dz:ladder:v1',
  diceSkin: 'ludo-dz:dice-skin:v1',
  dailyMissions: 'ludo-dz:daily-missions:v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked/full: settings simply live in memory for this session */
  }
}

const LANGS: Lang[] = ['ar', 'fr', 'en'];
const GAME_SPEEDS: AppSettings['gameSpeed'][] = ['slow', 'normal', 'fast'];
export function loadSettings(): AppSettings {
  const merged = readJson<AppSettings>(KEYS.settings, DEFAULT_SETTINGS);
  return {
    ...merged,
    lang: LANGS.includes(merged.lang) ? merged.lang : 'ar',
    gameSpeed: GAME_SPEEDS.includes(merged.gameSpeed) ? merged.gameSpeed : 'normal',
  };
}
export function saveSettings(settings: AppSettings): void {
  writeJson(KEYS.settings, settings);
}

const COLORS: PlayerColor[] = ['green', 'red', 'blue', 'yellow'];
export function loadProfile(): PlayerProfile {
  const merged = readJson<PlayerProfile>(KEYS.profile, DEFAULT_PROFILE);
  return {
    ...merged,
    favoriteColor: COLORS.includes(merged.favoriteColor) ? merged.favoriteColor : 'green',
  };
}
export function saveProfile(profile: PlayerProfile): void {
  writeJson(KEYS.profile, profile);
}

export function loadLocalConfig(): LocalMatchConfig {
  try {
    const raw = window.localStorage.getItem(KEYS.localConfig);
    if (!raw) return defaultLocalConfig(4);
    const parsed = JSON.parse(raw) as LocalMatchConfig;
    if (![2, 3, 4].includes(parsed.playerCount) || !Array.isArray(parsed.players)) {
      return defaultLocalConfig(4);
    }
    const difficulties = ['easy', 'medium', 'hard'];
    parsed.players = parsed.players.map((pl) => ({
      ...pl,
      kind: pl.kind === 'ai' ? 'ai' : 'human',
      aiDifficulty: difficulties.includes(pl.aiDifficulty ?? '') ? pl.aiDifficulty : 'medium',
      characterId:
        typeof pl.characterId === 'string' && isValidCharacterId(pl.characterId) ? pl.characterId : undefined,
    }));
    parsed.stake = (STAKE_OPTIONS as readonly number[]).includes(parsed.stake as number) ? parsed.stake : 0;
    return parsed;
  } catch {
    return defaultLocalConfig(4);
  }
}
export function saveLocalConfig(config: LocalMatchConfig): void {
  writeJson(KEYS.localConfig, config);
}

/** Phase 2: persisted character selection + unlocked roster. Invalid ids are dropped. */
export function loadSelection(): SelectionState {
  try {
    const raw = window.localStorage.getItem(KEYS.selection);
    if (!raw) return { ...DEFAULT_SELECTION };
    const parsed = JSON.parse(raw) as Partial<SelectionState>;
    const unlockedIds = Array.isArray(parsed.unlockedIds)
      ? parsed.unlockedIds.filter((id) => typeof id === 'string' && isValidCharacterId(id))
      : [];
    return {
      characterId:
        typeof parsed.characterId === 'string' && isValidCharacterId(parsed.characterId)
          ? parsed.characterId
          : DEFAULT_SELECTION.characterId,
      unlockedIds,
    };
  } catch {
    return { ...DEFAULT_SELECTION };
  }
}

export function saveSelection(selection: SelectionState): void {
  writeJson(KEYS.selection, selection);
}

/** Phase 3.8: owned/equipped dice skins (shop purchases). */
export interface DiceSkinState {
  owned: string[];
  equipped: string | null;
}

export const DEFAULT_DICE_SKIN_STATE: DiceSkinState = { owned: [], equipped: null };

export function loadDiceSkinState(): DiceSkinState {
  try {
    const raw = window.localStorage.getItem(KEYS.diceSkin);
    if (!raw) return { ...DEFAULT_DICE_SKIN_STATE };
    const parsed = JSON.parse(raw) as Partial<DiceSkinState>;
    const valid = new Set(DICE_SKIN_IDS);
    const owned = Array.isArray(parsed.owned)
      ? [...new Set(parsed.owned.filter((id) => typeof id === 'string' && valid.has(id)))]
      : [];
    const equipped =
      typeof parsed.equipped === 'string' && owned.includes(parsed.equipped) ? parsed.equipped : null;
    return { owned, equipped };
  } catch {
    return { ...DEFAULT_DICE_SKIN_STATE };
  }
}

export function saveDiceSkinState(state: DiceSkinState): void {
  writeJson(KEYS.diceSkin, state);
}

/** Phase 3.10: daily missions progress (reset automatically each day). */
function sanitizeCount(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

export function loadDailyMissions(): DailyMissionsState {
  try {
    const raw = window.localStorage.getItem(KEYS.dailyMissions);
    if (!raw) return emptyDailyState(todayKey());
    const parsed = JSON.parse(raw) as Partial<DailyMissionsState>;
    const validIds = new Set(MISSION_POOL.map((m) => m.id));
    const progress = parsed.progress ?? ({} as DailyMissionsState['progress']);
    const sanitized: DailyMissionsState = {
      date: typeof parsed.date === 'string' ? parsed.date : todayKey(),
      progress: {
        games: sanitizeCount(progress.games),
        wins: sanitizeCount(progress.wins),
        captures: sanitizeCount(progress.captures),
        points: sanitizeCount(progress.points),
        finished: sanitizeCount(progress.finished),
        rolls: sanitizeCount(progress.rolls),
      },
      claimed: Array.isArray(parsed.claimed)
        ? [...new Set(parsed.claimed.filter((id) => typeof id === 'string' && validIds.has(id)))]
        : [],
    };
    return refreshDailyState(sanitized, todayKey());
  } catch {
    return emptyDailyState(todayKey());
  }
}

export function saveDailyMissions(state: DailyMissionsState): void {
  writeJson(KEYS.dailyMissions, state);
}

export function loadStats(): MatchStats {
  const merged = readJson<MatchStats>(KEYS.stats, DEFAULT_STATS);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    matches: num(merged.matches),
    wins: num(merged.wins),
    points: num(merged.points),
    wallet:
      typeof merged.wallet === 'number' && Number.isFinite(merged.wallet) && merged.wallet >= 0
        ? Math.floor(merged.wallet)
        : STARTING_WALLET,
    captures: num(merged.captures),
    currentStreak: num(merged.currentStreak),
    bestStreak: num(merged.bestStreak),
    fastestWinMs: num(merged.fastestWinMs),
  };
}

export function saveStats(stats: MatchStats): void {
  writeJson(KEYS.stats, stats);
}

/**
 * Phase 3.6: pure accumulation of one finished match into lifetime stats.
 * Only the first human seat counts toward captures/wins/streak (same
 * convention as the existing points field). Pure — the engine is never
 * consulted again after the match result exists.
 */
export function nextStatsAfterMatch(prev: MatchStats, result: MatchResult): MatchStats {
  const firstHuman = result.players.find((pl) => pl.kind === 'human');
  const humanWon = firstHuman !== undefined && result.winnerColor === firstHuman.color;
  const currentStreak = humanWon ? prev.currentStreak + 1 : 0;
  const fastestWinMs = humanWon
    ? prev.fastestWinMs === 0
      ? Math.max(0, Math.floor(result.durationMs))
      : Math.min(prev.fastestWinMs, Math.max(0, Math.floor(result.durationMs)))
    : prev.fastestWinMs;
  return {
    matches: prev.matches + 1,
    wins: prev.wins + (humanWon ? 1 : 0),
    points: prev.points + result.pointsForFirstHuman,
    captures: prev.captures + (firstHuman ? Math.max(0, firstHuman.captures) : 0),
    currentStreak,
    bestStreak: Math.max(prev.bestStreak, currentStreak),
    wallet: prev.wallet,
    fastestWinMs,
  };
}

/** Phase 3.6: persisted unlocked achievement ids (validated strings only). */
export function loadAchievements(): string[] {
  // Direct parse (not readJson): readJson object-spreads its fallback,
  // which would mangle a stored array.
  try {
    const raw = window.localStorage.getItem(KEYS.achievements);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    return [];
  }
}

export function saveAchievements(ids: string[]): void {
  writeJson(KEYS.achievements, ids);
}

/** Phase 3.6C: ladder progress (stages cleared), sanitized on load. */
export function loadLadder(): LadderProgress {
  const merged = readJson<LadderProgress>(KEYS.ladder, { cleared: 0 });
  const c = merged.cleared;
  return { cleared: typeof c === 'number' && Number.isFinite(c) && c > 0 ? Math.floor(c) : 0 };
}

export function saveLadder(progress: LadderProgress): void {
  writeJson(KEYS.ladder, progress);
}

/**
 * Phase 3 resume support: only *stable* engine states are saved by the
 * controller (never mid-animation). Validation is structural; the engine
 * re-validates phases on use.
 */
export function loadSavedGame(): GameState | null {
  try {
    const raw = window.localStorage.getItem(KEYS.savedGame);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (
      !Array.isArray(parsed.players) ||
      parsed.players.length < 2 ||
      parsed.players.length > 4 ||
      typeof parsed.currentPlayerIndex !== 'number' ||
      !['roll', 'move', 'finished'].includes(parsed.phase) ||
      parsed.players.some((pl) => !Array.isArray(pl.tokens) || pl.tokens.length !== 4)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSavedGame(state: GameState | null): void {
  try {
    if (!state) window.localStorage.removeItem(KEYS.savedGame);
    else window.localStorage.setItem(KEYS.savedGame, JSON.stringify(state));
  } catch {
    /* storage unavailable: resume simply won't be offered */
  }
}

export function clearAllLocalData(): void {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
