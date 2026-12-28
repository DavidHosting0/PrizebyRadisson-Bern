import type { DirectChatDto } from '@housekeeping/shared';
import { type DirectChatSettings, useDirectChatSettings } from '@/lib/direct-chats';
import { useI18n } from '@/i18n';
import { type PopItem, PopMenu } from './PopMenu';

export type DirectMenuAt = { chat: DirectChatDto; x: number; y: number };

/** Pin, mute and mark one chat. */
export function DirectChatMenu({
  at,
  onClose,
  onMarked,
}: {
  at: DirectMenuAt;
  onClose: () => void;
  /** An open chat has to close, otherwise it counts as read again at once. */
  onMarked?: () => void;
}) {
  const { m } = useI18n();
  const { mutate } = useDirectChatSettings();
  const { chat } = at;
  const set = (change: DirectChatSettings) => () => {
    mutate({ personId: chat.person.id, change });
    onClose();
    if (change.marked) onMarked?.();
  };
  const items: PopItem[] = [
    { icon: 'pin', label: chat.pinned ? m.direct.unpin : m.direct.pin, onClick: set({ pinned: !chat.pinned }) },
    {
      icon: chat.muted ? 'bell' : 'bellOff',
      label: chat.muted ? m.direct.unmute : m.direct.mute,
      onClick: set({ muted: !chat.muted }),
    },
  ];
  if (chat.last && !chat.unread && !chat.marked) {
    items.push({ icon: 'chat', label: m.direct.markUnread, onClick: set({ marked: true }) });
  }
  return <PopMenu x={at.x} y={at.y} items={items} onClose={onClose} />;
}
