/**
 * Reading one review card on admin.booking.com: the review text, the guest's
 * overall score and the category scores. No chrome.* and no imports, so
 * test/booking-review-card.test.mjs can run it on a plain page.
 *
 * Reading the text is ported from the standalone «Booking Review Writer»
 * extension (v1.1.18).
 */

export const CARD_SEL = '.gr-review-card';
export const TRANSLATE_WRAPPER_SEL = '.gr-review-card__translate-wrapper';
/** Marks in the review text; the system prompt explains them. */
export const POSITIVE_MARK = '[+]';
export const NEGATIVE_MARK = '[−]';
/** Same limit as the API. */
export const MAX_CATEGORIES = 12;
const MAX_CATEGORY_NAME_CHARS = 60;

export type CategoryScore = { name: string; score: number };

export function isVisible(node: Element | null): boolean {
  if (!node || !(node instanceof HTMLElement)) return false;
  const r = node.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return false;
  const style = getComputedStyle(node);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function insideTranslateWrapper(node: Element): boolean {
  return Boolean(node.closest(TRANSLATE_WRAPPER_SEL));
}

/** False when el belongs to another review card nested inside this one. */
function belongsToCard(card: Element, el: Element): boolean {
  const owner = el.closest(CARD_SEL);
  return !owner || owner === card || !card.contains(owner);
}

// --------------------------------------------------------------------------
// Text
// --------------------------------------------------------------------------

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
    if (insideTranslateWrapper(el) || !belongsToCard(card, el)) continue;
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
    if (isVisible(node) && !insideTranslateWrapper(node) && belongsToCard(card, node)) {
      const t = (node.textContent || '').trim();
      if (t) parts.push(t);
      break;
    }
  }
  for (const node of card.querySelectorAll('.gr-review-card__comment-text')) {
    if (!isVisible(node) || insideTranslateWrapper(node) || !belongsToCard(card, node)) continue;
    const t = (node.textContent || '').trim();
    if (!t) continue;
    if (node.closest('[data-test-id="negative-text"]')) parts.push(`${NEGATIVE_MARK} ${t}`);
    else if (node.closest('[data-test-id="positive-text"]')) parts.push(`${POSITIVE_MARK} ${t}`);
    else parts.push(t);
  }
  const combined = parts.join('\n\n').trim();
  return combined.length >= 10 ? sanitizeReviewText(combined) : '';
}

// --------------------------------------------------------------------------
// Scores
// --------------------------------------------------------------------------

/**
 * A score as text: "9", "9.0", "9,0", "9/10", "Scored 9 out of 10", or the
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

/**
 * Where the overall score sits, most exact first. On the extranet it is the
 * badge in the card header:
 *   <div class="gr-review-score__badge bui-review-score" data-test-id="review-badge">
 *     <div aria-label="9.0" role="link" class="bui-review-score__badge"> 9.0 </div> …
 * The last two are the guest-facing booking.com markup.
 */
const OVERALL_SCORE_SELECTORS = [
  '.bui-review-score__badge',
  '[data-test-id="review-badge"]',
  '.gr-review-score__badge',
  '[data-test-id="review-score"]',
  '[data-testid="review-score"]',
];

/**
 * The category bars («Staff 10», «Location 5») also have "score" in their
 * classes and test ids. They are never the overall score: reading them made a
 * 9.0 review look like a 10.
 */
const CATEGORY_AREA_SEL = '.bui-score-bar, .bui-score-bar__item, [data-test-id="score-display"], [data-test-id="score-title"]';

/**
 * The guest's overall score (1–10) from this card's header badge, or null.
 * Only a hint for the tone of the reply: without it the suggestion works as
 * before, so no guessing from other numbers on the card.
 */
export function readScoreFromCard(card: Element): number | null {
  for (const sel of OVERALL_SCORE_SELECTORS) {
    for (const el of card.querySelectorAll(sel)) {
      if (!belongsToCard(card, el)) continue;
      if (el.closest(CATEGORY_AREA_SEL) || el.closest('textarea, .gr-review-card__comment-text')) continue;
      const hidden = el.querySelector('[aria-hidden="true"]');
      for (const raw of [el.getAttribute('aria-label'), hidden?.textContent, el.textContent]) {
        const score = parseScoreText(raw);
        if (score !== null) return score;
      }
    }
  }
  return null;
}

/**
 * The category scores under «Basic categories», as Booking names them
 * («Staff», «Location» …):
 *   <div class="bui-score-bar__item">
 *     <h2 data-test-id="score-title" class="bui-score-bar__title"><span>Staff</span></h2>
 *     <span data-test-id="score-display" class="bui-score-bar__score">10</span>
 *     … <span data-value="100" class="bui-score-bar__value"></span>
 */
export function readCategoryScoresFromCard(card: Element): CategoryScore[] {
  const out: CategoryScore[] = [];
  const seen = new Set<string>();
  for (const item of card.querySelectorAll('.bui-score-bar__item')) {
    if (!belongsToCard(card, item)) continue;
    const title = item.querySelector('[data-test-id="score-title"], .bui-score-bar__title');
    const name = (title?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CATEGORY_NAME_CHARS);
    if (!name || seen.has(name.toLowerCase())) continue;
    let score = parseScoreText(item.querySelector('[data-test-id="score-display"], .bui-score-bar__score')?.textContent);
    if (score === null) {
      // The bar itself: data-value="50" is 5 of 10.
      const value = Number(item.querySelector('[data-value]')?.getAttribute('data-value'));
      if (Number.isFinite(value) && value >= 10 && value <= 100) score = Math.round(value) / 10;
    }
    if (score === null) continue;
    seen.add(name.toLowerCase());
    out.push({ name, score });
    if (out.length >= MAX_CATEGORIES) break;
  }
  return out;
}

/** Score as Booking shows it on the badge: "9.0", "7.5". */
export function formatScore(score: number): string {
  return score.toFixed(1);
}
