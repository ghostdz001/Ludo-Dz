import { useEffect, useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import { localRoomTransport, type RoomTransport } from '../online/transport';
import { normalizeRoomCode } from '../online/rooms';
import { Icon } from '../components/Icon';
import { Badge, GhostButton, GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

/**
 * Phase 3.7B — online entry hub (Private Room style):
 * create a room (mode + player count) or join with a 6-char code/link.
 * Today rooms run on the local transport (this device, synced across
 * browser tabs); the Supabase transport plugs in behind the same
 * interface once the project is provisioned (docs/PHASE-3.7-ARCHITECTURE.md).
 */
export function OnlineScreen({
  t,
  profileName,
  characterId,
  initialCode,
  transport = localRoomTransport,
  onRoomReady,
  onSpectate,
  onOpenLeaderboard,
  onBack,
}: {
  t: Translations;
  profileName: string;
  characterId: string;
  /** Code parsed from a shared #/join/CODE link (auto-join attempted once). */
  initialCode?: string | null;
  /** Phase 3.7C: active room transport (defaults to the local preview). */
  transport?: RoomTransport;
  onRoomReady: (code: string) => void;
  /** Phase 3.7D: spectate a live match by room code. */
  onSpectate?: (matchId: string, code: string) => void;
  /** Phase 3.7L: open the online leaderboard. */
  onOpenLeaderboard?: () => void;
  onBack: () => void;
}) {
  const [targetPlayers, setTargetPlayers] = useState<2 | 3 | 4>(4);
  const [codeInput, setCodeInput] = useState(initialCode ?? '');
  const [joinError, setJoinError] = useState<'invalid' | 'full' | null>(null);
  const [watchCode, setWatchCode] = useState('');
  const [watchError, setWatchError] = useState(false);
  const autoJoinTried = useRef(false);

  const attemptJoin = async (raw: string) => {
    const code = normalizeRoomCode(raw);
    if (code.length < 6) {
      setJoinError('invalid');
      return;
    }
    try {
      const result = await transport.join(code, { name: profileName, characterId });
      if (result.ok) {
        setJoinError(null);
        onRoomReady(result.code);
      } else {
        setJoinError(result.error);
      }
    } catch {
      setJoinError('invalid');
    }
  };

  useEffect(() => {
    if (initialCode && !autoJoinTried.current) {
      autoJoinTried.current = true;
      void attemptJoin(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  const handleWatch = async () => {
    const code = normalizeRoomCode(watchCode);
    if (code.length < 6 || !onSpectate) {
      setWatchError(true);
      return;
    }
    const result = await transport.spectate(code);
    if (result.ok) {
      setWatchError(false);
      onSpectate(result.matchId, code);
    } else {
      setWatchError(true);
    }
  };

  const handleCreate = async () => {
    try {
      const code = await transport.create({ name: profileName, characterId, targetPlayers });
      onRoomReady(code);
    } catch {
      /* transport.create never rejects for the local fallback */
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <ScreenHeader
        title={t.onlineTitle}
        subtitle={t.onlineSubtitle}
        icon={<Icon name="globe" className="h-7 w-7" />}
        onBack={onBack}
        backLabel={t.back}
      />

      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-cream-200/70">
        {transport.kind === 'socket' ? (
          <>
            <Badge tone="green">{t.onlineServerBadge}</Badge>
            <span>{t.onlineServerNote}</span>
          </>
        ) : (
          <>
            <Badge tone="gold">{t.onlineDemoBadge}</Badge>
            <span>{t.onlineDemoNote}</span>
          </>
        )}
      </p>

      {onOpenLeaderboard ? (
        <div className="flex">
          <GhostButton onClick={onOpenLeaderboard} className="px-4! py-2.5! text-sm!">
            <Icon name="trophy" className="h-4 w-4 text-gold-400" />
            {t.leaderboardTitle}
          </GhostButton>
        </div>
      ) : null}

      {/* -------- Create a private room -------- */}
      <Panel className="animate-fade-up p-6 sm:p-7">
        <div className="mb-1 flex flex-wrap items-center gap-2.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-b from-dz-400 to-dz-600 text-white shadow-dz-pop">
            <Icon name="users" className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-black text-cream-50">{t.onlineCreateTitle}</h2>
            <p className="text-sm text-cream-200/70">{t.onlineCreateDesc}</p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-cream-100/12 bg-night-950/40 px-4 py-3">
            <span className="font-bold text-cream-100">{t.modeClassicLabel}</span>
            <Badge tone="green">
              <Icon name="check" className="h-3.5 w-3.5" />
              {t.modeClassicValue}
            </Badge>
          </div>

          <div>
            <p className="mb-2 font-bold text-cream-100">{t.onlineTargetPlayers}</p>
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-night-950/60 p-1" role="radiogroup" aria-label={t.onlineTargetPlayers}>
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={targetPlayers === n}
                  onClick={() => setTargetPlayers(n)}
                  className={cn(
                    'dz-ltr rounded-xl py-2.5 text-base font-black transition',
                    targetPlayers === n
                      ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop'
                      : 'text-cream-200/75 hover:bg-cream-100/10 hover:text-cream-50',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <GoldButton className="w-full" onClick={() => void handleCreate()}>
            <Icon name="plus" className="h-5 w-5" />
            {t.onlineCreateButton}
          </GoldButton>
        </div>
      </Panel>

      {/* -------- Join with a code -------- */}
      <Panel className="animate-fade-up p-6 sm:p-7">
        <h2 className="text-xl font-black text-cream-50">{t.onlineJoinTitle}</h2>
        <p className="mt-1 text-sm leading-relaxed text-cream-200/70">{t.onlineJoinHint}</p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1">
            <span className="mb-1.5 block text-sm font-bold text-cream-200/80">{t.onlineCodeLabel}</span>
            <input
              value={codeInput}
              onChange={(e) => {
                setCodeInput(normalizeRoomCode(e.target.value));
                setJoinError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void attemptJoin(codeInput);
              }}
              placeholder={t.onlineCodePlaceholder}
              maxLength={6}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="dz-ltr w-full rounded-2xl border border-cream-100/15 bg-night-950/70 px-4 py-3.5 text-center text-xl font-black tracking-[0.3em] text-cream-50 placeholder:text-cream-200/30 focus:border-gold-400 focus:outline-none"
            />
          </label>
          <GoldButton className="shrink-0 px-8" onClick={() => void attemptJoin(codeInput)}>
            <Icon name="play" className="h-5 w-5" filled />
            {t.onlineJoinButton}
          </GoldButton>
        </div>

        {joinError ? (
          <p role="alert" className="dz-pop-in mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-bold text-red-200">
            {joinError === 'full' ? t.onlineRoomFull : t.onlineInvalidCode}
          </p>
        ) : null}

      </Panel>

      {/* -------- Watch a live match (Phase 3.7D spectator) -------- */}
      {onSpectate ? (
        <Panel className="animate-fade-up p-6 sm:p-7">
          <h2 className="text-xl font-black text-cream-50">{t.onlineWatchTitle}</h2>
          <p className="mt-1 text-sm leading-relaxed text-cream-200/70">{t.onlineWatchHint}</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className="mb-1.5 block text-sm font-bold text-cream-200/80">{t.onlineCodeLabel}</span>
              <input
                value={watchCode}
                onChange={(e) => {
                  setWatchCode(normalizeRoomCode(e.target.value));
                  setWatchError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleWatch();
                }}
                placeholder={t.onlineCodePlaceholder}
                maxLength={6}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="dz-ltr w-full rounded-2xl border border-cream-100/15 bg-night-950/70 px-4 py-3.5 text-center text-xl font-black tracking-[0.3em] text-cream-50 placeholder:text-cream-200/30 focus:border-gold-400 focus:outline-none"
              />
            </label>
            <GoldButton className="shrink-0 px-8" onClick={() => void handleWatch()}>
              <Icon name="play" className="h-5 w-5" filled />
              {t.onlineWatchButton}
            </GoldButton>
          </div>
          {watchError ? (
            <p role="alert" className="dz-pop-in mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-sm font-bold text-red-200">
              {t.onlineWatchError}
            </p>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
