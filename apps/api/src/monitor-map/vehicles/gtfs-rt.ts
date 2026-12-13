/**
 * Reads the GTFS-Realtime "Trip Updates" feed of opentransportdata.swiss (protocol buffers).
 * Only the few fields the map needs are decoded, so no protobuf library is required:
 *
 *   FeedMessage   1 header (FeedHeader), 2 entity (FeedEntity, repeated)
 *   FeedHeader    3 timestamp (uint64, seconds)
 *   FeedEntity    1 id, 3 trip_update (TripUpdate)
 *   TripUpdate    1 trip (TripDescriptor), 2 stop_time_update (repeated), 5 delay (int32)
 *   TripDescriptor 1 trip_id, 3 start_date, 4 schedule_relationship (3 = CANCELED)
 *   StopTimeUpdate 1 stop_sequence, 2 arrival, 3 departure (StopTimeEvent), 4 stop_id,
 *                  5 schedule_relationship (1 = SKIPPED)
 *   StopTimeEvent 1 delay (int32, seconds), 2 time (int64, epoch seconds)
 */

export type RtStopUpdate = {
  seq: number | null;
  stopId: string | null;
  arrDelay: number | null;
  arrTime: number | null;
  depDelay: number | null;
  depTime: number | null;
  skipped: boolean;
};

export type RtTrip = {
  tripId: string;
  startDate: string | null;
  canceled: boolean;
  /** Trip-wide delay in seconds, when the feed gives no stop updates. */
  delay: number | null;
  updates: RtStopUpdate[];
};

export type RtFeed = { timestamp: number | null; trips: RtTrip[]; entities: number };

class Reader {
  pos: number;
  constructor(
    readonly buf: Uint8Array,
    start = 0,
    readonly end = buf.length,
  ) {
    this.pos = start;
  }
  get done() {
    return this.pos >= this.end;
  }
  /** Varint as a JS number (exact up to 2^53; enough for times and lengths). */
  varint(): number {
    let result = 0;
    let factor = 1;
    for (let i = 0; i < 10; i++) {
      if (this.pos >= this.end) throw new Error('GTFS-RT: Nachricht abgeschnitten.');
      const b = this.buf[this.pos++];
      result += (b & 0x7f) * factor;
      if (b < 0x80) return result;
      factor *= 128;
    }
    throw new Error('GTFS-RT: ungültige Zahl.');
  }
  /** int32 fields: negative values arrive as 10-byte varints; keep the low 32 bits, signed. */
  int32(): number {
    let low = 0;
    let shift = 0;
    for (let i = 0; i < 10; i++) {
      if (this.pos >= this.end) throw new Error('GTFS-RT: Nachricht abgeschnitten.');
      const b = this.buf[this.pos++];
      if (shift < 32) low |= (b & 0x7f) << shift;
      shift += 7;
      if (b < 0x80) return low | 0;
    }
    throw new Error('GTFS-RT: ungültige Zahl.');
  }
  bytes(): Reader {
    const len = this.varint();
    const start = this.pos;
    this.pos += len;
    if (this.pos > this.end) throw new Error('GTFS-RT: Nachricht abgeschnitten.');
    return new Reader(this.buf, start, start + len);
  }
  string(): string {
    const r = this.bytes();
    return Buffer.from(r.buf.buffer, r.buf.byteOffset + r.pos, r.end - r.pos).toString('utf8');
  }
  skip(wireType: number) {
    if (wireType === 0) this.varint();
    else if (wireType === 1) this.pos += 8;
    else if (wireType === 2) {
      // Read the length first: `this.pos += this.varint()` would add it to the old position.
      const len = this.varint();
      this.pos += len;
    }
    else if (wireType === 5) this.pos += 4;
    else throw new Error(`GTFS-RT: unbekannter Feldtyp ${wireType}.`);
  }
}

function stopTimeEvent(r: Reader): { delay: number | null; time: number | null } {
  let delay: number | null = null;
  let time: number | null = null;
  while (!r.done) {
    const tag = r.varint();
    const field = Math.floor(tag / 8);
    const wire = tag & 7;
    if (field === 1 && wire === 0) delay = r.int32();
    else if (field === 2 && wire === 0) time = r.varint();
    else r.skip(wire);
  }
  return { delay, time };
}

function stopTimeUpdate(r: Reader): RtStopUpdate {
  const u: RtStopUpdate = { seq: null, stopId: null, arrDelay: null, arrTime: null, depDelay: null, depTime: null, skipped: false };
  while (!r.done) {
    const tag = r.varint();
    const field = Math.floor(tag / 8);
    const wire = tag & 7;
    if (field === 1 && wire === 0) u.seq = r.varint();
    else if (field === 2 && wire === 2) {
      const e = stopTimeEvent(r.bytes());
      u.arrDelay = e.delay;
      u.arrTime = e.time;
    } else if (field === 3 && wire === 2) {
      const e = stopTimeEvent(r.bytes());
      u.depDelay = e.delay;
      u.depTime = e.time;
    } else if (field === 4 && wire === 2) u.stopId = r.string();
    else if (field === 5 && wire === 0) u.skipped = r.varint() === 1;
    else r.skip(wire);
  }
  return u;
}

function tripDescriptor(r: Reader): { tripId: string; startDate: string | null; canceled: boolean } {
  let tripId = '';
  let startDate: string | null = null;
  let canceled = false;
  while (!r.done) {
    const tag = r.varint();
    const field = Math.floor(tag / 8);
    const wire = tag & 7;
    if (field === 1 && wire === 2) tripId = r.string();
    else if (field === 3 && wire === 2) startDate = r.string();
    else if (field === 4 && wire === 0) canceled = r.varint() === 3;
    else r.skip(wire);
  }
  return { tripId, startDate, canceled };
}

/**
 * Decodes the feed. With `wanted`, trips outside that set are skipped before their stop
 * updates are read, which keeps the whole-Switzerland feed cheap to process.
 */
export function decodeTripUpdates(buf: Uint8Array, wanted?: Set<string>): RtFeed {
  const root = new Reader(buf);
  const feed: RtFeed = { timestamp: null, trips: [], entities: 0 };
  while (!root.done) {
    const tag = root.varint();
    const field = Math.floor(tag / 8);
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      const h = root.bytes();
      while (!h.done) {
        const t = h.varint();
        if (Math.floor(t / 8) === 3 && (t & 7) === 0) feed.timestamp = h.varint();
        else h.skip(t & 7);
      }
    } else if (field === 2 && wire === 2) {
      feed.entities++;
      const entity = root.bytes();
      while (!entity.done) {
        const t = entity.varint();
        if (Math.floor(t / 8) !== 3 || (t & 7) !== 2) {
          entity.skip(t & 7);
          continue;
        }
        const tu = entity.bytes();
        const trip: RtTrip = { tripId: '', startDate: null, canceled: false, delay: null, updates: [] };
        const pendingUpdates: Reader[] = [];
        while (!tu.done) {
          const ut = tu.varint();
          const uf = Math.floor(ut / 8);
          const uw = ut & 7;
          if (uf === 1 && uw === 2) Object.assign(trip, tripDescriptor(tu.bytes()));
          else if (uf === 2 && uw === 2) pendingUpdates.push(tu.bytes());
          else if (uf === 5 && uw === 0) trip.delay = tu.int32();
          else tu.skip(uw);
        }
        if (!trip.tripId || (wanted && !wanted.has(trip.tripId))) continue;
        trip.updates = pendingUpdates.map(stopTimeUpdate);
        feed.trips.push(trip);
      }
    } else root.skip(wire);
  }
  return feed;
}

export const GTFS_RT_URL = 'https://api.opentransportdata.swiss/la/gtfs-rt';

export class GtfsRtHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function fetchGtfsRt(key: string, userAgent: string): Promise<Uint8Array> {
  const res = await fetch(GTFS_RT_URL, {
    // Same request as the key test on /a/data-keys, which is known to work.
    headers: { Authorization: `Bearer ${key}`, 'User-Agent': userAgent },
    redirect: 'follow',
    signal: AbortSignal.timeout(45_000),
  });
  if (res.status === 401 || res.status === 403) {
    throw new GtfsRtHttpError(res.status, 'GTFS-RT-Schlüssel abgelehnt. Bitte auf /a/data-keys prüfen.');
  }
  if (res.status === 429) throw new GtfsRtHttpError(429, 'GTFS-RT: Abfragelimit erreicht.');
  if (!res.ok) throw new GtfsRtHttpError(res.status, `GTFS-RT antwortet mit HTTP ${res.status}.`);
  return new Uint8Array(await res.arrayBuffer());
}
