import { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { HomeScreen } from './screens/HomeScreen';
import { ModesScreen } from './screens/ModesScreen';
import { LocalSetupScreen } from './screens/LocalSetupScreen';
import { HowToPlayScreen } from './screens/HowToPlayScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { TRANSLATIONS } from './i18n/translations';
import {
  clearAllLocalData,
  loadLocalConfig,
  loadProfile,
  loadSettings,
  saveLocalConfig,
  saveProfile,
  saveSettings,
} from './lib/storage';
import { playClick } from './lib/sound';
import {
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  defaultLocalConfig,
  type AppSettings,
  type LocalMatchConfig,
  type PlayerProfile,
  type ScreenId,
} from './lib/types';

const SCREENS: ScreenId[] = ['home', 'modes', 'setup', 'howto', 'settings', 'profile'];

function screenFromHash(): ScreenId {
  const raw = window.location.hash.replace(/^#\/?/, '') as ScreenId;
  return SCREENS.includes(raw) ? raw : 'home';
}

/**
 * LUDO DZ — Phase 1 application shell.
 * Arabic is the default language (RTL). Settings, profile and the local
 * match setup persist in LocalStorage. The playable engine arrives in Phase 2.
 */
export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [localConfig, setLocalConfig] = useState<LocalMatchConfig>(() => loadLocalConfig());
  const [screen, setScreen] = useState<ScreenId>(() => screenFromHash());

  const t = TRANSLATIONS[settings.lang];

  /* Hash routing (works from file previews, dev servers and static hosting) */
  useEffect(() => {
    const onHash = () => setScreen(screenFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback(
    (s: ScreenId) => {
      if (settings.sound) playClick();
      if (screenFromHash() === s) {
        setScreen(s);
      } else {
        window.location.hash = `/${s}`;
      }
    },
    [settings.sound],
  );

  /* Persist + apply language/direction/reduced-motion globally */
  useEffect(() => {
    saveSettings(settings);
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
  }, [settings]);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  const handleLocalConfig = useCallback((c: LocalMatchConfig) => {
    setLocalConfig(c);
    saveLocalConfig(c);
  }, []);

  const resetAll = useCallback(() => {
    clearAllLocalData();
    setProfile(DEFAULT_PROFILE);
    setLocalConfig(defaultLocalConfig(4));
    setSettings(DEFAULT_SETTINGS);
  }, []);

  return (
    <Layout
      screen={screen}
      onNavigate={navigate}
      t={t}
      profileName={profile.name}
      profileColor={profile.favoriteColor}
    >
      {screen === 'home' && <HomeScreen t={t} onNavigate={navigate} />}
      {screen === 'modes' && <ModesScreen t={t} onNavigate={navigate} />}
      {screen === 'setup' && (
        <LocalSetupScreen t={t} config={localConfig} onConfigChange={handleLocalConfig} onNavigate={navigate} />
      )}
      {screen === 'howto' && <HowToPlayScreen t={t} onNavigate={navigate} />}
      {screen === 'settings' && (
        <SettingsScreen t={t} settings={settings} onChange={setSettings} onResetAll={resetAll} onNavigate={navigate} />
      )}
      {screen === 'profile' && (
        <ProfileScreen t={t} profile={profile} onSave={setProfile} onNavigate={navigate} />
      )}
    </Layout>
  );
}
