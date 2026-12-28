import clsx from 'clsx';
import type { ComponentType } from 'react';
import { notificationKind, type NotificationDto, type NotificationKind } from '@housekeeping/shared';
import {
  DuoChat,
  DuoCheck,
  DuoLost,
  DuoMegaphone,
  DuoPlugs,
  DuoService,
  DuoWrench,
} from '@/components/nav/duotone-icons';
import { Avatar } from '@/components/ui/Avatar';
import './notifications.css';

/** The push shows the same icons and colours, see scripts/generate-notification-icons.mjs. */
const LOOKS: Record<NotificationKind, [ComponentType<{ className?: string }>, string]> = {
  request: [DuoService, 'is-blue'],
  urgent: [DuoService, 'is-red'],
  cancelled: [DuoService, 'is-grey'],
  done: [DuoCheck, 'is-green'],
  damage: [DuoWrench, 'is-amber'],
  lost: [DuoLost, 'is-violet'],
  chat: [DuoChat, 'is-grey'],
  announcement: [DuoMegaphone, 'is-pink'],
  'emma-down': [DuoPlugs, 'is-red'],
  'emma-up': [DuoPlugs, 'is-green'],
};

/** Shows at a glance what a notification is about: the kind, or the person who wrote in the chat. */
export function NotificationIcon({ n }: { n: Pick<NotificationDto, 'type' | 'metadata' | 'authorAvatarUrl'> }) {
  const { authorName, messageKey } = n.metadata ?? {};
  const kind = notificationKind(n.type, messageKey);
  if (kind === 'chat' && typeof authorName === 'string' && authorName) {
    return (
      <span className="nt-person">
        <Avatar name={authorName} url={n.authorAvatarUrl} size={40} />
        {messageKey === 'teamChatMention' && <i aria-hidden>@</i>}
      </span>
    );
  }
  const [Icon, tone] = LOOKS[kind];
  return (
    <span className={clsx('nt-tile', tone)}>
      <Icon />
    </span>
  );
}
