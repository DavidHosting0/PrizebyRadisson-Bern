import { PUZZEL_CATEGORIES, TICKET_TOPICS, type PuzzelTicketRow } from './puzzel';

/**
 * The filters of the Puzzel ticket list. They work on the loaded rows, and
 * every filter's counts respect the other filters: the number next to an entry
 * is what a click on it shows.
 */

export const FILTER_KEYS = ['category', 'urgency', 'reservation', 'topic'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export const FILTER_VALUES: Record<FilterKey, readonly string[]> = {
  // none: not assessed yet
  category: [...PUZZEL_CATEGORIES, 'none'],
  urgency: ['critical', 'high', 'normal', 'low'],
  reservation: ['found', 'choose', 'not_found'],
  topic: TICKET_TOPICS,
};

/** The chosen value per filter; missing means all. */
export type ListFilters = Partial<Record<FilterKey, string>>;

/** The filters in the page's address; unknown values are ignored. */
export function filtersFrom(params: { get(name: string): string | null }): ListFilters {
  const out: ListFilters = {};
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value && FILTER_VALUES[key].includes(value)) out[key] = value;
  }
  return out;
}

type FilterRow = { analysis: Pick<NonNullable<PuzzelTicketRow['analysis']>, 'category' | 'details' | 'reservationStatus'> | null };

/** What a ticket counts as in one filter; a ticket can have several topics. */
function valuesOf(row: FilterRow, key: FilterKey): string[] {
  const a = row.analysis;
  if (key === 'category') return [a?.category ?? 'none'];
  if (key === 'topic') return a?.details?.topics ?? [];
  const value = key === 'urgency' ? a?.details?.urgency : a?.reservationStatus;
  return value ? [value] : [];
}

const matches = (row: FilterRow, filters: ListFilters, except?: FilterKey): boolean =>
  FILTER_KEYS.every((key) => key === except || !filters[key] || valuesOf(row, key).includes(filters[key]));

export const filterRows = <T extends FilterRow>(rows: T[], filters: ListFilters): T[] => rows.filter((r) => matches(r, filters));

export type FilterOption = { value: string; count: number };

/**
 * The entries of one filter: those that occur in the rows (so the list does
 * not jump while filters are combined), and the chosen one.
 */
export function filterOptions(rows: FilterRow[], filters: ListFilters, key: FilterKey): FilterOption[] {
  const occurring = new Set(rows.flatMap((r) => valuesOf(r, key)));
  const counts = new Map<string, number>();
  for (const r of rows) if (matches(r, filters, key)) for (const v of valuesOf(r, key)) counts.set(v, (counts.get(v) ?? 0) + 1);
  return FILTER_VALUES[key]
    .filter((value) => occurring.has(value) || filters[key] === value)
    .map((value) => ({ value, count: counts.get(value) ?? 0 }));
}

/** How many tickets "All" of one filter shows. */
export const filterTotal = (rows: FilterRow[], filters: ListFilters, key: FilterKey): number => rows.filter((r) => matches(r, filters, key)).length;
