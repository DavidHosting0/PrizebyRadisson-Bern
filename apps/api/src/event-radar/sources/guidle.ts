import type { EventRadarCategory, EventRadarCity, EventRadarStatus } from '@housekeeping/shared';
import { zurichDateKey, zurichLocalToDate } from '../event-radar-time';
import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { normalizeTitle, sameEventTitle, sameVenueSlot } from '../dedupe';
import { parseGermanDateRange } from '../parsers/german-dates';
import { fetchJson, stableId } from '../parsers/http';
import { CITY_CENTERS, databaseSizeHint, distanceKm } from '../venues';
import { allDaySpan, currentYear } from './common';

/**
 * guidle is the event database behind bern.com, the Berner Kulturagenda, Concerts Bern and
 * many town calendars. Its website loads events from this JSON search (the full search of
 * guidle.com, section 227); it needs no key.
 */
const API = 'https://www.guidle.com/api/rest/2.0/portals';
const SEARCH_ID = '1055335530';
const PAGE_ID = '907415360';
const SECTION_ID = '227';
const HOMEPAGE = 'https://www.guidle.com/de/veranstaltungen';

/** Days ahead that are read; one page holds about two days of a busy region. */
const HORIZON_DAYS = 150;
const MAX_PAGES = 80;
const PAGE_PAUSE_MS = 300;

export type GuidleRegion = {
  id: string;
  name: string;
  city: EventRadarCity;
  /** guidle place ids (district or town); several ids mean "any of them". */
  where: string[];
  /** Events further from the city centre are dropped, so a changed place id cannot flood the radar. */
  radiusKm: number;
};

export const GUIDLE_REGIONS: GuidleRegion[] = [
  // Bern-Mittelland (Bezirk): the city with Köniz, Ostermundigen, Ittigen, Belp, Münsingen …
  { id: 'guidle-bern', name: 'guidle · Bern und Umgebung', city: 'BERN', where: ['-110897237847125'], radiusKm: 30 },
  // Thun (Bezirk) and Spiez (Gemeinde)
  {
    id: 'guidle-thun',
    name: 'guidle · Thun und Thunersee',
    city: 'THUN',
    where: ['-106112237847125', '-132409351658457'],
    radiusKm: 20,
  },
  // Interlaken-Oberhasli (Bezirk): Interlaken, Grindelwald, Wengen, Mürren, Brienz, Meiringen …
  {
    id: 'guidle-interlaken',
    name: 'guidle · Interlaken und Jungfrauregion',
    city: 'INTERLAKEN',
    where: ['-131262237847125'],
    radiusKm: 45,
  },
  // Sarine (Bezirk): Fribourg, Villars-sur-Glâne, Granges-Paccot, Marly …
  {
    id: 'guidle-fribourg',
    name: 'guidle · Fribourg und Umgebung',
    city: 'FRIBOURG',
    where: ['-105687945671685'],
    radiusKm: 20,
  },
];

export type GuidleTreeNode = { uniqueId: number | string; label: string; childNodes?: GuidleTreeNode[] };

/**
 * guidle categories that bring visitors. A top category without a rule is taken whole; with a
 * rule only the matching sub-categories are. Courses, guided tours, talks, children's events
 * and exhibitions stay out.
 */
const WANTED_CATEGORIES: Record<string, { only?: RegExp; except?: RegExp } | true> = {
  Musik: true,
  Party: true,
  Populär: true,
  Brauchtum: { except: /^Geschichte/ },
  Alternativ: { only: /^(Bühne|Musik|Party|Tanz)$/ },
  Klassisch: { only: /^(Musik|Tanz|Theater)$/ },
  Kleinkunst: { only: /^(Bühne|Musik|Tanz)$/ },
  'Dies & Das': { only: /^Markt \/ Messe$/ },
  Kulinarik: { only: /^Festival/ },
  Sport: { except: /^(Fischen|Fitness|Klettern|Kraftsport|Wellness)/ },
  Tourismus: { only: /^Markt$/ },
  Wirtschaft: { only: /^(Gewerbeausstellung|Hochzeitsmesse|Kongress)/ },
  Wissen: { only: /^Kongress$/ },
};

/** guidle tag ids for the wanted categories, read from guidle's category tree. */
export function guidleTagIds(tree: GuidleTreeNode): string[] {
  const ids: string[] = [];
  for (const top of tree.childNodes ?? []) {
    const rule = WANTED_CATEGORIES[top.label.trim()];
    if (!rule) continue;
    if (rule === true) {
      ids.push(String(top.uniqueId));
      continue;
    }
    for (const sub of top.childNodes ?? []) {
      const label = sub.label.trim();
      if (rule.only && !rule.only.test(label)) continue;
      if (rule.except && rule.except.test(label)) continue;
      ids.push(String(sub.uniqueId));
    }
  }
  return ids;
}

export type GuidleOffer = {
  id: number | string;
  title?: string | null;
  /** Top categories, comma separated: "Klassisch,Populär". */
  category?: string | null;
  city?: string | null;
  url?: string | null;
  /** "Bern - Waisenhausplatz" */
  textLine2?: string | null;
  lat?: string | number | null;
  lng?: string | number | null;
  /** Start time on this day: "19:30 Uhr"; missing for all-day offers. */
  schedule?: string | null;
};

export type GuidleSearchPage = {
  groups?: Array<{ label?: string | null; offers?: GuidleOffer[] | null }> | null;
  moreExists?: boolean;
};

/** One day on which an offer takes place. */
export type GuidleOccurrence = { offer: GuidleOffer; day: string; time: { hour: number; minute: number } | null };

/** Day groups ("13. Dezember 2026 | Sonntag") of one search page → occurrences. */
export function guidleOccurrences(page: GuidleSearchPage, now: Date): GuidleOccurrence[] {
  const out: GuidleOccurrence[] = [];
  const year = currentYear(now);
  for (const group of page.groups ?? []) {
    const range = parseGermanDateRange((group.label ?? '').split('|')[0], year);
    if (!range) continue;
    for (const offer of group.offers ?? []) {
      if (!offer?.id || !offer.title?.trim()) continue;
      const t = /(\d{1,2})[:.](\d{2})/.exec(offer.schedule ?? '');
      out.push({ offer, day: range.start, time: t ? { hour: Number(t[1]), minute: Number(t[2]) } : null });
    }
  }
  return out;
}

function categoriesOf(offer: GuidleOffer): string[] {
  return (offer.category ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

const CONCERT_TITLE = /konzert|concert|orchest|sinfoni|symphon|chor\b|choir|quartett|jazz|recital|rezital|\blive\b|band\b/i;

/** Exhibitions, tours and courses that slip in through a wanted category (e.g. an Advent exhibition). */
const UNWANTED_TITLE = /ausstellung|exposition|vernissage|f[üu]hrung|visite guid|\bkurs\b|\bcours\b|workshop|\batelier\b/i;
const WANTED_DESPITE_TITLE = /gewerbeausstellung|messe\b/i;

/** Radar category from guidle's top categories (and the title for stage vs concert). */
export function guidleCategory(categories: string[], title: string): EventRadarCategory {
  const has = (c: string) => categories.includes(c);
  if (has('Sport')) return 'SPORT';
  if (has('Musik') || has('Party')) return 'CONCERT';
  const fair = /messe\b|\bexpo\b|gewerbeausstellung|\bsalon\b|\bfoire\b/i.test(title);
  if (has('Wissen') || has('Wirtschaft')) return fair ? 'FAIR' : 'CONGRESS';
  if (has('Brauchtum') || has('Kulinarik') || has('Tourismus') || has('Dies & Das')) return fair ? 'FAIR' : 'FESTIVAL';
  return CONCERT_TITLE.test(title) ? 'CONCERT' : 'CULTURE';
}

/** "Bern - Waisenhausplatz" → "Waisenhausplatz" (the town is in its own field). */
function venueOf(offer: GuidleOffer): string | null {
  const line = offer.textLine2?.trim();
  if (!line) return null;
  const town = offer.city?.trim();
  if (town && line.startsWith(`${town} - `)) return line.slice(town.length + 3).trim() || null;
  const dash = line.indexOf(' - ');
  return dash >= 0 ? line.slice(dash + 3).trim() || null : line;
}

function coordinate(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function nextDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

/** Splits sorted, distinct day keys into runs of consecutive days. */
function consecutiveRuns(days: string[]): string[][] {
  const runs: string[][] = [];
  for (const day of days) {
    const last = runs[runs.length - 1];
    if (last && nextDayKey(last[last.length - 1]) === day) last.push(day);
    else runs.push([day]);
  }
  return runs;
}

/**
 * Occurrences of one region → radar events. Days in a row of the same offer (a market, a
 * festival, a run of performances) become one all-day span; a single day keeps its start time.
 */
export function guidleEvents(occurrences: GuidleOccurrence[], region: GuidleRegion, now: Date): RawRadarEvent[] {
  const center = CITY_CENTERS[region.city];
  const today = zurichDateKey(now);
  const byOffer = new Map<string, GuidleOccurrence[]>();
  for (const occ of occurrences) {
    const categories = categoriesOf(occ.offer);
    if (categories.includes('Kinder')) continue;
    const name = occ.offer.title ?? '';
    if (UNWANTED_TITLE.test(name) && !WANTED_DESPITE_TITLE.test(name)) continue;
    const lat = coordinate(occ.offer.lat);
    const lng = coordinate(occ.offer.lng);
    if (center && lat != null && lng != null && distanceKm(center, { latitude: lat, longitude: lng }) > region.radiusKm) {
      continue;
    }
    const key = String(occ.offer.id);
    const list = byOffer.get(key) ?? [];
    list.push(occ);
    byOffer.set(key, list);
  }

  const events: RawRadarEvent[] = [];
  for (const [offerId, list] of byOffer) {
    const offer = list[0].offer;
    const title = offer.title!.trim();
    const categories = categoriesOf(offer);
    const category = guidleCategory(categories, title);
    const venue = venueOf(offer);
    const town = offer.city?.trim() || null;
    const status: EventRadarStatus = /abgesagt|annulé|annule\b|cancel/i.test(title) ? 'CANCELLED' : 'CONFIRMED';
    const timeOf = new Map<string, GuidleOccurrence['time']>();
    for (const occ of list) if (!timeOf.has(occ.day) || !timeOf.get(occ.day)) timeOf.set(occ.day, occ.time);
    const days = [...timeOf.keys()].sort();

    for (const run of consecutiveRuns(days)) {
      const first = run[0];
      const last = run[run.length - 1];
      let when: { startsAt: Date; endsAt: Date; allDay: boolean } | null;
      const time = timeOf.get(first);
      if (run.length === 1 && time) {
        const [y, m, d] = first.split('-').map(Number);
        const startsAt = zurichLocalToDate(y, m, d, time.hour, time.minute);
        when = { startsAt, endsAt: new Date(startsAt.getTime() + 3 * 3_600_000), allDay: false };
      } else {
        when = allDaySpan({ start: first, end: last });
      }
      if (!when) continue;
      events.push({
        // A run that is already going on keeps its id while its first listed day moves on.
        externalId: stableId('guidle', offerId, first <= today ? 'ongoing' : first),
        title,
        description: [town && venue ? `${venue}, ${town}` : town, categories.length ? `guidle: ${categories.join(', ')}` : null]
          .filter(Boolean)
          .join(' · '),
        venue: venue ?? town,
        city: region.city,
        latitude: coordinate(offer.lat),
        longitude: coordinate(offer.lng),
        ...when,
        category,
        // Small unless a known hall says otherwise; such halls are sized by their capacity.
        sizeHint: databaseSizeHint(venue, title),
        status,
        url: offer.url ?? null,
      });
    }
  }
  return withoutDuplicates(events);
}

function sameVenueName(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a?.trim() || !b?.trim()) return true;
  return sameEventTitle(normalizeTitle(a), normalizeTitle(b));
}

/**
 * guidle often has one event twice (entered by two organisers). Per day, keep one of the same
 * title at the same place, or of the same arena and start time; a known venue and a start time
 * win over the other entry.
 */
function withoutDuplicates(events: RawRadarEvent[]): RawRadarEvent[] {
  const rank = (e: RawRadarEvent) => (e.sizeHint ? 2 : 0) + (e.allDay ? 1 : 0);
  const kept = new Set<RawRadarEvent>();
  const byDay = new Map<string, Array<{ ev: RawRadarEvent; key: string }>>();
  for (const ev of [...events].sort((a, b) => rank(a) - rank(b))) {
    const day = zurichDateKey(ev.startsAt);
    const key = normalizeTitle(ev.title);
    const sameDay = byDay.get(day) ?? [];
    const duplicate = sameDay.some(
      (k) => (sameEventTitle(k.key, key) && sameVenueName(k.ev.venue, ev.venue)) || sameVenueSlot(k.ev, ev),
    );
    if (duplicate) continue;
    sameDay.push({ ev, key });
    byDay.set(day, sameDay);
    kept.add(ev);
  }
  return events.filter((e) => kept.has(e));
}

function searchUrl(region: GuidleRegion, tagIds: string[], page: number): string {
  const params = new URLSearchParams({
    portalName: 'guidle',
    pageOfferId: PAGE_ID,
    sectionId: SECTION_ID,
    currentPageNumber: String(page),
    language: 'de',
    where: region.where.join(','),
    tagIds: tagIds.join(','),
  });
  return `${API}/search-offers/${SEARCH_ID}?${params.toString()}`;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function guidleSource(region: GuidleRegion): RadarSourceAdapter {
  return {
    id: region.id,
    name: region.name,
    city: region.city,
    homepage: HOMEPAGE,
    // Last in line: a venue's or organiser's own listing wins over the aggregator.
    priority: 8,
    async fetch(now) {
      const tree = await fetchJson<GuidleTreeNode>(
        `${API}/tree-filter/category/top-nodes/${SEARCH_ID}?tagIds=&filterNodeId=&language=de`,
      );
      const tagIds = guidleTagIds(tree);
      if (tagIds.length === 0) throw new Error('guidle: Kategorien nicht gefunden (Aufbau geändert?)');

      const horizon = zurichDateKey(new Date(now.getTime() + HORIZON_DAYS * 86_400_000));
      const occurrences: GuidleOccurrence[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const result = await fetchJson<GuidleSearchPage>(searchUrl(region, tagIds, page));
        const found = guidleOccurrences(result, now);
        occurrences.push(...found.filter((o) => o.day <= horizon));
        const lastDay = found[found.length - 1]?.day;
        if (!result.moreExists || !lastDay || lastDay > horizon) break;
        await pause(PAGE_PAUSE_MS);
      }
      return guidleEvents(occurrences, region, now);
    },
  };
}

export const guidleSources: RadarSourceAdapter[] = GUIDLE_REGIONS.map(guidleSource);
