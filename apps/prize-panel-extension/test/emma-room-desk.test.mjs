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
const { emmaRefusal } = await load('../src/content/emma-room-assign.ts');

const A = '0990000001';
const B = '0990000002';
const C = '0990000003';

/** EMMA and our server in memory. All reservations are invented. */
function hotel(plan, emma = {}) {
  const rooms = new Map(Object.entries({ ...Object.fromEntries(Object.keys(plan).map((id) => [id, null])), ...emma }));
  const closed = new Set();
  const refused = new Set();
  /** Reservation → how often EMMA is still busy with it. */
  const busy = new Map();
  /** Rooms our server suggests when EMMA has refused one. */
  const spare = [];
  const reported = [];
  let plans = 0;
  /** Bookings our server only knows after this many plans. */
  const booked = [];
  /** EMMA shows a new room only this long after it was written. */
  let lag = 0;
  const writtenAt = new Map();
  const writes = [];
  const accepted = [];
  const suggestions = new Map(Object.entries(plan));
  let clock = 1_000_000;
  let silent = false;
  let serverDown = false;
  const strip = (id) => id.replace(/^0+/, '');
  const waiting = new Set();
  const checkedIn = new Set();
  const auto = [];
  const announced = [];
  const live = (id) => ({
    reservationId: id,
    room: clock - (writtenAt.get(id) ?? -Infinity) < lag ? null : (rooms.get(id) ?? null),
    closed: closed.has(id),
    waiting: waiting.has(id),
    checkedIn: checkedIn.has(id),
    noMove: false,
  });
  const items = () => {
    if (serverDown) throw new Error('Failed to fetch');
    return { items: open(), auto: auto.filter((row) => !row.kept) };
  };
  const open = () =>
    [...suggestions]
      .filter(([id]) => !known.get(id))
      .map(([id, roomNumber]) => ({
        reservationId: id,
        suggestion: roomNumber && {
          reservationId: id,
          roomNumber,
          floor: 1,
          readyNow: true,
          roomStatus: 'INSPECTED',
          reasons: [],
          ...state[roomNumber],
        },
      }));
  /** Room number → its status, when it is not simply inspected. */
  const state = {};
  /** What our server believes; EMMA may already know better. */
  const known = new Map();
  const desk = createRoomDesk({
    emma: {
      // EMMA finds a number with and without the leading zero.
      readRoom: async (id) => live(id.padStart(10, '0')),
      readArrivals: async () => [...rooms.keys()].filter((id) => !waiting.has(id) && !checkedIn.has(id)).map(live),
      assign: async (id, room) => {
        writes.push([id, room]);
        const left = busy.get(id) ?? 0;
        if (left) busy.set(id, left - 1);
        if (left || refused.has(room)) throw Object.assign(new Error('not available'), { refusal: true });
        if (!silent) rooms.set(id, room);
        writtenAt.set(id, clock);
      },
      isRefusal: (err) => err.refusal === true,
    },
    server: {
      plan: async () => items(),
      reportRooms: async (list, refusals = []) => {
        reported.push(...refusals);
        plans += 1;
        for (const row of booked) if (row.after < plans) suggestions.set(row.id, row.room);
        for (const row of refusals) suggestions.set(row.reservationId, spare.shift() ?? null);
        for (const row of list) known.set([...rooms.keys()].find((id) => strip(id) === strip(row.reservationId)), row.roomNumber);
        return items();
      },
      accept: async (list) => {
        accepted.push(...list);
        for (const row of list) known.set(row.reservationId, row.roomNumber);
        return items();
      },
      shift: async () => null,
      readyNow: async () => null,
      keep: async (id, room) => {
        const row = auto.find((item) => strip(item.reservationId) === strip(id) && item.roomNumber === room);
        if (!row) throw new Error('409');
        row.kept = true;
        return items();
      },
    },
    onChange: () => undefined,
    onAssigned: (rows) => announced.push(...rows),
    texts: {
      notTaken: () => 'not taken',
      closed: () => 'closed',
      checkedIn: () => 'checked in',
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
    waiting,
    checkedIn,
    auto,
    announced,
    busy,
    spare,
    state,
    reported,
    booked,
    showsLater: (ms) => (lag = ms),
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
  const { desk, rooms, refused, spare, reported } = hotel({ [A]: '601', [B]: '602' });
  refused.add('601');
  spare.push('199');
  await desk.load();
  const result = await desk.assignAll(() => undefined);
  assert.deepEqual(result, { done: 2, failed: 0, total: 2 });
  assert.equal(rooms.get(A), '199');
  assert.deepEqual(reported, [{ reservationId: A, roomNumber: '601', message: 'not available' }]);
});

test('one click on assign all goes on until everybody has a room', async () => {
  const { desk, rooms, refused, spare } = hotel({ [A]: '601', [B]: '602', [C]: '603' });
  for (const room of ['601', '602', '604', '605']) refused.add(room);
  spare.push('604', '605', '501', '502');
  await desk.load();
  const steps = [];
  assert.deepEqual(await desk.assignAll((step) => steps.push(step)), { done: 3, failed: 0, total: 3 });
  assert.deepEqual([rooms.get(A), rooms.get(B), rooms.get(C)].sort(), ['501', '502', '603']);
  assert.deepEqual(steps.at(-1), { phase: 'assigning', done: 3, total: 3 });
});

test('assign all: EMMA is only busy for a moment, so the guest gets the planned room', async () => {
  const { desk, rooms, busy, reported } = hotel({ [A]: '601', [B]: '602' });
  busy.set(A, 1);
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined), { done: 2, failed: 0, total: 2 });
  assert.equal(rooms.get(A), '601');
  assert.deepEqual(reported, []);
});

test('assign all gives nobody a second room when EMMA shows the first one late', async () => {
  const { desk, writes, showsLater, spare } = hotel({ [A]: '601', [B]: '602', [C]: '603' });
  spare.push('501', '502', '503');
  showsLater(8_000);
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined), { done: 3, failed: 0, total: 3 });
  assert.deepEqual(writes.map(([id]) => id).sort(), [A, B, C]);
});

test('assign all waits for a booking our server does not know yet', async () => {
  const { desk, rooms, booked } = hotel({ [A]: '601' }, { [B]: null });
  booked.push({ id: B, room: '602', after: 3 });
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined), { done: 2, failed: 0, total: 2 });
  assert.equal(rooms.get(B), '602');
});

test('assign all also counts guests nobody has a room for', async () => {
  const { desk, writes } = hotel({ [A]: '601', [B]: null }, { [C]: null });
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined), { done: 1, failed: 2, total: 3 });
  assert.deepEqual(writes, [[A, '601']]);
});

test('assign all never tries another room while EMMA says yes but shows none', async () => {
  const { desk, writes, spare, emmaIgnoresWrites } = hotel({ [A]: '601' });
  spare.push('501');
  emmaIgnoresWrites();
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined), { done: 0, failed: 1, total: 1 });
  assert.ok(writes.every(([, room]) => room === '601'));
  assert.equal(desk.row(A).kind, 'error');
});

test('assign all ends when EMMA refuses every room for a guest, and says so', async () => {
  const { desk, rooms, busy, spare, writes } = hotel({ [A]: '601', [B]: '602' });
  busy.set(A, Infinity);
  spare.push('501', '502', '503', '504', '505', '506', '507', '508');
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined), { done: 1, failed: 1, total: 2 });
  assert.equal(rooms.get(A), null);
  assert.equal(new Set(writes.filter(([id]) => id === A).map(([, room]) => room)).size, 5);
  assert.equal(desk.row(A).message, 'not available');
  assert.equal(desk.busy(), false);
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

const D = '0990000004';
const E = '0990000005';

function mixedRooms() {
  const h = hotel({ [A]: '601', [B]: '602', [C]: '603', [D]: '604', [E]: null });
  Object.assign(h.state, {
    602: { roomStatus: 'CLEAN' },
    603: { roomStatus: 'DIRTY', readyNow: false },
    // Inspected this morning, but last night's guest is still in it.
    604: { roomStatus: 'INSPECTED', stillOccupied: true, readyNow: false },
  });
  return h;
}

test('the field says for how many guests each choice has a room', async () => {
  const { desk } = mixedRooms();
  assert.deepEqual(desk.counts(), { all: 0, inspected: 0, clean: 0, ready: 0 });
  await desk.load();
  assert.deepEqual(desk.counts(), { all: 4, inspected: 1, clean: 1, ready: 2 });
  await desk.assign(A);
  assert.deepEqual(desk.counts(), { all: 3, inspected: 0, clean: 1, ready: 1 });
});

for (const [which, rooms] of [
  ['inspected', [[A, '601']]],
  ['clean', [[B, '602']]],
  ['ready', [[A, '601'], [B, '602']]],
  ['all', [[A, '601'], [B, '602'], [C, '603'], [D, '604']]],
]) {
  test(`assigning only the ${which} rooms leaves the other guests without one`, async () => {
    const { desk, writes } = mixedRooms();
    await desk.load();
    const result = await desk.assignAll(() => undefined, which);
    assert.deepEqual([...writes].sort(), rooms);
    const failed = which === 'all' ? 1 : 0;
    assert.deepEqual(result, { done: rooms.length, failed, total: rooms.length + failed });
  });
}

test('only the inspected rooms: when EMMA refuses one, a room that is not inspected is no way out', async () => {
  const { desk, writes, refused, spare } = mixedRooms();
  refused.add('601');
  spare.push('603');
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined, 'inspected'), { done: 0, failed: 1, total: 1 });
  assert.deepEqual([...new Set(writes.map(([, room]) => room))], ['601']);
});

test('nothing to assign in the chosen rooms', async () => {
  const { desk, writes } = hotel({ [A]: '601' });
  await desk.load();
  assert.deepEqual(await desk.assignAll(() => undefined, 'clean'), { done: 0, failed: 0, total: 0 });
  assert.deepEqual(writes, []);
});

test('assign all never touches a guest who waits at the desk or is checked in', async () => {
  const { desk, rooms, writes, waiting, checkedIn } = hotel({ [A]: '601', [B]: '602', [C]: '603' });
  await desk.load();
  waiting.add(A);
  checkedIn.add(B);
  const result = await desk.assignAll(() => undefined);
  assert.deepEqual(writes, [[C, '603']]);
  assert.equal(rooms.get(A), null);
  assert.equal(result.done, 1);
});

test('a guest who comes to the desk while all rooms are assigned is left alone', async () => {
  const h = hotel({ [A]: '601', [B]: '602' });
  await h.desk.load();
  // On the list when the button is pressed, in the queue right before the write.
  const result = await h.desk.assignAll((step) => {
    if (step.phase === 'assigning' && step.done === 0) {
      h.waiting.add(A);
      h.checkedIn.add(B);
    }
  });
  assert.deepEqual(h.writes, []);
  assert.equal(h.desk.row(A), null);
  assert.equal(h.desk.row(B).message, 'checked in');
  assert.deepEqual(result, { done: 0, failed: 1, total: 1 });
});

test('one click may give a waiting guest the first room, but never another one', async () => {
  const { desk, rooms, writes, waiting, checkedIn } = hotel({ [A]: '601', [B]: '602', [C]: '603' });
  await desk.load();
  waiting.add(A).add(B);
  rooms.set(B, '312');
  checkedIn.add(C);
  await desk.assign(A);
  await desk.assign(B);
  await desk.assign(C);
  assert.deepEqual(writes, [[A, '601']]);
  assert.equal(rooms.get(B), '312');
  assert.equal(desk.row(C).message, 'checked in');
});

test('EMMA is asked right before every write, not from memory', async () => {
  const { desk, rooms, writes } = hotel({ [A]: '601' });
  await desk.load();
  await desk.check([A]);
  rooms.set(A, '312');
  await desk.assign(A);
  assert.deepEqual(writes, []);
});

test('the check mark next to an automatic room keeps it', async () => {
  const { desk, auto, announced } = hotel({});
  auto.push({ reservationId: A, roomNumber: '604' }, { reservationId: B, roomNumber: '605', waiting: true });
  await desk.load();
  assert.deepEqual(desk.autoRoom('990000001', '604'), { busy: false });
  // The guest is at the desk: nothing changes any more, so there is nothing to keep.
  assert.equal(desk.autoRoom(B, '605'), null);
  const saving = desk.keep(A);
  assert.deepEqual(desk.autoRoom(A, '604'), { busy: true });
  await saving;
  assert.equal(desk.autoRoom(A, '604'), null);
  assert.deepEqual(announced, []);
});

test('a row with an old room is read again once when the server has changed it', async () => {
  const { desk, auto, announced, later } = hotel({});
  auto.push({ reservationId: A, roomNumber: '604' });
  await desk.load();
  assert.equal(desk.autoRoom(A, '412'), null);
  assert.equal(desk.autoRoom(A, '412'), null);
  assert.deepEqual(announced, [{ id: A, room: '604' }]);
  later(61_000);
  desk.autoRoom(A, '412');
  assert.equal(announced.length, 2);
});
