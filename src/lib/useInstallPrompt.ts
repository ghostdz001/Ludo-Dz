import { useCallback, useEffect, useReducer } from 'react';

/** Minimal shape of the (non-standard) BeforeInstallPromptEvent. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedFlag = false;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((l) => l());
}

/* Registered at module import so an early beforeinstallprompt is never missed. */
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedFlag = true;
    notify();
  });
}

/** True when the app already runs installed (standalone display mode). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (installedFlag) return true;
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  } catch {
    /* matchMedia unavailable — fall through to the iOS flag */
  }
  return !!(window.navigator as Navigator & { standalone?: boolean }).standalone;
}

/**
 * iOS/iPadOS detection for devices that never fire beforeinstallprompt
 * (Safari needs the manual Share → Add to Home Screen flow instead).
 */
export function isIosDevice(
  nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> | undefined =
    typeof navigator === 'undefined' ? undefined : navigator,
): boolean {
  if (!nav) return false;
  const ua = nav.userAgent ?? '';
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  // iPadOS 13+ reports as macOS but has touch support
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

export interface InstallPromptState {
  /** A native install prompt is available right now. */
  canPrompt: boolean;
  /** True when already installed/running standalone. */
  standalone: boolean;
  /** iOS/iPadOS (manual instructions instead of a native prompt). */
  ios: boolean;
  /** Trigger the native prompt; resolves to the user's choice. */
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

export function useInstallPrompt(): InstallPromptState {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const listener = () => force();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return 'unavailable' as const;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      deferredPrompt = null;
      installedFlag = true;
      notify();
    }
    return choice.outcome;
  }, []);

  return {
    canPrompt: deferredPrompt !== null,
    standalone: isStandalone(),
    ios: isIosDevice(),
    promptInstall,
  };
}
