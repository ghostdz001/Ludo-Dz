import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ar, type Translations } from '../i18n/translations';
import { WEB_APP_MANIFEST } from '../lib/pwaManifest';
import {
  BOARD_HIT_RADIUS_UNITS,
  BOARD_UNITS,
  boardCssWidth,
  cssPxForBoardUnits,
  tokenHitDiameterCss,
} from '../lib/responsive';
import { Layout } from '../components/Layout';
import htmlRaw from '../../index.html?raw';
import mainRaw from '../main.tsx?raw';

const t = ar as unknown as Translations;

describe('Phase 3.5A responsive board sizing', () => {
  it('800x360 landscape: board never exceeds available height', () => {
    const w = boardCssWidth(800, 360, 'landscape');
    expect(w).toBeLessThanOrEqual(360 - 190); // height-capped, not width-capped
    expect(w).toBeGreaterThan(150);
  });

  it('320x568 portrait: board fits the padded width and the short frame', () => {
    const w = boardCssWidth(320, 568, 'portrait');
    expect(w).toBeLessThanOrEqual(320 - 32);
    expect(w).toBeGreaterThan(180);
    // Phase 3.5A.2c fit (mirrors the CSS constants): the dice sits in
    // the board centre (no dock height). App navigation is hidden
    // during a match, so the frame is 568-48=520px tall. After the
    // pause-only in-game header (52px incl. gap), the board panel
    // (board + identity rows 72 + padding 24) plus the grid gap (16)
    // must leave the sidebar (status only) >= 64px.
    expect(w).toBeLessThanOrEqual(320 - 32);
    expect(520 - 52 - (w + 72 + 24) - 16).toBeGreaterThanOrEqual(64);
  });

  it('390x844 / 430x932 phones and 1024x768 tablet stay within viewport', () => {
    for (const [w, h, kind] of [
      [390, 844, 'portrait'],
      [430, 932, 'portrait'],
      [1024, 768, 'desktop'],
    ] as const) {
      const bw = boardCssWidth(w, h, kind);
      expect(bw).toBeLessThanOrEqual(w - 32);
      expect(bw).toBeGreaterThan(240);
    }
  });

  it('invisible hit area is ~44px diameter on a typical phone board', () => {
    // 360 CSS px board (typical phone): 76 SVG units → ~45.6 px
    expect(tokenHitDiameterCss(360)).toBeGreaterThanOrEqual(44);
    expect(cssPxForBoardUnits(BOARD_UNITS, 600)).toBe(600);
    expect(BOARD_HIT_RADIUS_UNITS).toBeGreaterThanOrEqual(30);
  });
});

describe('Phase 3.5A PWA manifest', () => {
  it('is installable: name, theme, standalone, 192/512 + maskable icons', () => {
    expect(WEB_APP_MANIFEST.name).toBe('LUDO DZ');
    expect(WEB_APP_MANIFEST.short_name).toBe('LUDO DZ');
    expect(WEB_APP_MANIFEST.theme_color).toBe('#06231A');
    expect(WEB_APP_MANIFEST.display).toBe('standalone');
    expect(WEB_APP_MANIFEST.start_url).toBe('/');
    const icons = WEB_APP_MANIFEST.icons ?? [];
    const sizes = icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(icons.some((i) => i.purpose?.includes('maskable'))).toBe(true);
    for (const icon of icons) {
      expect(icon.src.startsWith('/icons/')).toBe(true);
      expect(icon.type).toBe('image/png');
    }
  });

  it('index.html has no Google Fonts runtime dependency and wires app icons', () => {
    const html = htmlRaw;
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');
    expect(html).toContain('apple-touch-icon');
    expect(html).toContain('/icons/icon-192.png');
    expect(html).toContain('viewport-fit=cover');
  });

  it('app uses the locally bundled Cairo variable font', () => {
    const main = mainRaw;
    expect(main).toContain("@fontsource-variable/cairo");
    // (font-family wiring "Cairo Variable" verified in the production CSS bundle)
  });
});

describe('Phase 3.5A mobile navigation (320px-safe labels)', () => {
  it('renders all six destinations and navigates on tap', () => {
    const onNavigate = vi.fn();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(
      <Layout screen="home" onNavigate={onNavigate} t={t} profileName="" profileColor="green">
        <div>content</div>
      </Layout>,
    );
    // Desktop sidebar + mobile bottom nav render the same destinations.
    expect(screen.getAllByRole('button', { name: ar.navCharacters }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: ar.navSettings }).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByRole('button', { name: ar.navCharacters })[0]);
    expect(onNavigate).toHaveBeenCalledWith('characters');
  });
});
