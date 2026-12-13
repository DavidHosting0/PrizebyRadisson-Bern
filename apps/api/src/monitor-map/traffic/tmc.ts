import { TMC_LINES, TMC_POINTS, TMC_TABLE } from './tmc-bern';

/**
 * TMC location codes (ALERT-C, Swiss table 9) around Bern. ASTRA traffic messages and traffic
 * counters name places by these codes; the table gives each code a position, a name, its road and
 * the next code in either direction ("positive" runs from the road's first-named end to the second).
 */

/** [road number ("A1", "H6" or ""), first-named end, second-named end] */
export type TmcLineRow = [string, string, string];
/** [code, latitude, longitude, name, line, previous code (negative direction), next code (positive), junction number] */
export type TmcPointRow = [number, number, number, string, number, number, number, string];

export type TmcDirection = 'positive' | 'negative' | 'both' | 'unknown';

export type TmcPoint = {
  code: number;
  lat: number;
  lon: number;
  name: string;
  road: string | null;
  /** Junction number on motorways ("37"), else null. */
  junction: string | null;
  /** Where the positive direction leads ("Zürich") and where the negative one does ("Bern"). */
  towardsPositive: string | null;
  towardsNegative: string | null;
  previous: number | null;
  next: number | null;
};

export { TMC_TABLE };

const POINTS = new Map<number, TmcPoint>();
for (const [code, lat, lon, name, line, previous, next, junction] of TMC_POINTS) {
  const row = TMC_LINES[line];
  POINTS.set(code, {
    code,
    lat,
    lon,
    name,
    road: row?.[0] || null,
    junction: junction || null,
    towardsPositive: row?.[2] || null,
    towardsNegative: row?.[1] || null,
    previous: previous || null,
    next: next || null,
  });
}

export function tmcPoint(code: number | null | undefined): TmcPoint | null {
  return code == null ? null : (POINTS.get(code) ?? null);
}

export function allTmcPoints(): TmcPoint[] {
  return [...POINTS.values()];
}

/** The neighbour in the direction of travel. */
export function stepTmc(point: TmcPoint, direction: 'positive' | 'negative'): TmcPoint | null {
  return tmcPoint(direction === 'positive' ? point.next : point.previous);
}

const MAX_STEPS = 60;

/**
 * Codes from `from` to `to` along the road, in the direction of travel. Messages give the head of
 * the extent (primary) and its tail (secondary); for "both" or "unknown" either way is tried.
 * Returns the codes known around Bern, or null when the two do not lie on one road here.
 */
export function tmcChain(from: number, to: number, direction: TmcDirection): { codes: number[]; direction: 'positive' | 'negative' } | null {
  const start = tmcPoint(from);
  if (!start || !tmcPoint(to)) return null;
  if (from === to) return { codes: [from], direction: direction === 'negative' ? 'negative' : 'positive' };
  const order: Array<'positive' | 'negative'> =
    direction === 'negative' ? ['negative', 'positive'] : ['positive', 'negative'];
  for (const dir of order) {
    const codes = [from];
    let point: TmcPoint | null = start;
    for (let i = 0; i < MAX_STEPS && point; i++) {
      point = stepTmc(point, dir);
      if (!point) break;
      codes.push(point.code);
      if (point.code === to) return { codes, direction: dir };
    }
  }
  return null;
}

/** "Richtung Zürich": the end the direction of travel leads to. */
export function towardsName(point: TmcPoint, direction: TmcDirection): string | null {
  if (direction === 'positive') return point.towardsPositive;
  if (direction === 'negative') return point.towardsNegative;
  return null;
}

export function directionOf(value: string | null | undefined): TmcDirection {
  const v = (value ?? '').toLowerCase();
  if (v === 'positive' || v === 'negative' || v === 'both') return v;
  return 'unknown';
}

/** Key of the stretch between two neighbouring codes, in the direction of travel. */
export function segmentKey(from: number, to: number): string {
  return `${from}>${to}`;
}

/** Every stretch between neighbours around Bern, both directions of travel. */
export function allSegmentPairs(): Array<[TmcPoint, TmcPoint]> {
  const pairs: Array<[TmcPoint, TmcPoint]> = [];
  for (const p of POINTS.values()) {
    const next = tmcPoint(p.next);
    if (!next) continue;
    pairs.push([p, next], [next, p]);
  }
  return pairs;
}
