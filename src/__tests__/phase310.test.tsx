import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ar } from '../i18n/translations';
import {
  applyMatchToDaily,
  claimMission,
  emptyDailyState,
  getDailyMissions,
  refreshDailyState,
  todayKey,
  type DailyMissionsState,
} from '../lib/missions';
import { loadDailyMissions, saveDailyMissions } from '../lib/storage';
import type { MatchResult } from '../game/types';
import { HomeScreen } from '../screens/HomeScreen';
import { isBackgroundMusicPlaying, startBackgroundMusic, stopBackgroundMusic } from '../lib/sound';

/**
 * Phase 3.10 — daily missions & rewards + background music.
 * App wiring (progress fold-in, wallet payout, music toggle effect)
 * is covered by inspection; here: mission logic, storage, the home
 * card claim flow, and the music pad lifecycle with a fake context.
 */

const DATE = '2026-12-25';
const FULL_PROGRESS = { games: 99, wins: 99, captures: 99, points: 9999, finished: 99, rolls: 999 };

function result(overrides: Partial<MatchResult> = {}): MatchResult {
  return {
    winnerColor: 'green',
    rankings: ['green', 'red'],
    players: [
      { color: 'green', name: 'You', kind: 'human', captures: 3, finishedTokens: 2, rolls: 10 },
      { color: 'red', name: 'CPU', kind: 'ai', captures: 1, finishedTokens: 0, rolls: 9 },
    ],
    durationMs: 60000,
    pointsForFirstHuman: 80,
    ...overrides,
  } as MatchResult;
}

describe('Phase 3.10 — daily mission selection', () => {
  it('is deterministic per date and rotates across days', () => {
    const a = getDailyMissions(DATE).map((m) => m.id);
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    expect(getDailyMissions(DATE).map((m) => m.id)).toEqual(a);
    const sets = new Set<string>();
    for (let d = 1; d <= 7; d++) sets.add(getDailyMissions(`2026-12-${String(d).padStart(2, '0')}`).map((m) => m.id).join(','));
    expect(sets.size).toBeGreaterThan(1);
  });
});

describe('Phase 3.10 — progress + claiming', () => {
  it('folds finished matches into today progress (first human seat)', () => {
    let s = emptyDailyState(DATE);
    s = applyMatchToDaily(s, result(), DATE);
    expect(s.progress).toMatchObject({ games: 1, wins: 1, captures: 3, points: 80, finished: 2, rolls: 10 });
    s = applyMatchToDaily(s, result({ winnerColor: 'red' }), DATE);
    expect(s.progress.games).toBe(2);
    expect(s.progress.wins).toBe(1);
  });

  it('a new day resets progress and blocks stale claims', () => {
    const s: DailyMissionsState = { date: DATE, progress: { ...FULL_PROGRESS }, claimed: [] };
    const next = refreshDailyState(s, '2026-12-26');
    expect(next.date).toBe('2026-12-26');
    expect(next.progress.games).toBe(0);
    expect(claimMission(s, getDailyMissions(DATE)[0].id, '2026-12-26')).toBeNull();
  });

  it('claiming pays once, only when complete and in today set', () => {
    const defs = getDailyMissions(DATE);
    const done: DailyMissionsState = { date: DATE, progress: { ...FULL_PROGRESS }, claimed: [] };
    const res = claimMission(done, defs[0].id, DATE);
    expect(res?.reward).toBe(defs[0].reward);
    expect(res?.state.claimed).toEqual([defs[0].id]);
    expect(claimMission(res!.state, defs[0].id, DATE)).toBeNull(); // twice
    const fresh = emptyDailyState(DATE);
    expect(claimMission(fresh, defs[0].id, DATE)).toBeNull(); // incomplete
    expect(claimMission(done, 'not-today', DATE)).toBeNull(); // unknown id
  });
});

describe('Phase 3.10 — storage', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips today state and discards stale/garbage data', () => {
    const today = todayKey();
    const state: DailyMissionsState = {
      date: today,
      progress: { games: 2, wins: 1, captures: 4, points: 120, finished: 1, rolls: 22 },
      claimed: ['win-1'],
    };
    saveDailyMissions(state);
    expect(loadDailyMissions()).toEqual(state);

    localStorage.setItem(
      'ludo-dz:daily-missions:v1',
      JSON.stringify({ date: '2020-01-01', progress: { games: 9 }, claimed: ['win-1', 'bogus'] }),
    );
    const loaded = loadDailyMissions();
    expect(loaded.date).toBe(today);
    expect(loaded.progress.games).toBe(0);
    expect(loaded.claimed).toEqual([]);
  });
});

describe('Phase 3.10 — home missions card', () => {
  beforeEach(() => localStorage.clear());

  it('renders today missions, claim buttons fire, claimed shows badge', async () => {
    const today = todayKey();
    const defs = getDailyMissions(today);
    const onClaimMission = vi.fn();
    const { rerender } = render(
      <HomeScreen
        t={ar}
        lang="ar"
        onNavigate={() => undefined}
        daily={{ date: today, progress: { ...FULL_PROGRESS }, claimed: [] }}
        onClaimMission={onClaimMission}
      />,
    );
    expect(screen.getByText(ar.missionsTitle)).toBeTruthy();
    const claimButtons = screen.getAllByRole('button', { name: new RegExp(ar.claimLabel) });
    expect(claimButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(claimButtons[0]);
    expect(onClaimMission).toHaveBeenCalledWith(defs[0].id);

    rerender(
      <HomeScreen
        t={ar}
        lang="ar"
        onNavigate={() => undefined}
        daily={{ date: today, progress: { ...FULL_PROGRESS }, claimed: [defs[0].id] }}
        onClaimMission={onClaimMission}
      />,
    );
    await waitFor(() => expect(screen.getByText(ar.claimedLabel)).toBeTruthy());
  });

  it('hides the card when no daily state is passed (legacy renders)', () => {
    render(<HomeScreen t={ar} lang="ar" onNavigate={() => undefined} />);
    expect(screen.queryByText(ar.missionsTitle)).toBeNull();
  });
});

/* Minimal fake Web Audio for the music pad lifecycle. */
class FakeParam {
  value = 0;
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
}
class FakeNode {
  connect(): unknown {
    return this;
  }
  disconnect(): void {}
}
class FakeOsc extends FakeNode {
  type = '';
  frequency = new FakeParam();
  start(): void {}
  stop(): void {}
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
}
class FakeFilter extends FakeNode {
  type = '';
  frequency = new FakeParam();
  Q = new FakeParam();
}
class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createOscillator(): FakeOsc {
    return new FakeOsc();
  }
  createGain(): FakeGain {
    return new FakeGain();
  }
  createBiquadFilter(): FakeFilter {
    return new FakeFilter();
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

describe('Phase 3.10 — background music', () => {
  beforeEach(() => {
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  });
  afterEach(() => {
    stopBackgroundMusic();
    delete (window as unknown as { AudioContext?: unknown }).AudioContext;
  });

  it('starts idempotently and stops cleanly', () => {
    expect(isBackgroundMusicPlaying()).toBe(false);
    startBackgroundMusic();
    expect(isBackgroundMusicPlaying()).toBe(true);
    startBackgroundMusic(); // idempotent
    expect(isBackgroundMusicPlaying()).toBe(true);
    stopBackgroundMusic();
    expect(isBackgroundMusicPlaying()).toBe(false);
  });
});
