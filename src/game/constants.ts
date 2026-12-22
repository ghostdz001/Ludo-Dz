import type { PlayerColor } from '../lib/types';

export const TOKENS_PER_PLAYER = 4;
export const TRACK_LENGTH = 52;
/** Relative progress of the last shared-track cell before the home lane. */
export const LAST_TRACK_PROGRESS = 50;
/** Relative progress values 51..55 are the coloured home lane. */
export const HOME_LANE_START = 51;
export const HOME_LANE_LENGTH = 5;
/** Exact progress that finishes a token in the centre. */
export const FINISH_PROGRESS = 56;
export const BASE_PROGRESS = -1;
export const DICE_MIN = 1;
export const DICE_MAX = 6;
/** Rolling this value three times in a row forfeits the turn (explicit house rule). */
export const MAX_CONSECUTIVE_SIXES = 3;
export const EXIT_DICE_VALUE = 6;

/** Board token colours per player (matches the Phase 1/2 identity). */
export const PLAYER_HEX: Record<PlayerColor, { main: string; dark: string; soft: string }> = {
  green: { main: '#1DB954', dark: '#0B7A38', soft: '#B9EBC8' },
  red: { main: '#E63B4E', dark: '#B50D2C', soft: '#F8C3CB' },
  blue: { main: '#2E7DE9', dark: '#1D5FB8', soft: '#BCD4F8' },
  yellow: { main: '#FFC21F', dark: '#C99327', soft: '#FFE9A8' },
};

/** Canonical seat colours for 2/3/4-player matches (2P uses opposite corners). */
export const SETUP_COLORS: Record<2 | 3 | 4, PlayerColor[]> = {
  2: ['green', 'yellow'],
  3: ['green', 'red', 'blue'],
  4: ['green', 'red', 'blue', 'yellow'],
};
