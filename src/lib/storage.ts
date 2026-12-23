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
  type MatchStats,
  type PlayerProfile,
  type SelectionState,
} from './types';
import type { GameState } from '../game/types';
import { isValidCharacterId } from '../data/characters';

const KEYS = {
  settings: 'ludo-dz:settings:v1',
  profile: 'ludo-dz:profile:v1',
  localConfig: 'ludo-dz:local-config:v1',
  selection: 'ludo-dz:selection:v1',
  stats: 'ludo-dz:stats:v1',
  savedGame: 'ludo-dz:saved-game:v1',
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

export function loadStats(): MatchStats {
  const merged = readJson<MatchStats>(KEYS.stats, DEFAULT_STATS);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { matches: num(merged.matches), wins: num(merged.wins), points: num(merged.points) };
}

export function saveStats(stats: MatchStats): void {
  writeJson(KEYS.stats, stats);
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
