'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import type { DirectChatDto } from '@housekeeping/shared';
import { DuoBell, DuoBellOff, DuoChat, DuoPin } from '@/components/nav/duotone-icons';
import { type DirectChatSettings, useDirectChatSettings } from '@/lib/direct-chats';

export type DirectMenuAt = { chat: DirectChatDto; x: number; y: number };

/** Pin, mute and mark as unread, for a row of the list and for the open chat. */
export function DirectChatMenu({
  at,
  onClose,
  onMarked,
}: {
  at: DirectMenuAt | null;
  onClose: () => void;
  /** The chat was marked as unread: an open one has to close, or it would be read again at once. */
  onMarked?: (personId: string) => void;
}) {
  const t = useTranslations('directChat');
  const settings = useDirectChatSettings();
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const el = panel.current;
    if (!at || !el) return;
    const fit = (value: number, size: number, room: number) => Math.max(12, Math.min(value, room - size - 12));
    setPlace({
      left: fit(at.x - el.offsetWidth / 2, el.offsetWidth, window.innerWidth),
      top: fit(at.y + 10, el.offsetHeight, window.innerHeight),
    });
    el.querySelector('button')?.focus({ preventScroll: true });
  }, [at]);

  useEffect(() => {
    if (!at) return;
    const onDown = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [at, onClose]);

  if (!at) return null;
  const { person, pinned, muted, unread, marked, last } = at.chat;
  const change = (values: DirectChatSettings) => {
    settings.mutate({ personId: person.id, change: values });
    if (values.marked) onMarked?.(person.id);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-ink/20">
      <div ref={panel} role="menu" aria-label={person.name} className="ch-pop dm-menu" style={place}>
        <button type="button" role="menuitem" className="ch-item" onClick={() => change({ pinned: !pinned })}>
          <DuoPin />
          {pinned ? t('unpin') : t('pin')}
        </button>
        <button type="button" role="menuitem" className="ch-item" onClick={() => change({ muted: !muted })}>
          {muted ? <DuoBell /> : <DuoBellOff />}
          {muted ? t('unmute') : t('mute')}
        </button>
        {last && !unread && !marked && (
          <button type="button" role="menuitem" className="ch-item" onClick={() => change({ marked: true })}>
            <DuoChat />
            {t('markUnread')}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
