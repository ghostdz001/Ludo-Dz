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

/** Animated dice. Colours come from the active character theme (Phase 2). */
export function Dice({
  value,
  rolling = false,
  disabled = false,
  label,
  onClick,
  className,
}: {
  value: number | null;
  rolling?: boolean;
  disabled?: boolean;
  label: string;
  onClick?: () => void;
  className?: string;
}) {
  const shown = value ?? 6;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-label={`${label}: ${value ?? '—'}`}
      className={cn(
        'relative h-20 w-20 shrink-0 rounded-[1.3rem] shadow-dz-glow transition',
        rolling && 'animate-dice-tumble',
        onClick && !disabled && 'hover:brightness-105 active:scale-95',
        (disabled || !onClick) && 'cursor-default',
        className,
      )}
      style={{ background: 'var(--theme-dice-bg, #FFFDF6)' }}
    >
      {(PIPS[shown] ?? PIPS[6]).map((pos) => (
        <span
          key={pos}
          className={cn('absolute h-[18%] w-[18%] rounded-full shadow-inner', POS[pos])}
          style={{ background: 'var(--theme-dice-dot, #D21034)' }}
        />
      ))}
    </button>
  );
}
