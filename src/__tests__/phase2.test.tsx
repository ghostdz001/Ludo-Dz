import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ar, type Translations } from '../i18n/translations';
import {
  ACCESSORY_NAMES,
  CHARACTERS,
  RARITY_ORDER,
  getCharacterById,
  isUnlockedByWilaya,
  isValidCharacterId,
} from '../data/characters';
import { ENVIRONMENTS, getEnvironment } from '../data/environments';
import { WILAYAS } from '../data/wilayas';
import { buildTheme, themeCssVars } from '../lib/theme';
import { loadSelection, saveSelection } from '../lib/storage';
import { CharactersScreen } from '../screens/CharactersScreen';

const t = ar as unknown as Translations;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const LANGS = ['ar', 'fr', 'en'] as const;

describe('Phase 2 character data validity', () => {
  it('has at least 12 characters with unique ids', () => {
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(12);
    const ids = CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(isValidCharacterId(id)).toBe(true);
    expect(isValidCharacterId('does-not-exist')).toBe(false);
  });

  it('covers all four rarities and all six environments', () => {
    const rarities = new Set(CHARACTERS.map((c) => c.rarity));
    for (const r of RARITY_ORDER) expect(rarities.has(r)).toBe(true);
    const envIds = new Set(CHARACTERS.map((c) => c.envId));
    for (const e of ENVIRONMENTS) expect(envIds.has(e.id)).toBe(true);
  });

  it('every character has ar/fr/en name, description and personality', () => {
    for (const c of CHARACTERS) {
      for (const lang of LANGS) {
        expect(c.name[lang].trim(), `${c.id}.name.${lang}`).not.toBe('');
        expect(c.desc[lang].trim(), `${c.id}.desc.${lang}`).not.toBe('');
        expect(c.personality[lang].trim(), `${c.id}.personality.${lang}`).not.toBe('');
        expect(c.wilayaLabel[lang].trim(), `${c.id}.wilaya.${lang}`).not.toBe('');
        expect(ACCESSORY_NAMES[c.accessory][lang].trim()).not.toBe('');
      }
    }
  });

  it('every character has a unique accessory and valid palette/UI hex colours', () => {
    const accessories = CHARACTERS.map((c) => c.accessory);
    expect(new Set(accessories).size).toBe(accessories.length);
    for (const c of CHARACTERS) {
      for (const v of Object.values(c.palette)) expect(v).toMatch(HEX);
      for (const v of Object.values(c.ui)) expect(v).toMatch(HEX);
      expect(WILAYAS).toContain(c.homeWilaya);
    }
  });

  it('unlock-by-wilaya matches the character home wilaya only', () => {
    const constantine = getCharacterById('fares-constantine');
    expect(isUnlockedByWilaya(constantine, 'قسنطينة')).toBe(true);
    expect(isUnlockedByWilaya(constantine, 'وهران')).toBe(false);
  });
});

describe('Phase 2 environments', () => {
  it('defines the eight Algerian environments with unique ids and patterns', () => {
    expect(ENVIRONMENTS).toHaveLength(8);
    expect(new Set(ENVIRONMENTS.map((e) => e.id)).size).toBe(8);
    for (const e of ENVIRONMENTS) {
      expect(e.patternClass).toMatch(/^dz-pattern-/);
      for (const v of Object.values(e.scene)) expect(v).toMatch(HEX);
      for (const lang of LANGS) {
        expect(e.name[lang].trim()).not.toBe('');
        expect(e.desc[lang].trim()).not.toBe('');
      }
      expect(getEnvironment(e.id).id).toBe(e.id);
    }
  });
});

describe('Phase 2 dynamic theme engine', () => {
  it('builds a complete, distinct theme per character', () => {
    const primaries = CHARACTERS.map((c) => buildTheme(c).primary);
    expect(new Set(primaries).size).toBe(CHARACTERS.length);
    for (const c of CHARACTERS) {
      const theme = buildTheme(c);
      expect(theme.characterId).toBe(c.id);
      expect(theme.environmentId).toBe(c.envId);
      expect(theme.patternClass).toBe(getEnvironment(c.envId).patternClass);
      for (const k of ['bg1', 'bg2', 'bg3', 'primary', 'primary2', 'accent', 'accent2', 'surface', 'diceDot'] as const) {
        expect(theme[k]).toMatch(HEX);
      }
      const vars = themeCssVars(theme) as Record<string, string>;
      expect(vars['--theme-primary']).toBe(theme.primary);
      expect(vars['--theme-accent']).toBe(theme.accent);
      expect(vars['--theme-dice-dot']).toBe(theme.diceDot);
    }
  });
});

describe('Phase 2 selection persistence', () => {
  beforeEach(() => window.localStorage.clear());

  it('round-trips the selected character and unlocked roster', () => {
    saveSelection({ characterId: 'najma-algeria', unlockedIds: ['najma-algeria', 'fares-alger'] });
    const loaded = loadSelection();
    expect(loaded.characterId).toBe('najma-algeria');
    expect(loaded.unlockedIds).toEqual(['najma-algeria', 'fares-alger']);
  });

  it('falls back to the starter hero and drops invalid ids', () => {
    window.localStorage.setItem(
      'ludo-dz:selection:v1',
      JSON.stringify({ characterId: 'bogus', unlockedIds: ['bogus', 'yasmin'] }),
    );
    const loaded = loadSelection();
    expect(loaded.characterId).toBe('fares-alger');
    expect(loaded.unlockedIds).toEqual(['yasmin']);
  });
});

describe('Phase 2 gallery UI (Arabic default)', () => {
  it('shows locked state + wilaya unlock hint in the detail dialog', () => {
    render(
      <CharactersScreen
        t={t}
        lang="ar"
        selectedId="fares-alger"
        unlockedIds={['fares-alger']}
        onSelect={() => undefined}
        onPreview={() => undefined}
        onNavigate={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'ابن الصحراء' }));
    expect(screen.getByText(new RegExp(ar.unlockByWilaya))).toBeInTheDocument();
    expect(screen.getByText('ورقلة')).toBeInTheDocument();
  });

  it('selecting an unlocked character calls onSelect and theme preview calls onPreview', () => {
    const onSelect = vi.fn();
    const onPreview = vi.fn();
    render(
      <CharactersScreen
        t={t}
        lang="ar"
        selectedId="fares-alger"
        unlockedIds={['fares-alger', 'yasmin']}
        onSelect={onSelect}
        onPreview={onPreview}
        onNavigate={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'ياسمين' }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(ar.selectCharacter) }));
    expect(onSelect).toHaveBeenCalledWith('yasmin');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(ar.previewTheme) }));
    expect(onPreview).toHaveBeenCalledWith('yasmin');
  });
});
