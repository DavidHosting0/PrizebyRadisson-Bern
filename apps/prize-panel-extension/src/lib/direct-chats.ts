import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  DIRECT_CHAT_PAGE_SIZE,
  type DirectChatDto,
  type DirectFileReject,
  type DirectMessageDto,
  type DirectMessagesDto,
  isAllowedTeamChatUploadMime,
  isTeamChatVideoFile,
  keepOlderTeamChatPages,
  prependTeamChatMessages,
  rejectDirectChatFile,
  rejectTeamChatMediaFile,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { useI18n } from '@/i18n';
import { prepareUploadImage } from '@/components/team-chat/ChatCreate';

/* The panel has no live connection, so it asks again and again while it is in view. */
const LIST_POLL_MS = 10_000;
const HOME_POLL_MS = 30_000;
const MESSAGES_POLL_MS = 5_000;

const ROOT = 'direct-chats';
const LIST = [ROOT, 'list'] as const;
const messagesKey = (personId: string) => [ROOT, 'messages', personId] as const;
const path = (personId: string, rest = '') => `/direct-chats/${encodeURIComponent(personId)}${rest}`;

/** Everybody with their chat, not sorted; see `arrangeDirectChats`. */
export function useDirectChats(place: 'home' | 'chat') {
  const { locale } = useI18n();
  const canRead = usePermission('TEAM_CHAT_READ');
  return useQuery({
    queryKey: [...LIST, locale],
    queryFn: () => api<DirectChatDto[]>(`/direct-chats?lang=${locale}`),
    enabled: canRead,
    staleTime: 5_000,
    refetchInterval: place === 'home' ? HOME_POLL_MS : LIST_POLL_MS,
  });
}

export function useDirectMessages(personId: string, seen: boolean) {
  const { locale } = useI18n();
  const qc = useQueryClient();
  const key = [...messagesKey(personId), locale];
  const [loadingOlder, setLoadingOlder] = useState(false);

  const query = useQuery({
    queryKey: key,
    // Only the newest page is asked for again; older ones stay as they were loaded.
    queryFn: async () => {
      const page = await api<DirectMessagesDto>(path(personId, `/messages?lang=${locale}`));
      const old = qc.getQueryData<DirectMessagesDto>(key);
      const messages = keepOlderTeamChatPages(old?.messages, page.messages, DIRECT_CHAT_PAGE_SIZE);
      return { ...page, messages, hasMore: old && messages.length > page.messages.length ? old.hasMore : page.hasMore };
    },
    staleTime: 2_000,
    refetchInterval: seen ? MESSAGES_POLL_MS : false,
  });

  const oldest = query.data?.messages[0]?.createdAt;
  const canLoadOlder = !!query.data?.hasMore && !!oldest && !loadingOlder;
  const loadOlder = async () => {
    if (!canLoadOlder) return;
    setLoadingOlder(true);
    try {
      const page = await api<DirectMessagesDto>(
        path(personId, `/messages?lang=${locale}&before=${encodeURIComponent(oldest)}`),
      );
      qc.setQueryData<DirectMessagesDto>(
        key,
        (now) =>
          now && { ...now, hasMore: page.hasMore, messages: prependTeamChatMessages(now.messages, page.messages) },
      );
    } catch {
      // Scrolling on tries again.
    }
    setLoadingOlder(false);
  };

  return { ...query, loadOlder, loadingOlder };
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
    onSettled: () => qc.invalidateQueries({ queryKey: LIST }),
  });
}

/** Tells the server and the other person that everything up to this message has been read. */
export function useReadDirectChat() {
  const qc = useQueryClient();
  return useCallback(
    async (personId: string, messageId: string) => {
      qc.setQueriesData<DirectChatDto[]>({ queryKey: LIST }, (old) =>
        old?.map((chat) => (chat.person.id === personId ? { ...chat, unread: 0, marked: false } : chat)),
      );
      try {
        await api(path(personId, '/read'), { method: 'POST', body: JSON.stringify({ messageId }) });
      } catch {
        // The next message or the next visit tries again.
      }
      void qc.invalidateQueries({ queryKey: LIST });
    },
    [qc],
  );
}

/** Shown as a picture; a GIF would lose its movement when it is made smaller. */
export function isDirectPhoto(file: File): boolean {
  return (
    file.type.startsWith('image/') &&
    file.type !== 'image/gif' &&
    !isTeamChatVideoFile(file) &&
    !rejectTeamChatMediaFile(file)
  );
}

type Uploaded = { key: string; name: string; size: number };
type UploadText = { rejected: (reason: DirectFileReject) => string; failed: string };

/** Photos are made smaller; what this browser cannot convert goes out as it is. */
async function upload(personId: string, file: File, text: UploadText): Promise<Uploaded> {
  let blob: Blob = file;
  let contentType = 'application/octet-stream';
  if (isDirectPhoto(file)) {
    try {
      const photo = await prepareUploadImage(file, text.failed);
      if (isAllowedTeamChatUploadMime(photo.contentType)) ({ blob, contentType } = photo);
    } catch {
      // Sent as a file.
    }
  } else if (isTeamChatVideoFile(file) && isAllowedTeamChatUploadMime(file.type)) {
    contentType = file.type;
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

export async function sendDirectMessage(
  qc: QueryClient,
  personId: string,
  message: { body: string; replyToId?: string; files: File[] },
  text: UploadText,
) {
  const { files, ...rest } = message;
  const attachments: Uploaded[] = [];
  for (const file of files) attachments.push(await upload(personId, file, text));
  const saved = await api<DirectMessageDto>(path(personId, '/messages'), {
    method: 'POST',
    body: JSON.stringify({ ...rest, attachments }),
  });
  qc.setQueriesData<DirectMessagesDto>({ queryKey: messagesKey(personId) }, (old) =>
    !old || old.messages.some((m) => m.id === saved.id) ? old : { ...old, messages: [...old.messages, saved] },
  );
  void qc.invalidateQueries({ queryKey: [ROOT] });
}

export function reactToDirectMessage(personId: string, messageId: string, emoji: string) {
  return api(path(personId, `/messages/${messageId}/reactions`), { method: 'POST', body: JSON.stringify({ emoji }) });
}

export function deleteDirectMessage(personId: string, messageId: string) {
  return api(path(personId, `/messages/${messageId}`), { method: 'DELETE' });
}
