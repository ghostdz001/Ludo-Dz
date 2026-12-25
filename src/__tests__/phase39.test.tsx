import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ar } from '../i18n/translations';
import { Layout } from '../components/Layout';
import { WEB_APP_MANIFEST } from '../lib/pwaManifest';

/**
 * Phase 3.9 — mobile app shell: every screen lives in one centered
 * phone-width column with a bottom nav (no desktop sidebar), and the
 * PWA manifest is a standalone app (any orientation) with install icons.
 */

describe('Phase 3.9 — app shell layout', () => {
  it('caps content in a phone column and keeps the shop in the bottom nav', () => {
    const { container } = render(
      <Layout screen="home" onNavigate={vi.fn()} t={ar} profileName="Host" profileColor="green">
        <p>CONTENT</p>
      </Layout>,
    );
    expect(screen.getByText('CONTENT')).toBeTruthy();
    expect(container.querySelector('[class*="max-w-[30rem]"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(ar.navShop) })).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(ar.navLeaderboard) })).toBeTruthy();
  });
});

describe('Phase 3.9 — PWA manifest', () => {
  it('is a standalone app for any orientation with full icon set + shortcuts', () => {
    expect(WEB_APP_MANIFEST.display).toBe('standalone');
    expect(WEB_APP_MANIFEST.orientation).toBe('any');
    const sizes = (WEB_APP_MANIFEST.icons ?? []).map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect((WEB_APP_MANIFEST.icons ?? []).some((i) => i.purpose?.includes('maskable'))).toBe(true);
    expect(WEB_APP_MANIFEST.shortcuts?.length).toBe(2);
  });
});
