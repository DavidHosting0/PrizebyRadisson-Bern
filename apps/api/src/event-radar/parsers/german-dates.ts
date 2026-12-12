/** Parses German date texts such as "11. – 13. Februar 2027" or "30. April bis 9. Mai 2027". */

const MONTHS: Record<string, number> = {
  januar: 1,
  jan: 1,
  februar: 2,
  feb: 2,
  märz: 3,
  maerz: 3,
  mär: 3,
  april: 4,
  apr: 4,
  mai: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  dezember: 12,
  dez: 12,
};

const MONTH_RE = '(januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|mär|apr|jun|jul|aug|sept|sep|okt|nov|dez)\\.?';

export type DateKeyRange = { start: string; end: string };

function key(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function valid(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function normalizeDateText(text: string): string {
  return text
    .replace(/[​­]/g, '')
    .replace(/ /g, ' ')
    .replace(/\s*(?:–|—|-|bis)\s*/gi, ' – ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * First date or date range in the text. A missing year is taken from the end date, else
 * `fallbackYear`. Month-only texts ("August 2027", "Frühling") give null.
 */
export function parseGermanDateRange(text: string, fallbackYear: number): DateKeyRange | null {
  const t = normalizeDateText(text);

  const range = new RegExp(
    `(\\d{1,2})\\.?\\s*(?:${MONTH_RE})?\\s*(\\d{4})?\\s*–\\s*(\\d{1,2})\\.\\s*${MONTH_RE}\\s*(\\d{4})?`,
  ).exec(t);
  if (range) {
    const [, d1s, m1s, y1s, d2s, m2s, y2s] = range;
    const m2 = MONTHS[m2s];
    const m1 = m1s ? MONTHS[m1s] : m2;
    const y2 = y2s ? Number(y2s) : y1s ? Number(y1s) : fallbackYear;
    let y1 = y1s ? Number(y1s) : y2;
    if (!y1s && m1 > m2) y1 = y2 - 1; // "28. Dezember – 3. Januar 2027"
    const d1 = Number(d1s);
    const d2 = Number(d2s);
    if (valid(y1, m1, d1) && valid(y2, m2, d2)) {
      const start = key(y1, m1, d1);
      const end = key(y2, m2, d2);
      if (end >= start) return { start, end };
    }
  }

  const single = new RegExp(`(\\d{1,2})\\.\\s*${MONTH_RE}\\s*(\\d{4})?`).exec(t);
  if (single) {
    const [, ds, ms, ys] = single;
    const y = ys ? Number(ys) : fallbackYear;
    const m = MONTHS[ms];
    const d = Number(ds);
    if (valid(y, m, d)) return { start: key(y, m, d), end: key(y, m, d) };
  }

  const numeric = /(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s*–\s*(\d{1,2})\.(\d{1,2})\.(\d{4}))?/.exec(t);
  if (numeric) {
    const [, d1, m1, y1, d2, m2, y2] = numeric;
    if (!valid(Number(y1), Number(m1), Number(d1))) return null;
    const start = key(Number(y1), Number(m1), Number(d1));
    if (d2 && valid(Number(y2), Number(m2), Number(d2))) {
      const end = key(Number(y2), Number(m2), Number(d2));
      return end >= start ? { start, end } : { start, end: start };
    }
    return { start, end: start };
  }
  return null;
}

/** The n-th weekday (0 = Sunday) of a month, e.g. the 4th Monday of November. */
export function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  return key(year, month, day);
}
