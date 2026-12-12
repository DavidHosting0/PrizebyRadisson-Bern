import type { ActivityEvent, TargetType } from './activity-events';

/** Word used when a target could not be named (e.g. the object no longer exists). */
const FALLBACK_NOUN: Partial<Record<TargetType, string>> = {
  room: 'Zimmer',
  roomNumber: 'Zimmer',
  user: 'Person',
  session: 'Person',
  role: 'Rolle',
  roomType: 'Zimmertyp',
  guide: 'Anleitung',
  publicArea: 'Bereich',
  floor: 'Stock',
  shift: 'Schicht',
  dailyTask: 'Aufgabe',
  inspectionTask: 'Zimmer',
  serviceRequest: 'Zimmer',
  damage: 'Zimmer',
  complaint: 'Zimmer',
  breakfastEntry: 'Zimmer',
  breakfastWish: 'Zimmer',
  loan: 'Leihartikel',
  shiftNote: 'Notiz',
  handoverTask: 'Punkt',
  chatMessage: 'Nachricht',
  puzzleTicket: 'Ticket',
  puzzleAttachment: 'Anhang',
  puzzleTeam: 'Team',
  reservation: 'Reservierung',
  arrivalRun: 'Anreise-Check',
  emmaUpdateRun: 'EMMA-Update',
  bernTicket: 'BernTicket',
  bernTicketImport: 'Anreiseliste',
  reviewAlert: 'Hinweis',
  mirusUser: 'Mirus-Person',
  arrivalItem: 'Reservierung',
};

export function fillActivityText(
  text: string,
  labels: Record<string, string | undefined>,
  types: Record<string, TargetType> = {},
): string {
  return text.replace(/\{(\w+)\}/g, (_m, name: string) => {
    const label = labels[name];
    if (label) return label;
    const type = types[name];
    const noun = type ? FALLBACK_NOUN[type] : undefined;
    return noun ? `${noun} (unbekannt)` : '(unbekannt)';
  });
}

export function activityTextFor(event: ActivityEvent, body: unknown): string {
  if (typeof event.text === 'string') return event.text;
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return event.text(record);
}

/** The part of the request body stored as details. */
export function pickBody(body: unknown, keep: ActivityEvent['keep']): unknown {
  if (!keep || body === null || body === undefined) return undefined;
  if (keep === 'all') return body;
  if (typeof body !== 'object' || Array.isArray(body)) return undefined;
  const out: Record<string, unknown> = {};
  for (const key of keep) {
    const value = (body as Record<string, unknown>)[key];
    if (value !== undefined) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

export function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}
