import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layout } from './components/Layout';
import { Icon } from './components/Icon';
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
  loadAchievements,
  loadLadder,
  loadLocalConfig,
  loadProfile,
  loadSavedGame,
  loadSelection,
  loadSettings,
  loadStats,
  loadDiceSkinState,
  loadDailyMissions,
  saveDailyMissions,
  saveDiceSkinState,
  type DiceSkinState,
  nextStatsAfterMatch,
  saveAchievements,
  saveLadder,
  saveLocalConfig,
  saveProfile,
  saveSavedGame,
  saveSelection,
  saveSettings,
  saveStats,
} from './lib/storage';
import { evaluateAchievements, getAchievement } from './lib/achievements';
import {
  LADDER_STAGES,
  getQuickPreset,
  ladderAiCharacterId,
  nextCleared,
  seatSlots,
  type LadderStageDef,
} from './lib/ladder';
import { LadderScreen } from './screens/LadderScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { ShopScreen } from './screens/ShopScreen';
import { applyMatchToDaily, claimMission, type DailyMissionsState } from './lib/missions';
import { getDiceSkin, priceForCharacter } from './data/shop';
import { planPayment } from './lib/shop';
import { OnlineScreen } from './screens/OnlineScreen';
import { RoomLobbyScreen } from './screens/RoomLobbyScreen';
import { RemoteGameScreen } from './screens/RemoteGameScreen';
import {
  localRoomTransport,
  resetResolvedTransport,
  resolveRoomTransport,
  type MatchPayload,
  type RoomTransport,
  type TransportStartOutcome,
} from './online/transport';
import { playClick, playWin, startBackgroundMusic, stopBackgroundMusic } from './lib/sound';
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
  STARTING_WALLET,
  STAKE_OPTIONS,
} from './lib/types';

const SCREENS: ScreenId[] = ['home', 'modes', 'setup', 'howto', 'settings', 'profile', 'characters', 'game', 'ladder', 'online', 'room', 'leaderboard', 'shop'];

/** Phase 3.7B: shared invite links arrive as #/join/CODE. */
function parseJoinCode(hash: string): string | null {
  const match = hash.match(/^#\/?join\/([A-Za-z0-9]{1,6})$/);
  return match ? match[1].toUpperCase() : null;
}

function screenFromHash(): ScreenId {
  if (parseJoinCode(window.location.hash)) return 'online';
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
  /* Phase 3.8: shop ownership (dice skins; characters live in selection). */
  const [skinState, setSkinState] = useState<DiceSkinState>(() => loadDiceSkinState());
  /* Phase 3.10: daily missions progress + claimed rewards. */
  const [daily, setDaily] = useState<DailyMissionsState>(() => loadDailyMissions());
  const statsRef = useRef(stats);
  const dailyRef = useRef(daily);
  /* Phase 3.6: unlocked achievement ids + transient unlock toast. */
  const [achievements, setAchievements] = useState<string[]>(() => loadAchievements());
  const achievementsRef = useRef(achievements);
  const [toastIds, setToastIds] = useState<string[]>([]);
  /* Phase 3.6C: ladder progress + the stage currently being played (if any). */
  const [ladder, setLadder] = useState(() => loadLadder());
  const ladderRef = useRef(ladder);
  const ladderStageRef = useRef<number | null>(null);
  /* Phase 3.7B: current room code + code parsed from a shared join link. */
  const [roomCode, setRoomCode] = useState<string | null>(null);
  /* Phase 3.7C: resolved once (socket server, else local preview). */
  const [transport, setTransport] = useState<RoomTransport | null>(null);
  const [remoteMatch, setRemoteMatch] = useState<{ matchId: string; roomCode: string; isHost: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    void resolveRoomTransport().then((resolvedTransport) => {
      if (alive) setTransport(resolvedTransport);
    });
    return () => {
      alive = false;
    };
  }, []);
  /* Phase 3.17: if we fell back to the local transport because the
     server was asleep/unreachable at launch (free-tier cold start),
     keep retrying in the background until the socket server answers
     — unless a room or remote match is already in progress. */
  useEffect(() => {
    if (!transport || transport.kind === 'socket' || roomCode || remoteMatch) return;
    let alive = true;
    let inFlight = false;
    const id = window.setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      resetResolvedTransport();
      void resolveRoomTransport().then((resolvedTransport) => {
        inFlight = false;
        if (alive && resolvedTransport.kind === 'socket') setTransport(resolvedTransport);
      });
    }, 20000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [transport, roomCode, remoteMatch]);
  const [pendingJoinCode] = useState<string | null>(() => parseJoinCode(window.location.hash));
  const [savedGame, setSavedGame] = useState<GameState | null>(() => loadSavedGame());
  const [matchConfig, setMatchConfig] = useState<PlayerConfigInput[] | null>(null);
  const [resumeState, setResumeState] = useState<GameState | null>(null);
  const [matchId, setMatchId] = useState(0);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [screen, setScreen] = useState<ScreenId>(() => screenFromHash());

  const t = TRANSLATIONS[settings.lang];
  const lang = settings.lang;

  const selectedCharacter = getCharacterById(selection.characterId);
  const equippedSkin = getDiceSkin(skinState.equipped);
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

  useEffect(() => { statsRef.current = stats; }, [stats]);
  useEffect(() => { achievementsRef.current = achievements; }, [achievements]);
  useEffect(() => { ladderRef.current = ladder; }, [ladder]);

  /* Achievement toast auto-dismiss */
  useEffect(() => {
    if (toastIds.length === 0) return;
    const id = window.setTimeout(() => setToastIds([]), 6500);
    return () => window.clearTimeout(id);
  }, [toastIds]);

  /* Consume a shared #/join/CODE link once, then normalize the hash. */
  useEffect(() => {
    if (pendingJoinCode) {
      window.history.replaceState(null, '', '#/online');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enterRoom = useCallback(
    (code: string) => {
      setRoomCode(code);
      navigate('room');
    },
    [navigate],
  );

  const exitRoom = useCallback(() => {
    setRoomCode(null);
    navigate('online');
  }, [navigate]);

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

  /* Persist dice-skin ownership whenever it changes (Phase 3.8). */
  useEffect(() => {
    saveDiceSkinState(skinState);
  }, [skinState]);

  /* Phase 3.10: persist daily missions + keep the claim ref in sync. */
  useEffect(() => {
    dailyRef.current = daily;
    saveDailyMissions(daily);
  }, [daily]);

  /* Phase 3.10: background music follows the settings.music toggle;
     the pad starts on the first tap after enabling (autoplay-safe). */
  useEffect(() => {
    if (!settings.music) {
      stopBackgroundMusic();
      return;
    }
    startBackgroundMusic();
    const kick = () => startBackgroundMusic();
    window.addEventListener('pointerdown', kick);
    return () => window.removeEventListener('pointerdown', kick);
  }, [settings.music]);

  /** Phase 3.10: claim a completed daily mission → coins to the wallet. */
  const handleClaimMission = useCallback(
    (id: string) => {
      const res = claimMission(dailyRef.current, id);
      if (!res) return;
      dailyRef.current = res.state;
      setDaily(res.state);
      const cur = statsRef.current;
      const updated = { ...cur, wallet: cur.wallet + res.reward };
      statsRef.current = updated;
      setStats(updated);
      saveStats(updated);
      if (settings.sound) playWin();
    },
    [settings.sound],
  );

  /** Phase 3.8: split payment — local wallet first, then online (server). */
  const purchaseWithCoins = useCallback(
    async (price: number): Promise<boolean> => {
      const tr = transport ?? localRoomTransport;
      const cur = statsRef.current;
      const localBal = cur.wallet <= 0 ? STARTING_WALLET : cur.wallet;
      let onlineBal = 0;
      try {
        const s = await tr.getScores();
        onlineBal = s.me?.wallet ?? 0;
      } catch {
        onlineBal = 0;
      }
      const plan = planPayment(localBal, onlineBal, price);
      if (!plan) return false;
      if (plan.onlinePart > 0) {
        const res = await tr.spendWallet(plan.onlinePart, profile.name);
        if (!res.ok) return false;
      }
      if (plan.localPart > 0 || localBal !== cur.wallet) {
        const updated = { ...cur, wallet: localBal - plan.localPart };
        statsRef.current = updated;
        setStats(updated);
        saveStats(updated);
      }
      return true;
    },
    [transport, profile.name],
  );

  const handleBuyCharacter = useCallback(
    async (id: string): Promise<boolean> => {
      if (effectiveUnlocked.includes(id)) return false;
      const ok = await purchaseWithCoins(priceForCharacter(getCharacterById(id)));
      if (!ok) return false;
      setSelection((prev) => ({
        ...prev,
        unlockedIds: prev.unlockedIds.includes(id) ? prev.unlockedIds : [...prev.unlockedIds, id],
      }));
      return true;
    },
    [effectiveUnlocked, purchaseWithCoins],
  );

  const handleBuySkin = useCallback(
    async (id: string): Promise<boolean> => {
      const skin = getDiceSkin(id);
      if (!skin || skinState.owned.includes(id)) return false;
      const ok = await purchaseWithCoins(skin.price);
      if (!ok) return false;
      setSkinState((prev) => ({ owned: [...prev.owned, id], equipped: id }));
      return true;
    },
    [purchaseWithCoins, skinState.owned],
  );

  const handleEquipSkin = useCallback((id: string | null) => {
    setSkinState((prev) => ({
      owned: prev.owned,
      equipped: id !== null && prev.owned.includes(id) ? id : null,
    }));
  }, []);

  /** Phase 3.6C: shared match launcher; ladderIndex=null for free matches. */
  const pendingStakeRef = useRef(0);

  const launchMatch = useCallback(
    (players: LocalPlayerConfig[], ladderIndex: number | null) => {
      ladderStageRef.current = ladderIndex;
      if (ladderIndex !== null) pendingStakeRef.current = 0;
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

  const handleStartMatch = useCallback(
    (players: LocalPlayerConfig[]) => {
      /* Phase 3.7M: vs-AI wager — deduct now; the house pays double on a win. */
      const hasAI = players.some((pl) => pl.kind === 'ai');
      let stake = 0;
      if (hasAI) {
        const wanted = Number(localConfig.stake ?? 0);
        stake = (STAKE_OPTIONS as readonly number[]).includes(wanted) ? wanted : 0;
        const cur = statsRef.current;
        let wallet = cur.wallet;
        if (wallet <= 0) wallet = STARTING_WALLET; // welcome refill
        if (wallet < stake) stake = 0;
        if (stake > 0 || wallet !== cur.wallet) {
          const updated = { ...cur, wallet: wallet - stake };
          statsRef.current = updated;
          setStats(updated);
          saveStats(updated);
        }
      }
      pendingStakeRef.current = stake;
      launchMatch(players, null);
    },
    [launchMatch, localConfig],
  );

  /** Build LocalPlayerConfig rows for a seat plan (human = profile seat). */
  const buildSquad = useCallback(
    (aiDifficulties: LadderStageDef['aiDifficulties'], stageIndex: number): LocalPlayerConfig[] => {
      const humanName = profile.name.trim() || 'لاعب';
      return seatSlots(aiDifficulties).map((slot, seat) => {
        if (slot.kind === 'human') {
          return {
            id: 'ladder-human',
            color: slot.color,
            name: humanName,
            kind: 'human' as const,
            characterId: selectedCharacter.id,
          };
        }
        const cid = ladderAiCharacterId(stageIndex, seat - 1, selectedCharacter.id);
        return {
          id: `ladder-ai-${seat}`,
          color: slot.color,
          name: getCharacterById(cid).name[lang],
          kind: 'ai' as const,
          aiDifficulty: slot.aiDifficulty ?? 'medium',
          characterId: cid,
        };
      });
    },
    [lang, profile.name, selectedCharacter.id],
  );

  const startLadderStage = useCallback(
    (stageIndex: number) => {
      const def = LADDER_STAGES[stageIndex];
      if (!def) return;
      launchMatch(buildSquad(def.aiDifficulties, stageIndex), stageIndex);
    },
    [buildSquad, launchMatch],
  );

  const startQuickPreset = useCallback(
    (presetId: string) => {
      const def = getQuickPreset(presetId);
      if (!def) return;
      launchMatch(buildSquad(def.aiDifficulties, 0), null);
    },
    [buildSquad, launchMatch],
  );

  const startMatchFromRoom = useCallback(
    (outcome: TransportStartOutcome) => {
      if (outcome.kind === 'socket') {
        const active = transport ?? localRoomTransport;
        const cached = active.cachedRoom();
        setRemoteMatch({
          matchId: outcome.matchId,
          roomCode: roomCode ?? cached?.code ?? '',
          isHost: cached ? cached.hostUserId === active.sessionUserId() : false,
        });
        setMatchId((n) => n + 1);
        navigate('game');
        return;
      }
      launchMatch(
        outcome.plan.map((seat, i) => ({
          id: `online-${i}`,
          color: seat.color,
          name: seat.name,
          kind: seat.kind,
          characterId: seat.characterId,
          aiDifficulty: 'medium' as const,
        })),
        null,
      );
    },
    [launchMatch, navigate, roomCode, transport],
  );

  /* Phase 3.7D: spectate a live match by room code (no seat). */
  const handleSpectate = useCallback(
    (matchId: string, code: string) => {
      setRemoteMatch({ matchId, roomCode: code, isHost: false });
      setMatchId((n) => n + 1);
      navigate('game');
    },
    [navigate],
  );

  /* Phase 3.7G: auto-advance to the next tournament leg. */
  const nextMatchTimerRef = useRef<number | null>(null);
  const handleNextMatch = useCallback((payload: MatchPayload) => {
    if (!payload.nextMatchId) return;
    const nextId = payload.nextMatchId;
    if (nextMatchTimerRef.current) window.clearTimeout(nextMatchTimerRef.current);
    nextMatchTimerRef.current = window.setTimeout(() => {
      setRemoteMatch((prev) =>
        prev ? { matchId: nextId, roomCode: prev.roomCode, isHost: prev.isHost } : prev,
      );
      setMatchId((n) => n + 1);
    }, 4000);
  }, []);

  /* Phase 3.7C+: leave a remote match — actually LEAVE the room and go
   * home. (Returning to the lobby looped straight back into the match:
   * the lobby auto-enters any playing match on mount.) */
  const exitRemoteMatch = useCallback(() => {
    if (nextMatchTimerRef.current) {
      window.clearTimeout(nextMatchTimerRef.current);
      nextMatchTimerRef.current = null;
    }
    const code = remoteMatch?.roomCode || roomCode;
    if (code) (transport ?? localRoomTransport).leave(code);
    setRemoteMatch(null);
    setRoomCode(null);
    navigate('home');
  }, [navigate, remoteMatch, roomCode, transport]);

  const resetLadder = useCallback(() => {
    const prog = { cleared: 0 };
    ladderRef.current = prog;
    setLadder(prog);
    saveLadder(prog);
  }, []);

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
    ladderStageRef.current = null;
    setResumeState(savedGame);
    setMatchId((n) => n + 1);
    navigate('game');
  }, [navigate, savedGame]);

  const handleSaveGame = useCallback((next: GameState | null) => {
    saveSavedGame(next);
    setSavedGame(next);
  }, []);

  const handleFinishMatch = useCallback((result: MatchResult) => {
    let updated = nextStatsAfterMatch(statsRef.current, result);
    /* Phase 3.7M: vs-AI wager payout (house pays double on a win). */
    const pendingStake = pendingStakeRef.current;
    if (pendingStake > 0) {
      pendingStakeRef.current = 0;
      const firstHuman = result.players.find((pl) => pl.kind === 'human');
      if (firstHuman && result.winnerColor === firstHuman.color) {
        updated = { ...updated, wallet: updated.wallet + pendingStake * 2 };
      }
    }
    statsRef.current = updated;
    setStats(updated);
    saveStats(updated);
    /* Phase 3.10: fold the match into today's mission progress. */
    setDaily((prev) => applyMatchToDaily(prev, result));
    /* Phase 3.6: evaluate achievements against the updated lifetime stats. */
    const fresh = evaluateAchievements(updated, achievementsRef.current);
    if (fresh.length > 0) {
      const nextUnlocked = [...achievementsRef.current, ...fresh];
      achievementsRef.current = nextUnlocked;
      setAchievements(nextUnlocked);
      saveAchievements(nextUnlocked);
      setToastIds(fresh);
    }
    /* Phase 3.6C: a ladder stage clears only by finishing it as a win. */
    const ladderIndex = ladderStageRef.current;
    ladderStageRef.current = null;
    if (ladderIndex !== null) {
      const fh = result.players.find((pl) => pl.kind === 'human');
      const won = fh !== undefined && result.winnerColor === fh.color;
      const cleared = nextCleared(ladderRef.current.cleared, ladderIndex, won);
      if (cleared !== ladderRef.current.cleared) {
        const prog = { cleared };
        ladderRef.current = prog;
        setLadder(prog);
        saveLadder(prog);
      }
    }
    saveSavedGame(null);
    setSavedGame(null);
  }, []);

  const handleExitGame = useCallback(
    (discard: boolean) => {
      if (discard) {
        saveSavedGame(null);
        setSavedGame(null);
      }
      ladderStageRef.current = null;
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
    setSkinState({ owned: [], equipped: null });
    setPreviewId(null);
    setStats({ ...DEFAULT_STATS });
    statsRef.current = { ...DEFAULT_STATS };
    setAchievements([]);
    achievementsRef.current = [];
    setToastIds([]);
    setLadder({ cleared: 0 });
    ladderRef.current = { cleared: 0 };
    ladderStageRef.current = null;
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
            daily={daily}
            onClaimMission={handleClaimMission}
          />
        )}
        {screen === 'modes' && <ModesScreen t={t} onNavigate={navigate} onQuickMatch={startQuickPreset} />}
        {screen === 'ladder' && (
          <LadderScreen
            t={t}
            cleared={ladder.cleared}
            onStartStage={startLadderStage}
            onReset={resetLadder}
            onBack={() => navigate('modes')}
          />
        )}
        {screen === 'shop' && (
          <ShopScreen
            t={t}
            lang={lang}
            wallet={stats.wallet}
            transport={transport ?? localRoomTransport}
            ownedCharacterIds={effectiveUnlocked}
            selectedCharacterId={selection.characterId}
            onSelectCharacter={handleSelectCharacter}
            onBuyCharacter={handleBuyCharacter}
            ownedSkinIds={skinState.owned}
            equippedSkinId={skinState.equipped}
            onBuySkin={handleBuySkin}
            onEquipSkin={handleEquipSkin}
            onEarnCoins={() => navigate('setup')}
          />
        )}
        {screen === 'leaderboard' && (
          <LeaderboardScreen
            t={t}
            transport={transport ?? localRoomTransport}
            onBack={() => navigate('home')}
            onPlayOnline={() => navigate('online')}
          />
        )}
        {screen === 'online' && (
          <OnlineScreen
            t={t}
            profileName={profile.name}
            characterId={selectedCharacter.id}
            initialCode={pendingJoinCode}
            transport={transport ?? localRoomTransport}
            onRoomReady={enterRoom}
            onSpectate={handleSpectate}
            onOpenLeaderboard={() => navigate('leaderboard')}
            onBack={() => navigate('home')}
          />
        )}
        {screen === 'room' &&
          (roomCode ? (
            <RoomLobbyScreen
              t={t}
              lang={lang}
              code={roomCode}
              reducedMotion={settings.reducedMotion}
              transport={transport ?? localRoomTransport}
              onStartMatch={startMatchFromRoom}
              onExitRoom={exitRoom}
            />
          ) : (
            <OnlineScreen
              t={t}
              profileName={profile.name}
              characterId={selectedCharacter.id}
              initialCode={pendingJoinCode}
              transport={transport ?? localRoomTransport}
              onRoomReady={enterRoom}
              onSpectate={handleSpectate}
              onBack={() => navigate('home')}
            />
          ))}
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
            wallet={stats.wallet}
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
            achievements={achievements}
            profile={profile}
            onSave={setProfile}
            onNavigate={navigate}
          />
        )}
        {screen === 'game' &&
          (remoteMatch && transport ? (
            <RemoteGameScreen
              key={`remote-${remoteMatch.matchId}`}
              t={t}
              lang={lang}
              transport={transport}
              matchId={remoteMatch.matchId}
              roomCode={remoteMatch.roomCode}
              myUserId={transport.sessionUserId()}
              isHost={remoteMatch.isHost}
              reducedMotion={settings.reducedMotion}
              sound={settings.sound}
              diceSkin={equippedSkin}
              onFinish={handleFinishMatch}
              onNextMatch={handleNextMatch}
              onExit={exitRemoteMatch}
            />
          ) : matchConfig ? (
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
              stake={pendingStakeRef.current}
              diceSkin={equippedSkin}
              onExit={handleExitGame}
            />
          ) : (
            <ModesScreen t={t} onNavigate={navigate} onQuickMatch={startQuickPreset} />
          ))}
      </Layout>
      {toastIds.length > 0 ? (
        <div className="dz-safe-bottom fixed inset-x-0 bottom-0 z-[60] flex justify-center p-4" role="status">
          <div className="dz-pop-in flex max-w-full items-center gap-3 rounded-2xl border border-gold-400/50 bg-night-900/95 px-5 py-4 shadow-dz-pop backdrop-blur">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 text-night-900">
              <Icon name="trophy" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="font-black text-cream-50">{t.achievementUnlocked}</p>
              <p className="truncate text-sm font-bold text-gold-400">
                {toastIds
                  .map((id) => {
                    const def = getAchievement(id);
                    return def ? t[def.titleKey] : id;
                  })
                  .join(' · ')}
              </p>
            </div>
            <button
              type="button"
              aria-label={t.back}
              onClick={() => setToastIds([])}
              className="ms-1 shrink-0 rounded-full p-1.5 text-cream-200/70 transition hover:bg-cream-100/10 hover:text-cream-50"
            >
              <Icon name="chev" className="h-4 w-4 -rotate-90" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
