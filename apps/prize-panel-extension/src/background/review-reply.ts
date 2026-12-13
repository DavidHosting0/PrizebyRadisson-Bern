/**
 * Booking review replies, background side. The content script on
 * admin.booking.com asks here instead of calling the API itself, so the
 * request carries no page Origin and the API needs no CORS entry for Booking.
 */
import { api, hasAccessToken, type Me } from '../lib/api';
import { PANEL_MESSAGE, STORAGE_KEYS } from '../lib/storage';

export const REVIEW_REPLY_PERMISSION = 'REVIEW_REPLY_DRAFT';

export type ReviewReplyAccess = { state: 'signed-out' | 'denied' | 'allowed' | 'error' };

export type ReviewReplyDraftResult =
  | { ok: true; language: string; reply: string; replyEnglish: string }
  | { ok: false; error: string };

const ACCESS_CACHE_MS = 60_000;
let accessCache: { at: number; result: ReviewReplyAccess } | null = null;

async function loadAccess(): Promise<ReviewReplyAccess> {
  if (!(await hasAccessToken())) return { state: 'signed-out' };
  try {
    const me = await api<Me>('/auth/me');
    const allowed = me.role === 'ADMIN' || (me.permissions ?? []).includes(REVIEW_REPLY_PERMISSION);
    return { state: allowed ? 'allowed' : 'denied' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    return /unauthori[sz]ed|"statusCode":\s*401/i.test(msg) ? { state: 'signed-out' } : { state: 'error' };
  }
}

async function getAccess(): Promise<ReviewReplyAccess> {
  if (accessCache && Date.now() - accessCache.at < ACCESS_CACHE_MS) return accessCache.result;
  const result = await loadAccess();
  if (result.state !== 'error') accessCache = { at: Date.now(), result };
  return result;
}

/** API errors come as Nest JSON ({ message }); show only that text. */
function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  try {
    const parsed = JSON.parse(raw) as { message?: unknown };
    if (typeof parsed.message === 'string' && parsed.message.trim()) return parsed.message;
    if (Array.isArray(parsed.message) && parsed.message.length) return String(parsed.message[0]);
  } catch {
    /* not JSON */
  }
  return raw && raw.length < 200 && !raw.trimStart().startsWith('<') ? raw : '';
}

/** Score 1–10 from the content script, or null (not found on the card). */
function scoreOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 10
    ? Math.round(value * 10) / 10
    : null;
}

async function draft(review: string, score: number | null): Promise<ReviewReplyDraftResult> {
  try {
    const res = await api<{ language: string; reply: string; replyEnglish: string }>('/review-reply/draft', {
      method: 'POST',
      // No score field at all when none was found.
      body: JSON.stringify(score === null ? { review } : { review, score }),
    });
    return { ok: true, language: res.language ?? '', reply: res.reply ?? '', replyEnglish: res.replyEnglish ?? '' };
  } catch (err) {
    return { ok: false, error: errorText(err) };
  }
}

export function registerReviewReplyHandlers() {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === PANEL_MESSAGE.reviewReplyAccess) {
      void getAccess().then(sendResponse);
      return true;
    }
    if (message?.type === PANEL_MESSAGE.reviewReplyDraft) {
      const review = typeof message.review === 'string' ? message.review : '';
      void draft(review, scoreOrNull(message.score)).then(sendResponse);
      return true;
    }
    return undefined;
  });

  // Sign-in or sign-out in the panel: check the permission again.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes[STORAGE_KEYS.accessToken] || changes[STORAGE_KEYS.apiBase])) {
      accessCache = null;
    }
  });
}
