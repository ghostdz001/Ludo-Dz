import { beforeEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ar, type Translations } from '../i18n/translations';
import { speedFactorFor } from '../game/useLudoGame';
import { isIosDevice, isStandalone } from '../lib/useInstallPrompt';
import { loadSettings } from '../lib/storage';
import { WinConfetti } from '../components/WinConfetti';
import { InstallAppButton } from '../components/InstallAppButton';
import type { AppSettings } from '../lib/types';

const t = ar as unknown as Translations;
const SETTINGS_KEY = 'ludo-dz:settings:v1';

beforeEach(() => {
  localStorage.clear();
});

describe('Phase 3.5B — game speed pacing', () => {
  it('maps each speed setting to its multiplier', () => {
    expect(speedFactorFor('slow')).toBe(1.5);
    expect(speedFactorFor('normal')).toBe(1);
    expect(speedFactorFor('fast')).toBe(0.5);
  });

  it('defaults to normal when the stored speed is missing or invalid', () => {
    expect(loadSettings().gameSpeed).toBe('normal');

    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ lang: 'ar', gameSpeed: 'turbo' as AppSettings['gameSpeed'] }),
    );
    expect(loadSettings().gameSpeed).toBe('normal');
  });

  it('persists a valid stored speed choice', () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ lang: 'fr', gameSpeed: 'fast' } satisfies Partial<AppSettings>),
    );
    const loaded = loadSettings();
    expect(loaded.gameSpeed).toBe('fast');
    expect(loaded.lang).toBe('fr');
  });
});

describe('Phase 3.5B — PWA install detection', () => {
  it('detects iPhone/iPad user agents and iPadOS touch Macs', () => {
    expect(
      isIosDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }),
    ).toBe(true);
    expect(
      isIosDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', platform: 'iPad', maxTouchPoints: 5 }),
    ).toBe(true);
    expect(
      isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', platform: 'MacIntel', maxTouchPoints: 5 }),
    ).toBe(true);
  });

  it('does not flag desktop browsers as iOS', () => {
    expect(
      isIosDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36', platform: 'Win32', maxTouchPoints: 0 }),
    ).toBe(false);
    expect(
      isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }),
    ).toBe(false);
  });

  it('renders no install button when no prompt is available (never a dead button)', () => {
    expect(isStandalone()).toBe(false);
    const { container } = render(<InstallAppButton t={t} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('Phase 3.5B — win confetti', () => {
  it('renders the requested number of decorative pieces when active', () => {
    const { container } = render(<WinConfetti active pieces={12} />);
    expect(container.querySelectorAll('.ludo-confetti-piece')).toHaveLength(12);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('renders nothing when inactive (reduced-motion users)', () => {
    const { container } = render(<WinConfetti active={false} />);
    expect(container.firstChild).toBeNull();
  });
});
