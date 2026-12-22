import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Icon } from './Icon';

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        'rounded-3xl border border-cream-100/10 bg-night-850/80 shadow-dz-card backdrop-blur',
        className,
      )}
    >
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function PrimaryButton({ className, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-dz-400 to-dz-600 px-6 py-3.5',
        'text-base font-extrabold text-white shadow-dz-pop transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:saturate-50',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function GoldButton({ className, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-gold-400 to-gold-600 px-6 py-3.5',
        'text-base font-black text-night-900 shadow-dz-glow transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function GhostButton({ className, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-2xl border border-cream-100/20 bg-cream-100/5 px-6 py-3.5',
        'text-base font-bold text-cream-100 transition hover:bg-cream-100/10 active:scale-[0.98]',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'green' | 'red' | 'muted' }) {
  const tones = {
    gold: 'bg-gold-400/15 text-gold-400 border-gold-400/40',
    green: 'bg-dz-400/15 text-emerald-300 border-dz-300/40',
    red: 'bg-dzred-500/15 text-red-300 border-dzred-400/40',
    muted: 'bg-cream-100/10 text-cream-200/80 border-cream-100/20',
  } as const;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold', tones[tone])}>
      {children}
    </span>
  );
}

/** Accessible switch used by Settings. */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-8 w-14 shrink-0 rounded-full border transition-colors',
        checked ? 'border-dz-300 bg-dz-500' : 'border-cream-100/25 bg-night-800',
      )}
    >
      <span
        className={cn(
          'absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-cream-50 shadow transition-all',
          // knob moves toward the inline-end side (RTL-aware via logical inset)
          checked ? 'start-[26px]' : 'start-[3px]',
        )}
      />
    </button>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  icon,
  onBack,
  backLabel,
}: {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  onBack?: () => void;
  backLabel?: string;
}) {
  return (
    <header className="animate-fade-up">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-cream-100/15 bg-cream-100/5 px-4 py-2 text-sm font-bold text-cream-200 transition hover:bg-cream-100/10"
        >
          <Icon name="chev" className="h-4 w-4 -scale-x-100 rtl:scale-x-100" />
          {backLabel}
        </button>
      ) : null}
      <div className="flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-dz-400 to-dz-600 text-white shadow-dz-pop">
          {icon}
        </span>
        <div>
          <h1 className="text-3xl font-black tracking-tight text-cream-50 sm:text-4xl">{title}</h1>
          {subtitle ? <p className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-cream-200/80">{subtitle}</p> : null}
        </div>
      </div>
    </header>
  );
}

/** Small coloured token dot used for player colours everywhere. */
const COLOR_HEX: Record<string, string> = {
  green: '#1DB954',
  red: '#E63B4E',
  blue: '#2E7DE9',
  yellow: '#FFC21F',
};
export function colorHex(color: string): string {
  return COLOR_HEX[color] ?? '#888';
}

export function TokenDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      className={cn('inline-block h-5 w-5 rounded-full border-2 border-white/85 shadow', className)}
      style={{ backgroundColor: colorHex(color) }}
      aria-hidden="true"
    />
  );
}
