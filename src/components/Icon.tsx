import type { SVGProps } from 'react';

export type IconName =
  | 'home' | 'play' | 'users' | 'cpu' | 'globe' | 'book' | 'gear'
  | 'user' | 'trophy' | 'lock' | 'check' | 'dice' | 'sparkles'
  | 'trash' | 'save' | 'chev' | 'star' | 'target' | 'download' | 'maximize'
  | 'share' | 'copy' | 'plus' | 'x' | 'bag';

/** Minimal hand-drawn stroke icon set (24×24) — no icon dependency needed. */
export function Icon({ name, className = 'h-5 w-5', filled = false }: { name: IconName; className?: string; filled?: boolean }) {
  const p: SVGProps<SVGSVGElement> = {
    viewBox: '0 0 24 24',
    fill: filled ? 'currentColor' : 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': true,
  };
  switch (name) {
    case 'home':
      return <svg {...p}><path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 9.8V20h11V9.8"/><path d="M10 20v-5h4v5"/></svg>;
    case 'play':
      return <svg {...p} fill="currentColor" stroke="none"><path d="M8 5.2v13.6c0 .9 1 1.5 1.8 1L20 13a1.15 1.15 0 0 0 0-2L9.8 4.2c-.8-.5-1.8.1-1.8 1Z"/></svg>;
    case 'users':
      return <svg {...p}><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="16.8" cy="9.5" r="2.6"/><path d="M17.5 15.2c1.8.3 2.9 1.6 3.2 3.8"/></svg>;
    case 'cpu':
      return <svg {...p}><rect x="7" y="7" width="10" height="10" rx="2"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx="1"/><path d="M10 7V4M14 7V4M10 20v-3M14 20v-3M7 10H4M7 14H4M20 10h-3M20 14h-3"/></svg>;
    case 'globe':
      return <svg {...p}><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5S9.6 5.8 12 3.5Z"/></svg>;
    case 'book':
      return <svg {...p}><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.7A1.7 1.7 0 0 0 5 19.7Z"/><path d="M5 19.7A1.7 1.7 0 0 1 6.7 18H19v3H6.5A1.5 1.5 0 0 1 5 19.5Z"/><path d="M9 7.5h6M9 11h4"/></svg>;
    case 'gear':
      return <svg {...p}><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>;
    case 'user':
      return <svg {...p}><circle cx="12" cy="8.2" r="3.6"/><path d="M5 20c.9-3.6 3.6-5.4 7-5.4s6.1 1.8 7 5.4"/></svg>;
    case 'trophy':
      return <svg {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 5.5H5a3 3 0 0 0 3.2 3M16 5.5h3a3 3 0 0 1-3.2 3"/><path d="M12 13v3M8.5 20h7M12 16v2l-1.8 2h3.6L12 20"/></svg>;
    case 'lock':
      return <svg {...p}><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="15.2" r="1.3" fill="currentColor" stroke="none"/></svg>;
    case 'check':
      return <svg {...p}><path d="m4.5 12.5 5 5 10-11"/></svg>;
    case 'dice':
      return <svg {...p}><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.5" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.5" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r="1.5" fill="currentColor" stroke="none"/></svg>;
    case 'sparkles':
      return <svg {...p}><path d="M12 3.5 13.7 8l4.5 1.7-4.5 1.7L12 16l-1.7-4.6L5.8 9.7 10.3 8Z"/><path d="M18.5 14.5l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8Z"/></svg>;
    case 'trash':
      return <svg {...p}><path d="M4.5 6.5h15M9.5 6V4.8A1 1 0 0 1 10.5 3.8h3a1 1 0 0 1 1 1V6"/><path d="M6.5 6.5l1 13h9l1-13"/><path d="M10 10.5v6M14 10.5v6"/></svg>;
    case 'bag':
      return <svg {...p}><path d="M5.5 8h13l-1 12h-11Z"/><path d="M8.7 8V6.6a3.3 3.3 0 0 1 6.6 0V8"/><path d="M9.2 12.4h5.6"/></svg>;
    case 'save':
      return <svg {...p}><path d="M5 4h11l3 3v13H5Z"/><path d="M8 4v5h7V4M8 20v-7h8v7"/></svg>;
    case 'chev':
      return <svg {...p}><path d="m14.5 5.5-6 6.5 6 6.5"/></svg>;
    case 'star':
      return <svg {...p} fill="currentColor" stroke="none"><path d="m12 3 2.7 5.6 6.1.8-4.4 4.2 1 6L12 16.7l-5.4 2.9 1-6L3.2 9.4l6.1-.8Z"/></svg>;
    case 'target':
      return <svg {...p}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>;
    case 'download':
      return <svg {...p}><path d="M12 4v10M8.2 10.2 12 14l3.8-3.8M4.5 19.5h15"/></svg>;
    case 'maximize':
      return <svg {...p}><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/></svg>;
    case 'share':
      return <svg {...p}><circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M8.3 10.8 15.2 6.7M8.3 13.2l6.9 4.1"/></svg>;
    case 'copy':
      return <svg {...p}><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>;
    case 'plus':
      return <svg {...p}><path d="M12 5v14M5 12h14"/></svg>;
    case 'x':
      return <svg {...p}><path d="M6 6l12 12M18 6 6 18"/></svg>;
    default:
      return <svg {...p}><circle cx="12" cy="12" r="9"/></svg>;
  }
}
