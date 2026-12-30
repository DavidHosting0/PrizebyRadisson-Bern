'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';

export type ChatAnnouncementPollOption = {
  id: string;
  label: string;
  votes: number;
  /** Names of the voters, admins only. */
  voters?: string[];
};

export type ChatAnnouncement = {
  id: string;
  /** All texts are in the reader's language. */
  title: string;
  body: string;
  /** The texts as the author wrote them, when they were translated for the reader. */
  original: { title: string; body: string; answers: string[] } | null;
  createdAt: string;
  expiresAt: string;
  author: { id: string; name: string };
  /** The popup was closed already (or the user wrote it). */
  seen: boolean;
  poll: {
    multiple: boolean;
    totalVoters: number;
    myOptionIds: string[];
    options: ChatAnnouncementPollOption[];
  } | null;
};

/** The announcement in the words of its author. */
export function asWritten(a: ChatAnnouncement): ChatAnnouncement {
  if (!a.original) return a;
  const { title, body, answers } = a.original;
  const options = a.poll?.options.map((o, i) => ({ ...o, label: answers[i] ?? o.label })) ?? [];
  return { ...a, title, body, poll: a.poll && { ...a.poll, options } };
}

export type CreateChatAnnouncementInput = {
  title: string;
  body: string;
  expiresAt: string;
  pollOptions?: string[];
  pollMultiple?: boolean;
};

export const CHAT_ANNOUNCEMENTS_QUERY_KEY = ['team-chat-announcements'] as const;
const ANNOUNCEMENT_EVENT = 'team_chat.announcement';

/**
 * Active announcements, kept fresh over the socket. Entries whose end time has passed
 * drop out on the client too, without waiting for a refetch.
 */
export function useChatAnnouncements(enabled: boolean) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: CHAT_ANNOUNCEMENTS_QUERY_KEY,
    queryFn: () => api<ChatAnnouncement[]>('/team-chat/announcements'),
    enabled,
    staleTime: 30_000,
    refetchInterval: 5 * 60_000,
  });

  useEffect(() => {
    if (!enabled) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const socket = getSocket(token);
    if (!socket) return;
    const onChange = () => {
      void qc.invalidateQueries({ queryKey: CHAT_ANNOUNCEMENTS_QUERY_KEY });
    };
    socket.on(ANNOUNCEMENT_EVENT, onChange);
    return () => {
      socket.off(ANNOUNCEMENT_EVENT, onChange);
    };
  }, [enabled, qc]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [enabled]);

  const active = useMemo(
    () => (query.data ?? []).filter((a) => new Date(a.expiresAt).getTime() > now),
    [query.data, now],
  );

  return { ...query, active };
}

function replaceAnnouncement(list: ChatAnnouncement[] | undefined, next: ChatAnnouncement) {
  return (list ?? []).map((a) => (a.id === next.id ? next : a));
}

export function useChatAnnouncementActions() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: CHAT_ANNOUNCEMENTS_QUERY_KEY });

  const create = useMutation({
    mutationFn: (input: CreateChatAnnouncementInput) =>
      api<ChatAnnouncement>('/team-chat/announcements', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (created) => {
      qc.setQueryData<ChatAnnouncement[]>(CHAT_ANNOUNCEMENTS_QUERY_KEY, (list) => [
        created,
        ...(list ?? []).filter((a) => a.id !== created.id),
      ]);
    },
  });

  const vote = useMutation({
    mutationFn: ({ id, optionIds }: { id: string; optionIds: string[] }) =>
      api<ChatAnnouncement>(`/team-chat/announcements/${encodeURIComponent(id)}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionIds }),
      }),
    onSuccess: (next) => {
      qc.setQueryData<ChatAnnouncement[]>(CHAT_ANNOUNCEMENTS_QUERY_KEY, (list) =>
        replaceAnnouncement(list, next),
      );
    },
    onError: () => void invalidate(),
  });

  const dismiss = useMutation({
    mutationFn: (id: string) =>
      api<{ ok: true }>(`/team-chat/announcements/${encodeURIComponent(id)}/dismiss`, {
        method: 'POST',
      }),
    onMutate: (id) => {
      // Hide the popup right away; the server keeps it hidden on other devices.
      qc.setQueryData<ChatAnnouncement[]>(CHAT_ANNOUNCEMENTS_QUERY_KEY, (list) =>
        (list ?? []).map((a) => (a.id === id ? { ...a, seen: true } : a)),
      );
    },
    onError: () => void invalidate(),
  });

  const end = useMutation({
    mutationFn: (id: string) =>
      api<{ ok: true }>(`/team-chat/announcements/${encodeURIComponent(id)}/end`, {
        method: 'POST',
      }),
    onSuccess: (_r, id) => {
      qc.setQueryData<ChatAnnouncement[]>(CHAT_ANNOUNCEMENTS_QUERY_KEY, (list) =>
        (list ?? []).filter((a) => a.id !== id),
      );
    },
  });

  return { create, vote, dismiss, end };
}
