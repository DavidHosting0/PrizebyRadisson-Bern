import type { ActivityLogRow } from './types';

/** Where the object of an entry can be opened in the app, if anywhere. */
export function objectLink(row: Pick<ActivityLogRow, 'resourceType' | 'resourceId' | 'targetLabel'>):
  | { href: string; label: string }
  | null {
  const id = row.resourceId;
  if (!id) return null;
  const enc = encodeURIComponent(id);
  const name = row.targetLabel;
  switch (row.resourceType) {
    case 'room':
      return { href: `/r/room-management/${enc}`, label: 'Zimmerakte öffnen' };
    case 'puzzleTicket':
      return { href: `/r/puzzle/${enc}`, label: 'Ticket öffnen' };
    case 'reservation':
      return { href: `/r/reservations/${enc}`, label: 'Reservierung öffnen' };
    case 'guide':
      return { href: `/r/guides/${enc}`, label: 'Anleitung öffnen' };
    case 'arrivalRun':
      return { href: `/r/arrival-check/runs/${enc}`, label: 'Anreise-Check öffnen' };
    case 'emmaUpdateRun':
      return { href: `/r/front-office/backup/emma-update/${enc}`, label: 'EMMA-Update öffnen' };
    case 'role':
      return { href: '/a/roles', label: 'Rollen öffnen' };
    case 'user':
      return { href: `/a/activity-log?tab=person&person=${enc}`, label: name ? `Verlauf von ${name}` : 'Verlauf der Person' };
    default:
      return null;
  }
}

const FIELD_LABELS: Record<string, string> = {
  body: 'Text',
  text: 'Text',
  note: 'Notiz',
  notes: 'Notizen',
  comment: 'Kommentar',
  reason: 'Grund',
  status: 'Status',
  name: 'Name',
  title: 'Titel',
  subject: 'Betreff',
  email: 'E-Mail',
  role: 'Rolle',
  roleIds: 'Rollen',
  permissions: 'Rechte',
  roomNumber: 'Zimmer',
  floor: 'Stock',
  date: 'Datum',
  quantity: 'Anzahl',
  count: 'Anzahl',
  description: 'Beschreibung',
  isActive: 'Aktiv',
  enabled: 'Eingeschaltet',
};

function plain(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ja' : 'Nein';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value) && value.every((v) => typeof v === 'string' || typeof v === 'number')) {
    return value.length ? value.join(', ') : '—';
  }
  return JSON.stringify(value);
}

/** The stored request fields as readable pairs ("Status: CLEAN"). */
export function storedFields(row: ActivityLogRow): { label: string; value: string }[] {
  const meta = row.metadata;
  if (!meta || typeof meta !== 'object') return [];
  // New entries keep the chosen request fields under `body`; old ones stored body/params/query.
  const body = row.summary ? (meta as { body?: unknown }).body : meta;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return body === undefined || body === null ? [] : [{ label: 'Angabe', value: plain(body) }];
  }
  return Object.entries(body as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ({ label: FIELD_LABELS[k] ?? k, value: plain(v) }));
}
