import { describe, expect, it } from 'vitest';
import { ar, en, fr, TRANSLATIONS } from '../i18n/translations';
import { WILAYAS } from '../data/wilayas';
import { getModes } from '../lib/modes';
import { DEFAULT_SETTINGS, defaultLocalConfig, PLAYER_COLOR_ORDER } from '../lib/types';

describe('i18n (Phase 1)', () => {
  it('Arabic is the default language', () => {
    expect(DEFAULT_SETTINGS.lang).toBe('ar');
    expect(TRANSLATIONS.ar).toBe(ar as never);
  });

  it('fr and en have exactly the same keys as ar (no missing shell strings)', () => {
    const arKeys = Object.keys(ar).sort();
    expect(Object.keys(fr).sort()).toEqual(arKeys);
    expect(Object.keys(en).sort()).toEqual(arKeys);
  });

  it('every translated string is non-empty', () => {
    for (const [lang, dict] of Object.entries(TRANSLATIONS)) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim(), `${lang}.${key}`).not.toBe('');
      }
    }
  });
});

describe('game modes honesty (Phase 1)', () => {
  it('local and CPU setup are available (Phase 3); online hub available since 3.7B', () => {
    const modes = getModes(ar as never);
    const byId = Object.fromEntries(modes.map((m) => [m.id, m]));
    expect(byId.local.available).toBe(true);
    expect(byId.local.target).toBe('setup');
    expect(byId.cpu.available).toBe(true);
    expect(byId.cpu.target).toBe('setup');
    // Phase 3.7B: the online card opens the rooms hub (local transport today).
    expect(byId.online.available).toBe(true);
    expect(byId.online.target).toBe('online');
  });
});

describe('local match config defaults', () => {
  it('builds 2/3/4 human seats in canonical colour order', () => {
    expect(defaultLocalConfig(2).players.map((p) => p.color)).toEqual(PLAYER_COLOR_ORDER.slice(0, 2));
    expect(defaultLocalConfig(3).players).toHaveLength(3);
    expect(defaultLocalConfig(4).players.every((p) => p.kind === 'human')).toBe(true);
  });
});

describe('wilayas data', () => {
  it('contains the 58 wilayas, unique, including Alger and Constantine', () => {
    expect(WILAYAS).toHaveLength(58);
    expect(new Set(WILAYAS).size).toBe(58);
    expect(WILAYAS).toContain('الجزائر العاصمة');
    expect(WILAYAS).toContain('قسنطينة');
  });
});
