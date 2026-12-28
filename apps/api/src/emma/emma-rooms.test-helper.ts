import { EmmaCookieJar } from './emma-cookie-jar';

export type FakeReservation = {
  id: string;
  /** EMMA's spelling, "0604" or empty. */
  room?: string;
  status?: string;
  checkIn?: boolean;
  queue?: boolean;
  checkOut?: boolean;
  noMove?: boolean;
  /** Fields EMMA leaves out of its answer. */
  without?: string[];
};

/**
 * EMMA's reservation service as far as rooms are concerned, behind a fake `fetch`. Reservations are
 * invented. `onWrite` can refuse, break the connection or let a colleague be faster.
 */
export function fakeEmmaRooms(reservations: FakeReservation[]) {
  const writes: Array<{ id: string; room: string }> = [];
  const emma = {
    reservations,
    writes,
    byId: (id: string) => reservations.find((row) => row.id === id)!,
    /** Runs after every read with the number of the read, e.g. to check somebody in. */
    onRead: (_count: number): void => undefined,
    onWrite: (_id: string, _room: string): 'ok' | 'silent' | 'break' | { error?: string; sapMessage?: string } => 'ok',
    queueStatus: 200,
    unknownField: false,
    session: { jar: new EmmaCookieJar(), baseUrl: 'https://emma.example', hotelId: 'CHBRNPR', sapClient: '100' },
    fetch,
  };
  let reads = 0;

  const entity = (row: FakeReservation) => {
    const all: Record<string, unknown> = {
      ReservationId: row.id,
      RoomId: row.room ?? '',
      Status: row.status ?? '03',
      CheckIn: row.checkIn === true,
      CheckOut: row.checkOut === true,
      CheckInQueue: row.queue === true,
      NoMove: row.noMove === true,
    };
    for (const field of row.without ?? []) delete all[field];
    return all;
  };
  const part = (status: number, body: unknown, headers = '') =>
    `--b\r\nContent-Type: application/http\r\n\r\nHTTP/1.1 ${status} X\r\nContent-Type: application/json\r\n${headers}\r\n${JSON.stringify(body)}\r\n`;

  async function fetch(_url: string | URL | Request, init?: RequestInit): Promise<Response> {
    if (init?.method !== 'POST') return new Response('{}', { status: 200, headers: { 'x-csrf-token': 'token' } });
    const body = String(init.body);
    const write = body.match(/POST RoomAssignment\?[^ ]*ReservationId='(\d+)'&RoomId='(\d+)'/);
    if (write) {
      const [, id, room] = write as unknown as [string, string, string];
      const answer = emma.onWrite(id, room);
      if (answer === 'break') throw new Error('socket hang up');
      if (typeof answer === 'object') {
        return new Response(
          answer.error
            ? `${part(400, { error: { message: { value: answer.error } } })}--b--`
            : `${part(200, { d: {} }, `sap-message: ${JSON.stringify({ severity: 'error', message: answer.sapMessage })}\r\n`)}--b--`,
          { status: 202 },
        );
      }
      if (answer === 'ok') emma.byId(id).room = room;
      writes.push({ id, room });
      return new Response(`${part(200, { d: {} })}--b--`, { status: 202 });
    }

    const gets = [...body.matchAll(/^GET (\S+) HTTP/gm)].map((match) => decodeURIComponent(match[1]!));
    let text = '';
    for (const path of gets) {
      const list = (rows: FakeReservation[]) => part(200, { d: { results: rows.map(entity) } });
      const here = reservations.filter((row) => !row.checkOut);
      if (emma.unknownField && path.includes('NoMove')) text += part(400, { error: { message: { value: 'NoMove unknown' } } });
      else if (path.startsWith('Reservations(')) {
        const row = reservations.find((item) => path.includes(`ReservationId='${item.id}'`));
        text += row ? part(200, { d: entity(row) }) : part(404, { error: { message: { value: 'not found' } } });
      } else if (path.includes('CheckInQueue eq true')) {
        text += emma.queueStatus === 200 ? list(here.filter((row) => row.queue && !row.checkIn)) : part(500, {});
      } else if (path.includes('CheckIn eq true')) text += list(here.filter((row) => row.checkIn));
      else text += list(here.filter((row) => !row.queue && !row.checkIn));
    }
    emma.onRead(++reads);
    return new Response(`${text}--b--`, { status: 202 });
  }
  emma.fetch = fetch as typeof globalThis.fetch;
  return emma;
}

/** Everything EMMA is asked while `work` runs goes to the fake one. */
export async function withEmma<T>(emma: { fetch: typeof globalThis.fetch }, work: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = emma.fetch;
  try {
    return await work();
  } finally {
    globalThis.fetch = real;
  }
}
