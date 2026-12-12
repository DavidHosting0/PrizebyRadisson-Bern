import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchText, stableId } from '../parsers/http';
import { parseFlexibleDate } from '../event-radar-time';
import { guessCategory } from '../classify';
import { absoluteUrl, textOf } from './common';

const THREE_HOURS = 3 * 3_600_000;

/** Kursaal Bern public event calendar (shows, parties, concerts; congresses are not public). */
const KURSAAL_PAGE = 'https://kursaal-bern.ch/erleben/event-kalender';

export function parseKursaalBern(html: string): RawRadarEvent[] {
  const out: RawRadarEvent[] = [];
  for (const block of html.split(/class="tx_eventcalendar__event[\s"]/).slice(1)) {
    const dt = /<time[^>]*datetime="([^"]+)"/i.exec(block)?.[1];
    const link = /<h2[^>]*class="event_title"[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!dt || !link) continue;
    const start = parseFlexibleDate(dt.replace(' ', 'T'));
    if (!start) continue;
    const title = textOf(link[2]);
    const kind = textOf(/<li class="event_category">([\s\S]*?)<\/li>/i.exec(block)?.[1]);
    const description = textOf(/<div class="event__description_inner[^"]*">([\s\S]*?)<\/div>/i.exec(block)?.[1]);
    out.push({
      externalId: stableId('kursaal', link[1], start.date.toISOString()),
      title,
      description: description || null,
      venue: 'Kursaal Bern',
      city: 'BERN',
      startsAt: start.date,
      endsAt: new Date(start.date.getTime() + THREE_HOURS),
      allDay: false,
      category: guessCategory(`${kind} ${title}`, 'CULTURE'),
      url: absoluteUrl(link[1], KURSAAL_PAGE),
    });
  }
  return out;
}

export const kursaalBernSource: RadarSourceAdapter = {
  id: 'kursaal-bern',
  name: 'Kursaal Bern',
  city: 'BERN',
  homepage: KURSAAL_PAGE,
  priority: 4,
  async fetch() {
    return parseKursaalBern(await fetchText(KURSAAL_PAGE));
  },
};

/** KKThun culture events; the detail link carries the start as a unix timestamp. */
const KKTHUN_PAGE = 'https://www.kkthun.ch/de/Kultur/Events';

export function parseKkThun(html: string): RawRadarEvent[] {
  const out: RawRadarEvent[] = [];
  for (const block of html.split('<article class="event').slice(1)) {
    const title = textOf(/<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(block)?.[1]);
    const detail = /href="([^"]*Details\?id=(\d+)&(?:amp;)?date=(\d+))"/i.exec(block);
    if (!title || !detail) continue;
    const startsAt = new Date(Number(detail[3]) * 1000);
    if (Number.isNaN(startsAt.getTime())) continue;
    const subtitle = textOf(/<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(block)?.[1]);
    out.push({
      externalId: `kkthun-${detail[2]}-${detail[3]}`,
      title,
      description: subtitle || null,
      venue: 'KKThun',
      city: 'THUN',
      startsAt,
      endsAt: new Date(startsAt.getTime() + THREE_HOURS),
      allDay: false,
      category: guessCategory(`${title} ${subtitle}`, 'CULTURE'),
      url: absoluteUrl(detail[1], KKTHUN_PAGE),
    });
  }
  return out;
}

export const kkThunSource: RadarSourceAdapter = {
  id: 'kkthun',
  name: 'KKThun',
  city: 'THUN',
  homepage: KKTHUN_PAGE,
  priority: 4,
  async fetch() {
    return parseKkThun(await fetchText(KKTHUN_PAGE));
  },
};
