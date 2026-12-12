import type { EventRadarCategory } from '@housekeeping/shared';
import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchText, stableId } from '../parsers/http';
import { parseGermanDateRange } from '../parsers/german-dates';
import { guessCategory } from '../classify';
import { absoluteUrl, allDaySpan, currentYear, htmlTokens, parseVisitors, textOf } from './common';

const PAGE = 'https://bernexpo.ch/de/kalender';

const CATEGORY: Record<string, EventRadarCategory> = {
  messe: 'FAIR',
  fachmesse: 'FAIR',
  kongress: 'CONGRESS',
  konzert: 'CONCERT',
  show: 'CULTURE',
  sport: 'SPORT',
};

export type BernexpoCard = {
  category: string;
  title: string;
  description: string;
  date: string;
  place: string;
  visitors: number | null;
  url: string | null;
};

/** Cards of the BERNEXPO calendar page. Exported for tests. */
export function parseBernexpoCards(html: string): BernexpoCard[] {
  return html
    .split('data-controller="agenda-card"')
    .slice(1)
    .map((card) => {
      const tokens = htmlTokens(card);
      const after = (label: string) => {
        const i = tokens.findIndex((t) => t.toLowerCase() === label.toLowerCase());
        return i >= 0 ? (tokens[i + 1] ?? '') : '';
      };
      const moreInfo = /<a[^>]*data-track-text="Mehr infos"[^>]*href="([^"]+)"/i.exec(card)?.[1];
      const tickets = /<a[^>]*data-track-text="Tickets[^"]*"[^>]*href="([^"]+)"/i.exec(card)?.[1];
      return {
        category: textOf(/text-label-sm bg-background[^"]*">([^<]+)</.exec(card)?.[1]),
        title: textOf(/<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(card)?.[1]),
        description: textOf(/<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(card)?.[1]),
        date: after('Datum'),
        place: after('Ort'),
        visitors: parseVisitors(after('Erwartete Besucherzahl')),
        url: absoluteUrl(moreInfo ?? tickets, PAGE),
      };
    })
    .filter((c) => c.title && c.date);
}

export const bernexpoSource: RadarSourceAdapter = {
  id: 'bernexpo',
  name: 'BERNEXPO und Festhalle',
  city: 'BERN',
  homepage: PAGE,
  priority: 2,
  async fetch(now) {
    const html = await fetchText(PAGE);
    const year = currentYear(now);
    const out: RawRadarEvent[] = [];
    for (const card of parseBernexpoCards(html)) {
      // The calendar also lists fairs BERNEXPO runs elsewhere (e.g. Messe Zürich).
      if (card.place && !/bernexpo|festhalle/i.test(card.place)) continue;
      const range = parseGermanDateRange(card.date, year);
      const span = range && allDaySpan(range);
      if (!range || !span) continue;
      const cat = CATEGORY[card.category.toLowerCase()] ?? guessCategory(`${card.category} ${card.title}`, 'OTHER');
      out.push({
        externalId: stableId(card.title, range.start),
        title: card.title,
        description: card.description || null,
        venue: card.place ? `${card.place}${/festhalle/i.test(card.place) ? '' : ', Bern'}` : 'BERNEXPO',
        city: 'BERN',
        ...span,
        category: cat,
        expectedVisitors: card.visitors,
        url: card.url ?? PAGE,
      });
    }
    return out;
  },
};
