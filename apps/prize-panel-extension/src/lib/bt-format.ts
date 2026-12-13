/**
 * Short date texts for BernTicket in the panel and in EMMA:
 * "15.12.", "13.–15. Dez.", "heute 09:12".
 */

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;

function utcDay(iso: string | null | undefined): Date | null {
  const m = ISO_DAY.exec(iso ?? '');
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/** "15.12." (de) / "12/15" (en) – day and month only. */
export function btDayMonth(iso: string | null | undefined, intl: string): string {
  const d = utcDay(iso);
  if (!d) return '–';
  return d.toLocaleDateString(intl, { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

/** "13.–15. Dez." when both days share a month, else "30. Nov. – 2. Dez.". */
export function btDateRange(from: string | null | undefined, to: string | null | undefined, intl: string): string {
  const a = utcDay(from);
  const b = utcDay(to);
  if (!a || !b) return '–';
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', timeZone: 'UTC' };
  if (a.getUTCFullYear() !== b.getUTCFullYear()) {
    const withYear: Intl.DateTimeFormatOptions = { ...opts, year: 'numeric' };
    return `${a.toLocaleDateString(intl, withYear)} – ${b.toLocaleDateString(intl, withYear)}`;
  }
  try {
    // formatRange gives "13.–15. Dez." / "Dec 13 – 15" in the locale's own order.
    return new Intl.DateTimeFormat(intl, opts).formatRange(a, b);
  } catch {
    return `${a.toLocaleDateString(intl, opts)} – ${b.toLocaleDateString(intl, opts)}`;
  }
}

/** Nights between two YYYY-MM-DD days, or null when one is missing. */
export function btNights(from: string | null | undefined, to: string | null | undefined): number | null {
  const a = utcDay(from);
  const b = utcDay(to);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** "heute 09:12", "gestern 18:40" or "11.12. 08:05" for a timestamp. */
export function btWhen(
  isoTime: string | null | undefined,
  intl: string,
  words: { today: string; yesterday: string },
): string {
  if (!isoTime) return '–';
  const d = new Date(isoTime);
  if (Number.isNaN(d.getTime())) return '–';
  const time = d.toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (localDayKey(d) === localDayKey(now)) return `${words.today} ${time}`;
  if (localDayKey(d) === localDayKey(yesterday)) return `${words.yesterday} ${time}`;
  const day = d.toLocaleDateString(intl, { day: '2-digit', month: '2-digit' });
  return `${day} ${time}`;
}

/** "Lena B." from "Lena Brunner"; the whole name when it is one word. */
export function btShortName(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '–';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}
