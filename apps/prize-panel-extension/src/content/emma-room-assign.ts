/**
 * Rooms in EMMA itself, through the user's own session: which room a reservation has right now,
 * and giving it one. Nothing is written until somebody accepts a suggestion.
 */
import { canonicalRoom } from '@housekeeping/shared';
import {
  EMMA_HOTEL_ID as HOTEL_ID,
  EMMA_RSRVS_SERVICE as SERVICE,
  EMMA_SAP_CLIENT as SAP_CLIENT,
  emmaReservationKeyId,
  getReservationEntity,
} from '../lib/emma-odata';

const TIMEOUT_MS = 20_000;
/** SAP tokens live as long as the session. Refreshed earlier when EMMA refuses one. */
const TOKEN_MS = 10 * 60_000;
/** Lost / declined, no-show, cancelled. EMMA still lists them as arrivals. */
const CLOSED_STATUS = new Set(['04', '05', '06']);

export type EmmaRoom = {
  reservationId: string;
  /** As people say it ("412"); null = no room yet. */
  room: string | null;
  /** Cancelled, declined or no-show: must not get a room. */
  closed: boolean;
};

/** EMMA answered, but did not give the room. Everything else is a connection problem. */
export class EmmaRefusedError extends Error {}

export function padEmmaRoomId(roomNumber: string): string {
  const n = parseInt(roomNumber, 10);
  if (!Number.isFinite(n)) return roomNumber.trim();
  return String(n).padStart(4, '0');
}

/** Same shape as the API helper: hotel, three spaces, reservation id, local timestamp, 000. */
export function buildEmmaRequestObjectKey(hotelId: string, reservationId: string, at = new Date()): string {
  const pad = (n: number, len: number) => String(n).padStart(len, '0');
  const stamp = [
    pad(at.getFullYear(), 4),
    pad(at.getMonth() + 1, 2),
    pad(at.getDate(), 2),
    pad(at.getHours(), 2),
    pad(at.getMinutes(), 2),
    pad(at.getSeconds(), 2),
  ].join('');
  return `${hotelId}   ${reservationId}${stamp}000`;
}

function serviceUrl(path: string): string {
  return `${location.origin}/sap/opu/odata/sap/${SERVICE}/${path}`;
}

export function emmaRoomFromEntity(row: Record<string, unknown>): EmmaRoom {
  const raw = String(row.RoomId ?? '').trim();
  return {
    reservationId: String(row.ReservationId ?? '').trim(),
    room: /^0*$/.test(raw) ? null : canonicalRoom(raw),
    closed: CLOSED_STATUS.has(String(row.Status ?? '').trim()),
  };
}

/** One reservation, straight from EMMA. */
export async function readEmmaRoom(reservationId: string): Promise<EmmaRoom> {
  const { status, row } = await getReservationEntity(
    reservationId,
    'ReservationId,RoomId,Status',
    AbortSignal.timeout(TIMEOUT_MS),
  );
  if (!row) throw new Error(`EMMA ${status}`);
  return { ...emmaRoomFromEntity(row), reservationId };
}

/** Everybody who still arrives that day, in one request: the filter of EMMA's own Arrivals tab. */
export async function readEmmaArrivals(dayIso: string): Promise<EmmaRoom[]> {
  const filter =
    `HotelId eq '${HOTEL_ID}' and Type eq '0' and CheckOut eq false` +
    ` and ArrivalDate eq datetime'${dayIso}T00:00:00' and CheckInQueue eq false and CheckIn eq false`;
  const res = await fetch(
    serviceUrl(
      `Reservations?sap-client=${SAP_CLIENT}&$top=500` +
        `&$select=${encodeURIComponent('ReservationId,RoomId,Status')}` +
        `&$filter=${encodeURIComponent(filter)}`,
    ),
    {
      credentials: 'include',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        DataServiceVersion: '2.0',
        MaxDataServiceVersion: '2.0',
        'tms-fioriapp': 'CheckIn',
        'tms-filtertab': 'Arrivals',
      },
    },
  );
  if (!res.ok) throw new Error(`EMMA ${res.status}`);
  const json = (await res.json()) as { d?: { results?: Array<Record<string, unknown>> } };
  if (!Array.isArray(json.d?.results)) throw new Error('EMMA list');
  return json.d.results.map(emmaRoomFromEntity).filter((row) => row.reservationId);
}

/* ---------- Security token ---------- */

let token: { value: Promise<string>; at: number } | null = null;

async function fetchToken(): Promise<string> {
  const res = await fetch(serviceUrl(`?sap-client=${SAP_CLIENT}`), {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'x-csrf-token': 'Fetch',
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  const value = res.headers.get('x-csrf-token');
  if (!res.ok || !value || value.toLowerCase() === 'required') throw new Error('EMMA token');
  return value;
}

/** Fetched once and then reused: asking for it before every room made each click twice as slow. */
export function emmaToken(): Promise<string> {
  if (token && Date.now() - token.at < TOKEN_MS) return token.value;
  const next = { value: fetchToken(), at: Date.now() };
  token = next;
  next.value.catch(() => {
    if (token === next) token = null;
  });
  return next.value;
}

/* ---------- Giving a room ---------- */

function batchBody(actionPath: string, csrfToken: string, requestObjectKey: string): { body: string; contentType: string } {
  const hex = Math.random().toString(16).slice(2, 14).padEnd(12, '0');
  const batchBoundary = `batch_${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
  const changesetBoundary = `changeset_${hex.slice(2, 6)}-${hex.slice(6, 10)}-${hex.slice(0, 4)}`;
  const contentId = `id-${Date.now()}-1000`;
  let body = '\r\n';
  body += `--${batchBoundary}\r\n`;
  body += `Content-Type: multipart/mixed; boundary=${changesetBoundary}\r\n\r\n`;
  body += `--${changesetBoundary}\r\n`;
  body += 'Content-Type: application/http\r\n';
  body += 'Content-Transfer-Encoding: binary\r\n\r\n';
  body += `POST ${actionPath} HTTP/1.1\r\n`;
  body += 'tms-fioriapp: CheckIn\r\n';
  body += `Request-Object-Key: ${requestObjectKey}\r\n`;
  body += 'Request-Object-Type: RSRV\r\n';
  body += 'sap-contextid-accept: header\r\n';
  body += 'Accept: application/json\r\n';
  body += `x-csrf-token: ${csrfToken}\r\n`;
  body += 'Accept-Language: en\r\n';
  body += 'DataServiceVersion: 2.0\r\n';
  body += 'MaxDataServiceVersion: 2.0\r\n';
  body += 'X-Requested-With: XMLHttpRequest\r\n';
  body += 'Content-Type: application/json\r\n';
  body += `Content-ID: ${contentId}\r\n\r\n`;
  body += '\r\n';
  body += `--${changesetBoundary}--\r\n\r\n`;
  body += `--${batchBoundary}--\r\n`;
  return { body, contentType: `multipart/mixed;boundary=${batchBoundary}` };
}

function jsonText(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return raw;
  }
}

/**
 * EMMA's refusal inside a batch answer, or null when the room was taken over. Besides a 4xx / 5xx
 * part, SAP can answer 200 and put the refusal in a `sap-message` header.
 */
export function emmaRefusal(body: string): string | null {
  const fail = body.match(/HTTP\/1\.[01] ([45]\d\d)[^\n]*\n([\s\S]*?)(?:\n--|\s*$)/);
  if (fail) {
    const message = (fail[2] ?? '').match(/"message"\s*:\s*\{[^}]*"value"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    return message ? jsonText(message[1]!) : `EMMA ${fail[1]}`;
  }
  const header = body.match(/^sap-message:\s*(\{.*\})\s*$/im)?.[1];
  if (header && /"severity"\s*:\s*"(error|abort|fatal)"/i.test(header)) {
    const message = header.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    return message ? jsonText(message[1]!) : 'EMMA';
  }
  return null;
}

async function postAssignment(actionPath: string, reservationId: string): Promise<Response> {
  const csrf = await emmaToken();
  const batch = batchBody(actionPath, csrf, buildEmmaRequestObjectKey(HOTEL_ID, reservationId));
  return fetch(serviceUrl(`$batch?sap-client=${SAP_CLIENT}`), {
    method: 'POST',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'Content-Type': batch.contentType,
      'x-csrf-token': csrf,
      Accept: 'multipart/mixed',
      'X-Requested-With': 'XMLHttpRequest',
      DataServiceVersion: '2.0',
      MaxDataServiceVersion: '2.0',
    },
    body: batch.body,
  });
}

/** POST RoomAssignment in the open EMMA session. */
export async function assignEmmaRoom(reservation: string, roomNumber: string): Promise<void> {
  const reservationId = emmaReservationKeyId(reservation);
  const actionPath =
    `RoomAssignment?sap-client=${SAP_CLIENT}` +
    `&HotelId='${HOTEL_ID}'` +
    `&ReservationId='${reservationId}'` +
    `&RoomId='${padEmmaRoomId(roomNumber)}'`;
  let res = await postAssignment(actionPath, reservationId);
  // The token ran out. EMMA did nothing with that request, so it can be sent again.
  if (res.status === 403) {
    token = null;
    res = await postAssignment(actionPath, reservationId);
  }
  const text = await res.text();
  const refusal = emmaRefusal(text);
  if (refusal) throw new EmmaRefusedError(refusal);
  if (!res.ok) throw new Error(`EMMA ${res.status}`);
}
