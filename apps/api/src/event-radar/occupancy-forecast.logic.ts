import type {
  OccupancyChangeDto,
  OccupancyDayDto,
  OccupancyHistoryPointDto,
} from '@housekeeping/shared';

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date key n days later (n may be negative). */
export function addDaysKey(key: string, n: number): string {
  const m = key.match(DATE_KEY);
  if (!m) throw new Error(`Invalid date key ${key}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n)).toISOString().slice(0, 10);
}

/** Same day `months` earlier; clamped to the month end (31 May − 3 months = 28/29 Feb). */
export function subtractMonthsKey(key: string, months: number): string {
  const m = key.match(DATE_KEY);
  if (!m) throw new Error(`Invalid date key ${key}`);
  const year = Number(m[1]);
  const month = Number(m[2]) - 1 - months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(Number(m[3]), lastDay))).toISOString().slice(0, 10);
}

/** `stayDate` columns are DATE; Prisma hands them over as UTC midnight. */
export function dateKeyOfDbDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function dbDateOfKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export type SnapshotLike = {
  stayDate: Date;
  capturedAt: Date;
  confirmed: number;
  tentative: number;
  available: number;
  blocked: number;
  arrivals: number;
  departures: number;
  groupConfirmed: number;
  groupProvisional: number;
  occupancyPercent: number;
  guests: number | null;
  guestsIn: number | null;
  guestsOut: number | null;
  adults: number | null;
  children: number | null;
  infants: number | null;
};

export function toOccupancyDayDto(
  row: SnapshotLike,
  base24h: { confirmed: number } | undefined,
  base7d: { confirmed: number } | undefined,
): OccupancyDayDto {
  return {
    date: dateKeyOfDbDate(row.stayDate),
    totalRooms: row.confirmed + row.available + row.blocked,
    confirmed: row.confirmed,
    tentative: row.tentative,
    available: row.available,
    blocked: row.blocked,
    arrivals: row.arrivals,
    departures: row.departures,
    // Confirmed = rooms occupied that night, so what did not arrive today stays from yesterday.
    stays: Math.max(0, row.confirmed - row.arrivals),
    groupRooms: row.groupConfirmed + row.groupProvisional,
    occupancyPercent: row.occupancyPercent,
    guests: row.guests,
    guestsIn: row.guestsIn,
    guestsOut: row.guestsOut,
    adults: row.adults,
    children: row.children,
    infants: row.infants,
    capturedAt: row.capturedAt.toISOString(),
    pickup24h: base24h ? row.confirmed - base24h.confirmed : null,
    pickup7d: base7d ? row.confirmed - base7d.confirmed : null,
  };
}

type Reading = { capturedAt: Date; confirmed: number; tentative: number };

/** Every pair of consecutive readings whose confirmed or tentative rooms differ, newest first. */
export function occupancyChanges(readings: Reading[]): OccupancyChangeDto[] {
  const sorted = [...readings].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  const out: OccupancyChangeDto[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    const delta = cur.confirmed - prev.confirmed;
    const tentativeDelta = cur.tentative - prev.tentative;
    if (delta === 0 && tentativeDelta === 0) continue;
    out.push({
      at: cur.capturedAt.toISOString(),
      previousAt: prev.capturedAt.toISOString(),
      confirmed: cur.confirmed,
      delta,
      tentativeDelta,
    });
  }
  return out.reverse();
}

/** First reading, readings where something changed, and the last reading (oldest first). */
export function historyPoints(readings: Reading[]): OccupancyHistoryPointDto[] {
  const sorted = [...readings].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  return sorted
    .filter(
      (r, i) =>
        i === 0 ||
        i === sorted.length - 1 ||
        r.confirmed !== sorted[i - 1].confirmed ||
        r.tentative !== sorted[i - 1].tentative,
    )
    .map((r) => ({ at: r.capturedAt.toISOString(), confirmed: r.confirmed, tentative: r.tentative }));
}
