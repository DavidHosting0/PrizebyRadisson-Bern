import {
  eventRadarSizeFromVisitors,
  type EventRadarCategory,
  type EventRadarSize,
} from '@housekeeping/shared';
import type { KnownVenue } from './venues';

/** Share of a venue's capacity a typical event fills, by kind. */
const FILL_FACTOR: Partial<Record<EventRadarCategory, number>> = {
  SPORT: 0.8,
  CONCERT: 0.9,
  CONGRESS: 0.7,
  CULTURE: 0.8,
  FESTIVAL: 0.8,
};

/** Size when neither the source nor the venue says how big an event is. */
const DEFAULT_SIZE: Record<EventRadarCategory, EventRadarSize> = {
  POLITICS: 'XL',
  FAIR: 'L',
  FESTIVAL: 'L',
  SPORT: 'M',
  CONCERT: 'M',
  CONGRESS: 'M',
  CULTURE: 'S',
  OTHER: 'S',
  HOLIDAY: 'INFO',
  SCHOOL_HOLIDAY: 'INFO',
};

const DAY_MS = 86_400_000;

/**
 * Estimated size of an event: visitor number from the source first, then venue capacity,
 * then a default per kind. Fairs of a week or more count as very large.
 */
export function classifyEventSize(input: {
  category: EventRadarCategory;
  expectedVisitors?: number | null;
  sizeHint?: EventRadarSize;
  venue: KnownVenue | null;
  startsAt: Date;
  endsAt: Date;
}): EventRadarSize {
  if (input.category === 'HOLIDAY' || input.category === 'SCHOOL_HOLIDAY') return 'INFO';
  if (input.expectedVisitors && input.expectedVisitors > 0) {
    return eventRadarSizeFromVisitors(input.expectedVisitors);
  }
  if (input.sizeHint) return input.sizeHint;
  const days = Math.max(1, Math.round((input.endsAt.getTime() - input.startsAt.getTime()) / DAY_MS));
  if (input.category === 'FAIR' && days >= 7) return 'XL';
  const capacity = input.venue?.capacity ?? null;
  if (capacity) {
    return eventRadarSizeFromVisitors(capacity * (FILL_FACTOR[input.category] ?? 0.8));
  }
  return DEFAULT_SIZE[input.category];
}

const CATEGORY_HINTS: Array<[EventRadarCategory, RegExp]> = [
  ['FAIR', /messe\b|\bfoire\b|\bsalon\b|\bexpo\b|ausstellung|exposition|\bfair\b/i],
  ['CONGRESS', /kongress|congr[eè]s|tagung|symposium|konferenz|conf[ée]rence|forum\b|summit|meeting/i],
  ['SPORT', /\bmatch\b|spiel\b|\bvs\.?\b|\s[-–]\s.*\b(fc|hc|sc|bsc|ehc)\b|meisterschaft|championnat|marathon|lauf\b|course\b|turnier|tournoi|cup\b|grand prix|rennen|sprint\b|triathlon|ironman/i],
  ['CONCERT', /konzert|concert|festival|live\b|tour\b|open\s*air|orchester|orchestre|chor\b/i],
  ['FESTIVAL', /markt\b|m[äa]rit|march[ée]|fasnacht|carnaval|fest\b|f[êe]te|chilbi|umzug|parade|weihnachts|christmas/i],
  ['CULTURE', /theater|th[ée][âa]tre|oper\b|op[ée]ra|comedy|kabarett|show\b|musical|ballett|ballet|lesung|ausstellung|museum/i],
];

/** Guess a category from the title when the source has none. */
export function guessCategory(text: string, fallback: EventRadarCategory = 'OTHER'): EventRadarCategory {
  for (const [cat, re] of CATEGORY_HINTS) if (re.test(text)) return cat;
  return fallback;
}
