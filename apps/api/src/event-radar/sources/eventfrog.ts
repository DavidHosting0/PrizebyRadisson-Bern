import type { EventRadarCategory, EventRadarCity, EventRadarStatus } from '@housekeeping/shared';
import { zurichDateKey, zurichDayEnd, zurichDayStart } from '../event-radar-time';
import type { RadarSourceAdapter, RawRadarEvent } from '../event-radar.types';
import { fetchJson } from '../parsers/http';
import { stripHtml } from '../parsers/jsonld';
import { CITY_CENTERS, databaseSizeHint, nearestRadarCity } from '../venues';

/**
 * Eventfrog Public API (https://docs.api.eventfrog.net). Needs a Public API key from an
 * Eventfrog organiser account, set as EVENTFROG_API_KEY in the API's .env.
 */
const API = 'https://api.eventfrog.net/public/v1';
const HORIZON_DAYS = 180;
const PER_PAGE = 1000;
const MAX_PAGES = 10;

/** Search circle per radar city; an event goes to the closest city whose circle it lies in. */
export const EVENTFROG_RADIUS_KM: Partial<Record<EventRadarCity, number>> = {
  BERN: 20,
  THUN: 12,
  FRIBOURG: 12,
  INTERLAKEN: 25,
};

type Texts = Record<string, string | null | undefined> | null | undefined;

export type EventfrogEvent = {
  id: string;
  rubricId?: number | null;
  title?: Texts;
  url?: string | null;
  begin?: string | null;
  end?: string | null;
  cancelled?: boolean;
  visible?: boolean;
  published?: boolean;
  soldOut?: boolean;
  locationIds?: string[] | null;
  locationAlias?: Texts;
  shortDescription?: Texts;
};

export type EventfrogLocation = {
  id: string;
  title?: Texts;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export type EventfrogRubric = { id: number; parentId?: number | null; title?: Texts };

/** German text first, then English, French, Italian, then whatever there is. */
export function eventfrogText(texts: Texts): string {
  if (!texts) return '';
  for (const lang of ['de', 'en', 'fr', 'it']) {
    const v = texts[lang]?.trim();
    if (v) return v;
  }
  return Object.values(texts).find((v) => v?.trim())?.trim() ?? '';
}

/** "Parent / Child" title of a rubric. */
function rubricPath(id: number | null | undefined, rubrics: Map<number, EventfrogRubric>): string {
  const parts: string[] = [];
  let current = id != null ? rubrics.get(id) : undefined;
  for (let depth = 0; current && depth < 5; depth++) {
    parts.unshift(eventfrogText(current.title));
    current = current.parentId ? rubrics.get(current.parentId) : undefined;
  }
  return parts.filter(Boolean).join(' / ');
}

/** Rubrics that bring no hotel guests: courses, children, tours, talks, exhibitions, worship. */
const UNWANTED_RUBRIC =
  /kinder|kids|famili|kurs|workshop|seminar|weiterbildung|bildung|f[üu]hrung|ausstellung|vortrag|lesung|gottesdienst|religi|spirituell|meditation|yoga|gesundheit|wellness|online/i;

export function eventfrogCategory(rubric: string, title: string): EventRadarCategory {
  const text = `${rubric} ${title}`;
  if (/sport|match|turnier|lauf\b|marathon|rennen/i.test(rubric)) return 'SPORT';
  if (/messe|expo\b/i.test(text)) return 'FAIR';
  if (/kongress|konferenz|tagung|business|symposium|networking/i.test(text)) return 'CONGRESS';
  if (/festival|open\s*air|fest\b|markt|chilbi|fasnacht/i.test(rubric)) return 'FESTIVAL';
  if (/konzert|musik|party|clubbing|disco|dj\b|jazz|klassik|rock|pop\b|hip\s*hop|electro/i.test(rubric)) return 'CONCERT';
  if (/theater|bühne|comedy|kabarett|tanz|oper|musical|show|zirkus|kino|film|kultur/i.test(rubric)) return 'CULTURE';
  return 'OTHER';
}

/** Events, their places and the rubric tree → radar events (pure, for tests). */
export function eventfrogToRadar(
  events: EventfrogEvent[],
  locations: Map<string, EventfrogLocation>,
  rubrics: Map<number, EventfrogRubric>,
): RawRadarEvent[] {
  const out: RawRadarEvent[] = [];
  for (const ev of events) {
    if (ev.visible === false || ev.published === false) continue;
    const title = eventfrogText(ev.title);
    if (!title || !ev.begin) continue;
    const rubric = rubricPath(ev.rubricId, rubrics);
    if (UNWANTED_RUBRIC.test(rubric)) continue;

    const place = (ev.locationIds ?? []).map((id) => locations.get(id)).find(Boolean) ?? null;
    if (place?.lat == null || place.lng == null) continue;
    const city = nearestRadarCity({ latitude: place.lat, longitude: place.lng }, EVENTFROG_RADIUS_KM);
    if (!city) continue;

    const begin = new Date(ev.begin);
    if (Number.isNaN(begin.getTime())) continue;
    let end = ev.end ? new Date(ev.end) : new Date(begin.getTime() + 3 * 3_600_000);
    if (Number.isNaN(end.getTime()) || end < begin) end = new Date(begin.getTime() + 3 * 3_600_000);

    // Running over more than a day (festival, fair): show it as whole days.
    let when: { startsAt: Date; endsAt: Date; allDay: boolean } = { startsAt: begin, endsAt: end, allDay: false };
    if (end.getTime() - begin.getTime() > 24 * 3_600_000) {
      const startsAt = zurichDayStart(zurichDateKey(begin));
      const endsAt = zurichDayEnd(zurichDateKey(end));
      if (startsAt && endsAt) when = { startsAt, endsAt, allDay: true };
    }

    const venue = eventfrogText(ev.locationAlias) || eventfrogText(place.title) || null;
    const status: EventRadarStatus = ev.cancelled ? 'CANCELLED' : ev.soldOut ? 'SOLD_OUT' : 'CONFIRMED';
    const description = stripHtml(eventfrogText(ev.shortDescription));
    out.push({
      externalId: String(ev.id),
      title,
      description: [place.city?.trim(), rubric ? `Eventfrog: ${rubric}` : null, description].filter(Boolean).join(' · '),
      venue,
      city,
      latitude: place.lat,
      longitude: place.lng,
      ...when,
      category: eventfrogCategory(rubric, title),
      sizeHint: databaseSizeHint(venue, title),
      status,
      url: ev.url ?? null,
    });
  }
  return out;
}

type Paged<K extends string, T> = { totalNumberOfResources?: number } & { [key in K]?: T[] };

export const eventfrogSource: RadarSourceAdapter = {
  id: 'eventfrog',
  name: 'Eventfrog',
  city: 'BERN',
  homepage: 'https://eventfrog.ch/de/events.html',
  priority: 7,
  async fetch(now) {
    const key = process.env.EVENTFROG_API_KEY?.trim();
    if (!key) {
      throw new Error(
        'Noch nicht eingerichtet: EVENTFROG_API_KEY fehlt in der .env der API (Public API Key aus einem Eventfrog-Veranstalterkonto).',
      );
    }
    const auth = { Authorization: `Bearer ${key}` };
    const from = zurichDateKey(now);
    const to = zurichDateKey(new Date(now.getTime() + HORIZON_DAYS * 86_400_000));

    const rubricList = await fetchJson<Paged<'rubrics', EventfrogRubric>>(`${API}/rubrics`, auth);
    const rubrics = new Map((rubricList.rubrics ?? []).map((r) => [r.id, r]));

    const events = new Map<string, EventfrogEvent>();
    for (const [city, radius] of Object.entries(EVENTFROG_RADIUS_KM) as Array<[EventRadarCity, number]>) {
      const center = CITY_CENTERS[city];
      if (!center) continue;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const params = new URLSearchParams({
          lat: String(center.latitude),
          lng: String(center.longitude),
          r: String(radius),
          from,
          to,
          page: String(page),
          perPage: String(PER_PAGE),
        });
        const res = await fetchJson<Paged<'events', EventfrogEvent>>(`${API}/events?${params.toString()}`, auth);
        const list = res.events ?? [];
        for (const ev of list) if (ev?.id) events.set(String(ev.id), ev);
        const total = res.totalNumberOfResources ?? 0;
        if (list.length < PER_PAGE || page * PER_PAGE >= total) break;
      }
    }

    const locationIds = [...new Set([...events.values()].flatMap((e) => e.locationIds ?? []))];
    const locations = new Map<string, EventfrogLocation>();
    for (let i = 0; i < locationIds.length; i += 100) {
      const params = new URLSearchParams();
      for (const id of locationIds.slice(i, i + 100)) params.append('id', id);
      params.set('perPage', '100');
      const res = await fetchJson<Paged<'locations', EventfrogLocation>>(`${API}/locations?${params.toString()}`, auth);
      for (const loc of res.locations ?? []) locations.set(String(loc.id), loc);
    }

    return eventfrogToRadar([...events.values()], locations, rubrics);
  },
};
