'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { DuoChat } from '@/components/nav/duotone-icons';
import { OpenItemsButton } from '@/components/team-chat/OpenItemsButton';
import { TeamChatView } from '@/components/team-chat/TeamChatView';
import { type ChatSide, closeDirectChat, openDirectChat, showChatSide, useChatView } from '@/lib/chat-view';
import { useDirectUnread } from '@/lib/direct-chats';
import { DirectChatList } from './DirectChatList';
import { DirectChatView } from './DirectChatView';
import './direct-chat.css';

/** From this width on, list and chat stand side by side. */
const TWO_COLUMNS_PX = 880;

/**
 * The chat page of every area: the team chat that everybody reads, and the private chats.
 * One after the other on the phone, side by side on a PC and on the kitchen tablet.
 */
export function ChatPage({
  embedOperationsSocket,
  density = 'default',
}: {
  embedOperationsSocket?: boolean;
  density?: 'default' | 'tablet';
}) {
  const t = useTranslations('directChat');
  const { side, personId } = useChatView();
  const rootRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState<boolean | null>(null);
  const tablet = density === 'tablet';

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      if (root.clientWidth) setWide(root.clientWidth >= TWO_COLUMNS_PX);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Stays there once it was open, so a text that is not sent yet survives a look at the other side.
  const teamOpened = useRef(false);
  if (side === 'team') teamOpened.current = true;
  const team = teamOpened.current && (
    <div className={clsx('dm-team', side !== 'team' && 'hidden')}>
      {wide && (
        <header className="dm-top">
          <span className="dm-avatar is-team">
            <DuoChat />
          </span>
          <div className="dm-who">
            <b>{t('teamChat')}</b>
            <small>{t('teamHint')}</small>
          </div>
          <OpenItemsButton withWord />
        </header>
      )}
      <TeamChatView className="h-0 min-h-0 flex-1" embedOperationsSocket={embedOperationsSocket} density={density} />
    </div>
  );
  const chat = personId && (
    <DirectChatView key={personId} personId={personId} over={!wide} tablet={tablet} onClose={closeDirectChat} />
  );

  return (
    <div ref={rootRef} className={clsx('dm-page', wide && 'is-wide', tablet && 'is-tablet')}>
      {wide === null ? null : wide ? (
        <>
          <div className="dm-side ch">
            <DirectChatList
              selected={side === 'team' ? 'team' : personId}
              onOpen={(id) => openDirectChat(id, false)}
              onOpenTeam={() => showChatSide('team')}
            />
          </div>
          <div className="dm-main ch">
            {team}
            {chat || (side === 'private' && <p className="dm-none">{t('choose')}</p>)}
          </div>
        </>
      ) : (
        <>
          <div className="dm-head ch" data-side={side}>
            <ChatSwitch side={side} />
            <OpenItemsButton onOpen={() => showChatSide('team')} />
          </div>
          {team}
          {side === 'private' && (
            <div className="dm-single ch">
              <DirectChatList selected={null} onOpen={(id) => openDirectChat(id, true)} />
            </div>
          )}
          {chat}
        </>
      )}
    </div>
  );
}

function ChatSwitch({ side }: { side: ChatSide }) {
  const t = useTranslations('directChat');
  const unread = useDirectUnread();
  return (
    <div className="dm-switch" data-side={side} role="group" aria-label={t('switch')}>
      <button type="button" aria-pressed={side === 'team'} onClick={() => showChatSide('team')}>
        {t('team')}
      </button>
      <button type="button" aria-pressed={side === 'private'} onClick={() => showChatSide('private')}>
        {t('private')}
        {unread > 0 && (
          <span className="fo-count" title={t('unread', { count: unread })}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
    </div>
  );
}
