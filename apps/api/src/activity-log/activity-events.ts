import { ActivityLogArea, ActivityLogImportance, ActivityLogKind } from '@prisma/client';
import { AI_MODULES, isAiModuleId } from '@housekeeping/shared';

/**
 * Every API route that should appear in the activity log, keyed by
 * `METHOD /controller/path/:param` exactly as declared in the controllers
 * (without the `/api/v1` prefix).
 *
 * - Every POST/PUT/PATCH/DELETE route must have an entry (see activity-events.test.ts).
 * - GET routes are only logged when listed here (opening sensitive guest data).
 * - `text` is the sentence after the person's name: "Maria Muster" + "hat Zimmer 214 als sauber gemeldet".
 *   `{name}` placeholders are filled from `targets`.
 */

export type TargetType =
  | 'plain' // value as is (e.g. a person's name from the request)
  | 'quoted' // „value“, with an optional prefix
  | 'room'
  | 'roomNumber'
  | 'user'
  | 'session'
  | 'role'
  | 'roomType'
  | 'guide'
  | 'publicArea'
  | 'floor'
  | 'shift'
  | 'dailyTask'
  | 'inspectionTask'
  | 'serviceRequest'
  | 'damage'
  | 'lostFound'
  | 'complaint'
  | 'breakfastEntry'
  | 'breakfastWish'
  | 'loanItem'
  | 'loan'
  | 'shiftNote'
  | 'handoverTask'
  | 'chatMessage'
  | 'puzzleTicket'
  | 'puzzleAttachment'
  | 'puzzleTeam'
  | 'reservation'
  | 'arrivalRun'
  | 'emmaUpdateRun'
  | 'monitorFeed'
  | 'bernTicket'
  | 'bernTicketImport'
  | 'reviewAlert'
  | 'mirusUser'
  | 'arrivalItem'
  | 'announcement'
  | 'eventRadarSource'
  | 'dataKeyTest';

export type TargetSpec = {
  type: TargetType;
  from: 'param' | 'body';
  key: string;
  /** For `quoted`: word in front of the quoted value, e.g. "Rolle" → Rolle „Gouvernante“. */
  prefix?: string;
  /** Used when this target has no value (e.g. optional body field). */
  fallback?: TargetSpec;
};

export type ActivityText = string | ((body: Record<string, unknown>) => string);

export type ActivityEvent = {
  action: string;
  area: ActivityLogArea;
  /** SKIP = never stored (pure noise such as token refresh or upload preparation). */
  importance: ActivityLogImportance | 'SKIP';
  kind: ActivityLogKind;
  text: ActivityText;
  /** Sentence when the request failed. Default: `text` with "(fehlgeschlagen)". */
  failText?: string;
  /** The first target names the entry (`targetLabel`, `resourceType`, `resourceId`). */
  targets?: Record<string, TargetSpec>;
  /** Request body fields stored as details: 'all' (sanitized) or a list of field names. */
  keep?: 'all' | readonly string[];
};

const { AUTH, ROOMS, GUESTS, TEAM, USERS, SETTINGS, INTEGRATIONS } = ActivityLogArea;
const { IMPORTANT, NORMAL, TECHNICAL } = ActivityLogImportance;

type Extra = Partial<Omit<ActivityEvent, 'action' | 'area' | 'importance' | 'text'>>;

function ev(
  action: string,
  area: ActivityLogArea,
  importance: ActivityLogImportance,
  text: ActivityText,
  extra: Extra = {},
): ActivityEvent {
  return { action, area, importance, kind: ActivityLogKind.CHANGE, text, ...extra };
}

/** Opening sensitive data. Logged once per person and object every 30 minutes. */
function view(
  action: string,
  area: ActivityLogArea,
  importance: ActivityLogImportance,
  text: string,
  extra: Extra = {},
): ActivityEvent {
  return { action, area, importance, kind: ActivityLogKind.VIEW, text, ...extra };
}

function skip(action: string, area: ActivityLogArea): ActivityEvent {
  return { action, area, importance: 'SKIP', kind: ActivityLogKind.CHANGE, text: '' };
}

const param = (type: TargetType, key = 'id'): TargetSpec => ({ type, from: 'param', key });
const body = (type: TargetType, key: string, fallback?: TargetSpec): TargetSpec => ({
  type,
  from: 'body',
  key,
  fallback,
});
const quoted = (key: string, prefix?: string): TargetSpec => ({ type: 'quoted', from: 'body', key, prefix });

const room = param('room', 'roomId');
const ticket = param('puzzleTicket');
const reservation = param('reservation', 'reservationId');

/** Names of the API keys on /a/data-keys, as the admin page shows them. */
export const DATA_KEY_NAMES: ReadonlyMap<string, string> = new Map([
  ['otdGtfsRt', 'GTFS-RT'],
  ['otdSiriSx', 'SIRI-SX'],
  ['otdOjp', 'OJP 2.0'],
  ['otdTraffic', 'Verkehrsmeldungen ASTRA'],
  ['otdTrafficCounters', 'Verkehrszähler ASTRA'],
  ['openskyClientId', 'OpenSky Client-ID'],
  ['openskyClientSecret', 'OpenSky Client-Secret'],
  ['opensky', 'OpenSky-Anmeldung'],
]);

function dataKeyNames(ids: unknown[]): string[] {
  return ids.flatMap((id) => (typeof id === 'string' && DATA_KEY_NAMES.has(id) ? [DATA_KEY_NAMES.get(id)!] : []));
}

/** Says which keys were set or deleted, never their values. */
export function dataKeysText(b: Record<string, unknown>): string {
  const values =
    b.values && typeof b.values === 'object' && !Array.isArray(b.values) ? (b.values as Record<string, unknown>) : {};
  const set = dataKeyNames(Object.keys(values).filter((id) => typeof values[id] === 'string' && values[id] !== ''));
  const cleared = dataKeyNames(Array.isArray(b.clear) ? b.clear : []);
  const parts = [
    ...(set.length > 0 ? [`neu: ${set.join(', ')}`] : []),
    ...(cleared.length > 0 ? [`gelöscht: ${cleared.join(', ')}`] : []),
  ];
  return parts.length > 0 ? `hat Daten-Keys geändert (${parts.join('; ')})` : 'hat die Daten-Keys gespeichert';
}

function aiModuleNames(ids: unknown[]): string[] {
  return ids.flatMap((id) => (isAiModuleId(id) ? [AI_MODULES[id].label] : []));
}

export function aiConfigText(b: Record<string, unknown>): string {
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const keys = obj(b.keys);
  const set = aiModuleNames(Object.keys(keys).filter((id) => typeof keys[id] === 'string' && keys[id] !== ''));
  const cleared = aiModuleNames(Array.isArray(b.clear) ? b.clear : []);
  const models = aiModuleNames(Object.keys(obj(b.tiers)));
  const parts = [
    ...(set.length > 0 ? [`neuer Key: ${set.join(', ')}`] : []),
    ...(cleared.length > 0 ? [`Key gelöscht: ${cleared.join(', ')}`] : []),
    ...(models.length > 0 ? [`Modell: ${models.join(', ')}`] : []),
  ];
  return parts.length > 0 ? `hat die KI-Einstellungen geändert (${parts.join('; ')})` : 'hat die KI-Einstellungen gespeichert';
}

export function aiKeyTestText(b: Record<string, unknown>): string {
  const [name] = aiModuleNames([b.module]);
  return name ? `hat den KI-Key für ${name} geprüft` : 'hat einen KI-Key geprüft';
}

export const ACTIVITY_EVENTS: Readonly<Record<string, ActivityEvent>> = {
  // ─── Anmeldung ──────────────────────────────────────────────────────────────
  'POST /auth/login': ev('auth.login', AUTH, IMPORTANT, 'hat sich angemeldet', {
    failText: 'konnte sich nicht anmelden',
  }),
  'POST /auth/logout': ev('auth.logout', AUTH, IMPORTANT, 'hat sich abgemeldet'),
  'POST /auth/refresh': skip('auth.refresh', AUTH),
  'POST /sessions/:id/end': ev('sessions.end', USERS, IMPORTANT, 'hat die Sitzung von {user} beendet', {
    targets: { user: param('session') },
  }),

  // ─── Benutzer & Rechte ──────────────────────────────────────────────────────
  'POST /users': ev('users.create', USERS, IMPORTANT, 'hat das Konto von {user} angelegt', {
    targets: { user: body('plain', 'name') },
    keep: 'all',
  }),
  'PATCH /users/:userId': ev('users.update', USERS, IMPORTANT, 'hat das Konto von {user} bearbeitet', {
    targets: { user: param('user', 'userId') },
    keep: 'all',
  }),
  'DELETE /users/:userId': ev('users.delete', USERS, IMPORTANT, 'hat das Konto von {user} gelöscht', {
    targets: { user: param('user', 'userId') },
  }),
  'POST /users/me/avatar/presign': skip('users.avatar.presign', USERS),
  'PATCH /users/me/avatar': ev('users.avatar.update', USERS, NORMAL, 'hat das eigene Profilbild geändert'),
  'DELETE /users/me/avatar': ev('users.avatar.delete', USERS, NORMAL, 'hat das eigene Profilbild entfernt'),
  'PATCH /users/me/locale': ev('users.locale.update', USERS, TECHNICAL, 'hat die eigene Sprache geändert', {
    keep: ['locale'],
  }),

  'POST /roles': ev('roles.create', USERS, IMPORTANT, 'hat {role} angelegt', {
    targets: { role: quoted('name', 'Rolle') },
    keep: 'all',
  }),
  'PATCH /roles/:id': ev('roles.update', USERS, IMPORTANT, 'hat {role} bearbeitet', {
    targets: { role: param('role') },
    keep: 'all',
  }),
  'DELETE /roles/:id': ev('roles.delete', USERS, IMPORTANT, 'hat {role} gelöscht', {
    targets: { role: param('role') },
  }),
  'PATCH /roles/:id/position': ev('roles.position', USERS, NORMAL, 'hat die Reihenfolge der Rollen geändert', {
    targets: { role: param('role') },
  }),
  'POST /roles/reorder': ev('roles.reorder', USERS, NORMAL, 'hat die Reihenfolge der Rollen geändert'),
  'PUT /roles/:id/members': ev('roles.members.set', USERS, IMPORTANT, 'hat die Mitglieder von {role} festgelegt', {
    targets: { role: param('role') },
    keep: 'all',
  }),
  'POST /roles/:id/members/:userId': ev('roles.members.add', USERS, IMPORTANT, 'hat {user} zu {role} hinzugefügt', {
    targets: { user: param('user', 'userId'), role: param('role') },
  }),
  'DELETE /roles/:id/members/:userId': ev('roles.members.remove', USERS, IMPORTANT, 'hat {user} aus {role} entfernt', {
    targets: { user: param('user', 'userId'), role: param('role') },
  }),

  // ─── Zimmer & Reinigung ─────────────────────────────────────────────────────
  'POST /rooms/:roomId/mark-clean': ev('rooms.mark_clean', ROOMS, NORMAL, 'hat {room} als sauber gemeldet', {
    targets: { room },
  }),
  'POST /rooms/:roomId/status': ev('rooms.set_status', ROOMS, NORMAL, 'hat den Status von {room} geändert', {
    targets: { room },
    keep: 'all',
  }),
  'PATCH /rooms/:roomId': ev('rooms.update', ROOMS, NORMAL, 'hat {room} bearbeitet', {
    targets: { room },
    keep: 'all',
  }),
  'PATCH /rooms/:roomId/checklist/tasks/:taskId': ev(
    'checklists.task.update',
    ROOMS,
    TECHNICAL,
    'hat die Checkliste von {room} aktualisiert',
    { targets: { room }, keep: ['status'] },
  ),
  'POST /rooms/:roomId/checklist/reopen': ev('checklists.reopen', ROOMS, NORMAL, 'hat die Checkliste von {room} wieder geöffnet', {
    targets: { room },
  }),
  'POST /rooms/:roomId/photos/presign': skip('photos.presign', ROOMS),
  'POST /rooms/:roomId/photos/complete': ev('photos.complete', ROOMS, NORMAL, 'hat ein Foto von {room} hochgeladen', {
    targets: { room },
  }),
  'POST /inspections': ev('inspections.create', ROOMS, NORMAL, 'hat {room} kontrolliert', {
    targets: { room: body('room', 'roomId') },
    keep: ['passed', 'notes'],
  }),

  'POST /assignments': ev('assignments.create', ROOMS, NORMAL, 'hat {room} an {user} zugeteilt', {
    targets: { room: body('room', 'roomId'), user: body('user', 'housekeeperUserId') },
  }),
  'DELETE /assignments/room/:roomId': ev('assignments.unassign', ROOMS, NORMAL, 'hat die Zuteilung von {room} entfernt', {
    targets: { room },
  }),
  'POST /assignments/suggestions': ev('assignments.suggestions', ROOMS, TECHNICAL, 'hat Zuteilungs-Vorschläge geholt'),
  'POST /assignments/run-auto': ev('assignments.run_auto', ROOMS, NORMAL, 'hat die automatische Zuteilung gestartet'),
  'POST /assignments/inspection-tasks/:id/claim': ev(
    'assignments.inspection.claim',
    ROOMS,
    NORMAL,
    'hat die Kontrolle von {room} übernommen',
    { targets: { room: param('inspectionTask') } },
  ),
  'POST /assignments/inspection-tasks/:id/release': ev(
    'assignments.inspection.release',
    ROOMS,
    NORMAL,
    'hat die Kontrolle von {room} wieder abgegeben',
    { targets: { room: param('inspectionTask') } },
  ),
  'POST /assignments/daily-plan/suggest': ev('assignments.daily_plan.suggest', ROOMS, TECHNICAL, 'hat Vorschläge für den Tagesplan geholt'),
  'POST /assignments/daily-plan/preview': ev('assignments.daily_plan.preview', ROOMS, TECHNICAL, 'hat eine Vorschau des Tagesplans erstellt'),
  'POST /assignments/daily-plan/run': ev('assignments.daily_plan.run', ROOMS, NORMAL, 'hat die automatische Zuteilung für den Tagesplan gestartet'),
  'POST /assignments/daily-plan/save': ev('assignments.daily_plan.save', ROOMS, NORMAL, 'hat den Tagesplan gespeichert'),
  'POST /assignments/daily-plan/reset': ev('assignments.daily_plan.reset', ROOMS, NORMAL, 'hat den Tagesplan zurückgesetzt'),
  'PATCH /assignments/daily-plan/tasks/:id': ev('assignments.daily_task.update', ROOMS, NORMAL, 'hat die Aufgabe für {task} geändert', {
    targets: { task: param('dailyTask') },
    keep: 'all',
  }),
  'POST /assignments/daily-plan/tasks/:id/complete': ev(
    'assignments.daily_task.complete',
    ROOMS,
    NORMAL,
    'hat {task} als erledigt markiert',
    { targets: { task: param('dailyTask') }, keep: 'all' },
  ),
  'POST /assignments/daily-plan/tasks/:id/presign-evidence': skip('assignments.daily_task.presign_evidence', ROOMS),
  'POST /assignments/daily-plan/skip': ev('assignments.daily_plan.skip', ROOMS, NORMAL, 'hat {room} heute aus dem Tagesplan genommen', {
    targets: { room: body('room', 'roomId') },
    keep: 'all',
  }),
  'DELETE /assignments/daily-plan/skip/:roomId': ev(
    'assignments.daily_plan.unskip',
    ROOMS,
    NORMAL,
    'hat {room} wieder in den Tagesplan aufgenommen',
    { targets: { room } },
  ),
  'PATCH /assignments/daily-plan/late-shift': ev(
    'assignments.daily_plan.late_shift',
    ROOMS,
    NORMAL,
    'hat die Spätschicht von {user} angepasst',
    { targets: { user: body('user', 'userId') }, keep: 'all' },
  ),

  'POST /service-requests': ev('service_requests.create', ROOMS, NORMAL, 'hat einen Service-Auftrag für {room} erstellt', {
    targets: { room: body('room', 'roomId') },
    keep: ['typeId', 'priority', 'description'],
  }),
  'POST /service-requests/:id/claim': ev('service_requests.claim', ROOMS, NORMAL, 'hat den Service-Auftrag für {room} übernommen', {
    targets: { room: param('serviceRequest') },
  }),
  'PATCH /service-requests/:id': ev('service_requests.update', ROOMS, NORMAL, 'hat den Service-Auftrag für {room} bearbeitet', {
    targets: { room: param('serviceRequest') },
    keep: 'all',
  }),
  'POST /service-requests/:id/cancel': ev('service_requests.cancel', ROOMS, NORMAL, 'hat den Service-Auftrag für {room} storniert', {
    targets: { room: param('serviceRequest') },
  }),

  'POST /lost-found/presign': skip('lost_found.presign', ROOMS),
  'POST /lost-found': ev('lost_found.create', ROOMS, NORMAL, 'hat eine Fundsache erfasst', {
    targets: { room: body('room', 'roomId') },
    keep: 'all',
  }),
  'PATCH /lost-found/:id': ev('lost_found.update', ROOMS, NORMAL, 'hat die Fundsache {item} bearbeitet', {
    targets: { item: param('lostFound') },
    keep: 'all',
  }),
  'POST /damage-reports/presign': skip('damage.presign', ROOMS),
  'POST /damage-reports': ev('damage.create', ROOMS, NORMAL, 'hat einen Schaden in {room} gemeldet', {
    targets: { room: body('room', 'roomId') },
    keep: 'all',
  }),
  'PATCH /damage-reports/:id': ev('damage.update', ROOMS, NORMAL, 'hat den Schaden in {room} bearbeitet', {
    targets: { room: param('damage') },
    keep: 'all',
  }),

  // ─── Gäste & Reservierungen ─────────────────────────────────────────────────
  'GET /reservations/:reservationId': view('reservations.view', GUESTS, NORMAL, 'hat {res} geöffnet', {
    targets: { res: reservation },
  }),
  'POST /reservations/:reservationId/fetch-detail': view(
    'reservations.fetch_detail',
    GUESTS,
    NORMAL,
    'hat die Details von {res} geladen',
    { targets: { res: reservation } },
  ),
  'POST /reservations/:reservationId/fetch-folio': view('reservations.fetch_folio', GUESTS, NORMAL, 'hat das Folio von {res} geöffnet', {
    targets: { res: reservation },
  }),
  'POST /reservations/:reservationId/move-folio-charge': ev(
    'reservations.move_folio_charge',
    GUESTS,
    IMPORTANT,
    'hat eine Folio-Buchung von {res} verschoben',
    { targets: { res: reservation }, keep: 'all' },
  ),
  'POST /reservations/sync': ev('reservations.sync', GUESTS, NORMAL, 'hat die Reservierungen neu geladen'),
  'POST /reservations/room-suggestions/unassigned': ev(
    'reservations.room_suggestions.unassigned',
    GUESTS,
    TECHNICAL,
    'hat offene Zimmerzuteilungen gemeldet',
  ),
  'POST /reservations/room-suggestions/emma-rooms': ev(
    'reservations.room_suggestions.emma_rooms',
    GUESTS,
    TECHNICAL,
    'hat die Zimmer aus EMMA abgeglichen',
  ),
  'POST /reservations/room-suggestions/accept': ev(
    'reservations.room_suggestions.accept_all',
    GUESTS,
    NORMAL,
    'hat mehrere Zimmer auf einmal zugeteilt',
    { keep: 'all' },
  ),
  'POST /reservations/room-suggestions/auto': ev(
    'reservations.room_suggestions.auto',
    GUESTS,
    IMPORTANT,
    'hat das automatische Zuteilen der Zimmer umgestellt',
    { keep: 'all' },
  ),
  'POST /reservations/:reservationId/room-suggestion/keep': ev(
    'reservations.room_suggestion.keep',
    GUESTS,
    NORMAL,
    'hat festgelegt, ob {res} {room} behält',
    { targets: { res: reservation, room: body('roomNumber', 'roomNumber') }, keep: ['keep'] },
  ),
  'POST /reservations/:reservationId/room-suggestion/auto-test': ev(
    'reservations.room_suggestion.auto_test',
    GUESTS,
    IMPORTANT,
    'hat das automatische Zuteilen mit {res} in EMMA ausprobiert',
    { targets: { res: reservation } },
  ),
  'POST /room-holds': ev('room_holds.create', ROOMS, NORMAL, 'hat Zimmer für einen Zeitraum gesperrt', { keep: 'all' }),
  'POST /room-holds/conflicts': skip('room_holds.conflicts', ROOMS),
  'PATCH /room-holds/:id': ev('room_holds.update', ROOMS, NORMAL, 'hat eine Zimmersperre geändert', { keep: 'all' }),
  'DELETE /room-holds/:id': ev('room_holds.delete', ROOMS, NORMAL, 'hat eine Zimmersperre aufgehoben'),
  'POST /reservations/:reservationId/room-suggestion/accept': ev(
    'reservations.room_suggestion.accept',
    GUESTS,
    NORMAL,
    'hat {res} {room} zugeteilt',
    { targets: { res: reservation, room: body('roomNumber', 'roomNumber') } },
  ),
  'POST /reservations/:reservationId/room-suggestion/shift': ev(
    'reservations.room_suggestion.shift',
    GUESTS,
    NORMAL,
    'hat für {res} einen anderen Zimmervorschlag gewählt',
    { targets: { res: reservation } },
  ),
  'POST /reservations/:reservationId/room-suggestion/arriving-now': ev(
    'reservations.room_suggestion.arriving_now',
    GUESTS,
    NORMAL,
    'hat {res} als „kommt jetzt an“ markiert',
    { targets: { res: reservation } },
  ),
  'POST /departures/refresh': ev('departures.refresh', GUESTS, TECHNICAL, 'hat die Abreisen neu geladen'),

  'POST /arrival-check/sync': ev('arrival_check.sync', GUESTS, TECHNICAL, 'hat die Anreisen für den Anreise-Check neu geladen'),
  'POST /arrival-check/runs': ev('arrival_check.run.create', GUESTS, NORMAL, 'hat einen Anreise-Check vorbereitet', {
    keep: 'all',
  }),
  'POST /arrival-check/runs/:id/execute': ev('arrival_check.run.execute', GUESTS, NORMAL, 'hat {run} gestartet', {
    targets: { run: param('arrivalRun') },
  }),
  'POST /arrival-check/runs/:id/retry-failed': ev(
    'arrival_check.run.retry_failed',
    GUESTS,
    NORMAL,
    'hat für {run} die fehlgeschlagenen Reservierungen erneut geprüft',
    { targets: { run: param('arrivalRun') } },
  ),
  'POST /arrival-check/runs/:id/cancel': ev('arrival_check.run.cancel', GUESTS, NORMAL, 'hat {run} abgebrochen', {
    targets: { run: param('arrivalRun') },
  }),
  'POST /arrival-check/runs/:id/stop-watch': ev(
    'arrival_check.run.stop_watch',
    GUESTS,
    NORMAL,
    'hat bei {run} das Nachprüfen neuer Buchungen beendet',
    { targets: { run: param('arrivalRun') } },
  ),
  'POST /arrival-check/manual-cases/:itemId/resolve': ev(
    'arrival_check.manual_case.resolve',
    GUESTS,
    NORMAL,
    'hat den offenen Anreise-Check-Fall zu {item} als erledigt markiert',
    { targets: { item: param('arrivalItem', 'itemId') } },
  ),
  'GET /arrival-check/runs/:id': view('arrival_check.run.view', GUESTS, NORMAL, 'hat die Ergebnisse für {run} geöffnet', {
    targets: { run: param('arrivalRun') },
  }),

  'GET /front-office/backup-overview': view('front_office.backup_overview.view', GUESTS, NORMAL, 'hat die Backup-Übersicht der Gäste geöffnet'),
  'POST /front-office/emma-update': ev('front_office.emma_update.start', GUESTS, NORMAL, 'hat ein EMMA-Update gestartet', {
    keep: 'all',
  }),
  'GET /front-office/emma-update/:id/pdf': view(
    'front_office.emma_update.pdf',
    GUESTS,
    IMPORTANT,
    'hat das PDF von {run} mit Gästedaten heruntergeladen',
    { targets: { run: param('emmaUpdateRun') } },
  ),
  'GET /front-office/emma-update/:id/reservations/:reservationId': view(
    'front_office.emma_update.dossier',
    GUESTS,
    NORMAL,
    'hat das Dossier von {res} geöffnet',
    { targets: { res: reservation } },
  ),
  'GET /print/registration-card/:reservationId': view(
    'print.registration_card',
    GUESTS,
    NORMAL,
    'hat den Meldeschein für {res} geöffnet',
    { targets: { res: reservation } },
  ),
  'POST /print/jobs/registration-card': ev(
    'print.job.registration_card',
    GUESTS,
    NORMAL,
    'hat den Meldeschein für {res} gedruckt',
    { targets: { res: body('reservation', 'reservationId') } },
  ),
  'POST /print/printers/:id/test-page': ev('print.job.test_page', SETTINGS, TECHNICAL, 'hat eine Testseite gedruckt'),
  'PATCH /print/printers/:id': ev('print.printer.update', SETTINGS, NORMAL, 'hat einen Drucker bearbeitet', { keep: 'all' }),
  'PUT /print/automatic/:kind': ev('print.automatic', SETTINGS, NORMAL, 'hat den Drucker für das Übergabeblatt gewählt', { keep: 'all' }),
  'POST /print/stations': ev('print.station.create', SETTINGS, IMPORTANT, 'hat den Druck-PC {name} angelegt', {
    targets: { name: quoted('name') },
  }),
  'POST /print/stations/:id/pairing-code': ev(
    'print.station.pairing_code',
    SETTINGS,
    IMPORTANT,
    'hat einen Kopplungscode für einen Druck-PC erstellt',
  ),
  'POST /print/stations/:id/stick-code': ev(
    'print.station.stick_code',
    SETTINGS,
    IMPORTANT,
    'hat die Verbindungsdatei für einen Druck-PC erstellt',
  ),
  'DELETE /print/stations/:id': ev('print.station.delete', SETTINGS, IMPORTANT, 'hat einen Druck-PC entfernt'),
  // The print computer itself; nobody is signed in there.
  'POST /print/station/pair': ev('print.station.pair', SETTINGS, IMPORTANT, 'hat einen Druck-PC gekoppelt', {
    failText: 'wollte einen Druck-PC mit einem falschen Code koppeln',
  }),
  'PUT /print/station/printers': skip('print.station.printers', SETTINGS),
  'POST /print/station/jobs/:id': skip('print.station.job', SETTINGS),
  'GET /room-management/rooms/:roomId': view('room_management.room.view', GUESTS, NORMAL, 'hat die Zimmerakte von {room} geöffnet', {
    targets: { room },
  }),

  'POST /breakfast/entries': ev('breakfast.entry.upsert', GUESTS, NORMAL, 'hat das Frühstück für {room} erfasst', {
    targets: { room: body('room', 'roomId', body('roomNumber', 'roomNumber')) },
    keep: 'all',
  }),
  'PATCH /breakfast/entries/:id/serve': ev(
    'breakfast.entry.serve',
    GUESTS,
    NORMAL,
    (b) =>
      b.served === false
        ? 'hat beim Frühstück {room} wieder als offen markiert'
        : 'hat beim Frühstück {room} als bedient markiert',
    { targets: { room: param('breakfastEntry') } },
  ),
  'POST /breakfast/wishes': ev('breakfast.wish.create', GUESTS, NORMAL, 'hat einen Frühstückswunsch für {room} erfasst', {
    targets: { room: body('room', 'roomId') },
    keep: 'all',
  }),
  'PATCH /breakfast/wishes/:id': ev('breakfast.wish.update', GUESTS, NORMAL, 'hat den Frühstückswunsch für {room} bearbeitet', {
    targets: { room: param('breakfastWish') },
    keep: 'all',
  }),
  'DELETE /breakfast/wishes/:id': ev('breakfast.wish.delete', GUESTS, NORMAL, 'hat den Frühstückswunsch für {room} gelöscht', {
    targets: { room: param('breakfastWish') },
  }),

  'POST /complaints': ev('complaints.create', GUESTS, NORMAL, 'hat eine Gästebeschwerde erfasst', {
    targets: { room: body('room', 'roomId') },
    keep: 'all',
  }),
  'PATCH /complaints/:id': ev('complaints.update', GUESTS, NORMAL, 'hat eine Gästebeschwerde bearbeitet', {
    targets: { room: param('complaint') },
    keep: 'all',
  }),

  'POST /loans': ev('loans.create', GUESTS, NORMAL, 'hat {item} an {room} ausgeliehen', {
    targets: { room: body('room', 'roomId'), item: body('loanItem', 'catalogItemId') },
  }),
  'POST /loans/:id/return': ev('loans.return', GUESTS, NORMAL, 'hat die Rückgabe von {loan} erfasst', {
    targets: { loan: param('loan') },
  }),
  'GET /review-analyzer/export': view('review_analyzer.export', GUESTS, NORMAL, 'hat Gästebewertungen exportiert'),

  // ─── Team & Chat ────────────────────────────────────────────────────────────
  'POST /team-chat/presign': skip('team_chat.presign', TEAM),
  'POST /team-chat/messages': ev('team_chat.message.create', TEAM, NORMAL, 'hat im Team-Chat geschrieben', {
    keep: ['body', 'replyToId', 'mentionUserIds'],
  }),
  'POST /team-chat/messages/:messageId/reactions': ev('team_chat.reaction', TEAM, TECHNICAL, 'hat auf {msg} reagiert', {
    targets: { msg: param('chatMessage', 'messageId') },
    keep: 'all',
  }),
  'DELETE /team-chat/messages/:messageId': ev('team_chat.message.delete', TEAM, NORMAL, 'hat {msg} gelöscht', {
    targets: { msg: param('chatMessage', 'messageId') },
  }),
  // Private chats: who writes to whom is nobody else's business, so nothing of it is logged.
  'POST /direct-chats/:userId/presign': skip('direct_chat.presign', TEAM),
  'POST /direct-chats/:userId/messages': skip('direct_chat.message', TEAM),
  'POST /direct-chats/:userId/messages/:messageId/reactions': skip('direct_chat.reaction', TEAM),
  'DELETE /direct-chats/:userId/messages/:messageId': skip('direct_chat.delete', TEAM),
  'POST /direct-chats/:userId/read': skip('direct_chat.read', TEAM),
  'PATCH /direct-chats/:userId': skip('direct_chat.settings', TEAM),
  'POST /team-chat/announcements': ev(
    'team_chat.announcement.create',
    TEAM,
    NORMAL,
    (b) =>
      Array.isArray(b.pollOptions) && b.pollOptions.length > 0
        ? 'hat die Ankündigung {title} mit Abstimmung veröffentlicht'
        : 'hat die Ankündigung {title} veröffentlicht',
    { targets: { title: quoted('title') }, keep: ['title', 'body', 'expiresAt', 'pollOptions', 'pollMultiple'] },
  ),
  // Which option someone picked is not stored, only that they voted.
  'POST /team-chat/announcements/:id/vote': ev('team_chat.announcement.vote', TEAM, TECHNICAL, 'hat bei der Ankündigung {ann} abgestimmt', {
    targets: { ann: param('announcement') },
  }),
  'POST /team-chat/announcements/:id/dismiss': ev(
    'team_chat.announcement.dismiss',
    TEAM,
    TECHNICAL,
    'hat die Ankündigung {ann} gelesen und geschlossen',
    { targets: { ann: param('announcement') } },
  ),
  'POST /team-chat/announcements/:id/end': ev('team_chat.announcement.end', TEAM, NORMAL, 'hat die Ankündigung {ann} vorzeitig beendet', {
    targets: { ann: param('announcement') },
  }),

  'POST /guides': ev('guides.create', TEAM, NORMAL, 'hat {guide} erstellt', {
    targets: { guide: quoted('title', 'Anleitung') },
  }),
  'PATCH /guides/reorder': ev('guides.reorder', TEAM, NORMAL, 'hat die Reihenfolge der Anleitungen geändert'),
  'PUT /guides/documents/access': ev(
    'guides.documents.access',
    USERS,
    IMPORTANT,
    'hat festgelegt, welche Rollen welche Anleitungen sehen',
  ),
  'PATCH /guides/:id': ev('guides.update', TEAM, NORMAL, 'hat {guide} bearbeitet', {
    targets: { guide: param('guide') },
  }),
  'DELETE /guides/:id': ev('guides.delete', TEAM, NORMAL, 'hat {guide} gelöscht', {
    targets: { guide: param('guide') },
  }),

  'PATCH /shift-handover/tasks/:taskId': ev(
    'shift_handover.task.toggle',
    TEAM,
    NORMAL,
    (b) =>
      b.completed === false
        ? 'hat bei der Schichtübergabe {task} wieder geöffnet'
        : 'hat bei der Schichtübergabe {task} abgehakt',
    { targets: { task: param('handoverTask', 'taskId') } },
  ),
  'POST /shift-handover/notes': ev('shift_handover.note.create', TEAM, NORMAL, 'hat bei der Schichtübergabe ein besonderes Ereignis notiert', {
    keep: 'all',
  }),
  'DELETE /shift-handover/notes/:noteId': ev(
    'shift_handover.note.delete',
    TEAM,
    NORMAL,
    'hat bei der Schichtübergabe eine Notiz zu einem besonderen Ereignis gelöscht',
  ),
  'POST /shift-handover/handover': ev('shift_handover.handover', TEAM, NORMAL, 'hat die Schicht übergeben', {
    keep: 'all',
  }),
  'POST /shift-handover/sheet': ev('shift_handover.sheet', TEAM, NORMAL, 'hat das letzte Übergabeblatt nochmals gedruckt'),
  'POST /shift-notes': ev('shift_notes.create', TEAM, NORMAL, 'hat eine Schichtnotiz geschrieben', { keep: 'all' }),
  'PATCH /shift-notes/:id': ev('shift_notes.update', TEAM, NORMAL, 'hat {note} bearbeitet', {
    targets: { note: param('shiftNote') },
    keep: 'all',
  }),
  'DELETE /shift-notes/:id': ev('shift_notes.delete', TEAM, NORMAL, 'hat {note} gelöscht', {
    targets: { note: param('shiftNote') },
  }),

  'PATCH /notifications/:id/read': skip('notifications.read', TEAM),
  'POST /notifications/read-all': skip('notifications.read_all', TEAM),
  'POST /notifications/read-chat': skip('notifications.read_chat', TEAM),
  'PATCH /notifications/settings': ev(
    'notifications.settings',
    TEAM,
    TECHNICAL,
    'hat die eigenen Benachrichtigungen aus dem Chat umgestellt',
    { keep: ['chat'] },
  ),
  'POST /push/subscriptions': ev('push.subscribe', TEAM, TECHNICAL, 'hat Push-Benachrichtigungen auf einem Gerät eingeschaltet'),
  'DELETE /push/subscriptions': ev('push.unsubscribe', TEAM, TECHNICAL, 'hat Push-Benachrichtigungen auf einem Gerät ausgeschaltet'),

  // ─── Einstellungen ──────────────────────────────────────────────────────────
  'PATCH /settings': ev('settings.update', SETTINGS, IMPORTANT, 'hat die Hotel-Einstellungen geändert', { keep: 'all' }),
  'PATCH /settings/puzzle-login': ev('settings.puzzle_login', SETTINGS, IMPORTANT, 'hat das Puzzel-Login geändert', {
    keep: 'all',
  }),
  'PATCH /settings/emma-login': ev('settings.emma_login', SETTINGS, IMPORTANT, 'hat das EMMA-Login geändert', { keep: 'all' }),
  // Never keeps the body: it holds the pasted Claude keys. Only the module names go into the sentence.
  'PATCH /settings/ai-config': ev('settings.ai_config', SETTINGS, IMPORTANT, aiConfigText),
  'POST /settings/ai-config/test': ev('settings.ai_config.test', SETTINGS, TECHNICAL, aiKeyTestText),
  // Keeps no body: the test text stays out of the log.
  'POST /settings/ai-config/translate-test': ev(
    'settings.ai_config.translate_test',
    SETTINGS,
    TECHNICAL,
    'hat die Chat-Übersetzung getestet',
  ),
  'PATCH /puzzle/action-settings': ev('puzzle.actions.settings', SETTINGS, IMPORTANT, 'hat die Puzzel-Freigaben geändert', {
    keep: 'all',
  }),
  'PUT /mirus/config': ev('mirus.config.update', SETTINGS, IMPORTANT, 'hat die Mirus-Einstellungen geändert', { keep: 'all' }),
  'PATCH /emma/backup-mode': ev('emma.backup_mode', SETTINGS, IMPORTANT, 'hat den EMMA-Backup-Modus umgestellt', { keep: 'all' }),
  'PATCH /review-analyzer/settings': ev(
    'review_analyzer.settings',
    SETTINGS,
    IMPORTANT,
    'hat die Einstellungen der Bewertungsanalyse geändert',
    { keep: 'all' },
  ),
  'PATCH /review-reply/settings': ev(
    'review_reply.settings',
    SETTINGS,
    IMPORTANT,
    'hat Stil oder Hotel-Fakten für die Booking-Antworten geändert',
    { keep: ['style', 'facts'] },
  ),
  // Never keeps the body: it holds the pasted API keys. Only the names go into the sentence.
  'PATCH /data-keys': ev('data_keys.update', SETTINGS, IMPORTANT, dataKeysText),
  'POST /data-keys/test': ev('data_keys.test', SETTINGS, TECHNICAL, 'hat den Daten-Key {target} geprüft', {
    targets: { target: body('dataKeyTest', 'target') },
  }),

  'PUT /floor-plans/:floor': ev('floor_plans.update', SETTINGS, NORMAL, 'hat den Grundriss von {floor} bearbeitet', {
    targets: { floor: param('floor', 'floor') },
  }),
  'PUT /room-types/:roomTypeId/checklist-template': ev(
    'room_types.checklist.update',
    SETTINGS,
    NORMAL,
    'hat die Checklisten-Vorlage für {type} bearbeitet',
    { targets: { type: param('roomType', 'roomTypeId') } },
  ),
  'PUT /shift-handover/templates/:shift': ev(
    'shift_handover.templates.update',
    SETTINGS,
    NORMAL,
    'hat die Übergabe-Liste für {shift} bearbeitet',
    { targets: { shift: param('shift', 'shift') } },
  ),
  'POST /public-areas': ev('public_areas.create', SETTINGS, NORMAL, 'hat {area} angelegt', {
    targets: { area: quoted('name', 'Bereich') },
    keep: 'all',
  }),
  'PATCH /public-areas/:id': ev('public_areas.update', SETTINGS, NORMAL, 'hat {area} bearbeitet', {
    targets: { area: param('publicArea') },
    keep: 'all',
  }),
  'DELETE /public-areas/:id': ev('public_areas.delete', SETTINGS, NORMAL, 'hat {area} gelöscht', {
    targets: { area: param('publicArea') },
  }),
  'POST /public-areas/sync-floor-plans': ev(
    'public_areas.sync_floor_plans',
    SETTINGS,
    TECHNICAL,
    'hat die Bereiche mit den Grundrissen abgeglichen',
  ),
  'POST /loans/catalog': ev('loans.catalog.create', SETTINGS, NORMAL, 'hat den Leihartikel {item} angelegt', {
    targets: { item: quoted('name') },
    keep: 'all',
  }),
  'PATCH /loans/catalog/:id': ev('loans.catalog.update', SETTINGS, NORMAL, 'hat den Leihartikel {item} bearbeitet', {
    targets: { item: param('loanItem') },
    keep: 'all',
  }),
  // The passwords in the body are blacked out like those of the EMMA login.
  'PATCH /puzzle/hotel-emma/:teamId': ev('puzzle.hotel_emma', SETTINGS, IMPORTANT, 'hat das EMMA-Login für die Puzzel-Tickets von {team} geändert', {
    targets: { team: param('puzzleTeam', 'teamId') },
    keep: 'all',
  }),
  'DELETE /puzzle/hotel-emma/:teamId': ev('puzzle.hotel_emma.remove', SETTINGS, IMPORTANT, 'hat das EMMA-Login für die Puzzel-Tickets von {team} entfernt', {
    targets: { team: param('puzzleTeam', 'teamId') },
  }),
  'POST /puzzle/hotel-emma/:teamId/test': ev('puzzle.hotel_emma.test', SETTINGS, TECHNICAL, 'hat das EMMA-Login für die Puzzel-Tickets von {team} getestet', {
    targets: { team: param('puzzleTeam', 'teamId') },
  }),
  'PATCH /puzzle/teams/:id': ev('puzzle.team.update', SETTINGS, NORMAL, 'hat beim Puzzel-Abgleich {team} umgestellt', {
    targets: { team: param('puzzleTeam') },
    keep: 'all',
  }),

  // ─── Integrationen ──────────────────────────────────────────────────────────
  'GET /puzzle/tickets/:id': view('puzzle.ticket.view', INTEGRATIONS, NORMAL, 'hat {ticket} geöffnet', {
    targets: { ticket },
  }),
  'POST /puzzle/tickets/:id/assign-to-me': ev('puzzle.ticket.assign', INTEGRATIONS, NORMAL, 'hat {ticket} übernommen', {
    targets: { ticket },
  }),
  'POST /puzzle/tickets/:id/status': ev('puzzle.ticket.status', INTEGRATIONS, NORMAL, 'hat den Status von {ticket} geändert', {
    targets: { ticket },
    keep: 'all',
  }),
  'POST /puzzle/tickets/:id/reply': ev('puzzle.ticket.reply', INTEGRATIONS, IMPORTANT, 'hat {ticket} beantwortet', {
    targets: { ticket },
    keep: 'all',
  }),
  'POST /puzzle/tickets/:id/forward': ev('puzzle.ticket.forward', INTEGRATIONS, IMPORTANT, 'hat {ticket} weitergeleitet und erledigt', {
    targets: { ticket },
    keep: 'all',
  }),
  'POST /puzzle/tickets/:id/attachments': ev(
    'puzzle.ticket.attachment.upload',
    INTEGRATIONS,
    NORMAL,
    'hat einen Anhang zu {ticket} hochgeladen',
    { targets: { ticket } },
  ),
  'DELETE /puzzle/attachments/:id': ev('puzzle.attachment.delete', INTEGRATIONS, NORMAL, 'hat {file} entfernt', {
    targets: { file: param('puzzleAttachment') },
  }),
  'PATCH /puzzle/tickets/:id/draft': ev('puzzle.draft.update', INTEGRATIONS, NORMAL, 'hat den Antwortentwurf für {ticket} bearbeitet', {
    targets: { ticket },
  }),
  'POST /puzzle/tickets/:id/draft/discard': ev(
    'puzzle.draft.discard',
    INTEGRATIONS,
    NORMAL,
    'hat den Antwortentwurf für {ticket} verworfen',
    { targets: { ticket } },
  ),
  'POST /puzzle/tickets/:id/draft/regenerate': ev(
    'puzzle.draft.regenerate',
    INTEGRATIONS,
    NORMAL,
    'hat für {ticket} einen neuen Antwortentwurf erstellen lassen',
    { targets: { ticket } },
  ),
  'POST /puzzle/tickets/:id/draft/invoice': ev(
    'puzzle.draft.invoice',
    INTEGRATIONS,
    TECHNICAL,
    'hat die Rechnungsangaben im Entwurf für {ticket} neu geladen',
    { targets: { ticket } },
  ),
  'GET /puzzle/tickets/:id/invoices/:reservationId/:invoiceNumber/file': view('puzzle.invoice.view', INTEGRATIONS, NORMAL, 'hat eine Rechnung zu {ticket} aus EMMA geöffnet', {
    targets: { ticket },
  }),
  'GET /puzzle/attachments/:id/file': view('puzzle.attachment.view', INTEGRATIONS, NORMAL, 'hat {file} geöffnet', {
    targets: { file: param('puzzleAttachment') },
  }),
  'POST /puzzle/tickets/:id/invoice-editor/read': skip('puzzle.invoice.read', INTEGRATIONS),
  'POST /puzzle/tickets/:id/invoice-editor/change': ev(
    'puzzle.invoice.change',
    INTEGRATIONS,
    TECHNICAL,
    'hat den Empfänger auf einer Rechnung zu {ticket} geändert (Vorschau)',
    { targets: { ticket }, keep: ['lines'] },
  ),
  'POST /puzzle/tickets/:id/invoice-editor/attach': ev(
    'puzzle.invoice.attach',
    INTEGRATIONS,
    NORMAL,
    'hat eine Rechnung an die Antwort zu {ticket} gehängt',
    { targets: { ticket } },
  ),
  'POST /puzzle/tickets/:id/refresh': ev('puzzle.ticket.messages.refresh', INTEGRATIONS, TECHNICAL, 'hat {ticket} neu geladen', {
    targets: { ticket },
  }),
  'POST /puzzle/tickets/:id/analysis': ev('puzzle.ticket.analysis', INTEGRATIONS, TECHNICAL, 'hat die KI-Analyse für {ticket} neu erstellt', {
    targets: { ticket },
  }),
  'POST /puzzle/tickets/:id/reservation-search': ev(
    'puzzle.ticket.reservation_search',
    INTEGRATIONS,
    TECHNICAL,
    'hat die Reservierungen zu {ticket} neu gesucht',
    { targets: { ticket } },
  ),
  'POST /puzzle/tickets/:id/reservation/confirm': ev(
    'puzzle.ticket.reservation.confirm',
    INTEGRATIONS,
    NORMAL,
    'hat die Reservierung zu {ticket} bestätigt',
    { targets: { ticket }, keep: 'all' },
  ),
  'POST /puzzle/tickets/:id/reservation/reject': ev(
    'puzzle.ticket.reservation.reject',
    INTEGRATIONS,
    NORMAL,
    'hat eine Reservierung zu {ticket} als falsch markiert',
    { targets: { ticket }, keep: 'all' },
  ),
  'DELETE /puzzle/tickets/:id/reservation/:reservationId': ev(
    'puzzle.ticket.reservation.undo',
    INTEGRATIONS,
    NORMAL,
    'hat die Angabe zur Reservierung von {ticket} zurückgenommen',
    { targets: { ticket } },
  ),
  'POST /puzzle/sync': ev('puzzle.sync', INTEGRATIONS, NORMAL, 'hat den Puzzel-Abgleich gestartet'),
  'POST /puzzle/connection/test': ev('puzzle.connection.test', INTEGRATIONS, TECHNICAL, 'hat die Puzzel-Verbindung getestet'),

  'POST /emma/session/invalidate': ev('emma.session.invalidate', INTEGRATIONS, NORMAL, 'hat die EMMA-Sitzung zurückgesetzt'),
  'POST /emma/session/refresh-http': ev('emma.session.refresh', INTEGRATIONS, TECHNICAL, 'hat die EMMA-Sitzung erneuert'),
  'POST /emma/room-status/sync': ev('emma.room_status.sync', INTEGRATIONS, NORMAL, 'hat den Zimmerstatus mit EMMA abgeglichen'),
  'POST /emma/room-status/retry-pushes': ev(
    'emma.room_status.retry_pushes',
    INTEGRATIONS,
    TECHNICAL,
    'hat fehlgeschlagene Übertragungen an EMMA erneut gesendet',
  ),

  'POST /mirus/sync': ev('mirus.sync', INTEGRATIONS, NORMAL, 'hat den Mirus-Abgleich gestartet'),
  'POST /mirus/sync/unlock': ev('mirus.sync.unlock', INTEGRATIONS, TECHNICAL, 'hat die Sperre des Mirus-Abgleichs aufgehoben'),
  'POST /mirus/users/purge-legacy': ev('mirus.users.purge_legacy', INTEGRATIONS, IMPORTANT, 'hat alte Mirus-Mitarbeitende entfernt'),
  'PUT /mirus/users/:id': ev(
    'mirus.user_map',
    INTEGRATIONS,
    NORMAL,
    (b) => (b.userId ? 'hat {person} mit {user} verknüpft' : 'hat die Verknüpfung von {person} gelöst'),
    { targets: { person: param('mirusUser'), user: body('user', 'userId') }, keep: 'all' },
  ),

  'POST /monitor-map/admin/feeds': ev('monitor_map.feed.create', INTEGRATIONS, NORMAL, 'hat die Quelle {feed} hinzugefügt', {
    targets: { feed: quoted('name') },
    keep: 'all',
  }),
  'PATCH /monitor-map/admin/feeds/:id': ev('monitor_map.feed.update', INTEGRATIONS, NORMAL, 'hat die Quelle {feed} bearbeitet', {
    targets: { feed: param('monitorFeed') },
    keep: 'all',
  }),
  'DELETE /monitor-map/admin/feeds/:id': ev('monitor_map.feed.delete', INTEGRATIONS, NORMAL, 'hat die Quelle {feed} gelöscht', {
    targets: { feed: param('monitorFeed') },
  }),
  'POST /monitor-map/admin/sync': ev('monitor_map.sync', INTEGRATIONS, NORMAL, 'hat die Monitor-Karte neu geladen'),

  'POST /event-radar/admin/scan': ev(
    'event_radar.scan',
    INTEGRATIONS,
    NORMAL,
    (b) => (b.sourceId ? 'hat im Event-Radar die Quelle {source} neu geladen' : 'hat das Event-Radar neu geladen'),
    { targets: { source: body('eventRadarSource', 'sourceId') } },
  ),
  'POST /event-radar/admin/occupancy/capture': ev(
    'event_radar.occupancy.capture',
    INTEGRATIONS,
    NORMAL,
    'hat die Belegungsvorschau aus EMMA neu abgerufen',
  ),
  'POST /occupancy-forecast/refresh': ev(
    'occupancy_forecast.refresh',
    INTEGRATIONS,
    TECHNICAL,
    'hat den Occupancy Forecast aus EMMA neu abgerufen',
  ),
  'POST /event-radar/admin/ai/analyse': ev(
    'event_radar.ai.analyse',
    INTEGRATIONS,
    NORMAL,
    'hat die KI-Einschätzung im Event-Radar gestartet',
  ),
  'PATCH /event-radar/admin/sources/:id': ev(
    'event_radar.source.update',
    INTEGRATIONS,
    NORMAL,
    (b) =>
      b.enabled === false
        ? 'hat im Event-Radar die Quelle {source} ausgeschaltet'
        : 'hat im Event-Radar die Quelle {source} eingeschaltet',
    { targets: { source: param('eventRadarSource') } },
  ),

  // The review text is guest content and is not stored.
  'POST /review-reply/draft': ev(
    'review_reply.draft',
    INTEGRATIONS,
    NORMAL,
    'hat sich eine Antwort auf eine Booking-Bewertung vorschlagen lassen',
  ),
  // ─── BernTicket (Puma) ──────────────────────────────────────────────────────
  // The PDF form and the 2FA code carry guest data or secrets: their bodies are not kept.
  'POST /bernticket/tickets': ev('bernticket.create', INTEGRATIONS, NORMAL, 'hat ein BernTicket für {guest} erstellt', {
    targets: { guest: body('plain', 'guestName') },
    keep: ['validFrom', 'validTo', 'ticketsAmount', 'bookingNumber', 'otaNumber'],
  }),
  'PUT /bernticket/tickets/:id': ev('bernticket.update', INTEGRATIONS, NORMAL, 'hat {ticket} bearbeitet', {
    targets: { ticket: param('bernTicket') },
    keep: ['guestName', 'validFrom', 'validTo', 'ticketsAmount', 'bookingNumber', 'otaNumber'],
  }),
  'POST /bernticket/tickets/:id/invalidate': ev('bernticket.invalidate', INTEGRATIONS, IMPORTANT, 'hat {ticket} annulliert', {
    targets: { ticket: param('bernTicket') },
  }),
  'POST /bernticket/tickets/:id/pdf': ev('bernticket.pdf', INTEGRATIONS, NORMAL, 'hat das PDF für {ticket} erstellt', {
    targets: { ticket: param('bernTicket') },
  }),
  'GET /bernticket/tickets/export.csv': view('bernticket.export', INTEGRATIONS, NORMAL, 'hat die BernTicket-Liste als CSV exportiert'),
  'POST /bernticket/imports/preview-csv': ev(
    'bernticket.import.preview',
    INTEGRATIONS,
    TECHNICAL,
    'hat eine Anreiseliste für BernTicket geprüft',
  ),
  'POST /bernticket/imports': ev('bernticket.import', INTEGRATIONS, NORMAL, 'hat eine Anreiseliste für BernTicket hochgeladen'),
  'POST /bernticket/imports/:id/execute': ev('bernticket.import.execute', INTEGRATIONS, IMPORTANT, 'hat {list} an Puma gesendet', {
    targets: { list: param('bernTicketImport') },
  }),
  'POST /bernticket/pre-auth': ev('bernticket.pre_auth', INTEGRATIONS, TECHNICAL, 'hat die Puma-Anmeldung für BernTicket angestossen'),
  'POST /bernticket/complete-2fa': ev('bernticket.2fa', INTEGRATIONS, NORMAL, 'hat den 2FA-Code für BernTicket eingegeben'),
  'PATCH /bernticket/admin/puma': ev('settings.bernticket_puma', SETTINGS, IMPORTANT, 'hat den Puma-Zugang für BernTicket geändert', {
    keep: ['baseUrl', 'username', 'hostId', 'clearApiToken'],
  }),
  'POST /bernticket/admin/sync': ev('bernticket.sync', INTEGRATIONS, NORMAL, 'hat den BernTicket-Statusabgleich gestartet'),

  'PATCH /review-analyzer/alerts/:id/ack': ev('review_analyzer.alert.ack', INTEGRATIONS, NORMAL, 'hat {alert} als erledigt markiert', {
    targets: { alert: param('reviewAlert') },
  }),
  'POST /review-qr/codes': ev('review_qr.create', INTEGRATIONS, NORMAL, 'hat den Bewertungs-QR-Code {code} angelegt', {
    targets: { code: quoted('name') },
    keep: ['name', 'placement', 'material', 'quantity', 'slug'],
  }),
  'PATCH /review-qr/codes/:id': ev('review_qr.update', INTEGRATIONS, NORMAL, 'hat einen Bewertungs-QR-Code geändert', {
    keep: ['name', 'quantity', 'active'],
  }),
  'PATCH /review-qr/settings': ev('review_qr.settings', SETTINGS, IMPORTANT, 'hat die Einstellungen der Bewertungs-QR-Codes geändert', {
    keep: 'all',
  }),
  // Guests scanning a code; counted in their own table, without a person behind it.
  'POST /public/review-qr/:slug/scan': skip('review_qr.guest', INTEGRATIONS),
  'POST /review-analyzer/import': ev('review_analyzer.import', INTEGRATIONS, NORMAL, 'hat Bewertungen importiert'),
  'POST /review-analyzer/analyze': ev('review_analyzer.analyze', INTEGRATIONS, NORMAL, 'hat die Bewertungsanalyse gestartet'),
  'POST /review-analyzer/recompute': ev('review_analyzer.recompute', INTEGRATIONS, TECHNICAL, 'hat die Bewertungs-Kennzahlen neu berechnet'),
  'POST /review-analyzer/repair-scores': ev('review_analyzer.repair_scores', INTEGRATIONS, TECHNICAL, 'hat Bewertungspunkte repariert'),
  'POST /review-analyzer/repair-texts': ev('review_analyzer.repair_texts', INTEGRATIONS, TECHNICAL, 'hat Bewertungstexte repariert'),
  'POST /review-analyzer/fail-stale-imports': ev(
    'review_analyzer.fail_stale_imports',
    INTEGRATIONS,
    TECHNICAL,
    'hat hängende Bewertungs-Importe beendet',
  ),
  'POST /review-analyzer/repair-duplicates': ev(
    'review_analyzer.repair_duplicates',
    INTEGRATIONS,
    TECHNICAL,
    'hat doppelte Bewertungen bereinigt',
  ),
};

export const ACTIVITY_AREA_LABELS: Record<ActivityLogArea, string> = {
  AUTH: 'Anmeldung',
  ROOMS: 'Zimmer & Reinigung',
  GUESTS: 'Gäste & Reservierungen',
  TEAM: 'Team & Chat',
  USERS: 'Benutzer & Rechte',
  SETTINGS: 'Einstellungen',
  INTEGRATIONS: 'Integrationen',
  SYSTEM: 'System',
};

export const ACTIVITY_IMPORTANCE_LABELS: Record<ActivityLogImportance, string> = {
  IMPORTANT: 'Wichtig',
  NORMAL: 'Normal',
  TECHNICAL: 'Technisch',
};

/** Builds the catalogue key from a route as Nest declares it. */
export function routeKey(method: string, controllerPath?: string | string[], handlerPath?: string | string[]): string {
  const first = (p?: string | string[]) => (Array.isArray(p) ? p[0] : p) ?? '';
  const joined = `/${first(controllerPath)}/${first(handlerPath)}`.replace(/\/+/g, '/');
  const path = joined.length > 1 ? joined.replace(/\/$/, '') : joined;
  return `${method.toUpperCase()} ${path}`;
}

/** Fallback for a write route that is missing in the catalogue. */
export function unknownEvent(key: string): ActivityEvent {
  return {
    action: 'unknown',
    area: ActivityLogArea.SYSTEM,
    importance: ActivityLogImportance.TECHNICAL,
    kind: ActivityLogKind.CHANGE,
    text: `hat eine nicht beschriebene Aktion ausgeführt (${key})`,
    keep: 'all',
  };
}

const ACTION_LABELS: Map<string, string> = new Map(
  Object.values(ACTIVITY_EVENTS)
    .filter((e) => e.importance !== 'SKIP')
    .map((e) => {
      const text = typeof e.text === 'function' ? e.text({}) : e.text;
      return [e.action, text.replace(/\{\w+\}/g, '…').replace(/^hat (sich )?/, (_m, self) => (self ? 'sich ' : ''))];
    }),
);

/** Short label for an action without a specific object, e.g. "… als sauber gemeldet". */
export function actionLabel(action: string): string {
  return ACTION_LABELS.get(action) ?? action;
}
