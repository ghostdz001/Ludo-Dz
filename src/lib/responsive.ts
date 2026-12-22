/**
 * Responsive board sizing helpers (Phase 3.5A).
 * The GameScreen applies the same formulas in CSS (see .ludo-board-fit
 * in index.css); these pure functions mirror them so the math is
 * unit-testable (e.g. 800×360 landscape must never overflow height).
 */

/** Board SVG viewBox units (LudoBoard uses a 600×600 coordinate space). */
export const BOARD_UNITS = 600;

/**
 * Invisible touch-target radius (SVG units) around movable tokens and
 * destinations. Diameter ≈ 76 units → ~44 CSS px on a 350 px board.
 */
export const BOARD_HIT_RADIUS_UNITS = 38;

/** Converts board SVG units to CSS pixels for a rendered board width. */
export function cssPxForBoardUnits(units: number, boardCssWidthPx: number): number {
  return (units / BOARD_UNITS) * boardCssWidthPx;
}

/** Diameter (CSS px) of the invisible token/destination hit area. */
export function tokenHitDiameterCss(boardCssWidthPx: number): number {
  return cssPxForBoardUnits(BOARD_HIT_RADIUS_UNITS * 2, boardCssWidthPx);
}

export type BoardFitKind = 'portrait' | 'landscape' | 'desktop';

/** Vertical chrome (headers/nav/padding) reserved above/below the board. */
export const BOARD_CHROME_PX: Record<BoardFitKind, number> = {
  // Portrait (Phase 3.5A.2c): frame offset + in-game header + identity
  // rows + panel padding + legend + sidebar slice. The dice now sits
  // in the board centre (no dock height). CSS uses 356px on tall
  // portrait and this 278px value on short portrait (<=700px tall).
  portrait: 278,
  // Phone landscape (very short viewports; frame min-height applies).
  // Taller landscape/desktop viewports reserve 282px in CSS instead.
  landscape: 190,
  desktop: 282,
};

/**
 * CSS width the board should occupy for a viewport: never wider than
 * the padded content box, never taller than the available height.
 */
export function boardCssWidth(viewportW: number, viewportH: number, kind: BoardFitKind): number {
  const availW = Math.max(240, viewportW - 32);
  const availH = Math.max(160, viewportH - BOARD_CHROME_PX[kind]);
  return Math.min(availW, availH);
}
