/** Kinds of ArrivalRemark; all but TEXT are found without AI. */
export type RemarkKind = 'LATE' | 'TOGETHER' | 'EARLY' | 'TEXT';

export type NoteEntry = {
  reservationId: string;
  guestName: string | null;
  /** Rooms of one booking are listed together. */
  bookingFileId: string | null;
  detail: string | null;
};

const HEADINGS: Record<Exclude<RemarkKind, 'TEXT'>, string> = {
  LATE: 'Späte Ankunft',
  TOGETHER: 'Zimmer nah beieinander gewünscht',
  EARLY: 'Früher Check-in gewünscht, falls möglich',
};

/** A group note names this many reservations, then only counts. */
const NAMED_IN_GROUP = 3;

type Party = { name: string; reservationIds: string[]; detail: string | null };

function parties(entries: NoteEntry[]): Party[] {
  const byKey = new Map<string, Party>();
  for (const e of entries) {
    const key = `${e.detail ?? ''}|${e.bookingFileId || e.reservationId}`;
    const party = byKey.get(key);
    if (party) party.reservationIds.push(e.reservationId);
    else byKey.set(key, { name: e.guestName?.trim() || 'Ohne Namen', reservationIds: [e.reservationId], detail: e.detail });
  }
  return [...byKey.values()];
}

function partyLabel({ name, reservationIds }: Party): string {
  const rooms = reservationIds.length > 1 ? `, ${reservationIds.length} Zimmer` : '';
  const shown = reservationIds.slice(0, NAMED_IN_GROUP).join(', ');
  return `${name}${rooms} (${shown}${reservationIds.length > NAMED_IN_GROUP ? ' …' : ''})`;
}

/** Arrivals after midnight belong to the end of the night. */
function lateOrder(detail: string | null): string {
  return `${detail?.includes('Mitternacht') ? 1 : 0}${detail ?? ''}`;
}

function entryLines(kind: RemarkKind, entries: NoteEntry[]): string[] {
  const list = parties(entries);
  if (kind === 'LATE') {
    list.sort((a, b) => lateOrder(a.detail).localeCompare(lateOrder(b.detail)));
    return list.map((p) => `• ${p.detail}: ${partyLabel(p)}`);
  }
  return list.map((p) => `• ${partyLabel(p)}`);
}

/** The whole note for the handover. */
export function buildNoteBody(kind: RemarkKind, entries: NoteEntry[]): string {
  if (kind !== 'TEXT') return [HEADINGS[kind], ...entryLines(kind, entries)].join('\n');

  const note = entries[0]?.detail ?? '';
  const list = parties(entries);
  if (list.length === 1) return `${partyLabel(list[0]!)}: ${note}`;
  const named = list.slice(0, NAMED_IN_GROUP).map(partyLabel).join(', ');
  const more = list.slice(NAMED_IN_GROUP).reduce((n, p) => n + p.reservationIds.length, 0);
  return `${note}\n${entries.length} Reservierungen: ${named}${more ? ` und ${more} weitere` : ''}`;
}

/** Only the new reservations, for a note someone has rewritten in the meantime. */
export function buildNoteAddition(kind: RemarkKind, entries: NoteEntry[]): string {
  if (kind === 'TEXT') return `Neu dazu: ${parties(entries).map(partyLabel).join(', ')}`;
  return entryLines(kind, entries).join('\n');
}
