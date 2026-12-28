'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { arrangeDirectChats, directChatCount, type DirectChatDto } from '@housekeeping/shared';
import { Avatar } from '@/components/ui/Avatar';
import { DuoBellOff, DuoCamera, DuoChat, DuoFile, DuoPin, DuoSearch } from '@/components/nav/duotone-icons';
import { formatClock, sameDay } from '@/components/team-chat/chat-helpers';
import { useMessageTouch } from '@/components/team-chat/useMessageTouch';
import { showChatSide } from '@/lib/chat-view';
import { useDirectChats } from '@/lib/direct-chats';
import { useLocale } from '@/lib/locale-context';
import { fetchLatestTeamChatMessages, teamChatQueryOptions } from '@/lib/team-chat-cache';
import { userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { DirectChatMenu, type DirectMenuAt } from './DirectChatMenu';
import { Ticks } from './Ticks';

/** "14:05", "Gestern", "Mo", "12.12.26": the shorter the nearer. */
function useShortTime() {
  const t = useTranslations('chat');
  const { locale } = useLocale();
  return (iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    const daysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    if (sameDay(date, now)) return formatClock(iso);
    if (sameDay(date, daysAgo(1))) return t('yesterday');
    if (date >= daysAgo(6)) return date.toLocaleDateString(locale, { weekday: 'short' });
    return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
  };
}

/** Everybody one can write to: pinned, the latest chats, then all others. */
export function DirectChatList({
  selected,
  onOpen,
  onOpenTeam,
}: {
  /** Open on the right of the list; `null` on the phone. */
  selected: string | null;
  onOpen: (personId: string) => void;
  /** With this the team chat stands on top of the list. */
  onOpenTeam?: () => void;
}) {
  const t = useTranslations('directChat');
  const { data: chats, isError, refetch } = useDirectChats();
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<DirectMenuAt | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const groups = useMemo(() => arrangeDirectChats(chats ?? [], query, userTitlePrefixLabel), [chats, query]);
  const found = groups.pinned.length + groups.recent.length + groups.others.length;

  const touch = useMessageTouch<{ id: string; chat: DirectChatDto }>({
    onHold: ({ chat }, x, y) => setMenu({ chat, x, y }),
  });
  const row = (chat: DirectChatDto) => (
    <ChatRow
      key={chat.person.id}
      chat={chat}
      small={!!onOpenTeam}
      open={chat.person.id === selected || chat.person.id === menu?.chat.person.id}
      onClick={() => onOpen(chat.person.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        // A row that is opened with the keyboard has no pointer position.
        const box = e.currentTarget.getBoundingClientRect();
        setMenu({ chat, x: e.clientX || box.left + 80, y: e.clientY || box.top + 30 });
      }}
      touch={touch({ id: chat.person.id, chat })}
    />
  );

  return (
    <div className="dm-list-wrap" data-direct-list>
      <label className="dm-find">
        <DuoSearch />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('search')}
          aria-label={t('search')}
          autoComplete="off"
          enterKeyHint="search"
        />
      </label>
      <div className="dm-list">
        {onOpenTeam && !query && <TeamRow open={selected === 'team'} onClick={onOpenTeam} />}
        {!chats && isError && (
          <div className="dm-none">
            <p>{t('loadFailed')}</p>
            <button type="button" className="ch-quiet" onClick={() => void refetch()}>
              {t('tryAgain')}
            </button>
          </div>
        )}
        {(['pinned', 'recent', 'others'] as const).map(
          (group) =>
            groups[group].length > 0 && (
              <section key={group}>
                <h2 className="dm-h">{t(group)}</h2>
                <div className="dm-card">{groups[group].map(row)}</div>
              </section>
            ),
        )}
        {chats && found === 0 && <p className="dm-none">{t('nobody')}</p>}
      </div>
      <DirectChatMenu
        at={menu}
        onClose={closeMenu}
        onMarked={(id) => {
          if (id === selected) showChatSide('private');
        }}
      />
    </div>
  );
}

function ChatRow({
  chat,
  small,
  open,
  onClick,
  onContextMenu,
  touch,
}: {
  chat: DirectChatDto;
  small: boolean;
  open: boolean;
  onClick: () => void;
  onContextMenu: (e: MouseEvent<HTMLButtonElement>) => void;
  touch: object;
}) {
  const t = useTranslations('directChat');
  const tChat = useTranslations('chat');
  const time = useShortTime();
  const { person, last } = chat;
  const count = directChatCount(chat);
  const role = userTitlePrefixLabel(person.titlePrefix);

  let text = t('noMessage');
  let Icon: typeof DuoFile | null = null;
  if (last?.deleted) text = tChat('deletedMessage');
  else if (last) {
    text = last.body;
    if (last.attachment) {
      const { kind, name, count: files } = last.attachment;
      Icon = kind === 'FILE' ? DuoFile : DuoCamera;
      if (!text && files > 1) text = t(kind === 'IMAGE' ? 'photos' : 'attachments', { count: files });
      text ||= kind === 'FILE' ? name : t(kind === 'VIDEO' ? 'video' : 'photo');
    }
  }

  return (
    <button
      type="button"
      className={clsx('dm-row', open && 'is-open', count > 0 && 'is-new')}
      aria-current={open || undefined}
      onClick={onClick}
      onContextMenu={onContextMenu}
      {...touch}
    >
      <Avatar name={person.name} url={person.avatarUrl} size={small ? 42 : 48} className="dm-avatar" />
      <span className="dm-text">
        <span className="dm-l1">
          <b>{person.name}</b>
          {role && <span className="ch-role">{role}</span>}
          {last && <time dateTime={last.createdAt}>{time(last.createdAt)}</time>}
        </span>
        <span className="dm-l2">
          {last?.mine && !last.deleted && <Ticks read={last.read} />}
          {Icon && <Icon />}
          <span>{text}</span>
          {chat.muted && <DuoBellOff />}
          {chat.pinned && <DuoPin />}
          {count > 0 && (
            <span className="fo-count" title={t('unread', { count })}>
              {chat.unread ? (count > 99 ? '99+' : count) : <span className="sr-only">1</span>}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

type TeamMessage = { id: string; body: string; createdAt: string; author: { name: string }; photoUrl?: string | null };

function TeamRow({ open, onClick }: { open: boolean; onClick: () => void }) {
  const t = useTranslations('directChat');
  const time = useShortTime();
  const qc = useQueryClient();
  const { locale } = useLocale();
  // The same messages as in the team chat itself.
  const { data } = useQuery({
    queryKey: ['team-chat-messages', locale],
    queryFn: () => fetchLatestTeamChatMessages<TeamMessage>(qc, locale),
    ...teamChatQueryOptions,
  });
  const last = data?.[data.length - 1];
  return (
    <button type="button" className={clsx('dm-row is-team', open && 'is-open')} aria-current={open || undefined} onClick={onClick}>
      <span className="dm-avatar is-team">
        <DuoChat />
      </span>
      <span className="dm-text">
        <span className="dm-l1">
          <b>{t('teamChat')}</b>
          {last && <time dateTime={last.createdAt}>{time(last.createdAt)}</time>}
        </span>
        <span className="dm-l2">
          <span>{last ? `${last.author.name.split(' ')[0]}: ${last.body || t('photo')}` : t('teamHint')}</span>
        </span>
      </span>
    </button>
  );
}
