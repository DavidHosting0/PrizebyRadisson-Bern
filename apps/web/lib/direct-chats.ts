'use client';

import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import {
  type DirectChatDto,
  type DirectChatEvent,
  type DirectChatUnreadDto,
  type DirectFileReject,
  type DirectMessageDto,
  type DirectMessagesDto,
  isAllowedTeamChatUploadMime,
  isTeamChatVideoFile,
  rejectDirectChatFile,
  rejectTeamChatMediaFile,
  WS_EVENTS,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { prepareChatMedia } from '@/lib/chat-media';
import { closeDirectOnDevice } from '@/lib/device-notifications';
import { useRefreshNotifications } from '@/lib/hooks/useNotifications';
import { useLocale } from '@/lib/locale-context';
import { getSocket } from '@/lib/socket';

const ROOT = 'direct-chats';
const LIST = [ROOT, 'list'] as const;
const UNREAD = [ROOT, 'unread'] as const;
const messagesKey = (personId: string) => [ROOT, 'messages', personId] as const;

/** Links to photos and files are good for one hour. */
const LINKS_REFRESH_MS = 30 * 60_000;

const path = (personId: string, rest = '') => `/direct-chats/${encodeURIComponent(personId)}${rest}`;

/** Everybody with their chat, not sorted; see `arrangeDirectChats`. */
export function useDirectChats(enabled = true) {
  const { locale } = useLocale();
  return useQuery({
    queryKey: [...LIST, locale],
    queryFn: () => api<DirectChatDto[]>(`/direct-chats?lang=${locale}`),
    enabled,
    staleTime: 10_000,
    refetchInterval: LINKS_REFRESH_MS,
  });
}

/** Number of unread private messages for the menus. */
export function useDirectUnread(): number {
  const canRead = usePermission('TEAM_CHAT_READ');
  const { data } = useQuery({
    queryKey: UNREAD,
    queryFn: () => api<DirectChatUnreadDto>('/direct-chats/unread'),
    enabled: canRead,
    staleTime: 10_000,
    refetchInterval: 60_000,
  });
  return data?.unread ?? 0;
}

export function useDirectMessages(personId: string) {
  const { locale } = useLocale();
  return useInfiniteQuery({
    queryKey: [...messagesKey(personId), locale],
    queryFn: ({ pageParam }) =>
      api<DirectMessagesDto>(
        path(personId, `/messages?lang=${locale}${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ''}`),
      ),
    initialPageParam: '',
    // Pages go back in time, each one is sorted oldest first.
    getNextPageParam: (page) => (page.hasMore ? page.messages[0]?.createdAt : undefined),
    staleTime: 10_000,
    refetchInterval: LINKS_REFRESH_MS,
  });
}

function refreshList(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: LIST });
  void qc.invalidateQueries({ queryKey: UNREAD });
}

/** Keeps lists, chats and numbers up to date. Once per page, see NotificationsRuntime. */
export function useDirectChatRealtime() {
  const qc = useQueryClient();
  const refreshBell = useRefreshNotifications();
  const canRead = usePermission('TEAM_CHAT_READ');

  useEffect(() => {
    const socket = canRead ? getSocket(localStorage.getItem('accessToken')) : null;
    if (!socket) return;

    const onEvent = ({ userId, kind, otherReadAt }: DirectChatEvent) => {
      if (kind === 'read' && otherReadAt) {
        qc.setQueriesData<InfiniteData<DirectMessagesDto>>({ queryKey: messagesKey(userId) }, (old) =>
          old && { ...old, pages: old.pages.map((page, i) => (i === 0 ? { ...page, otherReadAt } : page)) },
        );
      } else if (kind !== 'settings') {
        void qc.invalidateQueries({ queryKey: messagesKey(userId) });
      }
      // A message was deleted, or read on another device.
      if (kind === 'changed' || kind === 'settings') refreshBell();
      refreshList(qc);
    };
    // Whatever happened while the connection was gone.
    const onConnect = () => void qc.invalidateQueries({ queryKey: [ROOT] });

    socket.on(WS_EVENTS.DIRECT_CHAT, onEvent);
    socket.on('connect', onConnect);
    return () => {
      socket.off(WS_EVENTS.DIRECT_CHAT, onEvent);
      socket.off('connect', onConnect);
    };
  }, [canRead, qc, refreshBell]);
}

export type DirectChatSettings = { pinned?: boolean; muted?: boolean; marked?: boolean };

/** Pin, mute, mark as unread. Shown at once, the server is told after it. */
export function useDirectChatSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ personId, change }: { personId: string; change: DirectChatSettings }) =>
      api(path(personId), { method: 'PATCH', body: JSON.stringify(change) }),
    onMutate: ({ personId, change }) => {
      qc.setQueriesData<DirectChatDto[]>({ queryKey: LIST }, (old) =>
        old?.map((chat) => (chat.person.id === personId ? { ...chat, ...change } : chat)),
      );
    },
    onSettled: () => refreshList(qc),
  });
}

/** Tells the server and the other person that everything up to this message has been read. */
export function useReadDirectChat() {
  const qc = useQueryClient();
  const refreshBell = useRefreshNotifications();
  return useCallback(
    async (personId: string, messageId: string) => {
      void closeDirectOnDevice(personId);
      qc.setQueriesData<DirectChatDto[]>({ queryKey: LIST }, (old) =>
        old?.map((chat) => (chat.person.id === personId ? { ...chat, unread: 0, marked: false } : chat)),
      );
      try {
        await api(path(personId, '/read'), { method: 'POST', body: JSON.stringify({ messageId }) });
      } catch {
        // The next message or the next visit tries again.
      }
      refreshList(qc);
      refreshBell();
    },
    [qc, refreshBell],
  );
}

type Uploaded = { key: string; name: string; size: number };
/** `media` are the texts of the team chat, `rejected` says why a file cannot be sent. */
type UploadText = {
  media: Parameters<typeof prepareChatMedia>[1];
  rejected: (reason: DirectFileReject) => string;
  failed: string;
};

/** Photos and videos are made smaller; what this device cannot convert goes out as a file. */
async function upload(personId: string, file: File, text: UploadText): Promise<Uploaded> {
  let blob: Blob = file;
  let contentType = 'application/octet-stream';
  if (isDirectMedia(file)) {
    try {
      const media = await prepareChatMedia(file, text.media);
      if (isAllowedTeamChatUploadMime(media.contentType)) ({ blob, contentType } = media);
    } catch {
      // Sent as it is.
    }
  }
  const name = file.name.slice(-200) || 'Datei';
  const reason = rejectDirectChatFile({ name, size: blob.size });
  if (reason) throw new Error(text.rejected(reason));
  const target = await api<{ uploadUrl: string; key: string; contentType: string }>(path(personId, '/presign'), {
    method: 'POST',
    body: JSON.stringify({ name, contentType, size: blob.size }),
  });
  const put = await fetch(target.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': target.contentType },
    body: blob,
  });
  if (!put.ok) throw new Error(text.failed);
  return { key: target.key, name, size: blob.size };
}

/** Shown as a picture or a video; everything else is a file to download. */
export function isDirectMedia(file: File): boolean {
  if (rejectTeamChatMediaFile(file)) return false;
  // A GIF would lose its movement when it is made smaller.
  return isTeamChatVideoFile(file) || (file.type.startsWith('image/') && file.type !== 'image/gif');
}

export async function sendDirectMessage(
  qc: QueryClient,
  personId: string,
  message: { body: string; replyToId?: string; files: File[] },
  text: UploadText,
) {
  const { files, ...rest } = message;
  const attachments: Uploaded[] = new Array(files.length);
  let next = 0;
  // A few at a time, so many photos do not block each other.
  await Promise.all(
    Array.from({ length: Math.min(3, files.length) }, async () => {
      while (next < files.length) {
        const i = next++;
        attachments[i] = await upload(personId, files[i]!, text);
      }
    }),
  );
  const saved = await api<DirectMessageDto>(path(personId, '/messages'), {
    method: 'POST',
    body: JSON.stringify({ ...rest, attachments }),
  });
  qc.setQueriesData<InfiniteData<DirectMessagesDto>>({ queryKey: messagesKey(personId) }, (old) => {
    if (!old || old.pages.some((page) => page.messages.some((m) => m.id === saved.id))) return old;
    return {
      ...old,
      pages: old.pages.map((page, i) => (i === 0 ? { ...page, messages: [...page.messages, saved] } : page)),
    };
  });
  refreshList(qc);
  void qc.invalidateQueries({ queryKey: messagesKey(personId) });
}

export function reactToDirectMessage(personId: string, messageId: string, emoji: string) {
  return api(path(personId, `/messages/${messageId}/reactions`), { method: 'POST', body: JSON.stringify({ emoji }) });
}

export function deleteDirectMessage(personId: string, messageId: string) {
  return api(path(personId, `/messages/${messageId}`), { method: 'DELETE' });
}
