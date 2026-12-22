import type { CSSProperties } from 'react';
import type { GameCharacter } from '../data/characters';
import { getEnvironment, type Environment } from '../data/environments';

export interface ThemeConfig {
  characterId: string;
  environmentId: Environment['id'];
  bg1: string;
  bg2: string;
  bg3: string;
  primary: string;
  primary2: string;
  accent: string;
  accent2: string;
  accentInk: string;
  surface: string;
  surface2: string;
  line: string;
  glow: string;
  diceBg: string;
  diceDot: string;
  patternClass: string;
}

const SURFACE2: Record<string, string> = {
  'fares-alger': '#0A3D2C',
  'yasmin': '#3A1428',
  'fares-casbah': '#132A44',
  'ibn-sahara': '#3A2410',
  'fares-constantine': '#0A3A44',
  'fares-oran': '#07395E',
  'najma-algeria': '#33103F',
  'el-rahal': '#33300F',
  'el-hakawati': '#3F1020',
  'fares-tlemcen': '#37200F',
  'daughter-kabylie': '#123B26',
  'guardian-oasis': '#0B3D34',
  'zighoud-youcef': '#0C3B2C',
};

/**
 * Builds the full dynamic UI theme for a character from its authored
 * palette + its environment. The result is applied as CSS variables
 * on the app root (see App.tsx) and consumed by real components —
 * backdrop, surfaces, buttons, dice, board frame, patterns.
 */
export function buildTheme(character: GameCharacter): ThemeConfig {
  const env = getEnvironment(character.envId);
  const ui = character.ui;
  return {
    characterId: character.id,
    environmentId: env.id,
    bg1: ui.bg1,
    bg2: ui.bg2,
    bg3: ui.bg3,
    primary: ui.primary,
    primary2: ui.primary2,
    accent: ui.accent,
    accent2: ui.accent2,
    accentInk: '#10231A',
    surface: ui.surface,
    surface2: SURFACE2[character.id] ?? ui.surface,
    line: ui.accent + '40',
    glow: ui.accent + '59',
    diceBg: '#FFFDF6',
    diceDot: ui.primary2,
    patternClass: env.patternClass,
  };
}

/** Maps a theme to the CSS custom properties used across the app. */
export function themeCssVars(theme: ThemeConfig): CSSProperties {
  return {
    '--theme-bg1': theme.bg1,
    '--theme-bg2': theme.bg2,
    '--theme-bg3': theme.bg3,
    '--theme-primary': theme.primary,
    '--theme-primary2': theme.primary2,
    '--theme-accent': theme.accent,
    '--theme-accent2': theme.accent2,
    '--theme-accent-ink': theme.accentInk,
    '--theme-surface': theme.surface,
    '--theme-surface2': theme.surface2,
    '--theme-line': theme.line,
    '--theme-glow': theme.glow,
    '--theme-dice-bg': theme.diceBg,
    '--theme-dice-dot': theme.diceDot,
  } as CSSProperties;
}
