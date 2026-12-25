import { useEffect, useState } from 'react';
import type { Translations } from '../i18n/translations';
import type { RoomTransport, ScoresPayload } from '../online/transport';
import { Icon } from '../components/Icon';
import { GoldButton, Panel, ScreenHeader } from '../components/ui';
import { cn } from '../lib/cn';

const MEDALS = [
  'bg-gradient-to-b from-gold-300 to-gold-500 text-night-900',
  'bg-gradient-to-b from-slate-200 to-slate-400 text-night-900',
  'bg-gradient-to-b from-amber-500 to-amber-700 text-white',
];

/**
 * Phase 3.7L — online leaderboard: season points / wins / games for
 * every online player, ranked by points. Fed by the server's
 * persisted scores (`scores:list`) and refreshed live whenever a
 * match finishes anywhere (`scores:updated`).
 */
export function LeaderboardScreen({
  t,
  transport,
  onBack,
  onPlayOnline,
}: {
  t: Translations;
  transport: RoomTransport;
  onBack: () => void;
  onPlayOnline: () => void;
}) {
  const [data, setData] = useState<ScoresPayload>({ me: null, top: [] });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void transport
        .getScores()
        .then((s) => {
          if (alive) {
            setData(s);
            setLoaded(true);
          }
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

  const myId = transport.sessionUserId();
  const { me, top } = data;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <ScreenHeader
        title={t.leaderboardTitle}
        subtitle={t.leaderboardSub}
        icon={<Icon name="trophy" className="h-7 w-7" />}
        onBack={onBack}
        backLabel={t.back}
      />

      {me ? (
        <Panel className="animate-fade-up border-gold-400/40 p-5">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gradient-to-b from-gold-300 to-gold-500 text-2xl font-black text-night-900 shadow-dz-glow">
              <span className="dz-ltr">{me.rank}</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-black text-cream-50">
                <span className="truncate">{me.name}</span>
                <span className="shrink-0 rounded-full bg-gold-400/20 px-2 py-0.5 text-[11px] font-black text-gold-300">
                  {t.youLabel}
                </span>
              </p>
              <p className="mt-0.5 text-sm font-bold text-cream-200/70">
                {t.rankLabel} <span className="dz-ltr">{me.rank}</span>
              </p>
            </div>
            <div className="text-end">
              <p className="text-2xl font-black text-gold-300">
                <span className="dz-ltr">{me.points.toLocaleString()}</span>
              </p>
              <p className="text-xs font-bold text-cream-200/60">{t.pointsLabel}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-night-950/50 px-2 py-2.5">
              <p className="font-black text-cream-50">
                <span className="dz-ltr">{me.wins}</span>
              </p>
              <p className="text-[11px] font-bold text-cream-200/60">{t.winsLabel}</p>
            </div>
            <div className="rounded-xl bg-night-950/50 px-2 py-2.5">
              <p className="font-black text-cream-50">
                <span className="dz-ltr">{me.games}</span>
              </p>
              <p className="text-[11px] font-bold text-cream-200/60">{t.gamesLabel}</p>
            </div>
            <div className="rounded-xl bg-gold-400/15 px-2 py-2.5">
              <p className="font-black text-gold-300">
                <span className="dz-ltr">{me.wallet.toLocaleString()}</span>
              </p>
              <p className="text-[11px] font-bold text-gold-300/70">{t.myCoinsLabel}</p>
            </div>
          </div>
        </Panel>
      ) : null}

      {!loaded ? null : top.length === 0 ? (
        <Panel className="animate-fade-up p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-cream-100/10 text-cream-200/60">
            <Icon name="trophy" className="h-7 w-7" />
          </span>
          <p className="mt-3 font-bold text-cream-200/80">{t.noScoresYet}</p>
          <GoldButton onClick={onPlayOnline} className="mt-4">
            <Icon name="globe" className="h-5 w-5" />
            {t.onlineTitle}
          </GoldButton>
        </Panel>
      ) : (
        <div className="animate-fade-up overflow-hidden rounded-3xl border border-cream-100/10 bg-night-850/85 shadow-dz-card">
          <div className="divide-y divide-cream-100/10">
            {top.map((row, i) => {
              const isMe = row.userId === myId;
              return (
                <div key={row.userId} className={cn('flex items-center gap-3 px-4 py-3', isMe && 'bg-gold-400/10')}>
                  <span
                    className={cn(
                      'grid h-10 w-10 shrink-0 place-items-center rounded-full text-base font-black',
                      i < 3 ? MEDALS[i] : 'bg-cream-100/10 text-cream-200/80',
                    )}
                  >
                    <span className="dz-ltr">{i + 1}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-extrabold text-cream-50">
                      <span className="truncate">{row.name}</span>
                      {isMe ? (
                        <span className="shrink-0 rounded-full bg-gold-400/20 px-2 py-0.5 text-[11px] font-black text-gold-300">
                          {t.youLabel}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs font-bold text-cream-200/55">
                      {t.winsLabel} <span className="dz-ltr">{row.wins}</span> · {t.gamesLabel}{' '}
                      <span className="dz-ltr">{row.games}</span>
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-lg font-black text-gold-300">
                      <span className="dz-ltr">{row.points.toLocaleString()}</span>
                    </p>
                    <p className="-mt-0.5 text-[10px] font-bold text-cream-200/55">{t.pointsLabel}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
