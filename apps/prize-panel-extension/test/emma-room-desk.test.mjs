import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function load(file) {
  const result = await build({
    entryPoints: [fileURLToPath(new URL(file, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.env': '{}' },
    logLevel: 'silent',
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const { createRoomDesk } = await load('../src/content/emma-room-desk.ts');
const { emmaRefusal, emmaRoomFromEntity } = await load('../src/content/emma-room-assign.ts');

const A = '0990000001';
const B = '0990000002';
const C = '0990000003';

/** EMMA and our server in memory. All reservations are invented. */
function hotel(plan, emma = {}) {
  const rooms = new Map(Object.entries({ [A]: null, [B]: null, [C]: null, ...emma }));
  const closed = new Set();
  const refused = new Set();
  const writes = [];
  const accepted = [];
  const suggestions = new Map(Object.entries(plan));
  let clock = 1_000_000;
  let silent = false;
  let serverDown = false;
  const strip = (id) => id.replace(/^0+/, '');
  const live = (id) => ({ reservationId: id, room: rooms.get(id) ?? null, closed: closed.has(id) });
  const items = () => {
    if (serverDown) throw new Error('Failed to fetch');
    return [...suggestions]
      .filter(([id]) => !known.get(id))
      .map(([id, roomNumber]) => ({
        reservationId: id,
        suggestion: roomNumber && { reservationId: id, roomNumber, floor: 1, readyNow: true, reasons: [] },
      }));
  };
  /** What our server believes; EMMA may already know better. */
  const known = new Map();
  const desk = createRoomDesk({
    emma: {
      // EMMA finds a number with and without the leading zero.
      readRoom: async (id) => live(id.padStart(10, '0')),
      readArrivals: async () => [...rooms.keys()].map(live),
      assign: async (id, room) => {
        writes.push([id, room]);
        if (refused.has(room)) throw Object.assign(new Error('not available'), { refusal: true });
        if (!silent) rooms.set(id, room);
      },
      isRefusal: (err) => err.refusal === true,
    },
    server: {
      plan: async () => items(),
      reportRooms: async (list) => {
        for (const row of list) known.set([...rooms.keys()].find((id) => strip(id) === strip(row.reservationId)), row.roomNumber);
        return items();
      },
      accept: async (list) => {
        accepted.push(...list);
        for (const row of list) known.set(row.reservationId, row.roomNumber);
        return items();
      },
      shift: async (id) => {
        suggestions.set(id, '199');
        return items().find((item) => item.reservationId === id).suggestion;
      },
      readyNow: async () => null,
    },
    onChange: () => undefined,
    onAssigned: () => undefined,
    texts: {
      notTaken: () => 'not taken',
      closed: () => 'closed',
      emmaFailed: (err) => err.message,
      serverFailed: (err) => err.message,
    },
    now: () => clock,
    wait: async (ms) => {
      clock += ms;
    },
  });
  return {
    desk,
    rooms,
    writes,
    accepted,
    refused,
    closed,
    later: (ms) => (clock += ms),
    emmaIgnoresWrites: () => (silent = true),
    stopServer: () => (serverDown = true),
  };
}

test('one click writes the room, tells the server and marks the row as done', async () => {
  const { desk, rooms, accepted } = hotel({ [A]: '601', [B]: '602' });
  await desk.load();
  await desk.assign(A);
  assert.equal(rooms.get(A), '601');
  assert.deepEqual(desk.row(A), { kind: 'done', room: '601', at: desk.row(A).at });
  assert.deepEqual(accepted, [{ reservationId: A, roomNumber: '601' }]);
  assert.equal(desk.item(A), null);
});

test('a reservation that got a room in EMMA meanwhile keeps it', async () => {
  const { desk, rooms, writes } = hotel({ [A]: '601' });
  await desk.load();
  rooms.set(A, '312');
  await desk.assign(A);
  assert.deepEqual(writes, []);
  assert.equal(desk.row(A).room, '312');
});

test('assign all leaves existing rooms and cancelled bookings alone', async () => {
  const { desk, rooms, writes, closed } = hotel({ [A]: '601', [B]: '602', [C]: '603' });
  await desk.load();
  rooms.set(A, '312');
  closed.add(B);
  const steps = [];
  const result = await desk.assignAll((step) => steps.push(step));
  assert.deepEqual(writes, [[C, '603']]);
  assert.deepEqual(result, { done: 1, failed: 0, total: 1 });
  assert.equal(rooms.get(A), '312');
  assert.deepEqual(steps[0], { phase: 'checking', done: 0, total: 0 });
});

test('assign all gives another room when EMMA refuses one', async () => {
  const { desk, rooms, refused } = hotel({ [A]: '601', [B]: '602' });
  refused.add('601');
  await desk.load();
  const result = await desk.assignAll(() => undefined);
  assert.deepEqual(result, { done: 2, failed: 0, total: 2 });
  assert.equal(rooms.get(A), '199');
});

test('nothing is written when the server cannot make a fresh plan', async () => {
  const { desk, writes, stopServer } = hotel({ [A]: '601' });
  await desk.load();
  stopServer();
  await assert.rejects(desk.assignAll(() => undefined));
  assert.deepEqual(writes, []);
  assert.equal(desk.busy(), false);
});

test('two guests never get the same room from an old plan', async () => {
  const { desk, writes } = hotel({ [A]: '601', [B]: '601' });
  await desk.load();
  await desk.assign(A);
  await desk.assign(B);
  assert.deepEqual(writes, [[A, '601']]);
  assert.equal(desk.row(B).kind, 'error');
});

test('EMMA says yes but does not take the room: shown as an error, server not told', async () => {
  const { desk, accepted, emmaIgnoresWrites } = hotel({ [A]: '601' });
  await desk.load();
  emmaIgnoresWrites();
  await desk.assign(A);
  assert.equal(desk.row(A).kind, 'error');
  assert.equal(desk.row(A).message, 'not taken');
  assert.deepEqual(accepted, []);
});

test('two clicks on the same row write once', async () => {
  const { desk, writes } = hotel({ [A]: '601' });
  await desk.load();
  await Promise.all([desk.assign(A), desk.assign(A)]);
  assert.equal(writes.length, 1);
});

test('a row that is not in the plan is looked up in EMMA, and again only after a while', async () => {
  const { desk, rooms, later } = hotel({});
  await desk.load();
  rooms.set(A, '410');
  await desk.check(['990000001']);
  assert.equal(desk.row(A).room, '410');
  rooms.set(A, null);
  await desk.check([A]);
  assert.equal(desk.row(A).room, '410');
  later(31_000);
  await desk.check([A]);
  assert.equal(desk.row(A), null);
});

test('EMMA refusals are recognised, also inside a successful answer', () => {
  const part = (head, body) => `--answer\r\nContent-Type: application/http\r\n\r\n${head}\r\n\r\n${body}\r\n--answer--`;
  assert.equal(emmaRefusal(part('HTTP/1.1 200 OK\r\nContent-Type: application/json', '{"d":{}}')), null);
  assert.equal(
    emmaRefusal(part('HTTP/1.1 400 Bad Request', '{"error":{"message":{"lang":"en","value":"Room \\"0412\\" is taken"}}}')),
    'Room "0412" is taken',
  );
  const message = (severity) => `HTTP/1.1 200 OK\r\nsap-message: {"message":"Locked by a colleague","severity":"${severity}"}`;
  assert.equal(emmaRefusal(part(message('error'), '{"d":{}}')), 'Locked by a colleague');
  assert.equal(emmaRefusal(part(message('info'), '{"d":{}}')), null);
});

test('rooms and closed bookings are read from the EMMA entity', () => {
  const read = (RoomId, Status) => emmaRoomFromEntity({ ReservationId: A, RoomId, Status });
  assert.deepEqual(read('0412', '03'), { reservationId: A, room: '412', closed: false });
  assert.deepEqual(read('', '03').room, null);
  assert.deepEqual(read('0000', '03').room, null);
  for (const status of ['04', '05', '06']) assert.equal(read('', status).closed, true);
});
