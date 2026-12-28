import { useMemo, useState, type MouseEvent } from 'react';
import clsx from 'clsx';
import { arrangeDirectChats, directChatCount, type DirectChatDto } from '@housekeeping/shared';
import { Avatar } from '@/components/Avatar';
import { titleLabel } from '@/components/team-chat/ChatFeed';
import { btnOutlineSmall, CountBadge, Icon, type IconName, LoadingRows } from '@/components/ui/panel-ui';
import { chatUi } from '@/lib/chat-ui';
import { useDirectChats } from '@/lib/direct-chats';
import { interpolate, useI18n } from '@/i18n';
import { DirectChatMenu, type DirectMenuAt } from './DirectChatMenu';
import { Ticks } from './Ticks';

/** "14:05", "Gestern", "Mo", "12.12.26": the shorter the nearer. */
function useShortTime() {
  const { m, intl } = useI18n();
  return (iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    const startOf = (daysAgo: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    if (date >= startOf(0)) return date.toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
    if (date >= startOf(1)) return m.panel.yesterday;
    if (date >= startOf(6)) return date.toLocaleDateString(intl, { weekday: 'short' });
    return date.toLocaleDateString(intl, { day: '2-digit', month: '2-digit', year: '2-digit' });
  };
}

/** Everybody one can write to: pinned, the latest chats, then all others. */
export function PrivateChatList({ onOpen }: { onOpen: (personId: string) => void }) {
  const { m } = useI18n();
  const { data: chats, isError, refetch } = useDirectChats('chat');
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<DirectMenuAt | null>(null);
  const groups = useMemo(() => arrangeDirectChats(chats ?? [], query, titleLabel), [chats, query]);
  const found = groups.pinned.length + groups.recent.length + groups.others.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="mx-2.5 mb-1 flex h-8 shrink-0 items-center gap-2 rounded-[10px] border border-sidebar-border bg-white/[0.04] px-2.5 text-sidebar-muted focus-within:border-sky-400/45">
        <Icon name="search" size={14} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={m.direct.search}
          aria-label={m.direct.search}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-[12px] text-white placeholder:text-sidebar-muted/80 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label={m.panel.close} className="hover:text-white">
            <Icon name="x" size={13} />
          </button>
        )}
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-2">
        {!chats && !isError && <LoadingRows rows={6} />}
        {!chats && isError && (
          <div className="px-5 py-8 text-center text-[12px] text-sidebar-muted">
            <p className="mb-2.5">{m.direct.loadFailed}</p>
            <button type="button" className={btnOutlineSmall} onClick={() => void refetch()}>
              {m.direct.tryAgain}
            </button>
          </div>
        )}
        {(['pinned', 'recent', 'others'] as const).map(
          (group) =>
            groups[group].length > 0 && (
              <section key={group}>
                <h3 className="px-1.5 pb-1 pt-2.5 text-[11px] font-medium text-sidebar-muted">{m.direct[group]}</h3>
                {groups[group].map((chat) => (
                  <ChatRow
                    key={chat.person.id}
                    chat={chat}
                    active={menu?.chat.person.id === chat.person.id}
                    onClick={() => onOpen(chat.person.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      // Opened with the keyboard there is no pointer position.
                      const box = e.currentTarget.getBoundingClientRect();
                      setMenu({ chat, x: e.clientX || box.left + 60, y: e.clientY || box.top + 24 });
                    }}
                  />
                ))}
              </section>
            ),
        )}
        {chats && found === 0 && <p className="px-5 py-8 text-center text-[12px] text-sidebar-muted">{m.direct.nobody}</p>}
      </div>
      {menu && <DirectChatMenu at={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}

function ChatRow({
  chat,
  active,
  onClick,
  onContextMenu,
}: {
  chat: DirectChatDto;
  active: boolean;
  onClick: () => void;
  onContextMenu: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const { m, locale } = useI18n();
  const time = useShortTime();
  const { person, last } = chat;
  const count = directChatCount(chat);
  const isNew = count > 0;
  const role = titleLabel(person.titlePrefix);

  let text = m.direct.noMessage;
  let icon: IconName | null = null;
  if (last?.deleted) text = chatUi(locale).deletedMessage;
  else if (last) {
    text = last.body;
    if (last.attachment) {
      const { kind, name, count: files } = last.attachment;
      icon = kind === 'FILE' ? 'file' : 'photo';
      if (!text && files > 1) {
        text = interpolate(kind === 'IMAGE' ? m.direct.photos : m.direct.attachments, { count: files });
      }
      text ||= kind === 'FILE' ? name : kind === 'VIDEO' ? m.direct.video : m.direct.photo;
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={clsx(
        'flex w-full items-center gap-2.5 rounded-[10px] px-1.5 py-[7px] text-left transition duration-tap hover:bg-white/[0.04]',
        active && 'bg-white/[0.06]',
      )}
    >
      <Avatar name={person.name} url={person.avatarUrl} size={36} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 leading-[17px]">
          <span className="min-w-0 truncate text-[12.5px] font-semibold text-[#E8EDF4]">{person.name}</span>
          {role && (
            <span className="min-w-[24px] shrink-[999] truncate rounded-[5px] bg-[#243044] px-[5px] text-[10px] leading-[15px] text-[#B9C6D6]">
              {role}
            </span>
          )}
          {last && (
            <time
              dateTime={last.createdAt}
              className={clsx('ml-auto shrink-0 pl-1 text-[10.5px] tabular-nums', isNew ? 'text-[#E8EDF4]' : 'text-sidebar-muted')}
            >
              {time(last.createdAt)}
            </time>
          )}
        </span>
        <span className="mt-px flex h-[17px] items-center gap-1.5 text-[11.5px] text-sidebar-muted">
          {last?.mine && !last.deleted && <Ticks read={last.read} />}
          {icon && <Icon name={icon} size={12} />}
          <span className={clsx('min-w-0 flex-1 truncate', isNew && 'text-[#E8EDF4]')}>{text}</span>
          {chat.muted && <Icon name="bellOff" size={12} />}
          {chat.pinned && <Icon name="pin" size={12} />}
          <CountBadge count={count} />
        </span>
      </span>
    </button>
  );
}
