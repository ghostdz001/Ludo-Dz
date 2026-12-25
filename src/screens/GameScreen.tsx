import { useEffect, useState, type CSSProperties } from 'react';
import type { Translations } from '../i18n/translations';
import type { GameSpeed, Lang, PlayerColor } from '../lib/types';
import { getCharacterById, type GameCharacter } from '../data/characters';
import type { DiceSkinDef } from '../data/shop';
import { buildTheme } from '../lib/theme';
import { PLAYER_HEX } from '../game/constants';
import { finishedCount } from '../game/engine';
import { useLudoGame } from '../game/useLudoGame';
import { useWakeLock } from '../lib/wakeLock';
import { WinConfetti } from '../components/WinConfetti';
import type { GameState, MatchResult, PlayerConfigInput, PlayerState } from '../game/types';
import { CharacterArt } from '../components/CharacterArt';
import { Dice } from '../components/Dice';
import { Icon } from '../components/Icon';
import { LudoBoard } from '../components/LudoBoard';
import { GhostButton, GoldButton, Panel, PrimaryButton, Toggle } from '../components/ui';
import { cn } from '../lib/cn';

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function difficultyLabel(t: Translations, d: 'easy' | 'medium' | 'hard'): string {
  return d === 'easy' ? t.difficultyEasy : d === 'hard' ? t.difficultyHard : t.difficultyMedium;
}

export type YardCorner = 'tl' | 'tr' | 'bl' | 'br';

/** Board corner of each colour's home yard (matches LudoBoard layout). */
export const CORNER_BY_COLOR: Record<PlayerColor, YardCorner> = {
  red: 'tl',
  green: 'tr',
  blue: 'bl',
  yellow: 'br',
};

export interface BoardIdentity {
  color: PlayerColor;
  corner: YardCorner;
  playerNumber: number;
  name: string;
  character: GameCharacter;
  player: PlayerState;
  isActive: boolean;
  finished: number;
  captures: number;
}

export interface BoardIdentitySlot {
  corner: YardCorner;
  identity: BoardIdentity | null;
}

/**
 * Maps match players onto the four board corners for the in-board
 * identity chips (Phase 3.5A.1). Colours absent from 2P/3P games
 * yield null slots so the top/bottom rows keep their alignment.
 */
export function boardIdentitySlots(
  players: PlayerState[],
  currentPlayerIndex: number,
): BoardIdentitySlot[] {
  const order: YardCorner[] = ['tl', 'tr', 'bl', 'br'];
  return order.map((corner) => {
    const color = (Object.keys(CORNER_BY_COLOR) as PlayerColor[]).find(
      (c) => CORNER_BY_COLOR[c] === corner,
    );
    const index = color ? players.findIndex((pl) => pl.color === color) : -1;
    if (!color || index < 0) return { corner, identity: null };
    const player = players[index];
    return {
      corner,
      identity: {
        color,
        corner,
        playerNumber: index + 1,
        name: player.name,
        character: getCharacterById(player.characterId ?? 'fares-alger'),
        player,
        isActive: index === currentPlayerIndex,
        finished: finishedCount(player),
        captures: player.captures,
      },
    };
  });
}

export function GameScreen({
  t,
  lang,
  config,
  initialState,
  sound,
  haptics,
  reducedMotion,
  speed = 'normal',
  onSoundChange,
  onSaveGame,
  onFinish,
  stake = 0,
  diceSkin = null,
  onExit,
}: {
  t: Translations;
  lang: Lang;
  config: PlayerConfigInput[];
  initialState?: GameState | null;
  sound: boolean;
  haptics: boolean;
  reducedMotion: boolean;
  /** Phase 3.5B pacing forwarded to the game controller. */
  speed?: GameSpeed;
  onSoundChange: (v: boolean) => void;
  onSaveGame: (state: GameState | null) => void;
  onFinish: (result: MatchResult) => void;
  /** discard=true clears the saved match before leaving. */
  /** Phase 3.7M: wagered coins vs AI at match start (0 = free). */
  stake?: number;
  /** Phase 3.8: equipped shop dice skin (overrides theme dice colors). */
  diceSkin?: DiceSkinDef | null;
  onExit: (discard: boolean) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const game = useLudoGame({
    config,
    initialState,
    sound,
    haptics,
    reducedMotion,
    speed,
    paused: paused || result !== null,
    onFinish: (res) => {
      setResult(res);
      onFinish(res);
    },
    onSave: onSaveGame,
  });

  /* Phase 3.5B: keep the screen awake during a live match (until finished). */
  useWakeLock(game.state.phase !== 'finished');

  const { state, current } = game;
  const winner = result ? state.players.find((p) => p.color === result.winnerColor) : null;
  const winnerChar = winner ? getCharacterById(winner.characterId ?? 'fares-alger') : null;
  const firstHumanWon = Boolean(result) && state.players.find((pl) => pl.kind === 'human')?.color === result?.winnerColor;

  /* In-board identities + active player's character theme (Phase 3.5A.1). */
  const identitySlots = boardIdentitySlots(state.players, state.currentPlayerIndex);
  const activeCharacter = getCharacterById(current.characterId ?? 'fares-alger');
  const activeTheme = buildTheme(activeCharacter);

  const renderIdentityChip = (slot: BoardIdentitySlot) => {
    const id = slot.identity;
    if (!id) return <div className="ludo-board-chip-slot" aria-hidden="true" />;
    const hex = PLAYER_HEX[id.color];
    const ch = id.character;
    const kindText =
      id.player.kind === 'ai'
        ? `${t.aiLabel} (${difficultyLabel(t, id.player.aiDifficulty)})`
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
        <span
          className="ludo-board-chip-avatar"
          style={{ boxShadow: `inset 0 0 0 2.5px ${hex.main}` }}
        >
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
          {`${id.name} — ${ch.name[lang]} — ${kindText} — ${t.finishedTokensLabel} ${id.finished}/4 — ${t.capturesLabel} ${id.captures}${id.isActive ? ` — ${t.currentTurn}` : ''}`}
        </span>
      </div>
    );
  };

  const statusText = result
    ? `${t.winnerIs}: ${winner?.name ?? ''}`
    : current.kind === 'ai'
      ? `${t.aiThinking} ${current.name}`
      : state.phase === 'roll'
        ? t.yourTurn
        : t.tapTokenToMove;

  const doRestart = () => {
    setConfirmRestart(false);
    setConfirmDiscard(false);
    setPaused(false);
    setResult(null);
    game.restart();
  };

  /* Lock page scroll during an active match; the sidebar scrolls internally. */
  useEffect(() => {
    if (result) return;
    document.body.classList.add('ludo-locked');
    return () => document.body.classList.remove('ludo-locked');
  }, [result]);

  return (
    <div className={result ? 'mx-auto max-w-6xl space-y-5' : 'ludo-game-root ludo-game-frame relative mx-auto flex w-full max-w-6xl flex-col gap-3'}>
      {/* Active player's character-theme atmosphere (crossfades on turn change) */}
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
      {/* Header */}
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
              <span className="dz-ltr">{state.players.length}</span> · {t.currentTurn}
            </p>
          </div>
        </div>
        {!result ? (
          <GhostButton className="!px-4 !py-2.5 text-sm" onClick={() => { setPaused(true); setConfirmRestart(false); setConfirmDiscard(false); }}>
            <Icon name="gear" className="h-4 w-4" />
            {t.pauseGame}
          </GhostButton>
        ) : null}
      </div>

      {result && winner && winnerChar ? (
        /* ---------------- Winner screen ---------------- */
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

          {stake > 0 ? (
            <p
              className={
                firstHumanWon
                  ? 'mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-3.5 py-1.5 text-sm font-black text-night-900 shadow-dz-pop'
                  : 'mt-3 inline-flex items-center gap-1.5 rounded-full bg-dzred-500/15 px-3.5 py-1.5 text-sm font-black text-red-300'
              }
            >
              <Icon name="star" className="h-4 w-4" />
              {firstHumanWon ? `+${stake * 2} ${t.coinsLabel}` : `-${stake} ${t.coinsLabel}`}
            </p>
          ) : null}
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-cream-100/10 bg-night-950/50 px-2 py-3.5">
              <p className="text-xl font-black text-cream-50"><span className="dz-ltr">{formatDuration(result.durationMs)}</span></p>
              <p className="text-xs font-bold text-cream-200/60">{t.durationLabel}</p>
            </div>
            <div className="rounded-2xl border border-cream-100/10 bg-night-950/50 px-2 py-3.5">
              <p className="text-xl font-black text-cream-50"><span className="dz-ltr">{result.pointsForFirstHuman}</span></p>
              <p className="text-xs font-bold text-cream-200/60">{t.matchResultPoints}</p>
            </div>
            <div className="rounded-2xl border border-cream-100/10 bg-night-950/50 px-2 py-3.5">
              <p className="text-xl font-black text-cream-50"><span className="dz-ltr">{result.players.reduce((a, p) => a + p.rolls, 0)}</span></p>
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
            <GoldButton onClick={doRestart}>
              <Icon name="play" className="h-5 w-5" filled />
              {t.playAgain}
            </GoldButton>
            <GhostButton onClick={() => onExit(false)}>
              <Icon name="home" className="h-5 w-5" />
              {t.backHome}
            </GhostButton>
          </div>
        </Panel>
      ) : (
        /* ---------------- Board + sidebar ---------------- */
        <>
        <div className="relative z-10 flex flex-col items-center gap-1.5">
          <div role="status" className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/12 bg-night-900/75 px-3.5 py-1.5 text-[13px] font-extrabold text-cream-100 shadow-lg backdrop-blur-sm">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PLAYER_HEX[current.color].main }} />
            <span className="truncate">{statusText}</span>
          </div>
          {game.messageKey && game.messageKey !== 'msgNoMoves' ? (
            <div className="rounded-full bg-gold-400/15 px-3 py-1 text-xs font-extrabold text-gold-300">
              {t[game.messageKey]}
            </div>
          ) : null}
        </div>
        <div className="ludo-game-grid ludo-game-grid-single relative z-10">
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
              selectedTokenIndex={game.selectedToken}
              animToken={game.animToken}
              captureFlashTrackIndex={game.captureFlash}
              lastMovedToken={game.lastMoved}
              tokenLabel={t.tokenLabel}
              onTokenClick={(_color, tokenIndex) => void game.moveDirectly(tokenIndex)}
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
                  value={game.displayDice}
                  rolling={game.rolling}
                  disabled={!game.canRoll}
                  label={t.diceLabel}
                  hint={t.diceDragHint}
                  soundEnabled={sound}
                  onClick={game.canRoll ? game.roll : undefined}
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

        </div>
        </>
      )}

      {/* ---------------- Pause menu ---------------- */}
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
              <div className="flex items-center justify-between rounded-2xl border border-cream-100/12 bg-night-950/40 px-4 py-3">
                <span className="font-bold text-cream-100">{t.soundLabel}</span>
                <Toggle checked={sound} onChange={onSoundChange} label={t.soundLabel} />
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-cream-100/12 bg-night-950/40 px-4 py-3">
                <span className="font-bold text-cream-100">{t.fullscreenEnter}</span>
                <GhostButton
                  className="px-3 py-1.5 text-sm"
                  onClick={() => {
                    const doc = document;
                    const el = doc.documentElement;
                    if (doc.fullscreenElement) {
                      void doc.exitFullscreen?.().catch(() => undefined);
                    } else if (el.requestFullscreen) {
                      void el.requestFullscreen().catch(() => undefined);
                    }
                  }}
                >
                  <Icon name="maximize" className="h-4 w-4" />
                  {t.fullscreenEnter}
                </GhostButton>
              </div>
              <p className="px-1 text-xs leading-relaxed text-cream-200/55">{t.wakeLockNote}</p>
              <GhostButton
                className="w-full"
                onClick={() => (confirmRestart ? doRestart() : setConfirmRestart(true))}
              >
                <Icon name="sparkles" className="h-5 w-5" />
                {confirmRestart ? t.restartConfirm : t.restartMatch}
              </GhostButton>
              <GhostButton className="w-full" onClick={() => onExit(false)}>
                <Icon name="home" className="h-5 w-5" />
                {t.exitKeepSaved}
              </GhostButton>
              <button
                type="button"
                onClick={() => (confirmDiscard ? onExit(true) : setConfirmDiscard(true))}
                className={cn(
                  'flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 font-extrabold transition active:scale-[0.98]',
                  confirmDiscard
                    ? 'bg-dzred-500 text-white shadow-dz-pop hover:bg-dzred-400'
                    : 'border border-dzred-400/50 bg-dzred-500/10 text-red-200 hover:bg-dzred-500/20',
                )}
              >
                <Icon name="trash" className="h-5 w-5" />
                {confirmDiscard ? t.confirmDiscard : t.exitDiscard}
              </button>
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
