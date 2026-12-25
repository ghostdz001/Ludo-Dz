import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Phase 3.18 — the in-game turn header must stay visible on short
 * phones. It used to be `display: none` under 700px portrait height,
 * so iPhone SE (667px) screenshots lost the dice chip + «دور لاعب 1»
 * entirely while taller phones showed them. The header compacts
 * instead (38px chip, 17px title, 11px subtitle) within the pause
 * button's row height, keeping the 278px board-fit reserve valid.
 */
describe('Phase 3.18 — turn header on short portrait viewports', () => {
  const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');

  it('never hides the turn info on short portrait screens', () => {
    expect(css).not.toContain('.ludo-game-turninfo { display: none; }');
  });

  it('compacts the turn header under 700px portrait and keeps the board reserve', () => {
    const shortPortrait = css.slice(css.indexOf('@media (orientation: portrait) and (max-height: 700px)'));
    expect(shortPortrait).toContain('.ludo-game-turninfo h1 { font-size: 17px');
    expect(shortPortrait).toContain('.ludo-game-turninfo p { font-size: 11px');
    // Board fit reserve for short portrait is unchanged (278px), so
    // phase35 board math (BOARD_CHROME_PX.portrait) still holds.
    expect(css).toContain('calc(100dvh - 278px)');
  });
});
