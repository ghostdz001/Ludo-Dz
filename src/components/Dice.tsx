import { useRef, useState } from 'react';
import { cn } from '../lib/cn';

const PIPS: Record<number, string[]> = {
  1: ['center'],
  2: ['tl', 'br'],
  3: ['tl', 'center', 'br'],
  4: ['tl', 'tr', 'bl', 'br'],
  5: ['tl', 'tr', 'center', 'bl', 'br'],
  6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br'],
};

const POS: Record<string, string> = {
  tl: 'left-[18%] top-[18%]',
  tr: 'right-[18%] top-[18%]',
  ml: 'left-[18%] top-1/2 -translate-y-1/2',
  mr: 'right-[18%] top-1/2 -translate-y-1/2',
  center: 'left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2',
  bl: 'bottom-[18%] left-[18%]',
  br: 'bottom-[18%] right-[18%]',
};

/**
 * Minimum pointer travel (CSS px) that counts as a deliberate
 * drag/flick of the dice (Phase 3.5A.1, kept in 3.5A.2). Shorter
 * touches are accidental and never roll.
 */
export const DICE_DRAG_THRESHOLD_PX = 32;

const MAX_DRAG_OFFSET_PX = 64;

interface DragState {
  dx: number;
  dy: number;
  /** Extra Z-rotation (deg) from drag direction + flick velocity. */
  rz: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Physical in-board dice (Phase 3.5A.2).
 *
 * The player grabs the dice and drags/flicks it (mouse or touch):
 * the dice follows the pointer with 3D tilt (rotateX/rotateY from
 * drag direction, extra spin from flick velocity). Releasing after
 * a deliberate gesture (>= DICE_DRAG_THRESHOLD_PX) triggers exactly
 * one roll via `onClick`; the dice then tumbles back to its dock
 * position with a bounce while the engine hook cycles cosmetic
 * faces and settles on the true result — the face shown here is
 * always the engine `value`. Short taps never roll. Keyboard:
 * Enter/Space activates the same roll.
 */
export function Dice({
  value,
  rolling = false,
  disabled = false,
  label,
  hint,
  onClick,
  className,
}: {
  value: number | null;
  rolling?: boolean;
  disabled?: boolean;
  label: string;
  /** Accessible hint appended to the aria-label (drag instruction). */
  hint?: string;
  onClick?: () => void;
  className?: string;
}) {
  const shown = value ?? 6;
  const interactive = !!onClick && !disabled && !rolling;
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const velocityRef = useRef(0);
  const rolledRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [returning, setReturning] = useState(false);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const tiltFor = (dx: number, dy: number): DragState => ({
    dx,
    dy,
    rz: clamp(dx * 0.18 + velocityRef.current * 26, -30, 30),
  });

  /** Ease the dice back to its dock with a soft bounce. */
  const snapBack = (from: DragState | null) => {
    startRef.current = null;
    lastRef.current = null;
    setDrag(from);
    setReturning(true);
    clearTimers();
    timersRef.current.push(
      window.setTimeout(() => setDrag(null), 30),
      window.setTimeout(() => setReturning(false), 500),
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || startRef.current) return;
    clearTimers();
    setReturning(false);
    startRef.current = { x: e.clientX, y: e.clientY };
    lastRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    velocityRef.current = 0;
    rolledRef.current = false;
    setDrag({ dx: 0, dy: 0, rz: 0 });
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* pointer capture unsupported — dragging still tracked via bubbling */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || !interactive) return;
    const now = performance.now();
    const last = lastRef.current;
    if (last) {
      const dt = Math.max(now - last.t, 1);
      const inst = Math.hypot(e.clientX - last.x, e.clientY - last.y) / dt; // px/ms
      velocityRef.current = velocityRef.current * 0.65 + inst * 0.35;
      lastRef.current = { x: e.clientX, y: e.clientY, t: now };
    }
    setDrag(
      tiltFor(
        clamp(e.clientX - start.x, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
        clamp(e.clientY - start.y, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
      ),
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start) return;
    const rawDx = e.clientX - start.x;
    const rawDy = e.clientY - start.y;
    const dist = Math.hypot(rawDx, rawDy);
    const finalDrag = tiltFor(
      clamp(rawDx, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
      clamp(rawDy, -MAX_DRAG_OFFSET_PX, MAX_DRAG_OFFSET_PX),
    );
    const shouldRoll = interactive && dist >= DICE_DRAG_THRESHOLD_PX && !rolledRef.current;
    if (shouldRoll && onClick) {
      rolledRef.current = true;
      onClick();
    }
    snapBack(finalDrag);
  };

  const handlePointerCancel = () => {
    if (startRef.current) snapBack(drag);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || !onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  const ariaLabel = `${label}: ${value ?? '—'}${interactive && hint ? ` — ${hint}` : ''}`;

  const transform = drag
    ? `translate(${drag.dx}px, ${drag.dy}px) perspective(520px) ` +
      `rotateX(${clamp(-drag.dy * 0.32, -24, 24)}deg) ` +
      `rotateY(${clamp(drag.dx * 0.32, -24, 24)}deg) ` +
      `rotate(${drag.rz}deg) scale(1.06)`
    : undefined;

  return (
    <div
      role="button"
      tabIndex={interactive ? 0 : -1}
      aria-label={ariaLabel}
      aria-disabled={interactive ? undefined : true}
      title={hint}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
      className={cn(
        'ludo-dice relative h-24 w-24 shrink-0 touch-none select-none sm:h-28 sm:w-28',
        interactive && 'cursor-grab active:cursor-grabbing hover:brightness-105',
        drag && 'cursor-grabbing',
        !interactive && 'cursor-default',
        className,
      )}
      style={{
        touchAction: 'none',
        transform,
        transition: returning
          ? 'transform 440ms cubic-bezier(.2, 1.45, .36, 1)'
          : drag
            ? undefined
            : 'transform 200ms ease-out',
      }}
    >
      {/* Face (tumbles independently while the engine rolls) */}
      <div
        aria-hidden="true"
        className={cn(
          'ludo-dice-face absolute inset-0 rounded-[1.6rem]',
          rolling && 'animate-dice-tumble',
        )}
        style={{
          background: 'var(--theme-dice-bg, #FFFDF6)',
          boxShadow:
            'inset 0 2px 3px rgba(255,255,255,0.9), inset 0 -6px 10px rgba(0,0,0,0.18), inset -4px 0 8px rgba(0,0,0,0.08), 0 12px 24px rgba(0,0,0,0.45)',
        }}
      >
        {/* Glossy 3D face shading */}
        <span className="pointer-events-none absolute inset-0 rounded-[1.6rem] bg-gradient-to-br from-white/45 via-transparent to-black/15" />
        {(PIPS[shown] ?? PIPS[6]).map((pos) => (
          <span
            key={pos}
            className={cn('pointer-events-none absolute h-[19%] w-[19%] rounded-full', POS[pos])}
            style={{
              background: 'var(--theme-dice-dot, #D21034)',
              boxShadow: 'inset 0 2px 3px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.5)',
            }}
          />
        ))}
      </div>
    </div>
  );
}
