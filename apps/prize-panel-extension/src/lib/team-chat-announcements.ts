import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { PANEL_MESSAGE, STORAGE_KEYS, storageGetBoolean } from '@/lib/storage';

export type ChatAnnouncementPollOption = {
  id: string;
  label: string;
  votes: number;
  /** Names of the voters, admins only. */
  voters?: string[];
};

/** Same shape as the website (`GET /team-chat/announcements`). */
export type ChatAnnouncement = {
  id: string;
  /** All texts are in the reader's language. */
  title: string;
  body: string;
  /** The texts as the author wrote them, when they were translated for the reader. An older server leaves it out. */
  original?: { title: string; body: string; answers: string[] } | null;
  createdAt: string;
  expiresAt: string;
  author: { id: string; name: string };
  /** The big popup was closed already, on any device (or the user wrote it). */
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

export const CHAT_ANNOUNCEMENTS_QUERY_KEY = ['team-chat-announcements'] as const;

/**
 * Active announcements. The panel has no socket, so it asks every minute and whenever
 * the tab becomes visible again; ended or expired ones drop out on the client too.
 */
export function useChatAnnouncements(enabled: boolean) {
  const query = useQuery({
    queryKey: CHAT_ANNOUNCEMENTS_QUERY_KEY,
    queryFn: () => api<ChatAnnouncement[]>('/team-chat/announcements'),
    enabled,
    staleTime: 20_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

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
      // Hide the popup right away; the server keeps it hidden on the website too.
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

  return { vote, dismiss, end };
}

/** Origin of the page the panel sits on (the iframe cannot read the parent URL itself). */
function hostPageOrigin(): string | null {
  const ancestors = window.location.ancestorOrigins;
  if (ancestors && ancestors.length > 0) return ancestors[0];
  if (!document.referrer) return null;
  try {
    return new URL(document.referrer).origin;
  } catch {
    return null;
  }
}

/**
 * True when the panel is open on PrizeBern itself. The website shows its own big popup
 * there, so the panel must not show a second one at the same time.
 */
export function isOnPrizeBernSite(): boolean {
  const origin = hostPageOrigin();
  if (!origin) return false;
  try {
    return /(^|\.)prizebern\.com$/i.test(new URL(origin).hostname);
  } catch {
    return false;
  }
}

/** Whether the side panel is open (not folded away to the small tab) on this page. */
export function usePanelExpanded(): boolean {
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    let alive = true;
    void storageGetBoolean(STORAGE_KEYS.panelCollapsed).then((collapsed) => {
      if (alive) setExpanded(!collapsed);
    });
    const onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !(STORAGE_KEYS.panelCollapsed in changes)) return;
      setExpanded(!changes[STORAGE_KEYS.panelCollapsed].newValue);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === PANEL_MESSAGE.collapsed) setExpanded(false);
      if (event.data?.type === PANEL_MESSAGE.expanded) setExpanded(true);
    };
    chrome.storage.onChanged.addListener(onStorage);
    window.addEventListener('message', onMessage);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(onStorage);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  return expanded;
}
