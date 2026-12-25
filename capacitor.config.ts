import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Phase 3.9 — Capacitor preparation for an Android build.
 * The native `android/` project is generated LOCALLY on the dev
 * machine (`npm run cap:add`, see docs/CAPACITOR-ANDROID.md) and is
 * git-ignored; only this config + npm scripts live in the repo.
 */
const config: CapacitorConfig = {
  appId: 'com.ludodz.app',
  appName: 'Ludo DZ',
  webDir: 'dist',
  backgroundColor: '#06231A',
  android: {
    allowMixedContent: false,
  },
};

export default config;
