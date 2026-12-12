/** Time helpers: every calendar date in the Event-Radar is a Europe/Zurich date. */

const ZURICH = 'Europe/Zurich';

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZURICH,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function zurichParts(date: Date) {
  const out: Record<string, number> = {};
  for (const p of partsFormatter.formatToParts(date)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** Offset of Zurich from UTC at `date`, in minutes (60 in winter, 120 in summer). */
function zurichOffsetMinutes(date: Date): number {
  const p = zurichParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - date.getTime()) / 60_000);
}

/** Wall-clock time in Zurich → the matching instant. */
export function zurichLocalToDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let offset = zurichOffsetMinutes(new Date(guess));
  let result = guess - offset * 60_000;
  const again = zurichOffsetMinutes(new Date(result));
  if (again !== offset) {
    offset = again;
    result = guess - offset * 60_000;
  }
  return new Date(result);
}

/** "YYYY-MM-DD" of the instant in Zurich. */
export function zurichDateKey(date: Date): string {
  const p = zurichParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Parses "YYYY-MM-DD" (anything after it is ignored). */
export function parseDateKey(key: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Start of a Zurich calendar day. */
export function zurichDayStart(key: string): Date | null {
  const d = parseDateKey(key);
  return d ? zurichLocalToDate(d.year, d.month, d.day) : null;
}

/** Last millisecond of a Zurich calendar day. */
export function zurichDayEnd(key: string): Date | null {
  const d = parseDateKey(key);
  if (!d) return null;
  const next = zurichLocalToDate(d.year, d.month, d.day + 1);
  return new Date(next.getTime() - 1);
}

/**
 * Parses an ISO-like date or date-time. A bare date gives allDay; a date-time without zone
 * is read as Zurich wall-clock time.
 */
export function parseFlexibleDate(raw: string | null | undefined): { date: Date; allDay: boolean } | null {
  if (!raw) return null;
  const text = raw.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) {
    const start = zurichDayStart(text);
    return start ? { date: start, allDay: true } : null;
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/.exec(text);
  if (local) {
    return {
      date: zurichLocalToDate(
        Number(local[1]),
        Number(local[2]),
        Number(local[3]),
        Number(local[4]),
        Number(local[5]),
        Number(local[6] ?? 0),
      ),
      allDay: false,
    };
  }
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : { date: d, allDay: false };
}
