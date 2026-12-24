import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, RoomTransport } from './transport';

/**
 * Phase 3.7D — room chat state.
 * Seeds from transport history, then appends live messages
 * (deduped by id, capped for rendering).
 */
export function useRoomChat(transport: RoomTransport, code: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    seenRef.current = new Set();
    setMessages([]);
    if (!code) return undefined;

    const append = (incoming: ChatMessage[]) => {
      const fresh = incoming.filter((m) => m.code === code && m.id && !seenRef.current.has(m.id));
      if (fresh.length === 0) return;
      fresh.forEach((m) => seenRef.current.add(m.id));
      setMessages((prev) => {
        const merged = [...prev, ...fresh].sort((a, b) => a.ts - b.ts);
        return merged.length > 200 ? merged.slice(merged.length - 200) : merged;
      });
    };

    const offLive = transport.onChat((m) => append([m]));
    const offHistory = transport.onChatHistory((history) => append(history));
    transport.requestChatHistory(code);

    return () => {
      offLive();
      offHistory();
    };
  }, [transport, code]);

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!code || !trimmed) return;
      transport.sendChat(code, trimmed.slice(0, 280));
    },
    [transport, code],
  );

  return { messages, send };
}
