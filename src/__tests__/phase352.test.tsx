import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ar, type Translations } from '../i18n/translations';
import { LudoBoard } from '../components/LudoBoard';
import { Dice } from '../components/Dice';
import { GameScreen } from '../screens/GameScreen';
import type { GameState, PlayerState } from '../game/types';

const t = ar as unknown as Translations;

function mkPlayer(
  color: PlayerState['color'],
  progresses: number[],
  over: Partial<PlayerState> = {},
): PlayerState {
  return {
    color,
    name: color,
    kind: 'human',
    aiDifficulty: 'medium',
    characterId: 'fares-alger',
    tokens: progresses.map((progress, tokenIndex) => ({ color, tokenIndex, progress })),
    captures: 0,
    rolls: 1,
    sixes: 0,
    ...over,
  } as unknown as PlayerState;
}

/** Red to move (dice 2): token 1 on progress 10 is legal; base tokens are not. */
function mkMoveState(): GameState {
  return {
    players: [
      mkPlayer('red', [10, -1, -1, -1], { name: 'أحمد' }),
      mkPlayer('yellow', [20, -1, -1, -1], { name: 'Sara' }),
    ],
    currentPlayerIndex: 0,
    diceValue: 2,
    phase: 'move',
    consecutiveSixes: 0,
    winnerColor: null,
    rankings: [],
    turnNumber: 1,
    startedAt: 1700000000000,
  } as unknown as GameState;
}

// jsdom drops clientX from PointerEvent init dicts, so assign directly.
const pe = (el: Element, type: string, x: number, y: number) => {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(ev, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch' });
  fireEvent(el, ev);
};

/* ---------------- Direct token interaction on the board ---------------- */

describe('Phase 3.5A.2 direct board token selection', () => {
  it('clicking a legal glowing token reports that exact token', () => {
    const onTokenClick = vi.fn();
    render(
      <LudoBoard
        state={mkMoveState()}
        selectedTokenIndex={null}
        animToken={null}
        captureFlashTrackIndex={null}
        tokenLabel={ar.tokenLabel}
        onTokenClick={onTokenClick}
      />,
    );
    const movable = screen.getByRole('button', { name: `${ar.tokenLabel} 1` });
    fireEvent.click(movable);
    expect(onTokenClick).toHaveBeenCalledTimes(1);
    expect(onTokenClick).toHaveBeenCalledWith('red', 0);
    // keyboard activation on the same board token works too
    fireEvent.keyDown(movable, { key: 'Enter' });
    expect(onTokenClick).toHaveBeenCalledTimes(2);
  });

  it('tokens without a legal move cannot be selected (illegal tokens stay put)', () => {
    const onTokenClick = vi.fn();
    render(
      <LudoBoard
        state={mkMoveState()}
        selectedTokenIndex={null}
        animToken={null}
        captureFlashTrackIndex={null}
        tokenLabel={ar.tokenLabel}
        onTokenClick={onTokenClick}
      />,
    );
    // red tokens 2..4 are in base and illegal with a roll of 2 — clicking
    // their board tokens must never report a selection
    for (const el of screen.getAllByText('2')) fireEvent.click(el);
    expect(onTokenClick).not.toHaveBeenCalledWith('red', 1);
    // opponent tokens are not buttons at all
    expect(screen.queryByRole('button', { name: `${ar.tokenLabel} 3` })).toBeNull();
  });
});

/* ---------------- GameScreen: no shortcut panel, dice in board ---------------- */

describe('Phase 3.5A.2 GameScreen direct play', () => {
  it('has no token shortcut buttons and moves the tapped board token via the engine', async () => {
    const onSaveGame = vi.fn();
    const { container } = render(
      <GameScreen
        t={t}
        lang="ar"
        config={[
          { color: 'red', name: 'أحمد', kind: 'human', characterId: 'fares-alger' },
          { color: 'yellow', name: 'Sara', kind: 'human', characterId: 'fares-alger' },
        ]}
        initialState={mkMoveState()}
        sound={false}
        haptics={false}
        reducedMotion
        onSoundChange={vi.fn()}
        onSaveGame={onSaveGame}
        onFinish={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    // the old sidebar selection panel and its numbered shortcut buttons are gone
    expect(screen.queryByText(ar.waitingForMove)).toBeNull();
    const htmlButtons = [...container.querySelectorAll('button')];
    expect(htmlButtons.every((b) => !b.textContent?.includes(ar.tokenLabel))).toBe(true);
    // status now points at the board itself
    expect(screen.getByText(ar.tapTokenToMove)).not.toBeNull();

    // dice sits in the middle of the board, not in the sidebar
    const center = container.querySelector('[data-dice-center]');
    expect(center).not.toBeNull();
    expect(center!.closest('.ludo-board-cell')).not.toBeNull();
    expect(center!.closest('.ludo-board-square')).not.toBeNull();
    expect(container.querySelector('.ludo-sidebar-scroll')).toBeNull(); // Phase 3.7H: sidebar removed — turn status is a small chip above the board
    expect(center!.querySelector('[aria-label^="النرد"]')).not.toBeNull();

    // tap the glowing board token -> engine moves it 10 -> 12 and persists
    const tokenBtn = screen.getByRole('button', { name: `${ar.tokenLabel} 1` });
    fireEvent.click(tokenBtn);
    await waitFor(
      () => {
        const saved = onSaveGame.mock.calls.map((c) => c[0]).filter(Boolean);
        const last = saved[saved.length - 1] as GameState | undefined;
        expect(last?.players[0]?.tokens[0]?.progress).toBe(12);
      },
      { timeout: 3000 },
    );
  });
});

/* ---------------- Physical dice movement ---------------- */

describe('Phase 3.5A.2 dice follows the pointer', () => {
  it('translates and tilts with drag direction, then settles back after release', async () => {
    const onClick = vi.fn();
    const { getByRole } = render(
      <Dice value={5} label={ar.diceLabel} hint={ar.diceDragHint} onClick={onClick} />,
    );
    const el = getByRole('button');

    // Phase 3.7N: real cube — six physical faces; value 5 faces front
    // (cube rotateX(-90deg)) and its face carries 5 pips + 1 gloss layer.
    const faces = el.querySelectorAll('.ludo-dice-face');
    expect(faces).toHaveLength(6);
    expect((el.querySelector('.ludo-dice-cube') as HTMLElement).style.transform).toContain(
      'rotateX(-90deg)',
    );
    const fiveFace = [...faces].find((f) =>
      (f as HTMLElement).style.transform.includes('rotateX(90deg) translateZ'),
    );
    expect(fiveFace?.querySelectorAll(':scope > span')).toHaveLength(6);

    pe(el, 'pointerdown', 100, 100);
    pe(el, 'pointermove', 150, 112);
    // follows the pointer (lifted above the fingertip) and tilts towards it
    expect(el.style.transform).toContain('translate(50px, -42px)');
    expect(el.style.transform).toContain('rotateY(16deg)');
    expect(el.style.transform).toMatch(/rotateX\(-3\.84\d*deg\)/);

    pe(el, 'pointerup', 165, 118);
    expect(onClick).toHaveBeenCalledTimes(1);
    // drag transform clears; the dice rests near the centre again
    await waitFor(() => {
      expect(el.style.transform).toContain('translate(');
      expect(el.style.transform).not.toContain('165px');
    }, { timeout: 1500 });
  });

  it('each roll lands at a new near-centre spot; a short tap only wiggles', async () => {
    const spy = vi
      .spyOn(Math, 'random')
      .mockReturnValueOnce(0.75) // x -> +21%
      .mockReturnValueOnce(0.25) // y -> -21%
      .mockReturnValue(0.5);
    const onClick = vi.fn();
    const { getByRole, rerender } = render(
      <Dice value={3} label={ar.diceLabel} hint={ar.diceDragHint} onClick={onClick} />,
    );
    const el = getByRole('button');

    // short tap: wiggle feedback, never a roll
    pe(el, 'pointerdown', 100, 100);
    pe(el, 'pointerup', 104, 102);
    expect(onClick).not.toHaveBeenCalled();
    expect(el.querySelector('.ludo-dice-scene')?.classList.contains('ludo-dice-wiggle')).toBe(true);

    // roll starts -> dice moves to its new random near-centre resting spot
    rerender(<Dice value={3} rolling label={ar.diceLabel} hint={ar.diceDragHint} onClick={onClick} />);
    await waitFor(() => expect(el.style.transform).toContain('translate(21%, -21%)'));
    expect(el.querySelector('.ludo-dice-cube')?.classList.contains('ludo-dice-rolling')).toBe(true);
    spy.mockRestore();
  });

  it('cube orients every value to the front (3.7N)', () => {
    const expected: Record<number, string> = {
      1: 'rotateX(0deg) rotateY(0deg)',
      2: 'rotateX(90deg) rotateY(0deg)',
      3: 'rotateX(0deg) rotateY(-90deg)',
      4: 'rotateX(0deg) rotateY(90deg)',
      5: 'rotateX(-90deg) rotateY(0deg)',
      6: 'rotateX(0deg) rotateY(180deg)',
    };
    for (const [v, tf] of Object.entries(expected)) {
      const { unmount } = render(
        <Dice value={Number(v)} label={ar.diceLabel} onClick={() => undefined} />,
      );
      const cube = document.querySelector('.ludo-dice-cube') as HTMLElement;
      expect(cube.style.transform).toBe(tf);
      unmount();
    }
  });

  it('tilt reverses sign when dragging the opposite way', () => {
    const onClick = vi.fn();
    const { getByRole } = render(
      <Dice value={2} label={ar.diceLabel} hint={ar.diceDragHint} onClick={onClick} />,
    );
    const el = getByRole('button');
    pe(el, 'pointerdown', 150, 100);
    pe(el, 'pointermove', 110, 88);
    expect(el.style.transform).toContain('translate(-40px, -66px)');
    expect(el.style.transform).toMatch(/rotateY\(-12\.8\d*deg\)/);
    pe(el, 'pointercancel', 110, 88);
    expect(onClick).not.toHaveBeenCalled(); // cancelled drag never rolls
  });
});
