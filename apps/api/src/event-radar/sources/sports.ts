import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchText, stableId } from '../parsers/http';
import { parseIcs, type IcsEvent } from '../parsers/ics';
import { guessCategory } from '../classify';
import { absoluteUrl, textOf } from './common';

function competition(summary: string): string | null {
  return /\(([^)]+)\)\s*$/.exec(summary)?.[1] ?? null;
}

function idOf(ev: IcsEvent, prefix: string): string {
  return ev.uid ? `${prefix}-${ev.uid}` : stableId(prefix, ev.summary, ev.start.toISOString());
}

/** BSC Young Boys: home games at Stadion Wankdorf ("YB - …"). */
const YB_ICS =
  'https://calendar.google.com/calendar/ical/fsnfah323pa6cch79425pp8ujo%40group.calendar.google.com/private-8f9335f1cf001a807d3de6bdff76c7c1/basic.ics';

export function ybHomeGames(ics: string): RawRadarEvent[] {
  return parseIcs(ics)
    .filter((ev) => /^YB\s*[-–]/.test(ev.summary))
    .map((ev) => ({
      externalId: idOf(ev, 'yb'),
      title: ev.summary.replace(/^YB\s*[-–]/, 'BSC Young Boys –').trim(),
      description: competition(ev.summary)
        ? `Heimspiel im Stadion Wankdorf (${competition(ev.summary)}).`
        : 'Heimspiel im Stadion Wankdorf.',
      venue: 'Stadion Wankdorf',
      city: 'BERN',
      startsAt: ev.start,
      endsAt: ev.end,
      allDay: ev.allDay,
      category: 'SPORT',
      // Games without a fixed kick-off are all-day entries in the club calendar.
      status: ev.status === 'CANCELLED' ? 'CANCELLED' : ev.allDay ? 'TENTATIVE' : 'CONFIRMED',
      url: 'https://www.bscyb.ch/spielplan',
    }));
}

export const ybSource: RadarSourceAdapter = {
  id: 'bsc-yb',
  name: 'BSC Young Boys: Heimspiele',
  city: 'BERN',
  homepage: 'https://www.bscyb.ch/spielplan',
  priority: 3,
  async fetch() {
    return ybHomeGames(await fetchText(YB_ICS, 'text/calendar,*/*'));
  },
};

/** SC Bern: the season file name changes, so the link is read from the schedule page. */
const SCB_PAGE = 'https://www.scb.ch/national-league/saison/spielplan/';

export function scbHomeGames(ics: string): RawRadarEvent[] {
  return parseIcs(ics)
    .filter((ev) => /^SC Bern\s*[-–]/.test(ev.summary) || /postfinance\s*arena/i.test(ev.location ?? ''))
    .filter((ev) => !/[-–]\s*SC Bern\b/.test(ev.summary))
    .map((ev) => ({
      externalId: idOf(ev, 'scb'),
      title: ev.summary.replace(/\s*\((NL|CHL|Cup)\)\s*$/i, '').trim(),
      description: competition(ev.summary)
        ? `Heimspiel in der PostFinance Arena (${competition(ev.summary)}).`
        : 'Heimspiel in der PostFinance Arena.',
      venue: 'PostFinance Arena',
      city: 'BERN',
      startsAt: ev.start,
      endsAt: ev.end,
      allDay: ev.allDay,
      category: 'SPORT',
      status: ev.status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED',
      url: SCB_PAGE,
    }));
}

export const scbSource: RadarSourceAdapter = {
  id: 'sc-bern',
  name: 'SC Bern: Heimspiele',
  city: 'BERN',
  homepage: SCB_PAGE,
  priority: 3,
  async fetch() {
    const page = await fetchText(SCB_PAGE);
    const href = /href="([^"]+\.ics)"/i.exec(page)?.[1];
    const url = absoluteUrl(href, SCB_PAGE);
    if (!url) throw new Error('Kein Spielplan-Kalender (.ics) auf der SCB-Seite gefunden');
    return scbHomeGames(await fetchText(url, 'text/calendar,*/*'));
  },
};

function cleanDescription(raw: string | null | undefined): string | null {
  const text = textOf(raw).trim();
  if (!text || /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(text)) return null;
  return text.slice(0, 600);
}

/** HC Fribourg-Gottéron: men's home games and other events in the BCF Arena. */
const GOTTERON_ICS =
  'https://calendar.google.com/calendar/ical/ad150deda4853f9186041b02f483f008e89357bc1abc64745a8db5c8b093be76%40group.calendar.google.com/public/basic.ics';

export function gotteronArenaEvents(ics: string): RawRadarEvent[] {
  return parseIcs(ics)
    .filter((ev) => /bcf\s*arena/i.test(ev.location ?? ''))
    .filter((ev) => !/^LADIES\b/i.test(ev.summary) && !/break/i.test(ev.summary))
    .map((ev) => {
      const isGame = /\bvs\.?\b/i.test(ev.summary);
      return {
        externalId: idOf(ev, 'hcfg'),
        title: ev.summary.replace(/\bHCFG\b/g, 'HC Fribourg-Gottéron'),
        // The club calendar only puts a bare link in the description.
        description: cleanDescription(ev.description) ?? (isGame ? 'Heimspiel in der BCF Arena.' : null),
        venue: 'BCF Arena',
        city: 'FRIBOURG' as const,
        startsAt: ev.start,
        endsAt: ev.end,
        allDay: ev.allDay,
        category: isGame ? ('SPORT' as const) : guessCategory(ev.summary, 'CULTURE'),
        status: ev.status === 'CANCELLED' ? ('CANCELLED' as const) : ('CONFIRMED' as const),
        url: ev.url ?? 'https://www.gotteron.ch/fr/Principale/Calendrier-et-resultats',
      };
    });
}

export const gotteronSource: RadarSourceAdapter = {
  id: 'gotteron',
  name: 'HC Fribourg-Gottéron und BCF Arena',
  city: 'FRIBOURG',
  homepage: 'https://www.gotteron.ch/fr/Principale/Calendrier-et-resultats',
  priority: 3,
  async fetch() {
    return gotteronArenaEvents(await fetchText(GOTTERON_ICS, 'text/calendar,*/*'));
  },
};
