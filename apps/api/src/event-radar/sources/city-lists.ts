import type { EventRadarCity } from '@housekeeping/shared';
import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchText, stableId } from '../parsers/http';
import { nthWeekdayOfMonth, parseGermanDateRange } from '../parsers/german-dates';
import { guessCategory } from '../classify';
import { zurichDateKey } from '../event-radar-time';
import { absoluteUrl, allDaySpan, currentYear, textOf } from './common';

/** Stadt Bern "Grosse Events": a yearly, hand-written list with the date in each title. */
const BERN_PAGE = 'https://www.bern.ch/themen/freizeit-und-sport/veranstaltungen/grosse-events';

const BERN_SIZE_HINTS: Array<[RegExp, 'XL' | 'L' | 'M']> = [
  [/gurten|bea\b|fasnacht|zibelem|grand prix/i, 'XL'],
  [/buskers|museumsnacht|frauenlauf|musikfestival|sprint|weihnachtsm|august/i, 'L'],
];

export function parseBernBigEvents(html: string, now: Date): RawRadarEvent[] {
  const out: RawRadarEvent[] = [];
  const year = currentYear(now);
  const today = zurichDateKey(now);
  const re =
    /data-url="([^"]+)"[\s\S]*?<a class="faq-title"[\s\S]*?<span>([^<]+)<\/span>[\s\S]*?<div class="faq-content"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/g;
  let m: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((m = re.exec(html))) {
    const heading = textOf(m[2]);
    const comma = heading.indexOf(',');
    // "Zibelemärit – am vierten Montag im November": the part after the dash is a date rule, not a name.
    const name = (comma > 0 ? heading.slice(0, comma) : heading.split(/\s+[–-]\s+/)[0]).trim();
    const when = comma > 0 ? heading.slice(comma + 1) : '';
    const paragraphs = [...m[3].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((p) => textOf(p[1])).filter(Boolean);

    let range = when ? parseGermanDateRange(when, year) : null;
    // Zibelemärit is always on the fourth Monday of November.
    if (!range && /zibelem/i.test(name)) {
      let day = nthWeekdayOfMonth(year, 11, 1, 4);
      if (day < today) day = nthWeekdayOfMonth(year + 1, 11, 1, 4);
      range = { start: day, end: day };
    }
    const span = range && allDaySpan(range);
    if (!range || !span || seen.has(`${name}|${range.start}`)) continue;
    seen.add(`${name}|${range.start}`);
    out.push({
      externalId: stableId('bern-gross', name, range.start),
      title: name,
      description: paragraphs.join('\n') || null,
      venue: null,
      city: 'BERN',
      ...span,
      category: /^bea\b/i.test(name) ? 'FAIR' : guessCategory(name, 'FESTIVAL'),
      sizeHint: BERN_SIZE_HINTS.find(([r]) => r.test(name))?.[1] ?? 'M',
      url: absoluteUrl(m[1], BERN_PAGE) ?? BERN_PAGE,
    });
  }
  return out;
}

export const bernBigEventsSource: RadarSourceAdapter = {
  id: 'bern-big-events',
  name: 'Stadt Bern: Grosse Events',
  city: 'BERN',
  homepage: BERN_PAGE,
  priority: 5,
  curatedSize: true,
  async fetch(now) {
    return parseBernBigEvents(await fetchText(BERN_PAGE), now);
  },
};

/** Interlaken and Thunersee tourism "Top Events" (same list on both sites). */
const TOP_PAGE = 'https://www.interlaken.swiss/planen/events/top-events';
const THUN_AREA = /thun|spiez|oberhofen|hilterfingen|niesen|stockhorn|seaside/i;
const TOP_SIZE_HINTS: Array<[RegExp, 'XL' | 'L']> = [
  [/greenfield|jungfrau-marathon|ironman|unspunnen/i, 'XL'],
  [/festival|tell|thunerseespiele|triathlon|1\. august/i, 'L'],
];

export function parseTopEvents(html: string, now: Date): RawRadarEvent[] {
  const out: RawRadarEvent[] = [];
  const year = currentYear(now);
  const re =
    /<a href="([^"]+)"[^>]*class="tile__link"[\s\S]*?header__head\s*">([\s\S]*?)<\/p>[\s\S]*?header__sub\s*">([\s\S]*?)<\/p>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const title = textOf(m[2]);
    const when = textOf(m[3]);
    // Month-only dates ("August 2027", "Sommer 2029") are too vague for a timeline.
    const range = parseGermanDateRange(when, year);
    const span = range && allDaySpan(range);
    if (!title || !range || !span) continue;
    const city: EventRadarCity = THUN_AREA.test(`${title} ${m[1]}`) ? 'THUN' : 'INTERLAKEN';
    out.push({
      externalId: stableId('top-events', m[1], range.start),
      title,
      description: null,
      venue: null,
      city,
      ...span,
      category: guessCategory(title, 'FESTIVAL'),
      sizeHint: TOP_SIZE_HINTS.find(([r]) => r.test(title))?.[1] ?? 'M',
      url: absoluteUrl(m[1], TOP_PAGE),
    });
  }
  return out;
}

export const topEventsSource: RadarSourceAdapter = {
  id: 'top-events-oberland',
  name: 'Interlaken und Thunersee: Top-Events',
  city: 'INTERLAKEN',
  homepage: TOP_PAGE,
  priority: 6,
  curatedSize: true,
  async fetch(now) {
    return parseTopEvents(await fetchText(TOP_PAGE), now);
  },
};
