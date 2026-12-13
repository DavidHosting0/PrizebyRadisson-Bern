import { strict as assert } from 'node:assert';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { parseCsvLine, readCsv } from './csv';
import { buildRegionTimetable, gtfsSeconds, modeOfRouteType, stationKeyOf, type RegionTimetable } from './gtfs-region';
import { decodeTripUpdates, type RtTrip } from './gtfs-rt';
import { coversDay, newestResource } from './gtfs-source';
import { classifyWay, parseOverpass, type OsmNetwork } from './osm-network';
import {
  RegionIndex,
  computeVehicles,
  displayLine,
  easeDistance,
  easeTime,
  serviceDayStartMs,
  spreadSameMinute,
  stopDelays,
  zurichDateKey,
} from './positions';
import { buildShapes, decodeShape, encodeShape, simplify } from './route-shapes';
import { buildStations, stationBoard } from './stations';

// ---------------------------------------------------------------- helpers

/** Zip with deflated files (CRC left at 0: the reader does not check it). */
function makeZip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text, 'utf8'));
    const nameBuf = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(Buffer.byteLength(text), 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(Buffer.byteLength(text), 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

/** Tiny protobuf writer for GTFS-RT fixtures. */
const pb = {
  varint(n: number | bigint): Buffer {
    let v = BigInt.asUintN(64, BigInt(n));
    const out: number[] = [];
    do {
      let b = Number(v & 0x7fn);
      v >>= 7n;
      if (v) b |= 0x80;
      out.push(b);
    } while (v);
    return Buffer.from(out);
  },
  int(field: number, n: number) {
    return Buffer.concat([pb.varint(field * 8), pb.varint(n)]);
  },
  bytes(field: number, content: Buffer | string) {
    const b = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    return Buffer.concat([pb.varint(field * 8 + 2), pb.varint(b.length), b]);
  },
};

const csv = (rows: string[][]) => rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\r\n') + '\r\n';

const MINI_GTFS = {
  'agency.txt': csv([
    ['agency_id', 'agency_name'],
    ['827', 'BERNMOBIL'],
    ['11', 'SBB'],
  ]),
  'stops.txt':
    '﻿' +
    csv([
      ['stop_id', 'stop_name', 'stop_lat', 'stop_lon', 'platform_code'],
      ['A', 'Bern, Zytglogge', '46.948', '7.447', '2'],
      ['B', 'Bern, Viktoriaplatz', '46.955', '7.451', ''],
      ['C', 'Bern, Wankdorf', '46.966', '7.465', ''],
      ['F', 'Fribourg', '46.803', '7.151', ''],
      ['Z', 'Zürich HB', '47.378', '8.540', ''],
    ]),
  'routes.txt': csv([
    ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_desc', 'route_type'],
    ['r9', '827', '9', '', 'T', '900'],
    ['ric', '11', 'IC1', '', 'IC', '102'],
    ['rlift', '827', 'L', '', 'ASC', '1400'],
  ]),
  'trips.txt': csv([
    ['route_id', 'service_id', 'trip_id', 'trip_headsign'],
    ['r9', 'WD', 't9', 'Bern, Wankdorf'],
    ['ric', 'WD', 'tic', 'Zürich HB'],
    ['r9', 'WD', 'tfar', 'Fribourg'],
    ['rlift', 'WD', 'tlift', 'Oben'],
  ]),
  'stop_times.txt': csv([
    ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
    ['t9', '08:00:00', '08:00:00', 'A', '1'],
    ['t9', '08:04:00', '08:05:00', 'B', '2'],
    ['t9', '08:10:00', '08:10:00', 'C', '3'],
    ['tic', '07:30:00', '07:30:00', 'F', '1'],
    ['tic', '07:52:00', '08:02:00', 'A', '2'],
    ['tic', '08:58:00', '08:58:00', 'Z', '3'],
    ['tfar', '09:00:00', '09:00:00', 'F', '1'],
    ['tfar', '10:00:00', '10:00:00', 'Z', '2'],
    ['tlift', '08:00:00', '08:00:00', 'A', '1'],
    ['tlift', '08:01:00', '08:01:00', 'B', '2'],
  ]),
  // Weekdays from Monday 14 Dec 2026; not on Friday 18 Dec; extra on Sunday 20 Dec.
  'calendar.txt': csv([
    ['service_id', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'start_date', 'end_date'],
    ['WD', '1', '1', '1', '1', '1', '0', '0', '20261213', '20271211'],
  ]),
  'calendar_dates.txt': csv([
    ['service_id', 'date', 'exception_type'],
    ['WD', '20261218', '2'],
    ['WD', '20261220', '1'],
  ]),
  'feed_info.txt': csv([
    ['feed_publisher_name', 'feed_start_date', 'feed_end_date', 'feed_version'],
    ['SBB', '20261213', '20271211', '20261210'],
  ]),
};

async function miniRegion(): Promise<RegionTimetable> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gtfs-test-'));
  const file = path.join(dir, 'mini.zip');
  await fs.writeFile(file, makeZip(MINI_GTFS));
  try {
    return await buildRegionTimetable(file, { resourceId: 'res1', fileName: 'mini.zip' }, {
      minLat: 46.9,
      maxLat: 47.0,
      minLon: 7.36,
      maxLon: 7.53,
    });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

const WIDE = { minLat: 46, maxLat: 48, minLon: 6, maxLon: 9 };
/** Monday 14 Dec 2026 in Bern (UTC+1). */
const at = (hhmm: string, day = '2026-12-14') => Date.parse(`${day}T${hhmm}:00+01:00`);

// ---------------------------------------------------------------- tests

test('CSV lines: quoted commas, doubled quotes, plain lines', () => {
  assert.deepEqual(parseCsvLine('"a","Bern, Bahnhof","3"'), ['a', 'Bern, Bahnhof', '3']);
  assert.deepEqual(parseCsvLine('"say ""hi""",x'), ['say "hi"', 'x']);
  assert.deepEqual(parseCsvLine('1,2,,4'), ['1', '2', '', '4']);
  assert.deepEqual(parseCsvLine('""'), ['']);
});

test('CSV reader handles BOM, CRLF and lines split across chunks', async () => {
  const rows: string[][] = [];
  const stream = Readable.from(['﻿id,name\r\n1,Ber', 'n\r\n2,"Thun, See"\r\n'], { objectMode: false });
  const n = await readCsv(stream, (f, c) => rows.push([f[c.id], f[c.name]]));
  assert.equal(n, 2);
  assert.deepEqual(rows, [
    ['1', 'Bern'],
    ['2', 'Thun, See'],
  ]);
});

test('GTFS helpers: times past midnight and Swiss route types', () => {
  assert.equal(gtfsSeconds('25:10:30'), 25 * 3600 + 630);
  assert.ok(Number.isNaN(gtfsSeconds('')));
  assert.equal(modeOfRouteType(900), 'tram');
  assert.equal(modeOfRouteType(700), 'bus');
  assert.equal(modeOfRouteType(109), 'train');
  assert.equal(modeOfRouteType(1400), 'other');
  assert.equal(displayLine('IC1', 'IC', 'train'), 'IC 1');
  assert.equal(displayLine('S1', 'S', 'train'), 'S1');
  assert.equal(displayLine('9', 'T', 'tram'), '9');
});

test('service day starts at noon minus 12 hours, also on the DST day', () => {
  assert.equal(serviceDayStartMs('20261214'), Date.UTC(2026, 11, 13, 23));
  // 28 March 2027: clocks go forward, the day starts at 23:00 the evening before (CET).
  assert.equal(serviceDayStartMs('20270328'), Date.UTC(2027, 2, 27, 22));
  assert.equal(zurichDateKey(Date.UTC(2026, 11, 13, 23, 30)), '20261214');
});

test('region build keeps trips through Bern plus one stop outside, drops lifts', async () => {
  const region = await miniRegion();
  assert.equal(region.source.feedVersion, '20261210');
  assert.equal(region.feedStart, '20261213');
  const ids = region.trips.map((t) => t[0]).sort();
  assert.deepEqual(ids, ['t9', 'tic'], 'tfar never enters Bern, the lift is not shown');
  const ic = region.trips.find((t) => t[0] === 'tic')!;
  assert.deepEqual(
    ic[4].map((s) => region.stops[s][0]),
    ['Fribourg', 'Bern, Zytglogge', 'Zürich HB'],
  );
  assert.deepEqual(region.routes[ic[1]].slice(0, 3), ['IC1', 'train', 'IC']);
  const index = new RegionIndex(region);
  assert.equal(index.runsOn('WD', '20261214'), true, 'Monday');
  assert.equal(index.runsOn('WD', '20261218'), false, 'removed Friday');
  assert.equal(index.runsOn('WD', '20261219'), false, 'Saturday');
  assert.equal(index.runsOn('WD', '20261220'), true, 'added Sunday');
  assert.equal(index.covers('20271212'), false);
});

test('positions: on a straight line between stops, waiting at a stop', async () => {
  const index = new RegionIndex(await miniRegion());
  const tram = (ms: number) => computeVehicles(index, ms, null, { horizonMs: 60_000, displayBbox: WIDE }).find((v) => v.line === '9');
  const half = tram(at('08:02'))!;
  // Halfway from Zytglogge (46.948/7.447) to Viktoriaplatz (46.955/7.451).
  assert.ok(Math.abs(half.path[0][1] - 46.9515) < 1e-6 && Math.abs(half.path[0][0] - 7.449) < 1e-6);
  assert.equal(half.nextStop?.name, 'Viktoriaplatz', 'trams drop the "Bern, " prefix');
  assert.equal(half.delayMinutes, null, 'no real-time data');
  assert.equal(half.destination, 'Wankdorf');
  const waiting = tram(at('08:04') + 30_000)!;
  assert.deepEqual(waiting.path[0].slice(0, 2), [7.451, 46.955]);
  assert.equal(waiting.nextStop?.name, 'Wankdorf');
  // The path ends with the first point past the horizon, so the map can keep moving it.
  assert.ok(waiting.path[waiting.path.length - 1][2] >= at('08:05'));
  assert.equal(tram(at('08:11')), undefined, 'trip over');
  assert.equal(tram(at('08:02', '2026-12-18')), undefined, 'not on the removed Friday');
});

test('positions: delays from GTFS-RT move the vehicle later, cancelled trips vanish', async () => {
  const region = await miniRegion();
  const index = new RegionIndex(region);
  const rt: RtTrip = {
    tripId: 't9',
    startDate: '20261214',
    canceled: false,
    delay: null,
    updates: [{ seq: 1, stopId: null, arrDelay: 120, arrTime: null, depDelay: 120, depTime: null, skipped: false }],
  };
  const map = new Map([['t9|20261214', rt]]);
  const v = computeVehicles(index, at('08:02'), map, { horizonMs: 60_000, displayBbox: WIDE }).find((x) => x.line === '9')!;
  assert.equal(v.delayMinutes, 2);
  assert.deepEqual(v.path[0].slice(0, 2), [7.447, 46.948], '2 minutes late: just leaving Zytglogge');
  const cancelled = new Map([['t9|20261214', { ...rt, canceled: true }]]);
  assert.equal(
    computeVehicles(index, at('08:02'), cancelled, { horizonMs: 60_000, displayBbox: WIDE }).some((x) => x.line === '9'),
    false,
  );
});

test('delay propagation: carries forward, earlier stops take the first report', async () => {
  const region = await miniRegion();
  const trip = region.trips.find((t) => t[0] === 't9')!;
  const base = serviceDayStartMs('20261214');
  const rt: RtTrip = {
    tripId: 't9',
    startDate: null,
    canceled: false,
    delay: null,
    updates: [
      // Viktoriaplatz reported as absolute time: arrival 3 min late, departure 1 min late.
      {
        seq: 2,
        stopId: null,
        arrDelay: null,
        arrTime: base / 1000 + 8 * 3600 + 7 * 60,
        depDelay: 60,
        depTime: null,
        skipped: false,
      },
    ],
  };
  const d = stopDelays(trip, (s) => region.stops[s][3], rt, base);
  assert.deepEqual(d.arr, [180, 180, 60]);
  assert.deepEqual(d.dep, [180, 60, 60]);
});

test('GTFS-RT decoding reads trips, negative delays and skips unwanted trips', () => {
  const event = (delay: number) => pb.int(1, delay);
  const stu = (seq: number, delay: number) =>
    Buffer.concat([pb.int(1, seq), pb.bytes(2, event(delay)), pb.bytes(3, event(delay)), pb.bytes(4, `stop${seq}`)]);
  const tripUpdate = (id: string, updates: Buffer[], canceled = false) =>
    pb.bytes(
      3,
      Buffer.concat([
        pb.bytes(1, Buffer.concat([pb.bytes(1, id), pb.bytes(3, '20261214'), ...(canceled ? [pb.int(4, 3)] : [])])),
        ...updates.map((u) => pb.bytes(2, u)),
      ]),
    );
  const feed = Buffer.concat([
    pb.bytes(1, Buffer.concat([pb.bytes(1, '2.0'), pb.int(3, 1_797_000_000)])),
    pb.bytes(2, Buffer.concat([pb.bytes(1, 'e1'), tripUpdate('t9', [stu(1, -45), stu(3, 300)])])),
    pb.bytes(2, Buffer.concat([pb.bytes(1, 'e2'), tripUpdate('other', [stu(1, 60)])])),
    pb.bytes(2, Buffer.concat([pb.bytes(1, 'e3'), tripUpdate('tic', [], true)])),
  ]);
  const all = decodeTripUpdates(feed);
  assert.equal(all.timestamp, 1_797_000_000);
  assert.equal(all.entities, 3);
  const t9 = all.trips.find((t) => t.tripId === 't9')!;
  assert.equal(t9.startDate, '20261214');
  assert.deepEqual(
    t9.updates.map((u) => [u.seq, u.arrDelay, u.depDelay, u.stopId]),
    [
      [1, -45, -45, 'stop1'],
      [3, 300, 300, 'stop3'],
    ],
  );
  assert.equal(all.trips.find((t) => t.tripId === 'tic')!.canceled, true);
  const some = decodeTripUpdates(feed, new Set(['t9']));
  assert.deepEqual(
    some.trips.map((t) => t.tripId),
    ['t9'],
  );
  assert.throws(() => decodeTripUpdates(feed.subarray(0, feed.length - 3)), /abgeschnitten/);
});

test('timetable discovery picks the dataset valid today and its newest zip', () => {
  const pkg = {
    name: 'timetable-2027-gtfs2020',
    temporals: [{ start_date: '2026-12-13T00:00:00', end_date: '2027-12-11T00:00:00' }],
    resources: [
      { id: 'old', format: 'ZIP', name: { de: 'GTFS_FP2027_20261209.zip' }, url: 'https://x/old.zip', issued: '2026-12-10T07:01:19' },
      { id: 'new', format: 'ZIP', name: { de: 'GTFS_FP2027_20261210.zip' }, url: 'https://x/new.zip', issued: '2026-12-11T00:25:23', byte_size: 129963429 },
      { id: 'doc', format: 'PDF', name: 'Readme.pdf', url: 'https://x/readme.pdf', issued: '2026-12-12T00:00:00' },
    ],
  };
  assert.equal(coversDay(pkg, '2026-12-13'), true);
  assert.equal(coversDay(pkg, '2026-12-12'), false);
  const r = newestResource(pkg)!;
  assert.equal(r.resourceId, 'new');
  assert.equal(r.size, 129963429);
});

test('heading: direction of the current stretch, the next one while waiting at a stop', async () => {
  const { headingAlongPath } = await import('@housekeeping/shared');
  const north: Array<[number, number, number]> = [
    [7.45, 46.95, 0],
    [7.45, 46.96, 60_000],
  ];
  assert.equal(Math.round(headingAlongPath(north, 30_000)!), 0);
  const waitThenEast: Array<[number, number, number]> = [
    [7.45, 46.95, 0],
    [7.45, 46.95, 30_000],
    [7.46, 46.95, 90_000],
  ];
  assert.equal(Math.round(headingAlongPath(waitThenEast, 10_000)!), 90, 'faces the next stretch while waiting');
  assert.equal(Math.round(headingAlongPath(waitThenEast, 200_000)!), 90, 'after the end: last stretch');
  assert.equal(headingAlongPath([[7.45, 46.95, 0]], 0), null);
});

// --------------------------------------------------------------- routes on streets and tracks

/** Like the real Overpass answer: geometry only, no node numbers. A tiny network: an L-shaped tram track from Zytglogge to Viktoriaplatz and on to Wankdorf, a railway leaving west. */
function miniNetwork(): OsmNetwork {
  const way = (railway: string, coords: Array<[number, number]>, tags: Record<string, string> = {}) => ({
    type: 'way',
    geometry: coords.map(([lat, lon]) => ({ lat, lon })),
    tags: { railway, ...tags },
  });
  return parseOverpass(
    {
      elements: [
        way('tram', [
          [46.948, 7.4471],
          [46.948, 7.451],
          [46.955, 7.4511],
        ]),
        way('tram', [
          [46.955, 7.4511],
          [46.966, 7.465],
        ]),
        way('rail', [
          [46.948, 7.4473],
          [46.948, 7.4404],
        ]),
      ],
    },
    { minLat: 46.94, maxLat: 46.97, minLon: 7.44, maxLon: 7.47 },
  );
}

test('OpenStreetMap ways: networks, one-way rules and costs', () => {
  assert.deepEqual(classifyWay({ railway: 'light_rail' })?.kinds, ['tram', 'rail']);
  assert.equal(classifyWay({ highway: 'primary', junction: 'roundabout' })?.oneway, 1);
  assert.equal(classifyWay({ highway: 'primary', oneway: 'yes', 'oneway:bus': 'no' })?.oneway, 0, 'contraflow bus lane');
  assert.equal(classifyWay({ highway: 'residential', oneway: '-1' })?.oneway, -1);
  assert.ok(classifyWay({ highway: 'residential' })!.cost > classifyWay({ highway: 'secondary' })!.cost);
  assert.ok(classifyWay({ highway: 'pedestrian', access: 'no', bus: 'designated' })!.cost < 1, 'bus-only street');
  assert.equal(classifyWay({ highway: 'primary', access: 'no' })?.cost, 4);
  assert.equal(classifyWay({ waterway: 'river' }), null);
});

test('shapes: simplify keeps corners, encoding round-trips to about a metre', () => {
  const line: Array<[number, number]> = [
    [7.447, 46.948],
    [7.449, 46.948],
    [7.451, 46.948],
    [7.451, 46.955],
  ];
  assert.deepEqual(simplify(line, 2), [line[0], line[2], line[3]]);
  const back = decodeShape(encodeShape(line));
  assert.ok(Math.abs(back.lat[3] - 46.955) < 1e-5 && Math.abs(back.lon[3] - 7.451) < 1e-5);
  assert.ok(Math.abs(back.length - 1082) < 10, `length ${back.length}`);
});

test('routes: the tram follows its track round the corner, the train leaves the area on its line', async () => {
  const region = await miniRegion();
  const { shapes, routed } = buildShapes(region, miniNetwork(), {});
  assert.ok(routed >= 3, `routed ${routed}`);
  assert.ok(shapes['tram|A|B'].length > 4, 'tram Zytglogge → Viktoriaplatz on the track');
  assert.equal(shapes['tram|F|Z'], undefined, 'trips entirely outside Bern are not in the timetable');
  const ic = decodeShape(shapes['train|F|A']);
  assert.ok(
    Array.from(ic.lon).some((lon, i) => lon < 7.4415 && Math.abs(ic.lat[i] - 46.948) < 1e-4),
    'follows the railway west to the edge of the network (last 80 m)',
  );

  const index = new RegionIndex(region);
  index.setShapes(shapes);
  assert.equal(index.missingShapes(), 0);
  const tram = computeVehicles(index, at('08:02'), null, { horizonMs: 60_000, displayBbox: WIDE }).find((v) => v.line === '9')!;
  // Half the time = half of the 1082 m: past the corner, on the northbound part of the track.
  const [lon, lat] = tram.path[0];
  assert.ok(Math.abs(lon - 7.451) < 2e-4, `on the track, not the straight line (lon ${lon})`);
  assert.ok(lat > 46.9495 && lat < 46.951, `lat ${lat}`);
});

test('movement: gentle start and stop, same-minute stops spread by distance', () => {
  assert.equal(easeDistance(0.5), 0.5);
  assert.ok(easeDistance(0.1) < 0.1 && easeDistance(0.9) > 0.9);
  for (const share of [0, 0.03, 0.2, 0.5, 0.8, 0.97, 1]) assert.ok(Math.abs(easeDistance(easeTime(share)) - share) < 1e-9);
  const arr = [0, 0, 60_000];
  const dep = [0, 0, 60_000];
  spreadSameMinute(arr, dep, [100, 300]);
  assert.deepEqual(arr, [0, 15_000, 60_000]);
  assert.deepEqual(dep, [0, 15_000, 60_000]);
});

test('travel heading: measured along the way, none while standing, turns the short way round', async () => {
  const { travelHeading, turnTowards } = await import('@housekeeping/shared');
  const corner: Array<[number, number, number]> = [
    [7.45, 46.95, 0],
    [7.46, 46.95, 60_000],
    [7.46, 46.96, 120_000],
  ];
  assert.equal(Math.round(travelHeading(corner, 30_000)!), 90, 'east on the first part');
  assert.equal(Math.round(travelHeading(corner, 90_000)!), 0, 'north after the corner');
  const atCorner = travelHeading(corner, 60_000)!;
  assert.ok(atCorner > 20 && atCorner < 70, `half-way round the corner (${atCorner})`);
  assert.equal(travelHeading([[7.45, 46.95, 0], [7.45, 46.95, 60_000]], 30_000), null, 'standing');
  assert.equal(Math.round(turnTowards(350, 10, 0.5)), 0, 'through north, not the long way');
  assert.equal(Math.round(turnTowards(90, 270, 1)), 270);
});

test('stations: UIC number from the didok column, old ids or the SLOID', () => {
  assert.equal(stationKeyOf('ch:1:sloid:7000:3:5', '8507000', 'Parentch:1:sloid:7000'), '8507000');
  assert.equal(stationKeyOf('ch:1:sloid:87484:0:1'), '8587484', 'Schönburg without didok column');
  assert.equal(stationKeyOf('ch:1:sloid:7000_gen:missingSLOID_pf:30'), '8507000');
  assert.equal(stationKeyOf('8507000:0:5'), '8507000');
  assert.equal(stationKeyOf('x', undefined, 'Parent8590021'), '8590021');
});

test('stations: one per stop with departures, trains first, only inside the area', async () => {
  const region = await miniRegion();
  const index = new RegionIndex(region);
  const stations = buildStations(index, '20261214', { minLat: 46.9, maxLat: 47.0, minLon: 7.36, maxLon: 7.53 });
  // Wankdorf is only the end of tram 9; Fribourg and Zürich lie outside. The lift does not count.
  assert.deepEqual(
    stations.map((e) => [e.station.name, e.station.tier, e.station.modes, e.station.lines, e.station.departures]),
    [
      ['Bern, Zytglogge', 0, ['train', 'tram'], ['IC 1', '9'], 2],
      ['Bern, Viktoriaplatz', 1, ['tram'], ['9'], 1],
    ],
  );
});

test('station board: next departures with platform, delay and cancellation', async () => {
  const region = await miniRegion();
  const index = new RegionIndex(region);
  const [zytglogge] = buildStations(index, '20261214', WIDE).filter((e) => e.station.name === 'Bern, Zytglogge');

  const plain = stationBoard(index, zytglogge, at('07:55'), null);
  assert.deepEqual(
    plain.map((d) => [d.line, d.destination, d.scheduledAt, d.platform, d.delayMinutes, d.cancelled]),
    [
      ['9', 'Wankdorf', new Date(at('08:00')).toISOString(), '2', null, false],
      ['IC 1', 'Zürich HB', new Date(at('08:02')).toISOString(), '2', null, false],
    ],
  );
  assert.equal(plain[0].vehicleId, 't9|20261214', 'same id as the moving vehicle');
  assert.equal(stationBoard(index, zytglogge, at('08:01'), null).length, 1, 'tram 9 has left');

  // IC 4 minutes late, tram 9 cancelled.
  const rt = new Map<string, RtTrip>([
    [
      'tic|20261214',
      {
        tripId: 'tic',
        startDate: '20261214',
        canceled: false,
        delay: null,
        updates: [{ seq: 2, stopId: null, arrDelay: 240, arrTime: null, depDelay: 240, depTime: null, skipped: false }],
      },
    ],
    ['t9|20261214', { tripId: 't9', startDate: '20261214', canceled: true, delay: null, updates: [] }],
  ]);
  const live = stationBoard(index, zytglogge, at('08:03'), rt);
  assert.deepEqual(
    live.map((d) => [d.line, d.delayMinutes, d.expectedAt, d.cancelled]),
    [['IC 1', 4, new Date(at('08:06')).toISOString(), false]],
    'the late IC is still waiting at 08:03, the cancelled tram left the board with its time',
  );
  const early = stationBoard(index, zytglogge, at('07:55'), rt);
  assert.deepEqual(
    early.map((d) => [d.line, d.cancelled]),
    [
      ['9', true],
      ['IC 1', false],
    ],
  );
  assert.equal(stationBoard(index, zytglogge, at('07:55', '2026-12-19'), null).length, 0, 'nothing on Saturday');
});
