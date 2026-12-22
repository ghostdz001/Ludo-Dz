import {
  DEFAULT_PROFILE,
  DEFAULT_SELECTION,
  DEFAULT_SETTINGS,
  defaultLocalConfig,
  type AppSettings,
  type Lang,
  type LocalMatchConfig,
  type PlayerColor,
  type PlayerProfile,
  type SelectionState,
} from './types';
import { isValidCharacterId } from '../data/characters';

const KEYS = {
  settings: 'ludo-dz:settings:v1',
  profile: 'ludo-dz:profile:v1',
  localConfig: 'ludo-dz:local-config:v1',
  selection: 'ludo-dz:selection:v1',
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
export function loadSettings(): AppSettings {
  const merged = readJson<AppSettings>(KEYS.settings, DEFAULT_SETTINGS);
  return {
    ...merged,
    lang: LANGS.includes(merged.lang) ? merged.lang : 'ar',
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

export function clearAllLocalData(): void {
  try {
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
