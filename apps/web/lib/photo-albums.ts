import { isSameTeamChatAlbum, type TeamChatAlbumPart } from '@housekeeping/shared';

type PhotoMsg = {
  id: string;
  body: string;
  photoUrl?: string | null;
  photoUrls?: string[] | null;
  createdAt: string;
  author: { id: string };
  replyTo: unknown;
  reactions?: unknown[];
};

/** Set when the message on the screen stands for several: photos that somebody sent one after the other. */
export type Album = { album?: { ids: string[]; lastAt: string } };

export function messagePhotoUrls(msg: Pick<PhotoMsg, 'photoUrl' | 'photoUrls'>): string[] {
  const urls = (msg.photoUrls ?? []).filter(Boolean);
  if (urls.length > 0) return urls;
  return msg.photoUrl ? [msg.photoUrl] : [];
}

/** Ids of all messages that this one stands for, oldest first. */
export const messageIds = (msg: { id: string } & Album): string[] => msg.album?.ids ?? [msg.id];

export const albumPart = (msg: PhotoMsg & Album): TeamChatAlbumPart => ({
  authorId: msg.author.id,
  mediaOnly: messagePhotoUrls(msg).length > 0 && !msg.body.trim() && !msg.replyTo,
  createdAt: msg.album?.lastAt ?? msg.createdAt,
});

/** `next` as part of the album before it, or null when it stands on its own. Answers and reactions go to the first message. */
export function joinAlbum<T extends PhotoMsg & Album>(before: T, next: T): T | null {
  if (next.reactions?.length || !isSameTeamChatAlbum(albumPart(before), albumPart(next))) return null;
  return {
    ...before,
    photoUrls: [...messagePhotoUrls(before), ...messagePhotoUrls(next)],
    album: { ids: [...messageIds(before), next.id], lastAt: next.createdAt },
  };
}
