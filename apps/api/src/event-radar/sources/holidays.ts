import type { EventRadarCity } from '@housekeeping/shared';
import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchJson, fetchText } from '../parsers/http';
import { parseIcs } from '../parsers/ics';
import { zurichDateKey } from '../event-radar-time';
import { absoluteUrl, allDaySpan } from './common';

const OPEN_HOLIDAYS = 'https://openholidaysapi.org';
const DAY_MS = 86_400_000;

type OpenHoliday = {
  id: string;
  startDate: string;
  endDate: string;
  name: Array<{ language: string; text: string }>;
  nationwide: boolean;
  subdivisions?: Array<{ code: string }>;
  groups?: Array<{ code: string }>;
};

function window(now: Date): { from: string; to: string } {
  return { from: zurichDateKey(now), to: zurichDateKey(new Date(now.getTime() + 540 * DAY_MS)) };
}

function holidayName(h: OpenHoliday): string {
  return (h.name.find((n) => n.language === 'DE') ?? h.name[0])?.text ?? 'Feiertag';
}

async function openHolidays(kind: 'PublicHolidays' | 'SchoolHolidays', subdivision: string, now: Date) {
  const w = window(now);
  const url =
    `${OPEN_HOLIDAYS}/${kind}?countryIsoCode=CH&subdivisionCode=${subdivision}` +
    `&languageIsoCode=DE&validFrom=${w.from}&validTo=${w.to}`;
  return fetchJson<OpenHoliday[]>(url);
}

/** Public holidays for Bern (canton) and Fribourg (city). Nationwide days are shown once, as "Schweiz". */
export function toPublicHolidays(be: OpenHoliday[], fr: OpenHoliday[]): RawRadarEvent[] {
  const out = new Map<string, RawRadarEvent>();
  const add = (h: OpenHoliday, city: EventRadarCity, venue: string) => {
    const name = holidayName(h);
    const where: EventRadarCity = h.nationwide ? 'CH' : city;
    const key = `${where}|${h.startDate}|${name}`;
    const span = allDaySpan({ start: h.startDate, end: h.endDate });
    if (out.has(key) || !span) return;
    out.set(key, {
      externalId: `holiday-${where}-${h.startDate}-${name}`.toLowerCase().replace(/\s+/g, '-'),
      title: name,
      description: h.nationwide ? 'Feiertag in der ganzen Schweiz.' : `Feiertag: ${venue}.`,
      venue: h.nationwide ? 'Schweiz' : venue,
      city: where,
      ...span,
      category: 'HOLIDAY',
      url: 'https://www.openholidaysapi.org/',
    });
  };
  be.forEach((h) => add(h, 'BERN', 'Kanton Bern'));
  fr.forEach((h) => add(h, 'FRIBOURG', 'Stadt Freiburg'));
  return [...out.values()];
}

export const publicHolidaysSource: RadarSourceAdapter = {
  id: 'public-holidays',
  name: 'Feiertage Bern und Freiburg',
  city: 'CH',
  homepage: 'https://www.openholidaysapi.org/',
  priority: 1,
  async fetch(now) {
    const [be, fr] = await Promise.all([
      openHolidays('PublicHolidays', 'CH-BE', now),
      // City code: the canton list also holds holidays of single districts only.
      openHolidays('PublicHolidays', 'CH-FR-SA-FR', now),
    ]);
    return toPublicHolidays(be, fr);
  },
};

/** School holidays canton Bern (German-speaking schools, group CH-BE-VS). */
export function toBernSchoolHolidays(rows: OpenHoliday[]): RawRadarEvent[] {
  const out = new Map<string, RawRadarEvent>();
  for (const h of rows) {
    const groups = (h.groups ?? []).map((g) => g.code);
    if (groups.length > 0 && !groups.includes('CH-BE-VS')) continue;
    const name = holidayName(h);
    const span = allDaySpan({ start: h.startDate, end: h.endDate });
    if (!span || out.has(h.startDate)) continue;
    out.set(h.startDate, {
      externalId: `school-be-${h.startDate}`,
      title: `Schulferien BE: ${name}`,
      description: 'Schulferien im Kanton Bern (Volksschule).',
      venue: 'Kanton Bern',
      city: 'BERN',
      ...span,
      category: 'SCHOOL_HOLIDAY',
      url: 'https://www.openholidaysapi.org/',
    });
  }
  return [...out.values()];
}

export const bernSchoolHolidaysSource: RadarSourceAdapter = {
  id: 'school-holidays-be',
  name: 'Schulferien Kanton Bern',
  city: 'BERN',
  homepage: 'https://www.openholidaysapi.org/',
  priority: 1,
  async fetch(now) {
    return toBernSchoolHolidays(await openHolidays('SchoolHolidays', 'CH-BE', now));
  },
};

/** School holidays canton Fribourg: the canton publishes one ICS file per school year. */
const FR_PAGE = 'https://www.fr.ch/dfac/vacances-scolaires';

export function fribourgCalendarLinks(html: string): string[] {
  const links: string[] = [];
  const re = /<a[^>]*href="([^"]*\/document\/\d+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = m[2].replace(/<[^>]+>/g, ' ');
    // "Calendrier majoritaire" = the French- and German-speaking majority; Murten and Kerzers differ.
    if (/ics/i.test(text) && /majoritaire/i.test(text)) {
      const url = absoluteUrl(m[1], FR_PAGE);
      if (url && !links.includes(url)) links.push(url);
    }
  }
  return links;
}

export function toFribourgSchoolHolidays(ics: string): RawRadarEvent[] {
  return parseIcs(ics)
    .filter((ev) => /^vacances/i.test(ev.summary))
    .map((ev) => {
      const span = allDaySpan({ start: zurichDateKey(ev.start), end: zurichDateKey(ev.end) })!;
      return {
        externalId: `school-fr-${zurichDateKey(ev.start)}`,
        title: `Schulferien FR: ${ev.summary}`,
        description: 'Schulferien im Kanton Freiburg (Calendrier majoritaire).',
        venue: 'Kanton Freiburg',
        city: 'FRIBOURG' as const,
        ...span,
        category: 'SCHOOL_HOLIDAY' as const,
        url: FR_PAGE,
      };
    });
}

export const fribourgSchoolHolidaysSource: RadarSourceAdapter = {
  id: 'school-holidays-fr',
  name: 'Schulferien Kanton Freiburg',
  city: 'FRIBOURG',
  homepage: FR_PAGE,
  priority: 1,
  async fetch() {
    const links = fribourgCalendarLinks(await fetchText(FR_PAGE));
    if (links.length === 0) throw new Error('Keine Ferien-Kalender (ICS) auf fr.ch gefunden');
    const out: RawRadarEvent[] = [];
    for (const link of links.slice(0, 3)) {
      out.push(...toFribourgSchoolHolidays(await fetchText(link, 'text/calendar,*/*')));
    }
    return out;
  },
};
