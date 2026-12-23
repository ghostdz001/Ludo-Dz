import { useMemo } from 'react';

const DEFAULT_COLORS = ['#FFC857', '#2EA44F', '#D21034', '#FFF6E5', '#FF8A5B', '#C99327'];

/**
 * Lightweight CSS confetti for the winner screen (Phase 3.5B).
 * Purely decorative (aria-hidden, pointer-events-none); renders
 * nothing when `active` is false (reduced-motion users get a calm
 * winner screen). Pieces fall via the `ludo-confetti-fall` keyframes
 * defined in index.css.
 */
export function WinConfetti({
  active = true,
  pieces = 36,
  colors = DEFAULT_COLORS,
}: {
  active?: boolean;
  pieces?: number;
  colors?: string[];
}) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.9,
        duration: 2.4 + Math.random() * 1.8,
        size: 5 + Math.random() * 7,
        color: colors[i % colors.length],
        round: i % 3 === 0,
      })),
    // colors is a module-level default in practice; regenerate per mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pieces],
  );

  if (!active) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map((it, i) => (
        <span
          key={i}
          className="ludo-confetti-piece"
          style={{
            left: `${it.left}%`,
            width: it.size,
            height: it.size * 0.62,
            background: it.color,
            borderRadius: it.round ? '50%' : '2px',
            animationDelay: `${it.delay}s`,
            animationDuration: `${it.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
