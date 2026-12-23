import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function wakeLockApi(): { request: (type: 'screen') => Promise<WakeLockSentinelLike> } | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  return nav.wakeLock ?? null;
}

/**
 * Keeps the screen awake while `active` (Phase 3.5B: during a match).
 * Re-acquires automatically when the tab becomes visible again (the
 * browser releases the lock when the tab is hidden). No-ops safely
 * on browsers without the Wake Lock API.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = wakeLockApi();
    if (!active || !api) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        sentinel = await api.request('screen');
      } catch {
        sentinel = null; // denied (low battery, iframe policy…) — game continues
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void acquire();
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => undefined);
        sentinel = null;
      }
    };
  }, [active]);
}
