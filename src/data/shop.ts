import type { GameCharacter, Rarity } from './characters';
import type { Lang } from '../lib/types';

/**
 * Phase 3.8 — shop catalog.
 *
 * Characters: every hero except the starter (fares-alger, always
 * owned) can be bought with coins at a price by rarity. The free
 * wilaya unlock (isUnlockedByWilaya) stays as an alternative path;
 * buying simply shortcuts it and is stored in selection.unlockedIds.
 */

export const STARTER_CHARACTER_ID = 'fares-alger';

export const CHAR_PRICE: Record<Rarity, number> = {
  common: 150,
  rare: 300,
  epic: 600,
  legendary: 1000,
};

export function priceForCharacter(c: GameCharacter): number {
  return CHAR_PRICE[c.rarity] ?? 300;
}

/** A dice skin recolors the die (bg gradient + pip color) everywhere. */
export interface DiceSkinDef {
  id: string;
  name: Record<Lang, string>;
  bg: string;
  dot: string;
  price: number;
}

const L = (ar: string, fr: string, en: string): Record<Lang, string> => ({ ar, fr, en });

export const DICE_SKINS: DiceSkinDef[] = [
  {
    id: 'gold',
    name: L('ذهبي ملكي', 'Doré royal', 'Royal gold'),
    bg: 'linear-gradient(145deg,#FFE9A8,#F0B93B)',
    dot: '#8A5A00',
    price: 400,
  },
  {
    id: 'night',
    name: L('ليلي', 'Nocturne', 'Night'),
    bg: 'linear-gradient(145deg,#232B4D,#0A0F24)',
    dot: '#FFC857',
    price: 400,
  },
  {
    id: 'rose',
    name: L('وردي', 'Rose', 'Rose'),
    bg: 'linear-gradient(145deg,#FFD9EC,#FF8FB8)',
    dot: '#A4133C',
    price: 300,
  },
  {
    id: 'ocean',
    name: L('محيطي', 'Océan', 'Ocean'),
    bg: 'linear-gradient(145deg,#A5EBFF,#1D7FB8)',
    dot: '#06304D',
    price: 300,
  },
  {
    id: 'emerald',
    name: L('زمردي', 'Émeraude', 'Emerald'),
    bg: 'linear-gradient(145deg,#C2F5DE,#149E6B)',
    dot: '#04301F',
    price: 500,
  },
  {
    id: 'crimson',
    name: L('قرمزي', 'Cramoisi', 'Crimson'),
    bg: 'linear-gradient(145deg,#FFC0B8,#D21034)',
    dot: '#FFF3E2',
    price: 500,
  },
];

export function getDiceSkin(id: string | null | undefined): DiceSkinDef | null {
  if (!id) return null;
  return DICE_SKINS.find((s) => s.id === id) ?? null;
}
