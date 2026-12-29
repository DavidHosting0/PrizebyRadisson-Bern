import { canonicalRoom, emmaRoomState, roomWriteBlock, type EmmaRoomState, type RoomWriteBlock } from '@housekeeping/shared';
import type { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import {
  buildEmmaRequestObjectKey,
  buildODataBatchBody,
  buildODataChangesetBatchBody,
  EMMA_ODATA_RSRVS_SRV,
  extractODataErrorMessage,
  parseODataBatchResponse,
  parseODataEntityJson,
  parseODataResultsJson,
  reservationRoomBatchPath,
  reservationRoomsBatchPath,
  roomAssignmentPath,
  type EmmaODataBatchPartResult,
} from './emma-odata-client';
import { formatEmmaRoomId } from './emma-room-status-push';

export type EmmaRoomAssignmentSession = {
  jar: EmmaCookieJar;
  baseUrl: string;
  hotelId: string;
  sapClient: string;
};

/** Who has which room in EMMA this moment. */
export type EmmaRoomsNow = {
  /** EMMA's Arrivals tab: not in the queue, not checked in. Key: reservation id. */
  arrivals: Map<string, EmmaRoomState>;
  /** Rooms of guests in the queue or in the house. Null when EMMA did not hand out these lists. */
  otherRooms: Set<string> | null;
};

export type EmmaRoomAssignmentResult =
  | { outcome: 'assigned' }
  /** Nothing was written: the guest or the room is not what we expected. */
  | { outcome: 'blocked'; why: RoomWriteBlock | 'room_taken'; room: string | null }
  /** EMMA was asked and did not take the room over. `room` is undefined when it could not be read afterwards. */
  | { outcome: 'refused'; message: string; room: string | null | undefined };

/** EMMA sometimes shows a new room only a moment later. */
const SETTLE_MS = 1_500;

const ok = (part: EmmaODataBatchPartResult | undefined): part is EmmaODataBatchPartResult =>
  part != null && part.status >= 200 && part.status < 300;

function listRows(part: EmmaODataBatchPartResult | undefined): Record<string, unknown>[] | null {
  if (!ok(part) || !/"results"\s*:\s*\[/.test(part.body)) return null;
  return parseODataResultsJson(part.body);
}

async function readParts(
  session: EmmaRoomAssignmentSession,
  dayIso: string,
  reservationId: string | null,
  allFields = false,
): Promise<{ rooms: EmmaRoomsNow; reservation: Record<string, unknown> | null }> {
  const { jar, baseUrl, hotelId, sapClient } = session;
  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_RSRVS_SRV);
  const parts = [
    { path: reservationRoomsBatchPath(hotelId, sapClient, 'arrivals', dayIso, allFields), checkInApp: true },
    { path: reservationRoomsBatchPath(hotelId, sapClient, 'queue', dayIso, allFields), checkInApp: true },
    { path: reservationRoomsBatchPath(hotelId, sapClient, 'inhouse', dayIso, allFields), checkInApp: true },
    ...(reservationId
      ? [{ path: reservationRoomBatchPath(hotelId, reservationId, sapClient, allFields), checkInApp: true }]
      : []),
  ];
  const { body, contentType } = buildODataBatchBody(parts, csrf);
  const raw = await emmaHttpPostBatch(jar, baseUrl, EMMA_ODATA_RSRVS_SRV, sapClient, csrf, body, contentType, {
    label: 'reservations.rooms',
    parts,
    tmsFioriApp: 'CheckIn',
  });
  const answers = parseODataBatchResponse(raw);
  // A field this EMMA release does not know: ask for the whole reservations instead.
  if (!allFields && answers.some((part) => part.status === 400)) {
    return readParts(session, dayIso, reservationId, true);
  }
  // With a part missing, the others could be mistaken for each other.
  if (answers.length !== parts.length) throw new Error(`EMMA answered ${answers.length} of ${parts.length} room lists`);

  const arrivalRows = listRows(answers[0]);
  if (!arrivalRows) throw new Error(`EMMA did not hand out the arrivals (HTTP ${answers[0]?.status ?? 0})`);
  const arrivals = new Map<string, EmmaRoomState>();
  for (const row of arrivalRows) {
    const state = emmaRoomState(row);
    if (state) arrivals.set(state.reservationId, state);
  }

  const queue = listRows(answers[1]);
  const inHouse = listRows(answers[2]);
  const otherRooms =
    queue && inHouse
      ? new Set(
          [...queue, ...inHouse].flatMap((row) => {
            const room = String(row.RoomId ?? '').trim();
            return /^0*$/.test(room) ? [] : [canonicalRoom(room)];
          }),
        )
      : null;
  return {
    rooms: { arrivals, otherRooms },
    reservation: ok(answers[3]) ? parseODataEntityJson(answers[3].body) : null,
  };
}

/** Read-only: the rooms of today's guests. */
export async function readEmmaRoomsNow(session: EmmaRoomAssignmentSession, dayIso: string): Promise<EmmaRoomsNow> {
  return (await readParts(session, dayIso, null)).rooms;
}

/**
 * EMMA's refusal, or null when the room was taken over. Besides a 4xx / 5xx part, SAP can answer
 * 200 and put the refusal into a `sap-message` header.
 */
export function roomAssignmentRefusal(raw: string): string | null {
  const parts = parseODataBatchResponse(raw);
  if (!parts.length) return 'no answer';
  const failed = parts.find((part) => part.status < 200 || part.status >= 300);
  if (failed) return extractODataErrorMessage(failed.body) ?? `HTTP ${failed.status}`;
  for (const part of parts) {
    const text = part.headers['sap-message'];
    if (!text) continue;
    try {
      const message = JSON.parse(text) as { severity?: string; message?: string };
      if (/^(error|abort|fatal)$/i.test(message.severity ?? '')) return message.message?.trim() || 'EMMA error';
    } catch {
      /* not a message */
    }
  }
  return null;
}

/**
 * Gives a guest a room, or moves them out of the room this server gave them before (`from`).
 *
 * EMMA is asked again right before the write. Nothing happens when the guest waits in the queue or
 * is checked in, when they have any other room than `from`, when the new room belongs to somebody
 * else by now, or when EMMA's answer is not clear. Afterwards the reservation is read once more.
 */
export async function assignEmmaGuestRoom(
  session: EmmaRoomAssignmentSession,
  params: { reservationId: string; dayIso: string; from: string | null; to: string },
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<EmmaRoomAssignmentResult> {
  const { jar, baseUrl, hotelId, sapClient } = session;
  const reservationId = params.reservationId.trim();
  const to = canonicalRoom(params.to);

  const before = await readParts(session, params.dayIso, reservationId);
  const listed = before.rooms.arrivals.get(reservationId) ?? null;
  const single = before.reservation ? emmaRoomState(before.reservation) : null;
  // Both answers have to allow it: the Arrivals tab, which leaves out the queue and everybody who is
  // checked in, and the reservation itself.
  const why =
    roomWriteBlock(single, 'server', params.from) ??
    (single!.reservationId === reservationId ? roomWriteBlock(listed, 'server', params.from) : 'unclear');
  if (why) return { outcome: 'blocked', why, room: single?.room ?? listed?.room ?? null };
  // Without the queue and the house nobody can say whether the new room is empty.
  if (!before.rooms.otherRooms) return { outcome: 'blocked', why: 'unclear', room: single!.room };
  const takenByArrival = [...before.rooms.arrivals.values()].some(
    (row) => row.reservationId !== reservationId && row.room === to,
  );
  if (takenByArrival || before.rooms.otherRooms.has(to)) {
    return { outcome: 'blocked', why: 'room_taken', room: single!.room };
  }

  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_RSRVS_SRV);
  const { body, contentType } = buildODataChangesetBatchBody(
    [{ actionPath: roomAssignmentPath(hotelId, reservationId, formatEmmaRoomId(to), sapClient) }],
    csrf,
    {
      requestObjectKey: buildEmmaRequestObjectKey(hotelId, reservationId),
      partHeaders: { 'tms-fioriapp': 'CheckIn' },
    },
  );
  const raw = await emmaHttpPostBatch(jar, baseUrl, EMMA_ODATA_RSRVS_SRV, sapClient, csrf, body, contentType, {
    label: 'reservation.roomAssignment',
  });
  const refusal = roomAssignmentRefusal(raw);

  let room: string | null | undefined;
  for (const pause of [0, SETTLE_MS]) {
    if (pause) await wait(pause);
    const after = await readParts(session, params.dayIso, reservationId);
    room = after.reservation ? emmaRoomState(after.reservation)?.room : undefined;
    if (room === to) return { outcome: 'assigned' };
    if (refusal) break;
  }
  return { outcome: 'refused', message: refusal ?? 'EMMA did not take over the room', room };
}
