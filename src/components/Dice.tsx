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
 * drag/flick of the dice (Phase 3.5A.1). Shorter touches are treated
 * as accidental and never roll.
 */
export const DICE_DRAG_THRESHOLD_PX = 32;

const MAX_DRAG_OFFSET_PX = 46;

/**
 * Interactive 3D-style dice (Phase 3.5A.1).
 *
 * The player drags/flicks the dice (mouse or touch) to roll: a
 * deliberate gesture of at least DICE_DRAG_THRESHOLD_PX triggers
 * `onClick` exactly once on release. A plain tap does nothing, which
 * prevents accidental rolls. Keyboard users can focus the dice and
 * press Enter/Space for the same action. While `rolling`, the engine
 * hook cycles cosmetic faces and settles on the true rolled value —
 * this component only ever displays the `value` it is given.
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
  const rolledRef = useRef(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);

  const endDrag = () => {
    startRef.current = null;
    setDrag(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || startRef.current) return;
    startRef.current = { x: e.clientX, y: e.clientY };
    rolledRef.current = false;
    setDrag({ dx: 0, dy: 0 });
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* pointer capture unsupported — dragging still tracked via bubbling */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || !interactive) return;
    const clamp = (v: number) => Math.max(-MAX_DRAG_OFFSET_PX, Math.min(MAX_DRAG_OFFSET_PX, v));
    setDrag({ dx: clamp(e.clientX - start.x), dy: clamp(e.clientY - start.y) });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const shouldRoll = interactive && dist >= DICE_DRAG_THRESHOLD_PX && !rolledRef.current;
    if (shouldRoll && onClick) {
      rolledRef.current = true;
      onClick();
    }
    endDrag();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || !onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  const ariaLabel = `${label}: ${value ?? '—'}${interactive && hint ? ` — ${hint}` : ''}`;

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
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative h-24 w-24 shrink-0 touch-none select-none rounded-[1.6rem] sm:h-28 sm:w-28',
        rolling && 'animate-dice-tumble',
        interactive && 'cursor-grab active:cursor-grabbing hover:brightness-105',
        drag && 'cursor-grabbing',
        (!interactive) && 'cursor-default',
        className,
      )}
      style={{
        background: 'var(--theme-dice-bg, #FFFDF6)',
        boxShadow:
          'inset 0 2px 3px rgba(255,255,255,0.9), inset 0 -6px 10px rgba(0,0,0,0.18), inset -4px 0 8px rgba(0,0,0,0.08), 0 10px 22px rgba(0,0,0,0.45)',
        touchAction: 'none',
        transform: drag
          ? `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx * 0.22}deg)`
          : undefined,
        transition: drag ? undefined : 'transform 240ms ease-out',
      }}
    >
      {/* Glossy 3D face shading */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[1.6rem] bg-gradient-to-br from-white/45 via-transparent to-black/15"
      />
      {(PIPS[shown] ?? PIPS[6]).map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={cn('pointer-events-none absolute h-[19%] w-[19%] rounded-full shadow-inner', POS[pos])}
          style={{
            background: 'var(--theme-dice-dot, #D21034)',
            boxShadow: 'inset 0 2px 3px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.5)',
          }}
        />
      ))}
    </div>
  );
}
