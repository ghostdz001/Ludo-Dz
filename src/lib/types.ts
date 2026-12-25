/** Shared Phase 1 models. The Phase 2 game engine will build on these. */

export type ScreenId =
  | 'home' | 'modes' | 'setup' | 'howto' | 'settings' | 'profile' | 'characters' | 'game'
  | 'ladder' | 'online' | 'room' | 'leaderboard' | 'shop';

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

export type GameSpeed = 'slow' | 'normal' | 'fast';

export interface AppSettings {
  lang: Lang;
  sound: boolean;
  music: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  /** Phase 3.5B: token/dice animation pacing (multiplier in useLudoGame). */
  gameSpeed: GameSpeed;
}

export interface PlayerProfile {
  name: string;
  wilaya: string;
  favoriteColor: PlayerColor;
}

export type SeatKind = 'human' | 'ai';
export type AIDifficulty = 'easy' | 'medium' | 'hard';

export interface LocalPlayerConfig {
  id: string;
  color: PlayerColor;
  name: string;
  /** Phase 3: seats may be human (pass-and-play) or AI opponents. */
  kind: SeatKind;
  aiDifficulty?: AIDifficulty;
  /** Phase 3: character id (data/characters.ts) seated for this player. */
  characterId?: string;
}

/** Cumulative local match statistics shown on the profile (Phase 3). */
export interface MatchStats {
  matches: number;
  wins: number;
  points: number;
  /** Phase 3.7M: spendable wallet for wagers (separate from ranking points). */
  wallet: number;
  /** Phase 3.6: lifetime captures by the first human seat. */
  captures: number;
  /** Current consecutive wins by the first human seat. */
  currentStreak: number;
  /** Best consecutive-win streak ever. */
  bestStreak: number;
  /** Fastest human win duration (ms); 0 = no win recorded yet. */
  fastestWinMs: number;
}

/** Phase 3.6C: CPU ladder progress (number of stages cleared). */
export interface LadderProgress {
  cleared: number;
}

/** Phase 3.7M: welcome wallet grant + allowed wager amounts. */
export const STARTING_WALLET = 1000;
export const STAKE_OPTIONS = [0, 50, 100, 250] as const;

export const DEFAULT_STATS: MatchStats = {
  matches: 0,
  wins: 0,
  points: 0,
  wallet: STARTING_WALLET,
  captures: 0,
  currentStreak: 0,
  bestStreak: 0,
  fastestWinMs: 0,
};

export interface LocalMatchConfig {
  playerCount: 2 | 3 | 4;
  players: LocalPlayerConfig[];
  /** Phase 3.7M: wager vs AI seats (0 = free); ignored in humans-only games. */
  stake?: number;
}

/** Canonical seat order around the board (clockwise from green). */
export const PLAYER_COLOR_ORDER: PlayerColor[] = ['green', 'red', 'blue', 'yellow'];

export const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  sound: true,
  music: true,
  haptics: true,
  reducedMotion: false,
  gameSpeed: 'normal',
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
