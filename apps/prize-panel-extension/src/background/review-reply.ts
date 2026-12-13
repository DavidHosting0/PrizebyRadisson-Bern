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

export type ReviewCategoryScore = { name: string; score: number };

/** Category scores from the content script («Staff» 10, «Location» 5): at most 12, each with a name and a score 1–10. */
function categoriesOrEmpty(value: unknown): ReviewCategoryScore[] {
  if (!Array.isArray(value)) return [];
  const out: ReviewCategoryScore[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const { name, score } = item as Record<string, unknown>;
    const cleanName = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    const cleanScore = scoreOrNull(score);
    if (cleanName && cleanScore !== null) out.push({ name: cleanName, score: cleanScore });
    if (out.length >= 12) break;
  }
  return out;
}

type DraftResponse = { language: string; reply: string; replyEnglish: string };

function postDraft(body: Record<string, unknown>) {
  return api<DraftResponse>('/review-reply/draft', { method: 'POST', body: JSON.stringify(body) });
}

async function draft(review: string, score: number | null, categories: ReviewCategoryScore[]): Promise<ReviewReplyDraftResult> {
  // No score or categories field at all when none was found.
  const body: Record<string, unknown> = { review };
  if (score !== null) body.score = score;
  if (categories.length) body.categories = categories;
  try {
    let res: DraftResponse;
    try {
      res = await postDraft(body);
    } catch (err) {
      // An API from before extension 1.1.43 rejects the unknown field: ask again without it.
      const raw = err instanceof Error ? err.message : '';
      if (!body.categories || !/property categories should not exist/i.test(raw)) throw err;
      delete body.categories;
      res = await postDraft(body);
    }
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
      void draft(review, scoreOrNull(message.score), categoriesOrEmpty(message.categories)).then(sendResponse);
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
