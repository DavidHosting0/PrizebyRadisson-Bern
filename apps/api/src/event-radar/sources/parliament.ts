import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchJson, fetchText } from '../parsers/http';
import { parseGermanDateRange } from '../parsers/german-dates';
import { zurichDateKey } from '../event-radar-time';
import { allDaySpan, htmlToLines } from './common';

const PAGE = 'https://www.parlament.ch/de/ratsbetrieb/sessionen/sessionsdaten';
const ODATA = 'https://ws.parlament.ch/odata.svc/Session';

const SEASON_NAME: Record<string, string> = {
  frühjahr: 'Frühjahrssession',
  sommer: 'Sommersession',
  herbst: 'Herbstsession',
  winter: 'Wintersession',
};

type SessionRow = { start: string; end: string; name: string; special: boolean };

/**
 * Session dates from the parlament.ch page ("Sessionsdaten 2027" blocks). Exported for tests.
 */
export function parseSessionPage(html: string): SessionRow[] {
  const lines = htmlToLines(html);
  const out: SessionRow[] = [];
  let year: number | null = null;
  let section: 'ordinary' | 'special' | null = null;
  for (const line of lines) {
    const yearHead = /^Sessionsdaten\s+(\d{4})/i.exec(line);
    if (yearHead) {
      year = Number(yearHead[1]);
      section = null;
      continue;
    }
    if (!year) continue;
    if (/^ORDENTLICHE SESSIONEN/i.test(line)) {
      section = 'ordinary';
      continue;
    }
    if (/^SONDERSESSION/i.test(line)) {
      section = 'special';
      continue;
    }
    // Any other all-caps heading ends the session lists.
    if (/^[A-ZÄÖÜ][A-ZÄÖÜ\s/().-]{5,}$/.test(line)) {
      section = null;
      continue;
    }
    if (section === 'ordinary') {
      const m = /^(Frühjahr|Sommer|Herbst|Winter)\s*:?\s*(.+)$/i.exec(line);
      if (!m) continue;
      const range = parseGermanDateRange(m[2], year);
      if (range) out.push({ ...range, name: `${SEASON_NAME[m[1].toLowerCase()]} ${year}`, special: false });
    } else if (section === 'special') {
      const range = parseGermanDateRange(line, year);
      if (range) out.push({ ...range, name: `Sondersession ${year}`, special: true });
      section = null;
    }
  }
  return out;
}

type ODataSession = { ID: number; SessionName: string; StartDate: string; EndDate: string; TypeName?: string };

function odataDate(raw: string): Date | null {
  const m = /\/Date\((\d+)\)\//.exec(raw);
  return m ? new Date(Number(m[1])) : null;
}

export const parliamentSource: RadarSourceAdapter = {
  id: 'parliament',
  name: 'Parlament: Sessionen',
  city: 'BERN',
  homepage: PAGE,
  priority: 1,
  async fetch(now) {
    const byStart = new Map<string, RawRadarEvent>();
    const description =
      'Session der Bundesversammlung im Bundeshaus Bern: Ratsmitglieder, Verwaltung, Lobby und Medien in der Stadt.';

    const html = await fetchText(PAGE);
    for (const s of parseSessionPage(html)) {
      const span = allDaySpan(s);
      if (!span) continue;
      byStart.set(s.start, {
        externalId: `session-${s.start}`,
        title: s.name,
        description,
        venue: 'Bundeshaus',
        city: 'BERN',
        ...span,
        category: 'POLITICS',
        sizeHint: s.special ? 'L' : 'XL',
        url: PAGE,
      });
    }

    // The OData service knows the running session exactly, also when the page lags behind.
    try {
      const filter = `Language eq 'DE' and EndDate ge datetime'${zurichDateKey(now)}T00:00:00'`;
      const data = await fetchJson<{ d: ODataSession[] | { results: ODataSession[] } }>(
        `${ODATA}?$filter=${encodeURIComponent(filter)}&$orderby=StartDate&$format=json`,
      );
      const rows = Array.isArray(data.d) ? data.d : data.d.results;
      for (const row of rows) {
        const start = odataDate(row.StartDate);
        const end = odataDate(row.EndDate);
        if (!start || !end) continue;
        const range = { start: zurichDateKey(start), end: zurichDateKey(end) };
        if (byStart.has(range.start)) continue;
        const span = allDaySpan(range);
        if (!span) continue;
        byStart.set(range.start, {
          externalId: `session-${range.start}`,
          title: row.SessionName,
          description,
          venue: 'Bundeshaus',
          city: 'BERN',
          ...span,
          category: 'POLITICS',
          sizeHint: /sonder/i.test(row.SessionName) ? 'L' : 'XL',
          url: PAGE,
        });
      }
    } catch {
      // The page alone is enough.
    }
    return [...byStart.values()];
  },
};
