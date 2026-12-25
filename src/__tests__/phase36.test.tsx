import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadAchievements,
  loadStats,
  nextStatsAfterMatch,
  saveAchievements,
  saveStats,
} from '../lib/storage';
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  getAchievement,
  isAchievementUnlocked,
} from '../lib/achievements';
import { DEFAULT_STATS, type MatchStats } from '../lib/types';
import type { MatchResult } from '../game/types';
import { CHARACTERS, getCharacterById } from '../data/characters';
import { LADDER_STAGES, QUICK_PRESETS, getQuickPreset, ladderAiCharacterId, nextCleared, seatSlots } from '../lib/ladder';
import { PLAYER_COLOR_ORDER } from '../lib/types';
import { loadLadder, saveLadder } from '../lib/storage';
import { ar } from '../i18n/translations';
import { ENVIRONMENTS } from '../data/environments';
import { WILAYAS } from '../data/wilayas';

const STATS_KEY = 'ludo-dz:stats:v1';
const ACH_KEY = 'ludo-dz:achievements:v1';

beforeEach(() => {
  localStorage.clear();
});

function result(over: Partial<MatchResult> = {}): MatchResult {
  return {
    winnerColor: 'red',
    rankings: ['red', 'green'],
    players: [
      { color: 'red', name: 'P1', kind: 'human', captures: 3, finishedTokens: 4, rolls: 20 },
      { color: 'green', name: 'CPU', kind: 'ai', captures: 1, finishedTokens: 2, rolls: 18 },
    ],
    durationMs: 240_000,
    pointsForFirstHuman: 120,
    ...over,
  };
}

function stats(over: Partial<MatchStats> = {}): MatchStats {
  return { ...DEFAULT_STATS, ...over };
}

describe('Phase 3.6A — nextStatsAfterMatch', () => {
  it('counts a human win: wins, streak, captures, fastest win, points', () => {
    const next = nextStatsAfterMatch(DEFAULT_STATS, result());
    expect(next).toMatchObject({
      matches: 1,
      wins: 1,
      points: 120,
      wallet: 1000,
      captures: 3,
      currentStreak: 1,
      bestStreak: 1,
      fastestWinMs: 240_000,
    });
  });

  it('builds the streak on consecutive wins and resets it on a loss', () => {
    const after1 = nextStatsAfterMatch(DEFAULT_STATS, result());
    const after2 = nextStatsAfterMatch(after1, result());
    expect(after2.currentStreak).toBe(2);
    expect(after2.bestStreak).toBe(2);

    const afterLoss = nextStatsAfterMatch(
      after2,
      result({ winnerColor: 'green', rankings: ['green', 'red'] }),
    );
    expect(afterLoss.currentStreak).toBe(0);
    expect(afterLoss.bestStreak).toBe(2);
    expect(afterLoss.wins).toBe(2);
  });

  it('keeps the fastest win across wins and never sets it on a loss', () => {
    const slow = nextStatsAfterMatch(DEFAULT_STATS, result({ durationMs: 600_000 }));
    expect(slow.fastestWinMs).toBe(600_000);
    const faster = nextStatsAfterMatch(slow, result({ durationMs: 200_000 }));
    expect(faster.fastestWinMs).toBe(200_000);
    const slower = nextStatsAfterMatch(faster, result({ durationMs: 900_000 }));
    expect(slower.fastestWinMs).toBe(200_000);

    const lossOnly = nextStatsAfterMatch(
      DEFAULT_STATS,
      result({ winnerColor: 'green', durationMs: 60_000 }),
    );
    expect(lossOnly.fastestWinMs).toBe(0);
    expect(lossOnly.wins).toBe(0);
  });

  it('counts only the FIRST human seat when several humans play', () => {
    const twoHumans = result({
      winnerColor: 'green',
      players: [
        { color: 'red', name: 'H1', kind: 'human', captures: 2, finishedTokens: 1, rolls: 10 },
        { color: 'green', name: 'H2', kind: 'human', captures: 7, finishedTokens: 4, rolls: 12 },
      ],
    });
    const next = nextStatsAfterMatch(DEFAULT_STATS, twoHumans);
    // H2 won the match, but the tracked first human (H1) lost.
    expect(next.wins).toBe(0);
    expect(next.captures).toBe(2);
    expect(next.currentStreak).toBe(0);
  });
});

describe('Phase 3.6A — stats storage compatibility', () => {
  it('loads an old-shape stored object with the new fields defaulted to 0', () => {
    localStorage.setItem(STATS_KEY, JSON.stringify({ matches: 4, wins: 2, points: 300 }));
    expect(loadStats()).toEqual({
      matches: 4,
      wins: 2,
      points: 300,
      wallet: 1000,
      captures: 0,
      currentStreak: 0,
      bestStreak: 0,
      fastestWinMs: 0,
    });
  });

  it('sanitizes invalid stored numbers to 0', () => {
    localStorage.setItem(
      STATS_KEY,
      JSON.stringify({ matches: -3, wins: 'x', points: 12.9, captures: null, fastestWinMs: -1 }),
    );
    const loaded = loadStats();
    expect(loaded.matches).toBe(0);
    expect(loaded.wins).toBe(0);
    expect(loaded.points).toBe(12);
    expect(loaded.captures).toBe(0);
    expect(loaded.fastestWinMs).toBe(0);
  });

  it('round-trips the extended stats through save/load', () => {
    const value = stats({ matches: 9, captures: 41, bestStreak: 6, fastestWinMs: 180_000 });
    saveStats(value);
    expect(loadStats()).toEqual(value);
  });
});

describe('Phase 3.6A — achievements evaluation', () => {
  it('has unique ids and resolvable definitions', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(10);
    for (const id of ids) expect(getAchievement(id)).toBeDefined();
  });

  it('unlocks nothing for empty stats', () => {
    expect(evaluateAchievements(DEFAULT_STATS, [])).toEqual([]);
  });

  it('unlocks threshold achievements cumulatively and never twice', () => {
    const s = stats({ matches: 1, wins: 25, captures: 30, points: 1500, bestStreak: 6 });
    const fresh = evaluateAchievements(s, []);
    expect(fresh).toEqual(
      expect.arrayContaining(['first-match', 'first-win', 'champion', 'legend', 'hunter', 'points-vault', 'streak']),
    );
    expect(evaluateAchievements(s, fresh)).toEqual([]);
    // Partially owned: only the missing ones are reported.
    expect(evaluateAchievements(s, ['legend'])).not.toContain('legend');
    expect(evaluateAchievements(s, ['legend'])).toContain('champion');
  });

  it('speedster needs an actual fast win (not zero, not over the limit)', () => {
    const def = getAchievement('speedster')!;
    expect(isAchievementUnlocked(def, stats({ fastestWinMs: 0 }))).toBe(false);
    expect(isAchievementUnlocked(def, stats({ fastestWinMs: 299_999 }))).toBe(true);
    expect(isAchievementUnlocked(def, stats({ fastestWinMs: 300_000 }))).toBe(true);
    expect(isAchievementUnlocked(def, stats({ fastestWinMs: 300_001 }))).toBe(false);
  });

  it('persists unlocked ids and filters invalid stored values', () => {
    saveAchievements(['first-win', 'legend']);
    expect(loadAchievements()).toEqual(['first-win', 'legend']);

    localStorage.setItem(ACH_KEY, JSON.stringify(['ok', 42, null, 'also-ok']));
    expect(loadAchievements()).toEqual(['ok', 'also-ok']);

    localStorage.setItem(ACH_KEY, JSON.stringify({ not: 'an array' }));
    expect(loadAchievements()).toEqual([]);
  });
});


describe('Phase 3.6B — new content (Annaba & Aurès)', () => {
  it('adds the annaba and aures environments with their own pattern classes', () => {
    const ids = ENVIRONMENTS.map((e) => e.id);
    expect(ids).toContain('annaba');
    expect(ids).toContain('aures');
    expect(new Set(ids).size).toBe(ids.length);
    for (const env of ENVIRONMENTS) {
      expect(env.patternClass).toMatch(/^dz-pattern-/);
      for (const lang of ['ar', 'fr', 'en'] as const) {
        expect(env.name[lang].trim(), `${env.id}.name.${lang}`).not.toBe('');
        expect(env.desc[lang].trim(), `${env.id}.desc.${lang}`).not.toBe('');
      }
    }
  });

  it('adds guardian-corniche and daughter-aures with resolvable references', () => {
    const corniche = getCharacterById('guardian-corniche');
    const aures = getCharacterById('daughter-aures');
    expect(corniche.envId).toBe('annaba');
    expect(aures.envId).toBe('aures');
    expect(corniche.homeWilaya).toBe('عنابة');
    expect(aures.homeWilaya).toBe('باتنة');
    for (const c of [corniche, aures]) {
      expect(ENVIRONMENTS.some((e) => e.id === c.envId)).toBe(true);
      expect(WILAYAS).toContain(c.homeWilaya);
      for (const lang of ['ar', 'fr', 'en'] as const) {
        expect(c.name[lang].trim()).not.toBe('');
        expect(c.desc[lang].trim()).not.toBe('');
        expect(c.personality[lang].trim()).not.toBe('');
      }
    }
  });

  it('keeps every character accessory unique across the roster', () => {
    const accessories = CHARACTERS.map((c) => c.accessory);
    expect(new Set(accessories).size).toBe(accessories.length);
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(15);
  });
});


describe('Phase 3.6C — ladder seat plans', () => {
  it('builds human-first plans with ordered unique colours', () => {
    const plan = seatSlots(['easy', 'hard']);
    expect(plan).toHaveLength(3);
    expect(plan[0].kind).toBe('human');
    expect(plan.map((s) => s.color)).toEqual(PLAYER_COLOR_ORDER.slice(0, 3));
    expect(plan.slice(1).every((s) => s.kind === 'ai')).toBe(true);
    expect(plan[1].aiDifficulty).toBe('easy');
    expect(plan[2].aiDifficulty).toBe('hard');
  });

  it('defines six valid stages with unique ids and translated texts', () => {
    expect(LADDER_STAGES).toHaveLength(6);
    expect(new Set(LADDER_STAGES.map((s) => s.id)).size).toBe(6);
    for (const stage of LADDER_STAGES) {
      const seats = seatSlots(stage.aiDifficulties);
      expect(seats.length).toBe(stage.aiDifficulties.length + 1);
      expect(seats.length).toBeGreaterThanOrEqual(2);
      expect(seats.length).toBeLessThanOrEqual(4);
      expect(ar[stage.titleKey].trim()).not.toBe('');
      expect(ar[stage.descKey].trim()).not.toBe('');
    }
    // The ladder escalates: the final stage is a full table.
    expect(LADDER_STAGES[5].aiDifficulties).toHaveLength(3);
    expect(LADDER_STAGES[0].aiDifficulties).toEqual(['easy']);
  });

  it('advances cleared only on a win, never decreases, and clamps at the end', () => {
    expect(nextCleared(0, 0, true)).toBe(1);
    expect(nextCleared(0, 0, false)).toBe(0);
    expect(nextCleared(3, 1, true)).toBe(3); // replaying an old stage
    expect(nextCleared(2, 2, true)).toBe(3);
    expect(nextCleared(5, 5, true)).toBe(6);
    expect(nextCleared(6, 5, true)).toBe(6); // clamped at stage count
  });

  it('picks deterministic AI characters that exclude the human character', () => {
    const first = ladderAiCharacterId(2, 1, 'fares-alger');
    expect(first).toBe(ladderAiCharacterId(2, 1, 'fares-alger'));
    expect(first).not.toBe('fares-alger');
    expect(getCharacterById(first).id).toBe(first);
  });

  it('defines three valid quick presets (exactly one human seat each)', () => {
    expect(QUICK_PRESETS).toHaveLength(3);
    expect(new Set(QUICK_PRESETS.map((p) => p.id)).size).toBe(3);
    for (const preset of QUICK_PRESETS) {
      const plan = seatSlots(preset.aiDifficulties);
      expect(plan.filter((s) => s.kind === 'human')).toHaveLength(1);
      expect(plan.length).toBeGreaterThanOrEqual(2);
      expect(plan.length).toBeLessThanOrEqual(4);
      expect(ar[preset.titleKey].trim()).not.toBe('');
      expect(ar[preset.descKey].trim()).not.toBe('');
    }
    expect(getQuickPreset('quick-hard')?.aiDifficulties).toEqual(['hard']);
    expect(getQuickPreset('nope')).toBeUndefined();
  });

  it('sanitizes ladder storage (old/invalid values become 0)', () => {
    const KEY = 'ludo-dz:ladder:v1';
    expect(loadLadder()).toEqual({ cleared: 0 });
    localStorage.setItem(KEY, JSON.stringify({ cleared: 4.9 }));
    expect(loadLadder()).toEqual({ cleared: 4 });
    localStorage.setItem(KEY, JSON.stringify({ cleared: -2 }));
    expect(loadLadder()).toEqual({ cleared: 0 });
    localStorage.setItem(KEY, JSON.stringify({ cleared: 'three' }));
    expect(loadLadder()).toEqual({ cleared: 0 });
    saveLadder({ cleared: 3 });
    expect(loadLadder()).toEqual({ cleared: 3 });
  });
});
