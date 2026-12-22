import { cn } from '../lib/cn';

/**
 * LUDO DZ emblem: a Ludo board seen from above — four coloured homes
 * (green / DZ-red / gold-yellow / blue) around a cream centre with a star.
 */
export function BrandMark({ className = 'h-11 w-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="LUDO DZ">
      <rect x="1.5" y="1.5" width="61" height="61" rx="14" fill="#06231A" stroke="#FFC857" strokeOpacity="0.55" strokeWidth="2" />
      <rect x="8" y="8" width="21" height="21" rx="5" fill="#0B8A46" />
      <rect x="35" y="8" width="21" height="21" rx="5" fill="#D21034" />
      <rect x="8" y="35" width="21" height="21" rx="5" fill="#2E7DE9" />
      <rect x="35" y="35" width="21" height="21" rx="5" fill="#FFC21F" />
      <circle cx="18.5" cy="18.5" r="5.2" fill="#FFF6E5" />
      <circle cx="45.5" cy="18.5" r="5.2" fill="#FFF6E5" />
      <circle cx="18.5" cy="45.5" r="5.2" fill="#FFF6E5" />
      <circle cx="45.5" cy="45.5" r="5.2" fill="#FFF6E5" />
      <circle cx="32" cy="32" r="9" fill="#FFF6E5" stroke="#06231A" strokeWidth="1.6" />
      <path d="M32 25.5l2 4.1 4.5.6-3.3 3.1.8 4.5-4-2.2-4 2.2.8-4.5-3.3-3.1 4.5-.6Z" fill="#006233" />
    </svg>
  );
}

export function BrandWordmark({ t, compact = false }: { t: { brandName: string; brandSub: string }; compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <BrandMark className={compact ? 'h-10 w-10' : 'h-12 w-12'} />
      <span className="leading-none">
        <span className="block text-xl font-black tracking-tight text-cream-100">
          {t.brandName}
        </span>
        <span className="dz-ltr mt-1 block text-[10px] font-bold tracking-[0.32em] text-gold-400">
          {t.brandSub}
        </span>
      </span>
    </span>
  );
}

export function DzFlagStrip({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-1.5 w-full overflow-hidden rounded-full', className)} aria-hidden="true">
      <span className="h-full flex-1 bg-dz-400" />
      <span className="h-full flex-1 bg-cream-100" />
      <span className="h-full flex-1 bg-dzred-500" />
    </span>
  );
}
