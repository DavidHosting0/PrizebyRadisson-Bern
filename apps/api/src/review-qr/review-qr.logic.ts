import type { ReviewQrCounts, ReviewQrEventKind, ReviewQrSettings } from '@housekeeping/shared';
import { DEFAULT_REVIEW_QR_SETTINGS, REVIEW_QR_SLUG_PATTERN } from '@housekeeping/shared';
import { addDays, periodStart } from '../review-analyzer/review-timeline.logic';

export const EMPTY_COUNTS: ReviewQrCounts = { scans: 0, bookingClicks: 0, googleClicks: 0, contactClicks: 0 };

const COUNT_FIELD: Record<ReviewQrEventKind, keyof ReviewQrCounts> = {
  SCAN: 'scans',
  BOOKING_CLICK: 'bookingClicks',
  GOOGLE_CLICK: 'googleClicks',
  CONTACT_CLICK: 'contactClicks',
};

export function addCount(counts: ReviewQrCounts, kind: ReviewQrEventKind, n = 1): ReviewQrCounts {
  return { ...counts, [COUNT_FIELD[kind]]: counts[COUNT_FIELD[kind]] + n };
}

/** Scans and Booking clicks per week (Monday), including weeks without any. */
export function eventsPerWeek(
  events: ReadonlyArray<{ kind: ReviewQrEventKind; day: string }>,
  from: string,
  to: string,
): Array<{ start: string; scans: number; bookingClicks: number }> {
  const weeks = new Map<string, { start: string; scans: number; bookingClicks: number }>();
  for (let start = periodStart(from, 'week'); start <= to; start = addDays(start, 7)) {
    weeks.set(start, { start, scans: 0, bookingClicks: 0 });
  }
  for (const e of events) {
    const week = weeks.get(periodStart(e.day, 'week'));
    if (!week) continue;
    if (e.kind === 'SCAN') week.scans++;
    if (e.kind === 'BOOKING_CLICK') week.bookingClicks++;
  }
  return [...weeks.values()];
}

/** Letters and digits that cannot be mixed up on paper (no 0/o, 1/l/i). */
const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function randomSlug(random: () => number = Math.random, length = 5): string {
  return Array.from({ length }, () => SLUG_ALPHABET[Math.floor(random() * SLUG_ALPHABET.length)]).join('');
}

export function isSlug(value: string): boolean {
  return REVIEW_QR_SLUG_PATTERN.test(value);
}

/** https address without a trailing slash, or null. */
export function cleanHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function qrUrl(settings: Pick<ReviewQrSettings, 'publicBaseUrl'>, slug: string): string {
  return `${settings.publicBaseUrl}/q/${slug}`;
}

/** Stored settings over the defaults; anything broken falls back, so a printed code never leads nowhere. */
export function parseQrSettings(raw: unknown): ReviewQrSettings {
  const d = DEFAULT_REVIEW_QR_SETTINGS;
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (key: keyof ReviewQrSettings) => (typeof o[key] === 'string' ? (o[key] as string).trim() : null);
  return {
    publicBaseUrl: cleanHttpsUrl(str('publicBaseUrl') ?? '') ?? d.publicBaseUrl,
    bookingReviewUrl: cleanHttpsUrl(str('bookingReviewUrl') ?? '') ?? d.bookingReviewUrl,
    googleReviewUrl: cleanHttpsUrl(str('googleReviewUrl') ?? '') ?? '',
    contactEmail: str('contactEmail') || d.contactEmail,
    voucherOfferDe: str('voucherOfferDe') || d.voucherOfferDe,
    voucherOfferEn: str('voucherOfferEn') || d.voucherOfferEn,
  };
}

/**
 * Upper limit of counted events per address and time window. It only stops scripts: the
 * hotel Wi-Fi shares one address, so the limit is far above what guests can reach.
 * Addresses stay in memory and are never stored.
 */
export class EventLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly max = 200,
    private readonly windowMs = 10 * 60_000,
  ) {}

  allow(address: string, now = Date.now()): boolean {
    if (this.hits.size > 5000) {
      for (const [key, hit] of this.hits) if (hit.resetAt <= now) this.hits.delete(key);
    }
    const hit = this.hits.get(address);
    if (!hit || hit.resetAt <= now) {
      this.hits.set(address, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    hit.count++;
    return hit.count <= this.max;
  }
}
