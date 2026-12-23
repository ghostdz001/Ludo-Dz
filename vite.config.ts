import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { WEB_APP_MANIFEST } from './src/lib/pwaManifest';
import type { ManifestOptions } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: WEB_APP_MANIFEST as ManifestOptions,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      workbox: {
        // Precache ONLY the static shell (JS/CSS/HTML/icons/local fonts).
        // The game is fully offline/local — no API or authenticated
        // responses exist that could be cached incorrectly.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    // Phase 3.7: realtime backend (server/server.ts) on the same origin.
    proxy: {
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
    proxy: {
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
