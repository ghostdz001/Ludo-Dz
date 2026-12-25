import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { ar, type Translations } from '../i18n/translations';
import {
  BASE_SLOT_RADIUS,
  BASE_TOKEN_RADIUS,
  CLUSTER_OFFSETS,
  visualBaseSpot,
} from '../components/LudoBoard';
import { DICE_DRAG_THRESHOLD_PX, Dice } from '../components/Dice';
import { boardIdentitySlots, GameScreen } from '../screens/GameScreen';
import { Layout } from '../components/Layout';
import { CHARACTERS, getCharacterById } from '../data/characters';
import { WILAYAS } from '../data/wilayas';
import { buildTheme } from '../lib/theme';
import type { PlayerState } from '../game/types';

const t = ar as unknown as Translations;

/* ---------------- 1. Token positioning inside home yards ---------------- */

describe('Phase 3.5A.1 base token geometry', () => {
  const ORIGINS = { red: [0, 0], green: [360, 0], blue: [0, 360], yellow: [360, 360] } as const;

  it('every visual base spot sits inside the yard inner panel (48..192 local)', () => {
    for (const color of Object.keys(ORIGINS) as Array<keyof typeof ORIGINS>) {
      const [ox, oy] = ORIGINS[color];
      const seen = new Set<string>();
      for (let tokenIndex = 0; tokenIndex < 4; tokenIndex++) {
        const spot = visualBaseSpot(color, tokenIndex);
        // slot circle fully inside the inner panel
        expect(spot.x - BASE_SLOT_RADIUS).toBeGreaterThanOrEqual(ox + 48);
        expect(spot.x + BASE_SLOT_RADIUS).toBeLessThanOrEqual(ox + 192);
        expect(spot.y - BASE_SLOT_RADIUS).toBeGreaterThanOrEqual(oy + 48);
        expect(spot.y + BASE_SLOT_RADIUS).toBeLessThanOrEqual(oy + 192);
        // token fully inside its slot circle (same centre, smaller radius)
        expect(BASE_TOKEN_RADIUS).toBeLessThan(BASE_SLOT_RADIUS);
        seen.add(`${spot.x},${spot.y}`);
      }
      expect(seen.size).toBe(4); // four evenly spaced, distinct positions
    }
  });

  it('shared-cell cluster offsets keep mini tokens inside their cell', () => {
    // cell half-size is 20 units; shrunk shared radius is 10 (LudoBoard)
    for (const [dx, dy] of CLUSTER_OFFSETS) {
      expect(Math.abs(dx) + 10).toBeLessThanOrEqual(20);
      expect(Math.abs(dy) + 10).toBeLessThanOrEqual(20);
    }
  });
});

/* ---------------- 2. Drag/swipe dice ---------------- */

function renderDice(props: Partial<Parameters<typeof Dice>[0]> = {}) {
  const onClick = vi.fn();
  const utils = render(
    <Dice
      value={4}
      label={ar.diceLabel}
      hint={ar.diceDragHint}
      onClick={onClick}
      {...props}
    />,
  );
  const el = utils.getByRole('button');
  return { onClick, el, ...utils };
}

// jsdom drops clientX from PointerEvent init dicts, so assign directly.
const pe = (el: Element, type: string, x: number, y: number, pointerType: 'touch' | 'mouse' = 'touch') => {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(ev, { clientX: x, clientY: y, pointerId: 1, pointerType });
  fireEvent(el, ev);
};
const pd = (el: Element, x: number, y: number) => pe(el, 'pointerdown', x, y);
const pm = (el: Element, x: number, y: number) => pe(el, 'pointermove', x, y);
const pu = (el: Element, x: number, y: number) => pe(el, 'pointerup', x, y);

describe('Phase 3.5A.1 drag/swipe dice', () => {
  it('requires a deliberate drag of at least the threshold distance', () => {
    expect(DICE_DRAG_THRESHOLD_PX).toBeGreaterThanOrEqual(24);
    const { onClick, el } = renderDice();
    // accidental short touch: down + tiny move + up must NOT roll
    pd(el, 100, 100); pm(el, 108, 104); pu(el, 108, 104);
    expect(onClick).not.toHaveBeenCalled();
    // plain tap (no move) must NOT roll either
    pd(el, 100, 100); pu(el, 100, 100);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('a deliberate drag triggers exactly one roll per gesture', () => {
    const { onClick, el } = renderDice();
    pd(el, 100, 100);
    pm(el, 150, 112);
    pu(el, 165, 118);
    expect(onClick).toHaveBeenCalledTimes(1);
    // trailing move/up events from the same gesture do not re-roll
    pm(el, 220, 160);
    pu(el, 220, 160);
    expect(onClick).toHaveBeenCalledTimes(1);
    // a new deliberate gesture rolls again (engine guards duplicates)
    pd(el, 60, 60);
    pm(el, 60, 130);
    pu(el, 60, 135);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('supports mouse dragging as well as touch', () => {
    const { onClick, el } = renderDice();
    pe(el, 'pointerdown', 10, 10, 'mouse');
    pe(el, 'pointermove', 90, 20, 'mouse');
    pe(el, 'pointerup', 95, 22, 'mouse');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('keyboard Enter/Space rolls; other keys do not', () => {
    const { onClick, el } = renderDice();
    fireEvent.keyDown(el, { key: 'Enter' });
    expect(onClick).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(el, { key: ' ' });
    expect(onClick).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(el, { key: 'a' });
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('never rolls while disabled or rolling', () => {
    const disabled = renderDice({ disabled: true });
    pd(disabled.el, 0, 0); pm(disabled.el, 120, 40); pu(disabled.el, 130, 40);
    fireEvent.keyDown(disabled.el, { key: 'Enter' });
    expect(disabled.onClick).not.toHaveBeenCalled();
    disabled.unmount();

    const rolling = renderDice({ rolling: true });
    pd(rolling.el, 0, 0); pm(rolling.el, 120, 40); pu(rolling.el, 130, 40);
    fireEvent.keyDown(rolling.el, { key: 'Enter' });
    expect(rolling.onClick).not.toHaveBeenCalled();
  });
});

/* ---------------- 3+4. In-board identities & per-player themes ---------------- */

function mkPlayer(
  color: PlayerState['color'],
  over: Partial<PlayerState> = {},
): PlayerState {
  return {
    color,
    name: color,
    kind: 'human',
    aiDifficulty: 'medium',
    characterId: 'fares-alger',
    tokens: [0, 1, 2, 3].map((tokenIndex) => ({ color, tokenIndex, progress: -1 })),
    captures: 0,
    rolls: 0,
    sixes: 0,
    ...over,
  } as unknown as PlayerState;
}

describe('Phase 3.5A.1 board identity slots', () => {
  it('maps each colour to its yard corner with player number and character', () => {
    const players = [
      mkPlayer('green', { characterId: 'yasmin' }),
      mkPlayer('red', { characterId: 'zighoud-youcef' }),
      mkPlayer('blue', { characterId: 'ibn-sahara' }),
      mkPlayer('yellow', { characterId: 'el-rahal' }),
    ];
    const slots = boardIdentitySlots(players, 1);
    const byCorner = Object.fromEntries(slots.map((s) => [s.corner, s.identity]));
    expect(byCorner.tl?.color).toBe('red');
    expect(byCorner.tl?.playerNumber).toBe(2);
    expect(byCorner.tl?.character.id).toBe('zighoud-youcef');
    expect(byCorner.tr?.color).toBe('green');
    expect(byCorner.tr?.playerNumber).toBe(1);
    expect(byCorner.bl?.color).toBe('blue');
    expect(byCorner.br?.color).toBe('yellow');
  });

  it('active identity (and therefore theme) follows the turn', () => {
    const players = [mkPlayer('green'), mkPlayer('red'), mkPlayer('blue'), mkPlayer('yellow')];
    const activeAt = (i: number) =>
      boardIdentitySlots(players, i).filter((s) => s.identity?.isActive).map((s) => s.identity!.color);
    expect(activeAt(0)).toEqual(['green']);
    expect(activeAt(1)).toEqual(['red']);
    expect(activeAt(3)).toEqual(['yellow']);
  });

  it('2-player and 3-player games leave the absent corners empty', () => {
    const two = boardIdentitySlots([mkPlayer('green'), mkPlayer('red')], 0);
    expect(two.map((s) => [s.corner, s.identity?.color ?? null])).toEqual([
      ['tl', 'red'],
      ['tr', 'green'],
      ['bl', null],
      ['br', null],
    ]);
    const three = boardIdentitySlots([mkPlayer('green'), mkPlayer('red'), mkPlayer('blue')], 0);
    expect(three.find((s) => s.corner === 'br')?.identity).toBeNull();
    expect(three.find((s) => s.corner === 'bl')?.identity?.color).toBe('blue');
  });

  it('each character produces a distinct personal theme (dice + backdrop colours)', () => {
    const zy = buildTheme(getCharacterById('zighoud-youcef'));
    const fa = buildTheme(getCharacterById('fares-alger'));
    expect(zy.characterId).toBe('zighoud-youcef');
    expect(zy.environmentId).toBe('constantine');
    expect(zy.diceDot).toBe(zy.primary2);
    expect(zy.bg1).not.toBe(fa.bg1);
    expect(zy.diceDot).not.toBe(fa.diceDot);
  });
});

describe('Phase 3.5A.1 GameScreen integration', () => {
  it('renders per-player corner chips, active highlight and active theme backdrop', () => {
    const { container } = render(
      <GameScreen
        t={t}
        lang="ar"
        config={[
          { color: 'red', name: 'أحمد', kind: 'human', characterId: 'zighoud-youcef' },
          { color: 'yellow', name: 'Sara', kind: 'human', characterId: 'fares-alger' },
        ]}
        sound={false}
        haptics={false}
        reducedMotion
        onSoundChange={vi.fn()}
        onSaveGame={vi.fn()}
        onFinish={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    const chips = [...container.querySelectorAll<HTMLElement>('[data-player-chip]')];
    expect(chips.map((c) => c.dataset.playerChip).sort()).toEqual(['red', 'yellow']);
    const red = chips.find((c) => c.dataset.playerChip === 'red')!;
    expect(red.dataset.corner).toBe('tl');
    expect(red.dataset.character).toBe('zighoud-youcef');
    expect(red.dataset.active).toBe('true'); // first player starts
    const yellow = chips.find((c) => c.dataset.playerChip === 'yellow')!;
    expect(yellow.dataset.corner).toBe('br');
    expect(yellow.dataset.active).toBeUndefined();
    // active player's theme drives the backdrop atmosphere
    expect(container.querySelector('[data-active-theme]')?.getAttribute('data-active-theme')).toBe(
      'zighoud-youcef',
    );
    // the drag dice is present and labelled for keyboard users
    const dice = container.querySelector('[aria-label^="النرد"]');
    expect(dice).not.toBeNull();
    expect(dice?.getAttribute('aria-label')).toContain('اسحب النرد');
  });
});

/* ---------------- 5. Sidebar hidden only during gameplay ---------------- */

describe('Phase 3.5A.1 navigation hidden during matches', () => {
  it('Layout root carries ludo-in-game only on the game screen', () => {
    const game = render(
      <Layout screen="game" onNavigate={vi.fn()} t={t} profileName="" profileColor="green">
        <div>match</div>
      </Layout>,
    );
    expect((game.container.firstElementChild as HTMLElement).classList.contains('ludo-in-game')).toBe(true);
    // Phase 3.9: no desktop aside anymore (mobile app shell); the
    // header/bottom-nav hooks the in-game CSS relies on still exist.
    expect(game.container.querySelector('.ludo-app-aside')).toBeNull();
    expect(game.container.querySelector('.ludo-app-mobileheader')).not.toBeNull();
    expect(game.container.querySelector('.ludo-app-bottomnav')).not.toBeNull();
    game.unmount();

    const home = render(
      <Layout screen="home" onNavigate={vi.fn()} t={t} profileName="" profileColor="green">
        <div>home</div>
      </Layout>,
    );
    expect((home.container.firstElementChild as HTMLElement).classList.contains('ludo-in-game')).toBe(false);
  });
});

/* ---------------- Zighoud Youcef record ---------------- */

describe('Phase 3.5A.1 Zighoud Youcef character', () => {
  it('is a real, selectable character with complete localized copy', () => {
    const zy = getCharacterById('zighoud-youcef');
    expect(zy.id).toBe('zighoud-youcef');
    expect(zy.name.ar).toBe('زيغود يوسف');
    expect(zy.name.fr).toBe('Zighoud Youcef');
    expect(zy.name.en).toBe('Zighoud Youcef');
    for (const lang of ['ar', 'fr', 'en'] as const) {
      expect(zy.desc[lang].length).toBeGreaterThan(20);
      expect(zy.personality[lang].length).toBeGreaterThan(0);
    }
    // unlock wilaya exists in the real wilaya list
    expect(WILAYAS).toContain(zy.homeWilaya);
    // unique palette primary (phase2 uniqueness invariant)
    const primaries = CHARACTERS.map((c) => c.palette.primary);
    expect(new Set(primaries).size).toBe(primaries.length);
    expect(CHARACTERS.some((c) => c.id === zy.id)).toBe(true);
    expect(CHARACTERS.filter((c) => c.id === zy.id)).toHaveLength(1);
  });
});
