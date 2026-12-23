import { useCallback, useEffect, useMemo, useState } from 'react';
import { Layout } from './components/Layout';
import { HomeScreen } from './screens/HomeScreen';
import { ModesScreen } from './screens/ModesScreen';
import { LocalSetupScreen } from './screens/LocalSetupScreen';
import { HowToPlayScreen } from './screens/HowToPlayScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { CharactersScreen } from './screens/CharactersScreen';
import { GameScreen } from './screens/GameScreen';
import type { GameState, MatchResult, PlayerConfigInput } from './game/types';
import { TRANSLATIONS } from './i18n/translations';
import {
  CHARACTERS,
  getCharacterById,
  isUnlockedByWilaya,
} from './data/characters';
import { buildTheme, themeCssVars } from './lib/theme';
import {
  clearAllLocalData,
  loadLocalConfig,
  loadProfile,
  loadSavedGame,
  loadSelection,
  loadSettings,
  loadStats,
  saveLocalConfig,
  saveProfile,
  saveSavedGame,
  saveSelection,
  saveSettings,
  saveStats,
} from './lib/storage';
import { playClick } from './lib/sound';
import {
  DEFAULT_PROFILE,
  DEFAULT_SELECTION,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  defaultLocalConfig,
  type AppSettings,
  type LocalMatchConfig,
  type LocalPlayerConfig,
  type MatchStats,
  type PlayerProfile,
  type ScreenId,
  type SelectionState,
} from './lib/types';

const SCREENS: ScreenId[] = ['home', 'modes', 'setup', 'howto', 'settings', 'profile', 'characters', 'game'];

function screenFromHash(): ScreenId {
  const raw = window.location.hash.replace(/^#\/?/, '') as ScreenId;
  return SCREENS.includes(raw) ? raw : 'home';
}

/**
 * LUDO DZ — application shell.
 * Phase 1: Arabic-first RTL screens, settings/profile/local setup persistence.
 * Phase 2: character selection + dynamic theme engine (CSS variables applied
 *          at the root; preview themes never overwrite the saved selection).
 */
export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [localConfig, setLocalConfig] = useState<LocalMatchConfig>(() => loadLocalConfig());
  const [selection, setSelection] = useState<SelectionState>(() => loadSelection());
  const [stats, setStats] = useState<MatchStats>(() => loadStats());
  const [savedGame, setSavedGame] = useState<GameState | null>(() => loadSavedGame());
  const [matchConfig, setMatchConfig] = useState<PlayerConfigInput[] | null>(null);
  const [resumeState, setResumeState] = useState<GameState | null>(null);
  const [matchId, setMatchId] = useState(0);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [screen, setScreen] = useState<ScreenId>(() => screenFromHash());

  const t = TRANSLATIONS[settings.lang];
  const lang = settings.lang;

  const selectedCharacter = getCharacterById(selection.characterId);
  const activeCharacter = previewId ? getCharacterById(previewId) : selectedCharacter;
  const theme = useMemo(() => buildTheme(activeCharacter), [activeCharacter]);

  /** Characters unlocked permanently (stored) or by the profile wilaya (computed). */
  const effectiveUnlocked = useMemo(() => {
    const ids = new Set(selection.unlockedIds);
    for (const c of CHARACTERS) {
      if (isUnlockedByWilaya(c, profile.wilaya)) ids.add(c.id);
    }
    return [...ids];
  }, [selection.unlockedIds, profile.wilaya]);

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

  useEffect(() => {
    saveSelection(selection);
  }, [selection]);

  /* Permanently unlock characters whose home wilaya matches the profile. */
  useEffect(() => {
    const newly = CHARACTERS.filter(
      (c) => isUnlockedByWilaya(c, profile.wilaya) && !selection.unlockedIds.includes(c.id),
    );
    if (newly.length > 0) {
      setSelection((prev) => ({
        ...prev,
        unlockedIds: [...new Set([...prev.unlockedIds, ...newly.map((c) => c.id)])],
      }));
    }
  }, [profile.wilaya, selection.unlockedIds]);

  const handleLocalConfig = useCallback((c: LocalMatchConfig) => {
    setLocalConfig(c);
    saveLocalConfig(c);
  }, []);

  const handleSelectCharacter = useCallback(
    (id: string) => {
      if (!effectiveUnlocked.includes(id)) return;
      setSelection((prev) => ({
        characterId: id,
        unlockedIds: prev.unlockedIds.includes(id) ? prev.unlockedIds : [...prev.unlockedIds, id],
      }));
    },
    [effectiveUnlocked],
  );

  const handleStartMatch = useCallback(
    (players: LocalPlayerConfig[]) => {
      setMatchConfig(
        players.map((p) => ({
          color: p.color,
          name: p.name,
          kind: p.kind,
          characterId: p.characterId,
          aiDifficulty: p.aiDifficulty ?? 'medium',
        })),
      );
      setResumeState(null);
      setMatchId((n) => n + 1);
      navigate('game');
    },
    [navigate],
  );

  const handleContinueMatch = useCallback(() => {
    if (!savedGame) return;
    setMatchConfig(
      savedGame.players.map((p) => ({
        color: p.color,
        name: p.name,
        kind: p.kind,
        characterId: p.characterId,
        aiDifficulty: p.aiDifficulty,
      })),
    );
    setResumeState(savedGame);
    setMatchId((n) => n + 1);
    navigate('game');
  }, [navigate, savedGame]);

  const handleSaveGame = useCallback((next: GameState | null) => {
    saveSavedGame(next);
    setSavedGame(next);
  }, []);

  const handleFinishMatch = useCallback((result: MatchResult) => {
    const firstHuman = result.players.find((pl) => pl.kind === 'human');
    const humanWon = firstHuman !== undefined && result.winnerColor === firstHuman.color;
    setStats((prev) => {
      const updated: MatchStats = {
        matches: prev.matches + 1,
        wins: prev.wins + (humanWon ? 1 : 0),
        points: prev.points + result.pointsForFirstHuman,
      };
      saveStats(updated);
      return updated;
    });
    saveSavedGame(null);
    setSavedGame(null);
  }, []);

  const handleExitGame = useCallback(
    (discard: boolean) => {
      if (discard) {
        saveSavedGame(null);
        setSavedGame(null);
      }
      navigate('home');
    },
    [navigate],
  );

  const resetAll = useCallback(() => {
    clearAllLocalData();
    setProfile(DEFAULT_PROFILE);
    setLocalConfig(defaultLocalConfig(4));
    setSettings(DEFAULT_SETTINGS);
    setSelection({ ...DEFAULT_SELECTION, unlockedIds: [] });
    setPreviewId(null);
    setStats({ ...DEFAULT_STATS });
    setSavedGame(null);
    setResumeState(null);
    setMatchConfig(null);
  }, []);

  const previewLabel = previewId
    ? `${t.previewBannerPrefix} · ${activeCharacter.name[lang]}`
    : null;

  return (
    <div style={themeCssVars(theme)} className="min-h-dvh">
      <Layout
        screen={screen}
        onNavigate={navigate}
        t={t}
        profileName={profile.name}
        profileColor={profile.favoriteColor}
        patternClass={theme.patternClass}
        previewLabel={previewLabel}
        onExitPreview={() => setPreviewId(null)}
      >
        {screen === 'home' && (
          <HomeScreen
            t={t}
            lang={lang}
            character={selectedCharacter}
            onNavigate={navigate}
            hasSavedMatch={savedGame !== null && savedGame.phase !== 'finished'}
            onContinueMatch={handleContinueMatch}
          />
        )}
        {screen === 'modes' && <ModesScreen t={t} onNavigate={navigate} />}
        {screen === 'characters' && (
          <CharactersScreen
            t={t}
            lang={lang}
            selectedId={selection.characterId}
            unlockedIds={effectiveUnlocked}
            onSelect={handleSelectCharacter}
            onPreview={setPreviewId}
            onNavigate={navigate}
          />
        )}
        {screen === 'setup' && (
          <LocalSetupScreen
            t={t}
            lang={lang}
            hostCharacter={selectedCharacter}
            unlockedIds={effectiveUnlocked}
            selectedCharacterId={selection.characterId}
            config={localConfig}
            onConfigChange={handleLocalConfig}
            onStartMatch={handleStartMatch}
            onNavigate={navigate}
          />
        )}
        {screen === 'howto' && <HowToPlayScreen t={t} onNavigate={navigate} />}
        {screen === 'settings' && (
          <SettingsScreen
            t={t}
            lang={lang}
            character={selectedCharacter}
            settings={settings}
            onChange={setSettings}
            onResetAll={resetAll}
            onNavigate={navigate}
          />
        )}
        {screen === 'profile' && (
          <ProfileScreen
            t={t}
            lang={lang}
            character={selectedCharacter}
            stats={stats}
            profile={profile}
            onSave={setProfile}
            onNavigate={navigate}
          />
        )}
        {screen === 'game' &&
          (matchConfig ? (
            <GameScreen
              key={matchId}
              t={t}
              lang={lang}
              config={matchConfig}
              initialState={resumeState}
              sound={settings.sound}
              haptics={settings.haptics}
              reducedMotion={settings.reducedMotion}
              speed={settings.gameSpeed}
              onSoundChange={(v) => setSettings((prev) => ({ ...prev, sound: v }))}
              onSaveGame={handleSaveGame}
              onFinish={handleFinishMatch}
              onExit={handleExitGame}
            />
          ) : (
            <ModesScreen t={t} onNavigate={navigate} />
          ))}
      </Layout>
    </div>
  );
}
