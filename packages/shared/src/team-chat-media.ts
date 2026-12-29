/** Original file picked in the client before compression. */
export const TEAM_CHAT_MAX_SOURCE_PHOTO_BYTES = 25 * 1024 * 1024;

/** Original video picked before client re-encode (phones often shoot large files). */
export const TEAM_CHAT_MAX_SOURCE_VIDEO_BYTES = 250 * 1024 * 1024;

/**
 * Max media files attached to one team-chat message (album).
 * High ceiling so gallery multi-select works; still bounds abuse / payload size.
 */
export const TEAM_CHAT_MAX_PHOTOS_PER_MESSAGE = 100;

/** Stored object after upload. Chat photos are compressed to ~0.6MB. */
export const TEAM_CHAT_MAX_STORED_PHOTO_BYTES = 2.5 * 1024 * 1024;

/** Stored video after client compress (~720p / ~1.2 Mbps). */
export const TEAM_CHAT_MAX_STORED_VIDEO_BYTES = 25 * 1024 * 1024;

const VIDEO_NAME = /\.(mp4|m4v|mov|webm|avi|mkv|mpeg|mpg|3gp|qt)$/i;
const VIDEO_URL_EXT = /\.(mp4|m4v|mov|webm|avi|mkv|mpeg|mpg|3gp|qt)(?:$|\?|#)/i;

/** MIME types accepted for the presigned PUT (after client compression). */
const UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'video/webm',
  'video/mp4',
]);

export type TeamChatMediaReject = 'tooLarge' | 'notSupported';

/** @deprecated Use TeamChatMediaReject */
export type TeamChatImageReject = TeamChatMediaReject | 'video' | 'notImage';

export function isAllowedTeamChatUploadMime(contentType: string): boolean {
  const mime = contentType.toLowerCase().split(';')[0]!.trim();
  return UPLOAD_MIMES.has(mime);
}

export function isTeamChatVideoFile(file: { type: string; name: string }): boolean {
  const mime = (file.type || '').toLowerCase().split(';')[0]!.trim();
  const name = file.name || '';
  return mime.startsWith('video/') || VIDEO_NAME.test(name);
}

/** Detect video from a key or presigned URL path. */
export function isTeamChatVideoUrl(urlOrKey: string | null | undefined): boolean {
  if (!urlOrKey) return false;
  const path = urlOrKey.split('?')[0]?.split('#')[0] ?? '';
  return VIDEO_URL_EXT.test(path);
}

/**
 * Client-side guard for the file picker. Empty MIME is allowed when the name
 * looks like an image (some iOS versions omit type).
 */
export function rejectTeamChatMediaFile(file: {
  type: string;
  name: string;
  size: number;
}): TeamChatMediaReject | null {
  const mime = (file.type || '').toLowerCase().split(';')[0]!.trim();
  const name = file.name || '';

  if (isTeamChatVideoFile(file)) {
    if (file.size > TEAM_CHAT_MAX_SOURCE_VIDEO_BYTES) return 'tooLarge';
    return null;
  }

  if (file.size > TEAM_CHAT_MAX_SOURCE_PHOTO_BYTES) return 'tooLarge';
  if (mime && !mime.startsWith('image/')) return 'notSupported';
  if (mime === 'image/svg+xml' || mime === 'image/tiff' || mime === 'image/bmp') {
    return 'notSupported';
  }
  if (!mime && VIDEO_NAME.test(name)) return 'tooLarge';
  return null;
}

/** @deprecated Prefer rejectTeamChatMediaFile */
export function rejectTeamChatImageFile(file: {
  type: string;
  name: string;
  size: number;
}): TeamChatImageReject | null {
  return rejectTeamChatMediaFile(file);
}

export function isTeamChatPhotoTooLarge(contentLength: number | undefined): boolean {
  return typeof contentLength === 'number' && contentLength > TEAM_CHAT_MAX_STORED_PHOTO_BYTES;
}

export function isTeamChatStoredMediaTooLarge(
  contentLength: number | undefined,
  contentType?: string,
  key?: string,
): boolean {
  if (typeof contentLength !== 'number') return false;
  if (isTeamChatVideoContentType(contentType) || isTeamChatVideoUrl(key)) {
    return contentLength > TEAM_CHAT_MAX_STORED_VIDEO_BYTES;
  }
  return contentLength > TEAM_CHAT_MAX_STORED_PHOTO_BYTES;
}

export function isTeamChatVideoContentType(contentType: string | undefined): boolean {
  return (contentType ?? '').toLowerCase().startsWith('video/');
}

/** ISO-BMFF `ftyp` brand at offset 8 (HEIC vs MP4/MOV). */
function ftypBrand(bytes: Uint8Array): string {
  if (bytes.length < 12) return '';
  if (String.fromCharCode(bytes[4]!, bytes[5]!, bytes[6]!, bytes[7]!) !== 'ftyp') return '';
  return String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!).replace(/\0/g, '');
}

const HEIC_BRANDS = /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/i;

export function sniffTeamChatMediaPrefix(bytes: Uint8Array): 'image' | 'video' | 'unknown' {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image';
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image';
  }
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    const four = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
    if (four === 'WEBP') return 'image';
  }
  if (bytes.length >= 6) {
    const gif = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!, bytes[4]!, bytes[5]!);
    if (gif.startsWith('GIF87a') || gif.startsWith('GIF89a')) return 'image';
  }
  const brand = ftypBrand(bytes);
  if (brand) {
    if (HEIC_BRANDS.test(brand)) return 'image';
    return 'video';
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video';
  }
  return 'unknown';
}

/** DB returns newest-first (`orderBy createdAt desc` + `take`). Flip for chronological UI. */
export function orderTeamChatWindow<T>(newestFirst: T[], order: 'asc' | 'desc'): T[] {
  return order === 'asc' ? [...newestFirst].reverse() : newestFirst;
}

/** Photos that somebody sends one after the other make one album, as long as no more than this passes between two. */
export const TEAM_CHAT_ALBUM_GAP_MS = 2 * 60_000;

export type TeamChatAlbumPart = {
  authorId: string;
  /** Photos or videos and nothing else: no text, no answer to somebody. */
  mediaOnly: boolean;
  createdAt: Date | string;
};

/** Both messages belong to one album. They have to follow each other in the chat. */
export function isSameTeamChatAlbum(before: TeamChatAlbumPart, next: TeamChatAlbumPart): boolean {
  const gap = new Date(next.createdAt).getTime() - new Date(before.createdAt).getTime();
  return (
    before.mediaOnly && next.mediaOnly && before.authorId === next.authorId && Math.abs(gap) <= TEAM_CHAT_ALBUM_GAP_MS
  );
}

export type TeamChatMergeMsg = {
  id: string;
  body: string;
  bodyTranslated?: string | null;
  isTranslated?: boolean;
  /** Original text keyed by UI locale — used for live socket payloads. */
  translationsByLocale?: Record<string, string> | null;
  photoUrl?: string | null;
  /** Presigned URLs for album attachments (preferred over single photoUrl). */
  photoUrls?: string[] | null;
  author: { id: string };
  /** The message it answers. */
  replyTo?: {
    body: string;
    bodyTranslated?: string | null;
    translationsByLocale?: Record<string, string> | null;
  } | null;
};

/** The text for a reader of `locale`; `original` only when it is a translation. */
function readIn(locale: string, body: string, byLocale: Record<string, string> | null | undefined) {
  const translated = byLocale?.[locale]?.trim();
  return translated && translated !== body ? { body: translated, original: body } : { body, original: null };
}

/** Pick display body for the viewer's UI language from a live/socket payload. */
export function localizeTeamChatMessage<T extends TeamChatMergeMsg>(
  msg: T,
  locale: string,
): T {
  const { body, original } = readIn(locale, msg.body, msg.translationsByLocale);
  const quote = msg.replyTo && readIn(locale, msg.replyTo.body, msg.replyTo.translationsByLocale);
  return {
    ...msg,
    body,
    bodyTranslated: original,
    isTranslated: original !== null,
    ...(quote && { replyTo: { ...msg.replyTo, body: quote.body, bodyTranslated: quote.original } }),
  };
}

/** Insert/replace a chat message, swapping a matching optimistic `temp-` row when the server reply arrives. */
export function mergeTeamChatMessage<T extends TeamChatMergeMsg>(
  messages: T[] | undefined,
  incoming: T,
): T[] {
  const old = messages ?? [];
  const byId = old.findIndex((m) => m.id === incoming.id);
  if (byId >= 0) {
    const next = old.slice();
    // Translations can come minutes after the message: they must not take reactions away again.
    next[byId] = Object.keys(incoming.translationsByLocale ?? {}).length
      ? {
          ...old[byId]!,
          body: incoming.body,
          bodyTranslated: incoming.bodyTranslated,
          isTranslated: incoming.isTranslated,
        }
      : incoming;
    return next;
  }
  if (!incoming.id.startsWith('temp-')) {
    const tempIdx = old.findIndex((m) => {
      if (!m.id.startsWith('temp-') || m.author.id !== incoming.author.id) return false;
      const incomingOriginal = incoming.bodyTranslated ?? incoming.body;
      const tempOriginal = m.bodyTranslated ?? m.body;
      if (tempOriginal.trim() || incomingOriginal.trim()) {
        return tempOriginal === incomingOriginal || m.body === incoming.body;
      }
      return !!(
        (m.photoUrl && incoming.photoUrl) ||
        ((m.photoUrls?.length ?? 0) > 0 && (incoming.photoUrls?.length ?? 0) > 0)
      );
    });
    if (tempIdx >= 0) {
      const next = old.slice();
      next[tempIdx] = incoming;
      return next;
    }
  }
  return [...old, incoming];
}

/** Put an older page (oldest first) in front of the cached messages, skipping ones already there. */
export function prependTeamChatMessages<T extends { id: string }>(
  existing: T[] | undefined,
  older: T[],
): T[] {
  if (!older.length) return existing ?? [];
  const have = new Set((existing ?? []).map((m) => m.id));
  const fresh = older.filter((m) => !have.has(m.id));
  if (!fresh.length) return existing ?? [];
  return [...fresh, ...(existing ?? [])];
}

/**
 * A refetch only returns the newest page. Keep the older pages the user already loaded by
 * scrolling up, so a refetch (window focus, a reaction, polling) does not cut them off again.
 * Both lists are oldest first. When `latest` is shorter than a page it is the whole history,
 * so anything older in the cache was deleted in the meantime and is dropped.
 */
export function keepOlderTeamChatPages<T extends { id: string; createdAt: string }>(
  cached: T[] | undefined,
  latest: T[],
  pageSize: number,
): T[] {
  if (!cached?.length || latest.length < pageSize) return latest;
  const cutoff = new Date(latest[0].createdAt).getTime();
  const inLatest = new Set(latest.map((m) => m.id));
  const older = cached.filter(
    (m) => !inLatest.has(m.id) && new Date(m.createdAt).getTime() < cutoff,
  );
  return older.length ? [...older, ...latest] : latest;
}
