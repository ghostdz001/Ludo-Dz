import { useEffect, useMemo, useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import type { Lang } from '../lib/types';
import type { PlayerColor } from '../lib/types';
import { CHARACTERS, getCharacterById } from '../data/characters';
import { PLAYER_HEX } from '../game/constants';
import { STAKE_OPTIONS } from '../lib/types';
import {
  canStartRoom,
  isRoomHost,
  isSeatConnected,
  roomHostSeat,
  roomStartPlan,
  type OnlineSeat,
  type RoomStartSeat,
} from '../online/rooms';
import { localRoomTransport, type RoomTransport, type TransportStartOutcome } from '../online/transport';
import { useOnlineRoom } from '../online/useOnlineRoom';
import { useRoomChat } from '../online/useRoomChat';
import { RoomChat } from '../components/RoomChat';
import { CharacterArt } from '../components/CharacterArt';
import { Icon } from '../components/Icon';
import { Badge, GhostButton, GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

/**
 * Phase 3.7B — private-room lobby (Private Room screens):
 * gradient banner + room code, host medallion, seat grid with
 * ready/connection states, share/invite modal, bot fill, host start
 * with a VS splash, then launch into the existing match flow.
 * Room state syncs live via the local transport today (tabs of this
 * device); the Supabase transport replaces it without UI changes.
 */

function BracketRow({
  label,
  aName,
  bName,
  aColor,
  bColor,
  winnerColor,
  active,
}: {
  label: string;
  aName: string | null;
  bName: string | null;
  aColor: PlayerColor | null;
  bColor: PlayerColor | null;
  winnerColor: PlayerColor | null;
  active?: boolean;
}) {
  const chip = (name: string | null, color: PlayerColor | null) => {
    const isWinner = Boolean(color && winnerColor && color === winnerColor);
    return (
      <span
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-black',
          isWinner ? 'border-gold-400/70 bg-gold-400/15 text-gold-200' : 'border-cream-100/15 bg-night-950/50 text-cream-100',
        )}
      >
        {color ? (
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
            style={{ background: PLAYER_HEX[color].main }}
          />
        ) : null}
        <span className="truncate">{name ?? '—'}</span>
        {isWinner ? <Icon name="check" className="h-3.5 w-3.5 shrink-0 text-gold-300" /> : null}
      </span>
    );
  };
  return (
    <div className="rounded-2xl border border-cream-100/10 bg-night-950/30 p-3 text-center">
      <p className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-black tracking-wide text-gold-300">
        {active ? <span className="h-2 w-2 animate-pulse rounded-full bg-gold-400" aria-hidden="true" /> : null}
        {label}
      </p>
      <div className="flex items-center justify-center gap-2">
        {chip(aName, aColor)}
        <span className="dz-ltr text-[10px] font-black text-cream-200/50">VS</span>
        {chip(bName, bColor)}
      </div>
    </div>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/join/${code}`;
}

function SeatAvatar({
  seat,
  sizeClass,
  ringClass,
}: {
  seat: OnlineSeat;
  sizeClass: string;
  ringClass: string;
}) {
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-full shadow-dz-pop', sizeClass, ringClass)}>
      <CharacterArt character={getCharacterById(seat.characterId)} />
    </div>
  );
}

function InviteModal({ t, code, onClose }: { t: Translations; code: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);

  const flashCopied = () => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyLink = async () => {
    if (await copyText(link)) flashCopied();
  };

  const handleShare = async () => {
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: 'LUDO DZ', text: `${t.onlineShareCode}: ${code}`, url: link });
        return;
      } catch {
        /* user cancelled or share failed — fall through to copy */
      }
    }
    await handleCopyLink();
  };

  return (
    <div className="dz-safe-bottom fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={t.onlineInviteTitle}>
      <button type="button" aria-label={t.onlineClose} onClick={onClose} className="absolute inset-0 bg-night-950/80 backdrop-blur-sm" />
      <Panel className="dz-pop-in relative w-full max-w-md p-6">
        <button
          type="button"
          aria-label={t.onlineClose}
          onClick={onClose}
          className="absolute end-3 top-3 rounded-full p-2 text-cream-200/70 transition hover:bg-cream-100/10 hover:text-cream-50"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
        <h2 className="text-center text-lg font-black tracking-wide text-gold-400">{t.onlineInviteTitle}</h2>
        <p className="mt-3 text-center text-[15px] leading-relaxed text-cream-100/90">{t.onlineInviteBody}</p>

        <p className="mt-5 text-center text-sm font-black text-gold-400">{t.onlineRoomCode}</p>
        <div className="dz-ltr mx-auto mt-1.5 w-fit rounded-2xl border border-gold-400/40 bg-night-950/70 px-8 py-3 text-2xl font-black tracking-[0.35em] text-gold-300">
          {code}
        </div>

        <GoldButton className="mt-5 w-full" onClick={() => void handleCopyLink()}>
          {copied ? <Icon name="check" className="h-5 w-5" /> : <Icon name="copy" className="h-5 w-5" />}
          {copied ? t.onlineCopied : t.onlineCopyLink}
        </GoldButton>
        <GhostButton className="mt-2.5 w-full" onClick={() => void handleShare()}>
          <Icon name="share" className="h-5 w-5" />
          {t.onlineShareLink}
        </GhostButton>
      </Panel>
    </div>
  );
}

function VsSplash({
  t,
  plan,
  reducedMotion,
  onDone,
}: {
  t: Translations;
  plan: RoomStartSeat[];
  reducedMotion: boolean;
  onDone: () => void;
}) {
  useEffect(() => {
    const id = window.setTimeout(onDone, reducedMotion ? 450 : 1700);
    return () => window.clearTimeout(id);
  }, [onDone, reducedMotion]);

  const corners = ['top-0 start-0', 'top-0 end-0', 'bottom-0 start-0', 'bottom-0 end-0'];
  const colorRing: Record<PlayerColor, string> = {
    green: 'ring-emerald-400',
    red: 'ring-rose-400',
    blue: 'ring-sky-400',
    yellow: 'ring-amber-300',
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night-950/95 p-6" role="status" aria-label={t.onlinePrivateRoom}>
      <p className="mb-6 rounded-full border border-gold-400/40 bg-night-900 px-5 py-1.5 text-sm font-black tracking-wide text-gold-400">
        {t.onlinePrivateRoom}
      </p>
      <div className="relative h-[380px] w-full max-w-sm">
        {plan.map((seat, i) => (
          <div key={`${seat.color}-${i}`} className={cn('absolute flex flex-col items-center gap-1.5', corners[i] ?? 'top-0 start-0')}>
            <div className={cn('h-20 w-20 overflow-hidden rounded-full shadow-dz-pop ring-4', colorRing[seat.color])}>
              <CharacterArt character={getCharacterById(seat.characterId)} />
            </div>
            <span className="max-w-24 truncate text-sm font-black text-cream-50">{seat.name}</span>
          </div>
        ))}
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="dz-pop-in bg-gradient-to-br from-amber-200 via-orange-400 to-rose-500 bg-clip-text text-8xl font-black italic tracking-tighter text-transparent drop-shadow">
            VS
          </span>
        </div>
      </div>
      <p className="mt-6 text-sm font-bold text-cream-200/70">{t.onlineVsHint}</p>
    </div>
  );
}

export function RoomLobbyScreen({
  t,
  lang,
  code,
  reducedMotion = false,
  transport = localRoomTransport,
  onStartMatch,
  onExitRoom,
}: {
  t: Translations;
  lang: Lang;
  code: string;
  reducedMotion?: boolean;
  /** Phase 3.7C: active room transport (defaults to the local preview). */
  transport?: RoomTransport;
  onStartMatch: (outcome: TransportStartOutcome) => void;
  onExitRoom: () => void;
}) {
  const { room, userId, setReady, leave, fillBots } = useOnlineRoom(transport, code);
  const chat = useRoomChat(transport, code);
  const startedRef = useRef(false);
  const [startOutcome, setStartOutcome] = useState<TransportStartOutcome | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [showVs, setShowVs] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 2_000);
    return () => window.clearInterval(id);
  }, []);

  const plan = useMemo(() => (room ? roomStartPlan(room) : []), [room]);

  const doLeave = () => {
    leave();
    onExitRoom();
  };

  const requestLeave = () => {
    if (confirmLeave) doLeave();
    else setConfirmLeave(true);
  };

  const handleFillBots = () => {
    if (!room) return;
    const seatedChars = new Set(room.seats.map((s) => s.characterId));
    const needed = room.targetPlayers - room.seats.length;
    const bots = CHARACTERS.filter((c) => !seatedChars.has(c.id))
      .slice(0, needed)
      .map((c) => ({ name: c.name[lang], characterId: c.id }));
    fillBots(bots);
  };

  const handleStart = async () => {
    if (!room || !canStartRoom(room) || startedRef.current) return;
    startedRef.current = true;
    const outcome = await transport.start(code);
    if (!outcome) {
      startedRef.current = false;
      return;
    }
    setStartOutcome(outcome);
    setShowVs(true);
  };

  /* Guest auto-enter: when the host starts a server match, follow in. */
  useEffect(() => {
    if (
      transport.kind === 'socket' &&
      room &&
      room.status === 'playing' &&
      room.matchId &&
      !startedRef.current
    ) {
      startedRef.current = true;
      onStartMatch({ kind: 'socket', matchId: room.matchId, plan: roomStartPlan(room) });
    }
  }, [transport, room, onStartMatch]);

  /* Phase 3.7L: my online season points (live-updating chip). */
  const [myScore, setMyScore] = useState<{ points: number; wallet: number } | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void transport
        .getScores()
        .then((s) => {
          if (alive) setMyScore(s.me ? { points: s.me.points, wallet: s.me.wallet ?? 0 } : null);
        })
        .catch(() => undefined);
    };
    refresh();
    const off = transport.onScoresUpdated(() => refresh());
    return () => {
      alive = false;
      off();
    };
  }, [transport]);

  if (!room) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <ScreenHeader
          title={t.onlinePrivateRoom}
          subtitle={t.onlineSubtitle}
          icon={<Icon name="globe" className="h-7 w-7" />}
          onBack={onExitRoom}
          backLabel={t.back}
        />
        <Panel className="p-6 text-center">
          <p className="leading-relaxed text-cream-200/80">{t.onlineRoomMissing}</p>
          <GoldButton className="mt-4" onClick={onExitRoom}>
            <Icon name="chev" className="h-5 w-5" />
            {t.back}
          </GoldButton>
        </Panel>
      </div>
    );
  }

  const hostSeat = roomHostSeat(room, now);
  const amHost = isRoomHost(room, userId, now);
  const ownSeat = room.seats.find((s) => s.userId === userId);
  const readyToStart = canStartRoom(room);

  const playing = room.status === 'playing';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <ScreenHeader
        title={t.onlinePrivateRoom}
        subtitle={t.onlineSubtitle}
        icon={<Icon name="globe" className="h-7 w-7" />}
        onBack={requestLeave}
        backLabel={t.back}
      />

      {/* Banner + code (Private Room style) */}
      <div className="animate-fade-up rounded-3xl bg-gradient-to-l from-emerald-800 via-emerald-600 to-amber-500 p-5 text-center shadow-dz-pop">
        <h2 className="text-3xl font-black text-white drop-shadow-sm">{t.onlinePrivateRoom}</h2>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <span className="text-sm font-bold text-white/85">{t.onlineRoomCode}:</span>
          <span className="dz-ltr rounded-xl bg-night-950/45 px-4 py-1 text-xl font-black tracking-[0.3em] text-amber-200">
            {room.code}
          </span>
          <button
            type="button"
            aria-label={t.onlineCopyCode}
            onClick={() => void copyText(room.code)}
            className="rounded-full bg-night-950/45 p-2 text-amber-200 transition hover:bg-night-950/65"
          >
            <Icon name="copy" className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2.5 inline-flex">
          {transport.kind === 'socket' ? (
            <Badge tone="green">{t.onlineServerBadge}</Badge>
          ) : (
            <Badge tone="gold">{t.onlineDemoBadge}</Badge>
          )}
        </p>
        <div className="mt-3">
          <GoldButton onClick={() => setShowInvite(true)} className="px-5 py-2.5 text-sm">
            <Icon name="share" className="h-4 w-4" />
            {t.onlineShareLink}
          </GoldButton>
        </div>
        {myScore ? (
          <div className="mt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-night-950/45 px-3 py-1 text-sm font-black text-amber-200">
              <Icon name="trophy" className="h-4 w-4" />
              {t.myPointsLabel}: <span className="dz-ltr">{myScore.points.toLocaleString()}</span>
            </span>
            <span className="ms-2 inline-flex items-center gap-1.5 rounded-full bg-night-950/45 px-3 py-1 text-sm font-black text-amber-200">
              <Icon name="star" className="h-4 w-4" />
              {t.myCoinsLabel}: <span className="dz-ltr">{myScore.wallet.toLocaleString()}</span>
            </span>
          </div>
        ) : null}
        {transport.kind === 'socket' && amHost && !playing ? (
          <div className="mt-3">
            <p className="text-[11px] font-bold text-white/85">{t.stakeLabel} · {t.stakeHint}</p>
            <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
              {STAKE_OPTIONS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  aria-pressed={(room.stake ?? 0) === amt}
                  onClick={() => transport.setStake(room.code, amt)}
                  className={
                    (room.stake ?? 0) === amt
                      ? 'rounded-full bg-gradient-to-b from-gold-300 to-gold-500 px-3.5 py-1 text-sm font-black text-night-900 shadow-dz-pop transition'
                      : 'rounded-full bg-night-950/45 px-3.5 py-1 text-sm font-black text-amber-200 transition hover:bg-night-950/65'
                  }
                >
                  {amt === 0 ? t.stakeFree : amt}
                </button>
              ))}
            </div>
          </div>
        ) : (room.stake ?? 0) > 0 ? (
          <div className="mt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-night-950/45 px-3 py-1 text-sm font-black text-amber-200">
              <Icon name="star" className="h-4 w-4" />
              {t.stakeLabel}: <span className="dz-ltr">{room.stake}</span> {t.coinsLabel}
            </span>
          </div>
        ) : null}
      </div>

      {/* Host medallion */}
      {hostSeat ? (
        <div className="animate-fade-up flex flex-col items-center" style={{ animationDelay: '80ms' }}>
          <SeatAvatar seat={hostSeat} sizeClass="h-28 w-28" ringClass="ring-4 ring-gold-400" />
          <p className="mt-2.5 max-w-full truncate px-2 text-lg font-black text-cream-50">{hostSeat.name}</p>
          <Badge tone="gold">{t.onlineHostBadge}</Badge>
        </div>
      ) : null}

      {/* Seats */}
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: room.targetPlayers }, (_, i) => {
          const seat = room.seats[i];
          if (!seat) {
            return (
              <div key={`empty-${i}`} className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-cream-100/20 bg-night-900/50 px-2 py-4">
                <span className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-cream-100/25 text-cream-200/50">
                  <Icon name="plus" className="h-7 w-7" />
                </span>
                <span className="text-xs font-bold text-cream-200/55">{t.onlineWaitingSeat}</span>
              </div>
            );
          }
          const connected = isSeatConnected(seat, now);
          const mine = seat.userId === userId;
          return (
            <div
              key={seat.userId}
              className={cn(
                'relative flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-4',
                seat.ready ? 'border-gold-400/45 bg-gold-400/10' : 'border-cream-100/12 bg-night-900/70',
              )}
            >
              <SeatAvatar seat={seat} sizeClass="h-16 w-16" ringClass={seat.ready ? 'ring-[3px] ring-gold-400' : 'ring-2 ring-cream-100/25'} />
              <span
                aria-hidden="true"
                className={cn('absolute end-2.5 top-2.5 h-2.5 w-2.5 rounded-full', connected ? 'bg-emerald-400' : 'bg-rose-400')}
              />
              <span className="max-w-full truncate text-sm font-black text-cream-50">
                {seat.name}
                {mine ? <span className="text-gold-400"> · {t.onlineYou}</span> : null}
              </span>
              {seat.isBot ? (
                <Badge tone="muted">
                  <Icon name="cpu" className="h-3 w-3" />
                  {t.onlineBot}
                </Badge>
              ) : seat.ready ? (
                <Badge tone="gold">
                  <Icon name="check" className="h-3 w-3" />
                  {t.onlineReady}
                </Badge>
              ) : (
                <Badge tone="muted">{t.onlineWaitingSeat}</Badge>
              )}
            </div>
          );
        })}
      </div>

      {room.tournament ? (
        <Panel className="p-5">
          <h3 className="mb-3 flex items-center justify-center gap-2 text-center text-base font-black text-gold-300">
            <Icon name="trophy" className="h-5 w-5" />
            {t.tournamentMode}
          </h3>
          <div className="grid gap-2">
            <BracketRow
              label={t.tournamentSf1}
              aName={plan[0]?.name ?? null}
              bName={plan[1]?.name ?? null}
              aColor={plan[0]?.color ?? null}
              bColor={plan[1]?.color ?? null}
              winnerColor={room.tournament.sf1Winner}
              active={room.tournament.stage === 'sf1'}
            />
            <BracketRow
              label={t.tournamentSf2}
              aName={plan[2]?.name ?? null}
              bName={plan[3]?.name ?? null}
              aColor={plan[2]?.color ?? null}
              bColor={plan[3]?.color ?? null}
              winnerColor={room.tournament.sf2Winner}
              active={room.tournament.stage === 'sf2'}
            />
            <BracketRow
              label={t.tournamentFinal}
              aName={room.tournament.sf1Winner ? (room.seats.find((x) => x.color === room.tournament?.sf1Winner)?.name ?? null) : null}
              bName={room.tournament.sf2Winner ? (room.seats.find((x) => x.color === room.tournament?.sf2Winner)?.name ?? null) : null}
              aColor={room.tournament.sf1Winner}
              bColor={room.tournament.sf2Winner}
              winnerColor={room.tournament.champion}
              active={room.tournament.stage === 'final'}
            />
          </div>
          {room.tournament.stage === 'done' && room.tournament.champion ? (
            <p className="mt-3 flex items-center justify-center gap-2 text-center text-sm font-black text-gold-300">
              <Icon name="trophy" className="h-5 w-5" />
              {t.tournamentChampion}: {room.seats.find((x) => x.color === room.tournament?.champion)?.name ?? ''}
            </p>
          ) : null}
        </Panel>
      ) : null}

      <RoomChat t={t} messages={chat.messages} currentUserId={userId} onSend={chat.send} />

      {playing && !showVs ? (
        <Panel className="border-gold-400/40 p-5 text-center">
          <p className="font-bold leading-relaxed text-cream-100/90">{t.onlineMatchStarted}</p>
          <GhostButton className="mt-3" onClick={onExitRoom}>
            <Icon name="home" className="h-4 w-4" />
            {t.onlineBackHome}
          </GhostButton>
        </Panel>
      ) : null}

      {confirmLeave ? (
        <Panel className="dz-pop-in border-rose-400/40 p-4">
          <p className="text-center font-bold text-rose-100">{t.onlineLeaveConfirm}</p>
          <div className="mt-3 flex justify-center gap-2">
            <GoldButton className="px-4 py-2 text-sm" onClick={doLeave}>
              <Icon name="x" className="h-4 w-4" />
              {t.onlineLeaveRoom}
            </GoldButton>
            <GhostButton className="px-4 py-2 text-sm" onClick={() => setConfirmLeave(false)}>
              {t.onlineCancel}
            </GhostButton>
          </div>
        </Panel>
      ) : null}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <GhostButton onClick={() => setShowInvite(true)}>
          <Icon name="share" className="h-5 w-5" />
          {t.onlineShareCode}
        </GhostButton>

        {ownSeat && !ownSeat.isBot ? (
          ownSeat.ready ? (
            <GhostButton onClick={() => setReady(false)}>
              <Icon name="check" className="h-5 w-5 text-gold-400" />
              {t.onlineReadyState}
            </GhostButton>
          ) : (
            <GoldButton onClick={() => setReady(true)}>
              <Icon name="check" className="h-5 w-5" />
              {t.onlineReadyToggle}
            </GoldButton>
          )
        ) : null}

        {amHost ? (
          <>
            {transport.kind === 'socket' ? (
              <GhostButton
                onClick={() => transport.setTournament(code, !room.tournament)}
                disabled={playing}
                aria-pressed={Boolean(room.tournament)}
              >
                <Icon name="trophy" className="h-5 w-5" />
                {t.tournamentMode}
                {room.tournament ? <Icon name="check" className="h-4 w-4 text-gold-300" /> : null}
              </GhostButton>
            ) : null}
            <GhostButton onClick={handleFillBots} disabled={room.seats.length >= room.targetPlayers}>
              <Icon name="cpu" className="h-5 w-5" />
              {t.onlineFillBots}
            </GhostButton>
            <GoldButton onClick={() => void handleStart()} disabled={!readyToStart || playing}>
              <Icon name="play" className="h-5 w-5" filled />
              {t.onlineStartMatch}
            </GoldButton>
          </>
        ) : null}

        <GhostButton onClick={requestLeave} className="text-rose-200">
          <Icon name="x" className="h-5 w-5" />
          {t.onlineLeaveRoom}
        </GhostButton>
      </div>

      {transport.kind === 'socket' && amHost && !playing && room.seats.length < 4 ? (
        <p className="text-center text-xs font-bold text-cream-200/55">{t.tournamentNeeds4}</p>
      ) : null}

      {!amHost && readyToStart && !playing ? (
        <p className="text-center text-sm font-bold text-cream-200/60">{t.onlineWaitingHost}</p>
      ) : null}

      {showInvite ? <InviteModal t={t} code={room.code} onClose={() => setShowInvite(false)} /> : null}
      {showVs ? (
        <VsSplash
          t={t}
          plan={plan}
          reducedMotion={reducedMotion}
          onDone={() => {
            setShowVs(false);
            if (startOutcome) onStartMatch(startOutcome);
          }}
        />
      ) : null}
    </div>
  );
}
