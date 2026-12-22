/** Shared Phase 1 models. The Phase 2 game engine will build on these. */

export type ScreenId = 'home' | 'modes' | 'setup' | 'howto' | 'settings' | 'profile' | 'characters';

/** Phase 2 selection state: the chosen character + permanently unlocked ids. */
export interface SelectionState {
  characterId: string;
  unlockedIds: string[];
}

/** Default selection (Phase 2): فارس الجزائر is the starter hero. */
export const DEFAULT_SELECTION: SelectionState = {
  characterId: 'fares-alger',
  unlockedIds: [],
};

export type Lang = 'ar' | 'fr' | 'en';

export type PlayerColor = 'green' | 'red' | 'blue' | 'yellow';

export interface AppSettings {
  lang: Lang;
  sound: boolean;
  music: boolean;
  haptics: boolean;
  reducedMotion: boolean;
}

export interface PlayerProfile {
  name: string;
  wilaya: string;
  favoriteColor: PlayerColor;
}

export interface LocalPlayerConfig {
  id: string;
  color: PlayerColor;
  name: string;
  /** Phase 1 is pass-and-play on one device: every seat is human. CPU seats arrive with the Phase 2 engine. */
  kind: 'human';
}

export interface LocalMatchConfig {
  playerCount: 2 | 3 | 4;
  players: LocalPlayerConfig[];
}

/** Canonical seat order around the board (clockwise from green). */
export const PLAYER_COLOR_ORDER: PlayerColor[] = ['green', 'red', 'blue', 'yellow'];

export const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  sound: true,
  music: true,
  haptics: true,
  reducedMotion: false,
};

export const DEFAULT_PROFILE: PlayerProfile = {
  name: '',
  wilaya: 'الجزائر العاصمة',
  favoriteColor: 'green',
};

export function defaultLocalConfig(playerCount: 2 | 3 | 4 = 4): LocalMatchConfig {
  return {
    playerCount,
    players: PLAYER_COLOR_ORDER.slice(0, playerCount).map((color, i) => ({
      id: `p-${color}`,
      color,
      name: `لاعب ${i + 1}`,
      kind: 'human',
    })),
  };
}
