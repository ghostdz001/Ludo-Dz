import { useEffect, useRef, useState } from 'react';
import type { Translations } from '../i18n/translations';
import type { ChatMessage } from '../online/transport';
import { PLAYER_HEX } from '../game/constants';
import { cn } from '../lib/cn';
import { Panel } from './ui';

/**
 * Phase 3.7D — room chat panel (lobby + remote match sidebar).
 * System messages arrive as kinds and are localized here; regular
 * messages render as bubbles (own messages tinted with the seat
 * colour). Auto-scrolls to the newest message.
 */

const SYSTEM_KEY: Record<NonNullable<ChatMessage['system']>, 'chatJoined' | 'chatLeft' | 'chatStarted' | 'chatFinished' | 'chatTakeover'> = {
  join: 'chatJoined',
  leave: 'chatLeft',
  start: 'chatStarted',
  finish: 'chatFinished',
  takeover: 'chatTakeover',
};

function systemText(t: Translations, msg: ChatMessage): string {
  const key = msg.system ? SYSTEM_KEY[msg.system] : 'chatStarted';
  return t[key].replace('{name}', msg.name || '');
}

export function RoomChat({
  t,
  messages,
  currentUserId,
  onSend,
}: {
  t: Translations;
  messages: ChatMessage[];
  currentUserId: string;
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    onSend(text);
    setDraft('');
  };

  return (
    <Panel className="p-4">
      <h3 className="mb-2 text-sm font-black text-cream-50">{t.chatTitle}</h3>
      <div
        ref={scrollRef}
        className="h-44 space-y-1.5 overflow-y-auto rounded-2xl border border-cream-100/10 bg-night-950/50 p-2.5"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="px-1 py-3 text-center text-xs font-bold text-cream-200/50">{t.chatEmpty}</p>
        ) : (
          messages.map((msg) => {
            if (msg.kind === 'system') {
              return (
                <p key={msg.id} className="py-0.5 text-center text-[11px] font-bold text-cream-200/55">
                  {systemText(t, msg)}
                </p>
              );
            }
            const mine = msg.userId === currentUserId;
            const hex = msg.color ? PLAYER_HEX[msg.color].main : '#94a3b8';
            return (
              <div key={msg.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[82%] rounded-2xl px-3 py-1.5',
                    mine ? 'rounded-es-md' : 'rounded-ss-md',
                  )}
                  style={{
                    background: mine ? `${hex}2e` : 'rgba(255,255,255,0.06)',
                    borderInlineStart: `2.5px solid ${hex}`,
                  }}
                >
                  {!mine ? (
                    <p className="text-[11px] font-black" style={{ color: hex }}>
                      {msg.name}
                    </p>
                  ) : null}
                  <p className="break-words text-[13px] font-semibold leading-snug text-cream-50">{msg.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
      <form
        className="mt-2.5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.chatPlaceholder}
          maxLength={280}
          aria-label={t.chatPlaceholder}
          className="min-w-0 flex-1 rounded-xl border border-cream-100/15 bg-night-950/70 px-3 py-2 text-base font-semibold text-cream-50 placeholder:text-cream-200/35 focus:border-gold-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className={cn(
            'shrink-0 rounded-xl px-4 py-2 text-sm font-black transition',
            draft.trim()
              ? 'bg-gradient-to-b from-gold-400 to-gold-600 text-night-900 shadow-dz-pop active:scale-[0.98]'
              : 'cursor-not-allowed bg-cream-100/10 text-cream-200/40',
          )}
        >
          {t.chatSend}
        </button>
      </form>
    </Panel>
  );
}
