import type { TranslationKey } from '../i18n/translations';
import { CHARACTERS } from '../data/characters';
import { PLAYER_COLOR_ORDER, type AIDifficulty, type PlayerColor } from './types';

/**
 * Phase 3.6C — CPU ladder + quick-match presets.
 *
 * Pure seat-plan logic only: these helpers describe WHO sits where
 * (colours, kinds, AI difficulties, characters). The engine and the
 * match flow are reused untouched; App turns a plan into
 * LocalPlayerConfig rows.
 */

export interface SeatSlot {
  color: PlayerColor;
  kind: 'human' | 'ai';
  aiDifficulty?: AIDifficulty;
}

/** Human seat first (first PLAYER_COLOR_ORDER colour), then the AI seats. */
export function seatSlots(aiDifficulties: readonly AIDifficulty[]): SeatSlot[] {
  return [
    { color: PLAYER_COLOR_ORDER[0], kind: 'human' },
    ...aiDifficulties.map((d, i) => ({
      color: PLAYER_COLOR_ORDER[i + 1],
      kind: 'ai' as const,
      aiDifficulty: d,
    })),
  ];
}

export interface LadderStageDef {
  id: string;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  aiDifficulties: AIDifficulty[];
}

/** Six escalating stages: 1v1 warm-up → full table of three AI seats. */
export const LADDER_STAGES: LadderStageDef[] = [
  { id: 'first-steps', titleKey: 'stageFirstTitle', descKey: 'stageFirstDesc', aiDifficulties: ['easy'] },
  { id: 'rising', titleKey: 'stageRisingTitle', descKey: 'stageRisingDesc', aiDifficulties: ['medium'] },
  { id: 'trio', titleKey: 'stageTrioTitle', descKey: 'stageTrioDesc', aiDifficulties: ['easy', 'medium'] },
  { id: 'pressure', titleKey: 'stagePressureTitle', descKey: 'stagePressureDesc', aiDifficulties: ['medium', 'medium'] },
  { id: 'elite-duel', titleKey: 'stageEliteTitle', descKey: 'stageEliteDesc', aiDifficulties: ['hard'] },
  { id: 'grand-final', titleKey: 'stageFinalTitle', descKey: 'stageFinalDesc', aiDifficulties: ['medium', 'hard', 'hard'] },
];

/**
 * Next cleared-count after finishing a stage: a win clears that stage
 * (and everything before it conceptually), a loss changes nothing.
 * Never decreases, never exceeds the stage count.
 */
export function nextCleared(cleared: number, stageIndex: number, humanWon: boolean): number {
  if (!humanWon) return cleared;
  return Math.min(LADDER_STAGES.length, Math.max(cleared, stageIndex + 1));
}

/** Deterministic AI character pick for a ladder seat (never the human's). */
export function ladderAiCharacterId(stageIndex: number, seatIndex: number, excludeId: string): string {
  const pool = CHARACTERS.filter((c) => c.id !== excludeId);
  const idx = (stageIndex * 2 + seatIndex * 3) % pool.length;
  return pool[idx].id;
}

export interface QuickPresetDef {
  id: string;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  aiDifficulties: AIDifficulty[];
}

/** One-tap matches from the Modes screen — no setup detour. */
export const QUICK_PRESETS: QuickPresetDef[] = [
  { id: 'quick-duel', titleKey: 'quickDuel', descKey: 'quickDuelDesc', aiDifficulties: ['medium'] },
  { id: 'quick-table', titleKey: 'quickTable', descKey: 'quickTableDesc', aiDifficulties: ['medium', 'medium', 'medium'] },
  { id: 'quick-hard', titleKey: 'quickHard', descKey: 'quickHardDesc', aiDifficulties: ['hard'] },
];

export function getQuickPreset(id: string): QuickPresetDef | undefined {
  return QUICK_PRESETS.find((p) => p.id === id);
}
