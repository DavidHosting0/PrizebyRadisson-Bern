import { zurichDayEnd, zurichDayStart } from '../event-radar-time';
import { decodeHtmlEntities, stripHtml } from '../parsers/jsonld';
import type { DateKeyRange } from '../parsers/german-dates';

/** Visible text of an HTML fragment as trimmed, non-empty lines. */
export function htmlToLines(html: string): string[] {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
      .replace(/<(br|\/p|\/li|\/tr|\/td|\/th|\/h\d|\/div)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[​­]/g, '')
    .split('\n')
    .map((l) => l.replace(/[\s ]+/g, ' ').trim())
    .filter(Boolean);
}

/** Text pieces between tags, in order. */
export function htmlTokens(html: string): string[] {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .split(/<[^>]+>/)
    .map((s) => decodeHtmlEntities(s).replace(/[\s ]+/g, ' ').trim())
    .filter(Boolean);
}

export function textOf(html: string | undefined | null): string {
  return html ? stripHtml(html) : '';
}

/** All-day span covering whole Zurich days. */
export function allDaySpan(range: DateKeyRange): { startsAt: Date; endsAt: Date; allDay: true } | null {
  const startsAt = zurichDayStart(range.start);
  const endsAt = zurichDayEnd(range.end);
  return startsAt && endsAt ? { startsAt, endsAt, allDay: true } : null;
}

/** "330'000", "2’200", "1 100" → number. */
export function parseVisitors(text: string | undefined | null): number | null {
  if (!text) return null;
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function absoluteUrl(href: string | null | undefined, base: string): string | null {
  if (!href) return null;
  try {
    return new URL(decodeHtmlEntities(href), base).toString();
  } catch {
    return null;
  }
}

export function currentYear(now: Date): number {
  return Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Zurich', year: 'numeric' }).format(now));
}
