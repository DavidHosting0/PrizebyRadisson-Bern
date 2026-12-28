/** Private chats between two people, next to the team chat. */

/** Photos, videos and files in one message. */
export const DIRECT_CHAT_MAX_ATTACHMENTS = 30;
export const DIRECT_CHAT_MAX_FILE_BYTES = 25 * 1024 * 1024;
export const DIRECT_CHAT_MAX_TEXT = 2000;
export const DIRECT_CHAT_PAGE_SIZE = 60;

export type DirectAttachmentKind = 'IMAGE' | 'VIDEO' | 'FILE';

export type DirectAttachmentDto = {
  id: string;
  kind: DirectAttachmentKind;
  name: string;
  size: number;
  /** Signed link that expires; missing while the file storage is not available. */
  url: string | null;
};

export type DirectReplyDto = {
  id: string;
  /** Written by the reader. */
  mine: boolean;
  body: string;
  deleted: boolean;
  attachment: { kind: DirectAttachmentKind; name: string } | null;
};

export type DirectMessageDto = {
  id: string;
  mine: boolean;
  /** In the language of the reader when there is a translation. */
  body: string;
  /** What was really written, only when `body` is a translation. */
  original: string | null;
  createdAt: string;
  deleted: boolean;
  attachments: DirectAttachmentDto[];
  replyTo: DirectReplyDto | null;
  reactions: { emoji: string; count: number; me: boolean }[];
};

export type DirectMessagesDto = {
  /** Oldest first. */
  messages: DirectMessageDto[];
  /** Everything up to here has been read by the other person. */
  otherReadAt: string | null;
  hasMore: boolean;
};

export type DirectChatPerson = {
  id: string;
  name: string;
  titlePrefix: string;
  avatarUrl: string | null;
};

export type DirectChatDto = {
  person: DirectChatPerson;
  /** False when the person has no account any more: the chat stays readable. */
  canWrite: boolean;
  pinned: boolean;
  muted: boolean;
  unread: number;
  /** Marked as unread by hand. */
  marked: boolean;
  last: {
    id: string;
    mine: boolean;
    body: string;
    attachment: { kind: DirectAttachmentKind; name: string; count: number } | null;
    deleted: boolean;
    createdAt: string;
    /** The other person has read it; only meaningful for own messages. */
    read: boolean;
  } | null;
};

export type DirectChatUnreadDto = {
  unread: number;
  /** Newest unread message of a chat that is not muted. No text: it is shown where others can look on. */
  latest: { messageId: string; person: DirectChatPerson; createdAt: string } | null;
};

/** What a live event says; the text itself is always loaded over HTTP. */
export type DirectChatEvent = {
  /** The other person of the chat, seen from the receiver of the event. */
  userId: string;
  kind: 'message' | 'translated' | 'changed' | 'read' | 'settings';
  /** With `read` by the other person: how far they have read. */
  otherReadAt?: string;
};

/** Number for the badge of one chat; a chat marked by hand counts as one. */
export function directChatCount(chat: Pick<DirectChatDto, 'unread' | 'marked'>): number {
  return chat.unread || (chat.marked ? 1 : 0);
}

export function directUnreadTotal(chats: Pick<DirectChatDto, 'unread' | 'marked'>[] | undefined): number {
  return (chats ?? []).reduce((sum, chat) => sum + directChatCount(chat), 0);
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * The list as it is shown: pinned people on top, then the chats with the newest message first,
 * then everyone nobody has written to yet, by name. `roleOf` gives the readable department.
 */
export function arrangeDirectChats(
  chats: DirectChatDto[],
  query = '',
  roleOf: (titlePrefix: string) => string = (p) => p,
): { pinned: DirectChatDto[]; recent: DirectChatDto[]; others: DirectChatDto[] } {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = chats.filter((chat) => {
    const text = fold(`${chat.person.name} ${roleOf(chat.person.titlePrefix)}`);
    return words.every((word) => text.includes(word));
  });
  const byName = (a: DirectChatDto, b: DirectChatDto) => a.person.name.localeCompare(b.person.name);
  const newestFirst = (a: DirectChatDto, b: DirectChatDto) =>
    (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? '') || byName(a, b);
  return {
    pinned: found.filter((c) => c.pinned).sort(newestFirst),
    recent: found.filter((c) => !c.pinned && c.last).sort(newestFirst),
    others: found.filter((c) => !c.pinned && !c.last).sort(byName),
  };
}

/** Programs, scripts and pages that run something when they are opened. */
const BLOCKED_FILES =
  /\.(exe|msi|msix|bat|cmd|com|scr|pif|cpl|ps1|psm1|vbs|vbe|js|mjs|jse|wsf|wsh|hta|jar|apk|ipa|dmg|pkg|app|sh|command|lnk|url|reg|inf|dll|sys|iso|img|vhd|html?|xhtml|mhtml?|svg|swf|gadget|scf)$/i;

export type DirectFileReject = 'tooLarge' | 'notAllowed' | 'empty';

/** Null when the file may be sent. The server asks the same question again. */
export function rejectDirectChatFile(file: { name: string; size: number }): DirectFileReject | null {
  if (file.size <= 0) return 'empty';
  if (file.size > DIRECT_CHAT_MAX_FILE_BYTES) return 'tooLarge';
  // Windows ignores dots and spaces at the end of a name.
  if (BLOCKED_FILES.test(file.name.replace(/[.\s]+$/, ''))) return 'notAllowed';
  return null;
}

/** "Dienstplan_Januar.xlsx" → "XLSX", for the line under the name. */
export function directFileExtension(name: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name.trim());
  return match ? match[1].toUpperCase() : '';
}

/** "86 KB", "2.4 MB" with the decimal sign of the language. */
export function formatFileSize(bytes: number, locale?: string): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toLocaleString(locale, { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}
