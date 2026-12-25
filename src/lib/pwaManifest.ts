import type { ManifestOptions } from 'vite-plugin-pwa';

/**
 * Installable PWA manifest (Phase 3.5A). The service worker precaches
 * only the static application shell + local fonts — there is no
 * authenticated or online data to cache (the game is fully offline).
 */
export const WEB_APP_MANIFEST: Partial<ManifestOptions> = {
  name: 'LUDO DZ',
  short_name: 'LUDO DZ',
  description: 'لودو DZ — لعبة اللودو الجزائرية. العب محلياً مع الأصدقاء والعائلة أو ضد الكمبيوتر، بالعربية وبدعم كامل RTL.',
  lang: 'ar',
  dir: 'rtl',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  categories: ['games', 'entertainment'],
  background_color: '#06231A',
  theme_color: '#06231A',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    {
      name: 'العب ضد الكمبيوتر',
      short_name: 'ضد الكمبيوتر',
      url: '/#/setup',
      icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'العب أونلاين',
      short_name: 'أونلاين',
      url: '/#/online',
      icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
};
