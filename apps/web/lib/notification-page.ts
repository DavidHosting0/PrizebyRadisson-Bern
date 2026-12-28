import type { NotificationDto, NotificationType } from '@housekeeping/shared';
import type { ChatView } from '@/lib/chat-view';
import { toDesktopPath } from '@/lib/phone-mode';

/** The team chat of any area, on the PC (`/r/chat`) or in the phone view (`/r/m/chat`). */
export function isChatPath(path: string): boolean {
  return /\/chat(\/|$)/.test(path);
}

/** Easy to miss in the list of requests: nothing new appears there, or a request just vanishes. */
const ALWAYS_ANNOUNCED: NotificationType[] = [
  'SERVICE_REQUEST_URGENT_OPEN',
  'SERVICE_REQUEST_CANCELLED',
  'SERVICE_REQUEST_RESOLVED',
];

/** The person sees the news by itself: on the page they have open, or in a big window. */
export function isShownOnPage(
  n: Pick<NotificationDto, 'type' | 'linkPath' | 'metadata'>,
  path: string,
  /** What the chat page shows, if that is the open page. */
  chat: ChatView = { side: 'team', personId: null },
): boolean {
  if (ALWAYS_ANNOUNCED.includes(n.type)) return false;
  if (n.type === 'TEAM_CHAT_ANNOUNCEMENT') return true;
  // The list of private chats shows the new message as well, another chat does not.
  if (n.type === 'DIRECT_MESSAGE') {
    return isChatPath(path) && chat.side === 'private' && (!chat.personId || chat.personId === n.metadata?.authorId);
  }
  // The link also names the entry: /h/requests?show=…
  const [target] = n.linkPath.split('?');
  if (isChatPath(target)) return isChatPath(path) && chat.side === 'team';
  const page = toDesktopPath(path);
  return page === target || page.startsWith(`${target}/`);
}
