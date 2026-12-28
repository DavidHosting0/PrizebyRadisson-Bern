import type { ChatNotificationMode } from '@prisma/client';

export type ChatReader = { id: string; chatNotifications: ChatNotificationMode };

/**
 * Who hears about a new chat message. Everyone does, whether on duty or not, unless
 * they chose "only @" or "off" under the bell. Pass everyone who may read the chat,
 * without the author.
 */
export function splitChatRecipients(readers: ChatReader[], mentionedIds: Iterable<string>) {
  const mentioned = new Set(mentionedIds);
  const listening = readers.filter((r) => r.chatNotifications !== 'OFF');
  return {
    /** Get "You were mentioned". */
    mentioned: listening.filter((r) => mentioned.has(r.id)).map((r) => r.id),
    /** Get "… wrote" or "… mentioned …". */
    others: listening.filter((r) => !mentioned.has(r.id) && r.chatNotifications === 'ALL').map((r) => r.id),
  };
}
