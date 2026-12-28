import type { DirectChatUnreadDto, TeamChatAlbumPart } from '@housekeeping/shared';
import { albumPart, messagePhotoUrls } from '@web/lib/photo-albums';
import {
  DEFAULT_API_BASE,
  PANEL_MESSAGE,
  STORAGE_KEYS,
  resolveApiBase,
  storageGet,
  storageSet,
} from '../lib/storage';
import { loadExtensionLocale } from '../i18n';
import { chatUi } from '../lib/chat-ui';
import { registerReviewReplyHandlers } from './review-reply';

registerReviewReplyHandlers();

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get([STORAGE_KEYS.apiBase], (result) => {
    if (!result[STORAGE_KEYS.apiBase]) {
      void storageSet({ [STORAGE_KEYS.apiBase]: DEFAULT_API_BASE });
    }
  });
});

type ChatMsg = {
  id: string;
  body: string;
  author?: { id?: string; name?: string };
  /** To see whether the next photo belongs to the same album. */
  part: TeamChatAlbumPart;
};

export type LatestChatResult = {
  ok: boolean;
  meId?: string | null;
  msg?: ChatMsg | null;
  /** Private messages; missing when they could not be asked for. */
  direct?: DirectChatUnreadDto;
};

const CACHE_MS = 8_000;
let cache: { at: number; result: LatestChatResult } | null = null;
let inFlight: Promise<LatestChatResult> | null = null;

async function fetchDirectUnread(apiBase: string, headers: HeadersInit): Promise<DirectChatUnreadDto | undefined> {
  try {
    const res = await fetch(`${apiBase}/direct-chats/unread`, { headers });
    return res.ok ? ((await res.json()) as DirectChatUnreadDto) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchLatestChat(): Promise<LatestChatResult> {
  const stored = await storageGet([
    STORAGE_KEYS.accessToken,
    STORAGE_KEYS.apiBase,
  ]);
  const token = stored.accessToken;
  if (!token) return { ok: false };

  const apiBase = resolveApiBase(stored.apiBase);
  const headers = { Authorization: `Bearer ${token}` };

  let meId: string | null = null;
  try {
    const meRes = await fetch(`${apiBase}/auth/me`, { headers });
    if (meRes.ok) {
      const me = (await meRes.json()) as { id?: string };
      meId = me.id ?? null;
    } else if (meRes.status === 401) {
      return { ok: false };
    }
  } catch {
    return { ok: false };
  }

  try {
    const [chatRes, direct] = await Promise.all([
      fetch(`${apiBase}/team-chat/messages?limit=1&order=desc`, { headers }),
      fetchDirectUnread(apiBase, headers),
    ]);
    if (!chatRes.ok) return { ok: false };
    const list = (await chatRes.json()) as Parameters<typeof albumPart>[0][];
    const msg = Array.isArray(list) ? list[0] : null;
    if (!msg) return { ok: true, meId, msg: null, direct };
    const photos = messagePhotoUrls(msg);
    const text = msg.body.trim() || (photos.length > 0 ? chatUi(await loadExtensionLocale()).photoCount(photos) : '');
    const body = photos.length > 0 ? `📷 ${text}` : text;
    return { ok: true, meId, msg: { id: msg.id, author: msg.author, body, part: albumPart(msg) }, direct };
  } catch {
    return { ok: false };
  }
}

function getLatestChat(): Promise<LatestChatResult> {
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return Promise.resolve(cache.result);
  }
  if (inFlight) return inFlight;
  inFlight = fetchLatestChat()
    .then((result) => {
      cache = { at: Date.now(), result };
      return result;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== PANEL_MESSAGE.latestChat) return;
  void getLatestChat().then(sendResponse);
  return true;
});
