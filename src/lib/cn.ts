/** Tiny class-name joiner (no dependency needed for Phase 1). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
