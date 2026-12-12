/**
 * Day boundaries and times in the hotel's time zone, whatever time zone the
 * browser is set to. Days are written as "YYYY-MM-DD".
 */
const TZ = 'Europe/Zurich';

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function zurichParts(t: number) {
  const parts: Record<string, string> = {};
  for (const p of partsFormat.formatToParts(new Date(t))) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** How far Zurich time is ahead of UTC at instant t (1 or 2 hours). */
function offsetMs(t: number): number {
  const p = zurichParts(t);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(t / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The Zurich calendar day of an instant (default: now). */
export function zurichDay(at: Date | string = new Date()): string {
  const p = zurichParts(new Date(at).getTime());
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10);
}

/** Midnight in Zurich at the start of the day. */
export function zurichDayStart(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const utcMidnight = Date.UTC(y!, m! - 1, d!);
  // Clocks change at 02:00/03:00, so the offset found near midnight is the right one.
  let t = utcMidnight - offsetMs(utcMidnight);
  t = utcMidnight - offsetMs(t);
  return new Date(t);
}

/** Last millisecond of the day in Zurich. */
export function zurichDayEnd(day: string): Date {
  return new Date(zurichDayStart(addDays(day, 1)).getTime() - 1);
}

/** "Heute", "Gestern" or e.g. "Mittwoch, 9. Dezember" (with the year when it is not this year). */
export function dayHeading(day: string, today = zurichDay()): string {
  const noon = new Date(zurichDayStart(day).getTime() + 12 * 3600_000);
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  const long = noon.toLocaleDateString('de-CH', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  if (day === today) return `Heute · ${long}`;
  if (day === addDays(today, -1)) return `Gestern · ${long}`;
  return long;
}

/** "09:42" (with the date when it is not today). */
export function clock(iso: string, today = zurichDay()): string {
  const d = new Date(iso);
  const sameDay = zurichDay(d) === today;
  return d.toLocaleString('de-CH', {
    timeZone: TZ,
    ...(sameDay ? {} : { day: '2-digit', month: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "12.12.2026, 09:42". */
export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('de-CH', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "gerade eben", "vor 12 Min.", "um 09:42" or "am 03.12., 09:42". */
export function lastSeen(iso: string, now: number = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  const today = zurichDay(new Date(now));
  return zurichDay(iso) === today ? `um ${clock(iso, today)}` : `am ${clock(iso, today)}`;
}
