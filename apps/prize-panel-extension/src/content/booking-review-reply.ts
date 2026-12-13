/**
 * Booking review replies on admin.booking.com: under each open reply field
 * (after «Antworten») a button «Antwort vorschlagen». Only a click sends the
 * review to the PrizeBern API (through the background script); the suggestion
 * is put into Booking's reply field and is never sent from here. The person
 * checks it and sends it on Booking.
 *
 * Shown to admins and users with the REVIEW_REPLY_DRAFT permission; signed
 * out, a small hint says to sign in to the panel.
 *
 * Reading the review is ported from the standalone «Booking Review Writer»
 * extension (v1.1.18): switch the card to the original text first, read the
 * title and comment texts, switch back to the translation afterwards.
 */
import type { ReviewReplyAccess, ReviewReplyDraftResult } from '../background/review-reply';
import {
  getMessages,
  interpolate,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';
import { PANEL_MESSAGE, STORAGE_KEYS } from '../lib/storage';

const HOST_ATTR = 'data-prize-review-reply';
const CARD_SEL = '.gr-review-card';
const TEXTAREA_SEL = '.gr-review-card textarea';
const TRANSLATE_WRAPPER_SEL = '.gr-review-card__translate-wrapper';
/** Same limit as the API (MAX_REVIEW_CHARS). */
const MAX_REVIEW_CHARS = 8000;
/** Marks in the review text; the system prompt explains them. */
export const POSITIVE_MARK = '[+]';
export const NEGATIVE_MARK = '[−]';

type AccessState = ReviewReplyAccess['state'] | 'unknown';

type Ui = {
  host: HTMLElement;
  root: ShadowRoot;
  busy: boolean;
  status: { text: string; kind: 'info' | 'error' | 'done' } | null;
  draft: { language: string; replyEnglish: string } | null;
};

let msgs: ExtensionMessages = getMessages('de');
let access: AccessState = 'unknown';
let accessCheckedAt = 0;
const uiByTextarea = new WeakMap<HTMLTextAreaElement, Ui>();

// --------------------------------------------------------------------------
// Reading the review (ported)
// --------------------------------------------------------------------------

function isVisible(node: Element | null): boolean {
  if (!node || !(node instanceof HTMLElement)) return false;
  const r = node.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return false;
  const style = getComputedStyle(node);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function insideTranslateWrapper(node: Element): boolean {
  return Boolean(node.closest(TRANSLATE_WRAPPER_SEL));
}

/** Drops Booking's translation notes («Originalsprache: …», «Original anzeigen»). */
export function sanitizeReviewText(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => {
      const l = line.trim();
      if (!l) return true;
      if (/^Originalsprache\s*:/i.test(l)) return false;
      if (/übersetzt\s+von/i.test(l)) return false;
      if (/^(Original\s+anzeigen|Show\s+original|View\s+original)$/i.test(l)) return false;
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function originalTextFromAttributes(card: Element): string {
  const attrs = ['data-original', 'data-original-text', 'data-original-content', 'data-source-text', 'data-original-message'];
  for (const el of card.querySelectorAll(attrs.map((a) => `[${a}]`).join(','))) {
    if (insideTranslateWrapper(el)) continue;
    for (const a of attrs) {
      const text = (el.getAttribute(a) || '').trim();
      if (text.length >= 20 && text.length < 15000) return text;
    }
  }
  return '';
}

/** Title, then the comment texts; liked part marked [+], disliked part [−]. */
export function readReviewFromCard(card: Element): string {
  const fromAttr = originalTextFromAttributes(card);
  if (fromAttr) return sanitizeReviewText(fromAttr);

  const parts: string[] = [];
  for (const node of card.querySelectorAll('.gr-review-card__comment-title')) {
    if (isVisible(node) && !insideTranslateWrapper(node)) {
      const t = (node.textContent || '').trim();
      if (t) parts.push(t);
      break;
    }
  }
  for (const node of card.querySelectorAll('.gr-review-card__comment-text')) {
    if (!isVisible(node) || insideTranslateWrapper(node)) continue;
    const t = (node.textContent || '').trim();
    if (!t) continue;
    if (node.closest('[data-test-id="negative-text"]')) parts.push(`${NEGATIVE_MARK} ${t}`);
    else if (node.closest('[data-test-id="positive-text"]')) parts.push(`${POSITIVE_MARK} ${t}`);
    else parts.push(t);
  }
  const combined = parts.join('\n\n').trim();
  return combined.length >= 10 ? sanitizeReviewText(combined) : '';
}

/**
 * The guest's score as text: "9", "9,0", "9/10", "Scored 9 out of 10", or the
 * digit doubled by a hidden copy for screen readers ("99", "1010"). Anything
 * else (several numbers, room numbers, dates) gives null.
 */
export function parseScoreText(raw: string | null | undefined): number | null {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 60) return null;
  if (/^\d+$/.test(s)) {
    if (/^(10|[1-9])$/.test(s)) return Number(s);
    if (s === '1010') return 10;
    // "11" is more likely eleven than a doubled 1; a missing score only means the reply goes without it.
    if (/^([2-9])\1$/.test(s)) return Number(s[0]);
    return null;
  }
  const numbers = [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
  // One number, or the number and the scale ("9 / 10", "9 von 10").
  const value = numbers.length === 1 || (numbers.length === 2 && numbers[1] === 10) ? numbers[0] : NaN;
  if (!Number.isFinite(value) || value < 1 || value > 10) return null;
  return Math.round(value * 10) / 10;
}

/** Elements that may hold the score; the first readable one wins. */
const SCORE_SELECTORS = [
  '[data-testid="review-score"]',
  '[data-test-id="review-score"]',
  '[data-test-id*="score" i]',
  '[data-testid*="score" i]',
  '[class*="score" i]',
  '[aria-label*="score" i]',
  '[aria-label*="bewert" i]',
];

/**
 * The guest's score (1–10) on the review card, or null when none is found.
 * Only a hint for the tone of the reply: without it the suggestion works as before.
 */
export function readScoreFromCard(card: Element): number | null {
  for (const sel of SCORE_SELECTORS) {
    for (const el of card.querySelectorAll(sel)) {
      if (el.closest('textarea, .gr-review-card__comment-text')) continue;
      const hidden = el.querySelector('[aria-hidden="true"]');
      for (const raw of [hidden?.textContent, el.textContent, el.getAttribute('aria-label')]) {
        const score = parseScoreText(raw);
        if (score !== null) return score;
      }
    }
  }
  return null;
}

function isTranslateButtonVisible(card: Element): boolean {
  return isVisible(card.querySelector(`${TRANSLATE_WRAPPER_SEL} button[data-test-id="review-translate-btn"]`));
}

function clickShowOriginal(card: Element): boolean {
  const done = card.querySelector<HTMLElement>(
    `${TRANSLATE_WRAPPER_SEL}[data-test-id="translation-done"] button[title="Original anzeigen"]`,
  );
  if (done) {
    done.click();
    return true;
  }
  for (const btn of card.querySelectorAll<HTMLElement>(`${TRANSLATE_WRAPPER_SEL} button`)) {
    const label = `${btn.textContent || ''} ${btn.getAttribute('title') || ''}`;
    if (/original\s*anzeigen|show\s*original|view\s*original/i.test(label)) {
      btn.click();
      return true;
    }
  }
  return false;
}

function clickTranslateAgain(card: Element): void {
  const wrapper = card.querySelector(TRANSLATE_WRAPPER_SEL);
  if (!wrapper) return;
  for (const btn of wrapper.querySelectorAll<HTMLElement>('button, [role="button"], a.bui-link')) {
    const label = `${btn.textContent || ''} ${btn.getAttribute('title') || ''}`;
    if (/original|origineel|originaal/i.test(label)) continue;
    if (/übersetzen|translate|vertalen|traduire/i.test(label)) {
      btn.click();
      return;
    }
  }
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check: () => boolean, maxMs: number): Promise<boolean> {
  for (let waited = 0; waited < maxMs; waited += 200) {
    if (check()) return true;
    await sleep(200);
  }
  return check();
}

/** Shows the guest's original text; true when we switched (and must switch back). */
async function showOriginal(card: Element): Promise<boolean> {
  if (isTranslateButtonVisible(card)) return false;
  let switched = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!clickShowOriginal(card)) break;
    switched = true;
    if (await waitFor(() => isTranslateButtonVisible(card), 2000)) break;
  }
  if (switched) await sleep(250);
  return switched;
}

// --------------------------------------------------------------------------
// UI
// --------------------------------------------------------------------------

const STYLE = `
:host { all: initial; display: block; margin: 8px 0 4px; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 13px; line-height: 1.4; color: #1A2332; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.btn { display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 8px; background: #1A2332; color: #fff; font: 600 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding: 9px 13px; cursor: pointer; }
.btn:hover:not(:disabled) { background: #26354d; }
.btn:focus-visible { outline: 2px solid #3B6FA0; outline-offset: 2px; }
.btn:disabled { opacity: .65; cursor: default; }
.btn img { width: 16px; height: auto; filter: brightness(0) invert(1); }
.spin { width: 12px; height: 12px; border: 2px solid rgba(255,255,255,.35); border-top-color: #fff; border-radius: 50%; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.status { color: #475467; }
.status.error { color: #B42318; }
.status.done { color: #067647; }
.tr { margin-top: 10px; border: 1px solid #D0D5DD; border-left: 3px solid #3B6FA0; border-radius: 6px; background: #F8FAFC; padding: 8px 10px; max-width: 760px; }
.tr-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-bottom: 4px; font-size: 11px; font-weight: 600; color: #475467; text-transform: uppercase; letter-spacing: .02em; }
.tr-text { white-space: pre-wrap; color: #1D2939; }
.hint { display: inline-flex; align-items: center; gap: 6px; color: #667085; font-size: 12px; }
.hint img { width: 14px; height: auto; filter: brightness(0) opacity(.5); }
`;

function logoImg(): HTMLImageElement {
  const img = document.createElement('img');
  img.alt = '';
  img.src = chrome.runtime.getURL('PrizeByRadisson.png');
  return img;
}

function render(textarea: HTMLTextAreaElement, ui: Ui) {
  const m = msgs.bookingReply;
  const root = ui.root;
  root.replaceChildren();
  const style = document.createElement('style');
  style.textContent = STYLE;
  root.appendChild(style);

  if (access === 'signed-out') {
    const hint = document.createElement('span');
    hint.className = 'hint';
    hint.append(logoImg(), document.createTextNode(m.signInHint));
    root.appendChild(hint);
    return;
  }

  const row = document.createElement('div');
  row.className = 'row';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.disabled = ui.busy;
  btn.title = m.brand;
  if (ui.busy) {
    const spin = document.createElement('span');
    spin.className = 'spin';
    btn.append(spin, document.createTextNode(m.working));
  } else {
    btn.append(logoImg(), document.createTextNode(ui.draft ? m.suggestAgain : m.suggest));
  }
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void suggest(textarea, ui);
  });
  row.appendChild(btn);

  if (ui.status && !ui.busy) {
    const status = document.createElement('span');
    status.className = `status ${ui.status.kind}`;
    status.setAttribute('role', ui.status.kind === 'error' ? 'alert' : 'status');
    status.textContent = ui.status.text;
    row.appendChild(status);
  }
  root.appendChild(row);

  if (ui.draft?.replyEnglish && !ui.busy) {
    const box = document.createElement('div');
    box.className = 'tr';
    const head = document.createElement('div');
    head.className = 'tr-head';
    const title = document.createElement('span');
    title.textContent = m.translationTitle;
    head.appendChild(title);
    if (ui.draft.language) {
      const lang = document.createElement('span');
      lang.textContent = interpolate(m.language, { language: ui.draft.language });
      head.appendChild(lang);
    }
    const text = document.createElement('div');
    text.className = 'tr-text';
    text.textContent = ui.draft.replyEnglish;
    box.append(head, text);
    root.appendChild(box);
  }
}

function fillTextarea(textarea: HTMLTextAreaElement, text: string) {
  textarea.value = text;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  textarea.dispatchEvent(new Event('change', { bubbles: true }));
}

async function suggest(textarea: HTMLTextAreaElement, ui: Ui) {
  if (ui.busy) return;
  const m = msgs.bookingReply;
  if (textarea.value.trim() && !window.confirm(m.replaceConfirm)) return;

  ui.busy = true;
  ui.status = null;
  render(textarea, ui);

  const card = textarea.closest(CARD_SEL);
  let switched = false;
  const finish = (status: Ui['status']) => {
    ui.status = status;
  };
  try {
    if (card) switched = await showOriginal(card);
    const review = card ? readReviewFromCard(card) : '';
    if (!review) return finish({ text: m.noReview, kind: 'error' });
    if (review.length > MAX_REVIEW_CHARS) return finish({ text: m.tooLong, kind: 'error' });
    const score = card ? readScoreFromCard(card) : null;

    let res: ReviewReplyDraftResult | undefined;
    try {
      res = (await chrome.runtime.sendMessage({ type: PANEL_MESSAGE.reviewReplyDraft, review, score })) as
        | ReviewReplyDraftResult
        | undefined;
    } catch {
      return finish({ text: m.reloadPage, kind: 'error' });
    }
    if (!res) return finish({ text: m.failed, kind: 'error' });
    if (!res.ok) return finish({ text: res.error || m.failed, kind: 'error' });

    // Booking may have re-rendered the card meanwhile: write into the field that is there now.
    const target = textarea.isConnected ? textarea : card?.querySelector<HTMLTextAreaElement>('textarea');
    if (!target) return finish({ text: m.failed, kind: 'error' });
    fillTextarea(target, res.reply);
    ui.draft = { language: res.language, replyEnglish: res.replyEnglish };
    // Showing the score lets the person see that it was read (and which one).
    finish({ text: score === null ? m.done : interpolate(m.doneWithScore, { score: String(score) }), kind: 'done' });
  } finally {
    if (switched && card) clickTranslateAgain(card);
    ui.busy = false;
    render(textarea, ui);
  }
}

// --------------------------------------------------------------------------
// Scanning the page
// --------------------------------------------------------------------------

function removeAllHosts() {
  for (const host of document.querySelectorAll(`[${HOST_ATTR}]`)) host.remove();
}

function ensureUi(textarea: HTMLTextAreaElement) {
  let ui = uiByTextarea.get(textarea);
  if (ui?.host.isConnected) return;
  const host = ui?.host ?? document.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  if (!ui) {
    ui = { host, root: host.attachShadow({ mode: 'open' }), busy: false, status: null, draft: null };
    uiByTextarea.set(textarea, ui);
  }
  textarea.insertAdjacentElement('afterend', host);
  render(textarea, ui);
}

function scan() {
  if (access !== 'allowed' && access !== 'signed-out') {
    removeAllHosts();
    return;
  }
  for (const textarea of document.querySelectorAll<HTMLTextAreaElement>(TEXTAREA_SEL)) {
    if (textarea.offsetParent === null) continue;
    ensureUi(textarea);
  }
}

function rerenderAll() {
  for (const textarea of document.querySelectorAll<HTMLTextAreaElement>(TEXTAREA_SEL)) {
    const ui = uiByTextarea.get(textarea);
    if (ui?.host.isConnected) render(textarea, ui);
  }
}

let scanTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleScan() {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    scanTimer = null;
    scan();
  }, 300);
}

async function refreshAccess() {
  let next: AccessState;
  try {
    const res = (await chrome.runtime.sendMessage({ type: PANEL_MESSAGE.reviewReplyAccess })) as ReviewReplyAccess | undefined;
    next = res?.state ?? 'error';
  } catch {
    next = 'error';
  }
  accessCheckedAt = Date.now();
  const changed = next !== access;
  access = next;
  if (changed) {
    removeAllHosts();
    scan();
  }
  // API not reachable: try again later instead of showing a button that cannot work.
  if (access === 'error') setTimeout(() => void refreshAccess(), 30_000);
}

/** For a local test page; in the extension only admin.booking.com counts. */
export function startBookingReviewReplyWatcher(options: { anyHost?: boolean } = {}) {
  if (!options.anyHost && window.location.hostname !== 'admin.booking.com') return;

  void loadExtensionLocale().then((l) => {
    msgs = getMessages(l);
    rerenderAll();
  });
  watchExtensionLocale((l) => {
    msgs = getMessages(l);
    rerenderAll();
  });

  void refreshAccess();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORAGE_KEYS.accessToken] || changes[STORAGE_KEYS.apiBase]) {
      // Let the background drop its cached answer first.
      setTimeout(() => void refreshAccess(), 300);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - accessCheckedAt > 60_000) void refreshAccess();
  });

  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
  scheduleScan();
}
