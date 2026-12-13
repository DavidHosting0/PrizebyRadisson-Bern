import { zurichDateKey } from './event-radar-time';
import { matchVenue, type KnownVenue } from './venues';

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Equal normalized titles, or the shorter one appears as whole words in the longer ("BEA" in "BEA 2027"). */
export function sameEventTitle(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return ` ${long} `.includes(` ${short} `);
}

type Slot = { title: string; venue?: string | null; startsAt: Date; allDay: boolean };

function knownVenueOf(e: Slot): KnownVenue | null {
  return e.venue?.trim() ? matchVenue(e.venue) : matchVenue(e.title);
}

/**
 * Same arena or hall with a fixed capacity and (nearly) the same start time: one event under
 * two names, e.g. "Fribourg-Gotteron - HC Davos" and "Eishockey NL: Fribourg-Gottéron — HC Davos".
 * Places without a capacity (fair grounds, squares) can hold several events at once and never match.
 */
export function sameVenueSlot(a: Slot, b: Slot): boolean {
  if (a.allDay || b.allDay) return false;
  if (Math.abs(a.startsAt.getTime() - b.startsAt.getTime()) > 30 * 60_000) return false;
  const venue = knownVenueOf(a);
  return !!venue && venue.capacity != null && venue === knownVenueOf(b);
}

/** What mergeDuplicates needs of a stored event row. */
export type MergeRow = Slot & { sourceId: string; city: string };

/**
 * Merges the same event reported by several sources: same city, same start day and the same
 * normalized title (or one title containing the other), or the same arena at the same time.
 * The row of the source with the lowest priority number is kept; the others only add their source.
 */
export function mergeDuplicates<T extends MergeRow>(rows: T[], priorityOf: (sourceId: string) => number) {
  const sorted = [...rows].sort(
    (a, b) => priorityOf(a.sourceId) - priorityOf(b.sourceId) || a.startsAt.getTime() - b.startsAt.getTime(),
  );
  type Group = { main: T; key: string; day: string; others: T[] };
  const groups: Group[] = [];
  // Only rows of the same city and start day can match; index them so thousands of rows stay fast.
  const byCityDay = new Map<string, Group[]>();
  for (const row of sorted) {
    const key = normalizeTitle(row.title);
    const day = zurichDateKey(row.startsAt);
    const bucketKey = `${row.city}|${day}`;
    const bucket = byCityDay.get(bucketKey) ?? [];
    const match = bucket.find(
      (g) => g.main.sourceId !== row.sourceId && (sameEventTitle(g.key, key) || sameVenueSlot(g.main, row)),
    );
    if (match) {
      match.others.push(row);
      continue;
    }
    const group: Group = { main: row, key, day, others: [] };
    groups.push(group);
    bucket.push(group);
    byCityDay.set(bucketKey, bucket);
  }
  return groups;
}
