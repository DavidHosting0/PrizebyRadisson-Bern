import { PUZZEL_CATEGORIES, TICKET_TOPICS, type DraftState, type PuzzelTicketRow } from './puzzel';

/**
 * The filters of the Puzzel ticket list. They work on the loaded rows, and
 * every filter's counts respect the other filters: the number next to an entry
 * is what a click on it shows.
 */

export const FILTER_KEYS = ['work', 'category', 'urgency', 'reservation', 'topic'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

/**
 * Whose turn it is. answer: a reply is prepared, or gets its invoice by itself
 * once someone answers. decide: something is missing or went wrong, a person
 * has to look. forward: not about an invoice, it goes to the hotel's general
 * mailbox. sent: answered. open: no reply is prepared.
 */
export const WORK_STATES = ['answer', 'decide', 'forward', 'sent', 'open'] as const;
export type WorkState = (typeof WORK_STATES)[number];

const NEEDS_DECISION: DraftState[] = ['needs_invoice', 'invoice_running', 'invoice_failed', 'outdated', 'send_failed', 'send_unclear'];

export function workStateOf(row: { draftState?: DraftState | null; analysis: Pick<NonNullable<PuzzelTicketRow['analysis']>, 'reservationStatus' | 'forward'> | null }): WorkState {
  const state = row.draftState;
  if (state === 'sent' || state === 'sending') return 'sent';
  // Before a prepared reply: it may be from when such tickets were still answered.
  if (row.analysis?.forward && state !== 'send_failed' && state !== 'send_unclear') return 'forward';
  if (state === 'ready') return 'answer';
  if ((state === 'needs_invoice' || state === 'invoice_running') && row.analysis?.reservationStatus === 'found') return 'answer';
  return state && NEEDS_DECISION.includes(state) ? 'decide' : 'open';
}

export const FILTER_VALUES: Record<FilterKey, readonly string[]> = {
  work: WORK_STATES,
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

type FilterRow = {
  draftState?: DraftState | null;
  analysis: Pick<NonNullable<PuzzelTicketRow['analysis']>, 'category' | 'details' | 'reservationStatus' | 'forward'> | null;
};

/** What a ticket counts as in one filter; a ticket can have several topics. */
function valuesOf(row: FilterRow, key: FilterKey): string[] {
  const a = row.analysis;
  if (key === 'work') return [workStateOf(row)];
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

// ---------------------------------------------------------------------------
// Order
// ---------------------------------------------------------------------------

/** newest: as the API sends them. deadline: the reply due first on top, tickets without a deadline below. */
export const SORTS = ['newest', 'oldest', 'deadline'] as const;
export type Sort = (typeof SORTS)[number];

export const sortFrom = (value: string | null): Sort => SORTS.find((s) => s === value) ?? 'newest';

const time = (iso: string | null): number => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(t) ? Infinity : t;
};
const compare = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);

export function sortRows<T extends Pick<PuzzelTicketRow, 'lastActivityAt' | 'respondBy'>>(rows: T[], sort: Sort): T[] {
  if (sort === 'newest') return rows;
  const by = sort === 'oldest' ? (r: T) => time(r.lastActivityAt) : (r: T) => time(r.respondBy);
  return [...rows].sort((a, b) => compare(by(a), by(b)));
}
