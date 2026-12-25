import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Translations } from '../i18n/translations';
import type { Lang, PlayerColor } from '../lib/types';
import { getCharacterById } from '../data/characters';
import type { DiceSkinDef } from '../data/shop';
import { buildTheme } from '../lib/theme';
import { PLAYER_HEX } from '../game/constants';
import { legalMoves } from '../game/engine';
import { trackIndexForProgress } from '../game/board';
import { useWakeLock } from '../lib/wakeLock';
import { WinConfetti } from '../components/WinConfetti';
import type { MatchResult } from '../game/types';
import { CharacterArt } from '../components/CharacterArt';
import { Dice } from '../components/Dice';
import { Icon } from '../components/Icon';
import { LudoBoard, type AnimToken } from '../components/LudoBoard';
import { GhostButton, GoldButton, Panel, PrimaryButton } from '../components/ui';
import { cn } from '../lib/cn';
import { boardIdentitySlots, type BoardIdentitySlot } from './GameScreen';
import { useRemoteMatch } from '../online/useRemoteMatch';
import { useRemoteGameSounds } from '../lib/useRemoteGameSounds';
import { useRoomChat } from '../online/useRoomChat';
import { RoomChat } from '../components/RoomChat';
import type { MatchPayload, RoomTransport } from '../online/transport';

/**
 * Phase 3.7C — server-authoritative remote match screen.
 *
 * Renders broadcast snapshots only: dice values, moves and turn order
 * all come from the server (intents out, snapshots in). Token march
 * animation is derived from the broadcast `moved` events, mirroring
 * the local pacing; reduced-motion users get instant placement.
 */

const STR = {
  connecting: { ar: 'جارٍ الاتصال بالمباراة…', fr: 'Connexion au match…', en: 'Connecting to match…' },
  waitingOpponent: { ar: 'في انتظار الخصم…', fr: 'En attente de l’adversaire…', en: 'Waiting for opponent…' },
  connectionLost: { ar: 'انقطع الاتصال — إعادة المحاولة تلقائياً', fr: 'Connexion perdue — nouvelle tentative…', en: 'Connection lost — retrying…' },
  yourTurnNow: { ar: 'دورك الآن!', fr: 'À vous de jouer !', en: 'Your turn!' },
  onlineBadge: { ar: 'مباراة عبر الإنترنت', fr: 'Match en ligne', en: 'Online match' },
  watching: { ar: 'تشاهد هذه المباراة الآن', fr: 'Vous regardez ce match', en: 'You are watching this match' },
  nextMatch: { ar: 'المباراة التالية تبدأ بعد لحظات…', fr: 'Le prochain match démarre dans quelques instants…', en: 'Next match starting shortly…' },
} as const;

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export interface RemoteGameScreenProps {
  t: Translations;
  lang: Lang;
  transport: RoomTransport;
  matchId: string;
  roomCode: string;
  myUserId: string;
  isHost: boolean;
  reducedMotion: boolean;
  /** Mirrors the global sound setting (Phase 3.7K). */
  sound?: boolean;
  /** Phase 3.8: equipped shop dice skin (overrides theme dice colors). */
  diceSkin?: DiceSkinDef | null;
  onFinish: (result: MatchResult) => void;
  /** Phase 3.7G: called with the finished payload when a tournament next leg is queued. */
  onNextMatch?: (payload: MatchPayload) => void;
  onExit: () => void;
}

export function RemoteGameScreen({
  t,
  lang,
  transport,
  matchId,
  roomCode,
  myUserId,
  isHost,
  reducedMotion,
  sound = true,
  diceSkin = null,
  onFinish,
  onNextMatch,
  onExit,
}: RemoteGameScreenProps) {
  const [paused, setPaused] = useState(false);
  const remote = useRemoteMatch(transport, matchId, myUserId, lang, {
    onFinished: (p) => {
      if (p.result) onFinish(p.result);
      if (p.nextMatchId) onNextMatch?.(p);
    },
  });
  const payload = remote.payload;
  const state = payload?.state ?? null;
  const chat = useRoomChat(transport, roomCode);
  const result = payload?.result ?? null;
  const leg = payload?.leg ?? null;
  const nextMatchId = payload?.nextMatchId ?? null;
  const championColor = payload?.champion ?? null;

  const [rolling, setRolling] = useState(false);
  const [diceValue, setDiceValue] = useState<number | null>(null);
  const [animToken, setAnimToken] = useState<AnimToken | null>(null);
  const [captureFlash, setCaptureFlash] = useState<number | null>(null);
  const [lastMoved, setLastMoved] = useState<{ color: PlayerColor; tokenIndex: number } | null>(null);
  /* Phase 3.7K: online sound cues (local games already sound via useLudoGame). */
  useRemoteGameSounds({ enabled: sound, messageKey: remote.messageKey, lastMoved, finished: result !== null });
  const timers = useRef<number[]>([]);

  const myColor: PlayerColor | null = useMemo(() => {
    const seat = payload?.seats.find((s) => s.userId === myUserId);
    return seat?.color ?? null;
  }, [payload, myUserId]);

  const current = state ? state.players[state.currentPlayerIndex] : null;
  const isMyTurn = Boolean(state && myColor && current && current.color === myColor && !result);
  const moves = useMemo(() => (state ? legalMoves(state) : []), [state]);
  const myMovable = useMemo(
    () => (isMyTurn && state?.phase === 'move' ? moves.map((m) => m.tokenIndex) : []),
    [isMyTurn, moves, state?.phase],
  );

  /* Wake lock while the match is live (same contract as local play). */
  useWakeLock(!result);

  /* Lock page scroll during an active remote match. */
  useEffect(() => {
    if (result) return;
    document.body.classList.add('ludo-locked');
    return () => document.body.classList.remove('ludo-locked');
  }, [result]);

  /* Dice + token animation derived from each incoming broadcast. */
  useEffect(() => {
    if (!payload) return;
    const events = payload.events ?? [];
    const rolled = [...events].reverse().find((e) => e.type === 'rolled');
    if (rolled && rolled.type === 'rolled') {
      setDiceValue(rolled.value);
      setRolling(true);
      const id = window.setTimeout(() => setRolling(false), reducedMotion ? 120 : 600);
      timers.current.push(id);
    }

    const captured = events.find((e) => e.type === 'captured');
    const movedEv = [...events].reverse().find((e) => e.type === 'moved' || e.type === 'entered-board');
    if (captured && captured.type === 'captured') {
      const mover = [...events].reverse().find((e) => e.type === 'moved');
      if (mover && mover.type === 'moved') {
        setCaptureFlash(trackIndexForProgress(mover.color, mover.to));
        const id = window.setTimeout(() => setCaptureFlash(null), 650);
        timers.current.push(id);
      }
    }
    if (movedEv) {
      if (movedEv.type === 'moved') {
        setLastMoved({ color: movedEv.color, tokenIndex: movedEv.tokenIndex });
      } else if (movedEv.type === 'entered-board') {
        setLastMoved({ color: movedEv.color, tokenIndex: movedEv.tokenIndex });
      }
    }

    if (!reducedMotion) {
      const steps: { color: PlayerColor; tokenIndex: number; from: number; to: number }[] = [];
      for (const e of events) {
        if (e.type === 'entered-board') {
          steps.push({ color: e.color, tokenIndex: e.tokenIndex, from: -1, to: 0 });
        } else if (e.type === 'moved') {
          steps.push({ color: e.color, tokenIndex: e.tokenIndex, from: e.from, to: e.to });
        }
      }
      if (steps.length > 0) {
        let delay = 0;
        const STEP_MS = 110;
        for (const st of steps) {
          const dir = st.to >= st.from ? 1 : -1;
          for (let p = st.from + dir; ; p += dir) {
            const progress = dir > 0 ? Math.min(p, st.to) : Math.max(p, st.to);
            const token = { color: st.color, tokenIndex: st.tokenIndex, progress };
            const id = window.setTimeout(() => setAnimToken(token), delay);
            timers.current.push(id);
            delay += STEP_MS;
            if (progress === st.to) break;
          }
        }
        const endId = window.setTimeout(() => setAnimToken(null), delay + 60);
        timers.current.push(endId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload?.version, remote.animKey]);

  useEffect(
    () => () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
    },
    [],
  );

  if (!state || !current) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        <Panel className="dz-pop-in p-6 text-center">
          <p className="font-black text-cream-50">{STR.connecting[lang]}</p>
          {remote.error ? (
            <p className="mt-2 text-sm font-bold text-red-200">{STR.connectionLost[lang]}</p>
          ) : null}
          <p className="mt-1 text-xs font-semibold text-cream-200/60" dir="ltr">
            {roomCode}
          </p>
          <GhostButton className="mt-5 w-full" onClick={onExit}>
            <Icon name="home" className="h-5 w-5" />
            {t.backHome}
          </GhostButton>
        </Panel>
      </div>
    );
  }

  const identitySlots = boardIdentitySlots(state.players, state.currentPlayerIndex);
  const activeCharacter = getCharacterById(current.characterId ?? 'fares-alger');
  const activeTheme = buildTheme(activeCharacter);
  const winner = result ? state.players.find((p) => p.color === result.winnerColor) : null;
  const winnerChar = winner ? getCharacterById(winner.characterId ?? 'fares-alger') : null;

  const renderIdentityChip = (slot: BoardIdentitySlot) => {
    const id = slot.identity;
    if (!id) return <div className="ludo-board-chip-slot" aria-hidden="true" />;
    const hex = PLAYER_HEX[id.color];
    const ch = id.character;
    const kindText =
      id.player.kind === 'ai'
        ? `${t.aiLabel} (${id.player.aiDifficulty === 'easy' ? t.difficultyEasy : id.player.aiDifficulty === 'hard' ? t.difficultyHard : t.difficultyMedium})`
        : id.color === myColor
          ? STR.onlineBadge[lang]
          : t.humanLabel;
    return (
      <div
        data-player-chip={id.color}
        data-corner={id.corner}
        data-active={id.isActive ? 'true' : undefined}
        data-character={ch.id}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className={cn(
          'ludo-board-chip',
          id.corner === 'tl' || id.corner === 'bl' ? 'justify-self-start' : 'justify-self-end',
          id.isActive && 'ludo-board-chip-active',
        )}
        style={{
          borderColor: id.isActive ? '#FFC857' : `${hex.main}66`,
          background: `linear-gradient(120deg, ${ch.ui.surface}F2, ${ch.ui.bg2}E6)`,
          opacity: id.isActive ? 1 : 0.85,
        }}
        title={`${t.finishedTokensLabel} ${id.finished}/4 · ${t.capturesLabel} ${id.captures}`}
      >
        <span className="ludo-board-chip-avatar" style={{ boxShadow: `inset 0 0 0 2.5px ${hex.main}` }}>
          <CharacterArt character={ch} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="ludo-board-chip-name block truncate font-black text-cream-50">{id.name}</span>
          <span className="ludo-board-chip-sub block truncate font-bold" style={{ color: ch.ui.accent }}>
            {ch.name[lang]}
          </span>
        </span>
        <span className="flex shrink-0 gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-2 w-2 rounded-full"
              style={{
                background: i < id.finished ? hex.main : 'transparent',
                border: `1.5px solid ${hex.main}`,
              }}
            />
          ))}
        </span>
        <span
          className="dz-ltr grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1 text-[10px] font-black text-white"
          style={{ background: hex.main }}
        >
          P{id.playerNumber}
        </span>
        {id.isActive ? (
          <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-gold-400" aria-hidden="true" />
        ) : null}
        <span className="sr-only">
          {`${id.name} — ${ch.name[lang]} — ${kindText} — ${t.finishedTokensLabel} ${id.finished}/4 — ${t.capturesLabel} ${id.captures}`}
        </span>
      </div>
    );
  };

  const canRoll = isMyTurn && state.phase === 'roll' && !rolling;
  const isSpectator = payload !== null && myColor === null;
  const statusText = result
    ? `${t.winnerIs}: ${winner?.name ?? ''}`
    : isSpectator
      ? `${STR.watching[lang]} · ${t.turnOf} ${current.name}`
      : isMyTurn
      ? state.phase === 'roll'
        ? `${t.yourTurn} — ${STR.yourTurnNow[lang]}`
        : t.tapTokenToMove
      : `${STR.waitingOpponent[lang]} ${current.name}`;

  const handleRoll = () => {
    if (!canRoll) return;
    setRolling(true);
    remote.rollDice();
  };

  const handleTokenClick = (color: PlayerColor, tokenIndex: number) => {
    if (!isMyTurn || color !== myColor) return;
    if (state.phase !== 'move') return;
    if (!myMovable.includes(tokenIndex)) return;
    remote.pickToken(tokenIndex);
  };

  return (
    <div className={result ? 'mx-auto max-w-6xl space-y-5' : 'ludo-game-root ludo-game-frame relative mx-auto flex w-full max-w-6xl flex-col gap-3'}>
      {!result ? (
        <div
          key={activeCharacter.id}
          data-active-theme={activeCharacter.id}
          aria-hidden="true"
          className="ludo-theme-backdrop"
          style={{
            background: `radial-gradient(120% 90% at 85% 0%, ${activeTheme.primary}38, transparent 60%), linear-gradient(160deg, ${activeTheme.bg2}59, ${activeTheme.bg3}40 55%, transparent)`,
          }}
        />
      ) : null}
      <div className="ludo-game-header relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="ludo-game-turninfo flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl text-white shadow-dz-pop" style={{ background: PLAYER_HEX[current.color].main }}>
            <Icon name="dice" className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-black text-cream-50 sm:text-2xl">
              {t.turnOf} {current.name}
            </h1>
            <p className="text-[13px] font-bold text-cream-200/65">
              <span className="dz-ltr">{state.players.length}</span> · {STR.onlineBadge[lang]}
              {remote.error ? <span className="text-red-300"> · {STR.connectionLost[lang]}</span> : null}
            </p>
          </div>
        </div>
        {!result ? (
          <GhostButton className="!px-4 !py-2.5 text-sm" onClick={() => setPaused(true)}>
            <Icon name="gear" className="h-4 w-4" />
            {t.pauseGame}
          </GhostButton>
        ) : null}
      </div>

      {result && winner && winnerChar ? (
        <Panel className="dz-pop-in relative mx-auto max-w-2xl overflow-hidden p-6 text-center sm:p-8">
          <WinConfetti active={!reducedMotion} />
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--theme-accent)] text-[var(--theme-accent-ink)] shadow-dz-glow">
            <Icon name="trophy" className="h-8 w-8" />
          </span>
          <h2 className="mt-4 text-2xl font-black text-cream-50">{t.winnerTitle}</h2>
          <div className="mx-auto mt-5 h-44 w-44 overflow-hidden rounded-full border-4 shadow-dz-glow" style={{ borderColor: PLAYER_HEX[winner.color].main }}>
            <CharacterArt character={winnerChar} />
          </div>
          <p className="mt-4 text-sm font-extrabold text-[var(--theme-accent)]">{t.winnerIs}</p>
          <p className="text-3xl font-black text-cream-50">{winner.name}</p>
          <p className="mt-1 text-sm font-bold text-cream-200/70">{winnerChar.name[lang]}</p>
          {nextMatchId ? (
            <p className="mt-3 animate-pulse text-sm font-black text-gold-300">{STR.nextMatch[lang]}</p>
          ) : null}
          {championColor ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gold-400/50 bg-gold-400/10 px-3 py-1 text-sm font-black text-gold-300">
              <Icon name="trophy" className="h-4 w-4" />
              {t.tournamentChampion}: {winner.name}
            </p>
          ) : null}

          {myColor && payload?.pointsByColor?.[myColor] ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-3.5 py-1.5 text-sm font-black text-night-900 shadow-dz-pop">
              <Icon name="trophy" className="h-4 w-4" />
              +{payload.pointsByColor[myColor]} {t.pointsLabel}
            </p>
          ) : null}
          {payload?.pot && payload.pot > 0 && winner.color === myColor ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-3.5 py-1.5 text-sm font-black text-night-900 shadow-dz-pop">
              <Icon name="star" className="h-4 w-4" />
              +{payload.pot} {t.coinsLabel}
            </p>
          ) : null}
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-cream-100/10 bg-night-950/50 px-2 py-3.5">
              <p className="text-xl font-black text-cream-50">
                <span className="dz-ltr">{formatDuration(result.durationMs)}</span>
              </p>
              <p className="text-xs font-bold text-cream-200/60">{t.durationLabel}</p>
            </div>
            <div className="rounded-2xl border border-cream-100/10 bg-night-950/50 px-2 py-3.5">
              <p className="text-xl font-black text-cream-50">
                <span className="dz-ltr">{result.pointsForFirstHuman}</span>
              </p>
              <p className="text-xs font-bold text-cream-200/60">{t.matchResultPoints}</p>
            </div>
            <div className="rounded-2xl border border-cream-100/10 bg-night-950/50 px-2 py-3.5">
              <p className="text-xl font-black text-cream-50">
                <span className="dz-ltr">{result.players.reduce((a, p) => a + p.rolls, 0)}</span>
              </p>
              <p className="text-xs font-bold text-cream-200/60">{t.rollsLabel}</p>
            </div>
          </div>

          <h3 className="mb-3 mt-7 text-start text-sm font-black text-cream-100">{t.finalRanking}</h3>
          <ol className="space-y-2">
            {result.rankings.map((color: PlayerColor, i) => {
              const p = result.players.find((rp) => rp.color === color);
              if (!p) return null;
              const pc = getCharacterById(p.characterId ?? 'fares-alger');
              return (
                <li key={color} className="flex items-center gap-3 rounded-2xl border border-cream-100/10 bg-night-950/40 px-3.5 py-2.5 text-start">
                  <span className="dz-ltr grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold-400/15 text-sm font-black text-gold-400">
                    {i + 1}
                  </span>
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                    <CharacterArt character={pc} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold text-cream-50">{p.name}</span>
                    <span className="block truncate text-xs font-semibold text-cream-200/60">{pc.name[lang]}</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-cream-200/75">
                    {t.finishedTokensLabel} <span className="dz-ltr">{p.finishedTokens}/4</span> · {t.capturesLabel}{' '}
                    <span className="dz-ltr">{p.captures}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {isHost && !leg ? (
              <GoldButton onClick={() => remote.restartMatch()}>
                <Icon name="play" className="h-5 w-5" filled />
                {t.playAgain}
              </GoldButton>
            ) : null}
            <GhostButton onClick={onExit}>
              <Icon name="home" className="h-5 w-5" />
              {t.backHome}
            </GhostButton>
          </div>
        </Panel>
      ) : (
        <>
        <div className="relative z-10 flex flex-col items-center gap-1.5">
          <div role="status" className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/12 bg-night-900/75 px-3.5 py-1.5 text-[13px] font-extrabold text-cream-100 shadow-lg backdrop-blur-sm">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: current ? PLAYER_HEX[current.color].main : '#FFC857' }} />
            <span className="truncate">{statusText}</span>
          </div>
          {remote.message && remote.messageKey && remote.messageKey !== 'msgNoMoves' ? (
            <div className="rounded-full bg-gold-400/15 px-3 py-1 text-xs font-extrabold text-gold-300">
              {t[remote.messageKey]}
            </div>
          ) : null}
        </div>
        <div className="ludo-game-grid relative z-10">
          <Panel className="ludo-board-cell p-3 sm:p-5">
            <div className="ludo-board-stage">
              <div className="ludo-board-fit ludo-board-main">
                <div className="ludo-board-idrow" dir="ltr">
                  {renderIdentityChip(identitySlots[0])}
                  {renderIdentityChip(identitySlots[1])}
                </div>
                <div className="ludo-board-square">
                  <LudoBoard
                    state={state}
                    selectedTokenIndex={null}
                    animToken={animToken}
                    captureFlashTrackIndex={captureFlash}
                    lastMovedToken={lastMoved}
                    tokenLabel={t.tokenLabel}
                    onTokenClick={handleTokenClick}
                  />
                  <div className="ludo-board-dice-center" data-dice-center>
                    <div
                      style={
                        {
                          '--theme-dice-bg': diceSkin?.bg ?? activeTheme.diceBg,
                          '--theme-dice-dot': diceSkin?.dot ?? activeTheme.diceDot,
                        } as CSSProperties
                      }
                    >
                      <Dice
                        value={diceValue}
                        rolling={rolling}
                        disabled={!canRoll}
                        label={t.diceLabel}
                        hint={t.diceDragHint}
                        soundEnabled={sound}
                        playRollSound
                        onClick={canRoll ? handleRoll : undefined}
                      />
                    </div>
                  </div>
                </div>
                <div className="ludo-board-legend mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-[13px] font-bold text-cream-200/70">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="star" className="h-4 w-4 text-gold-500" />
                    {t.legendSafe}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-dashed border-gold-500" />
                    {t.legendMove}
                  </span>
                </div>
                <div className="ludo-board-idrow" dir="ltr">
                  {renderIdentityChip(identitySlots[2])}
                  {renderIdentityChip(identitySlots[3])}
                </div>
              </div>
            </div>
          </Panel>

          <div className="ludo-sidebar-scroll space-y-4">
            <RoomChat t={t} messages={chat.messages} currentUserId={myUserId} onSend={chat.send} />
          </div>
        </div>
        </>
      )}

      {paused && !result ? (
        <div className="dz-safe-bottom fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={t.gamePaused}>
          <button type="button" aria-label={t.resumeGame} onClick={() => setPaused(false)} className="absolute inset-0 bg-night-950/75 backdrop-blur-sm" />
          <Panel className="dz-pop-in relative w-full max-w-md p-6">
            <h2 className="text-xl font-black text-cream-50">{t.gamePaused}</h2>
            <div className="mt-5 space-y-2.5">
              <PrimaryButton className="w-full" onClick={() => setPaused(false)}>
                <Icon name="play" className="h-5 w-5" filled />
                {t.resumeGame}
              </PrimaryButton>
              <GhostButton className="w-full" onClick={onExit}>
                <Icon name="home" className="h-5 w-5" />
                {t.backHome}
              </GhostButton>
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

