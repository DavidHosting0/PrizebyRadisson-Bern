/**
 * Parking and breakfast charges in EMMA's folio management: which days and amounts are
 * booked, and that EMMA gets exactly the call its own "Add charges" dialog sends.
 * All bookings are invented.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

async function bundle(file) {
  const out = await build({
    entryPoints: [fileURLToPath(new URL(`../src/${file}`, import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.env': '{}' },
  });
  return `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`;
}
const lib = await import(await bundle('lib/emma-charges.ts'));
const pageScript = await bundle('content/emma-folio-charges-page.ts');

test('the first breakfast is the morning after arrival, the last on the day of departure', () => {
  assert.deepEqual(lib.breakfastDays('2026-12-22', '2026-12-25'), ['2026-12-23', '2026-12-24', '2026-12-25']);
  assert.deepEqual(lib.breakfastDays('2026-12-31', '2027-01-01'), ['2027-01-01']);
  assert.deepEqual(lib.breakfastDays('2026-12-22', '2026-12-22'), []);
  // The clocks change on 29 March 2026: still one breakfast per morning.
  assert.deepEqual(lib.breakfastDays('2026-03-28', '2026-03-30'), ['2026-03-29', '2026-03-30']);
});

test('breakfast: per morning 22 for adults and 11 for children, nobody means no line', () => {
  const lines = lib.breakfastLines(['2026-12-24', '2026-12-23'], 2, 1);
  assert.deepEqual(lines, [
    { concept: 'UPBKFS', price: 22, quantity: 2, date: '2026-12-23' },
    { concept: 'UPBKFS', price: 11, quantity: 1, date: '2026-12-23' },
    { concept: 'UPBKFS', price: 22, quantity: 2, date: '2026-12-24' },
    { concept: 'UPBKFS', price: 11, quantity: 1, date: '2026-12-24' },
  ]);
  assert.equal(lib.linesTotal(lines), 110);
  assert.equal(lib.breakfastLines(['2026-12-23'], 1, 0).length, 1);
  assert.deepEqual(lib.breakfastLines(['2026-12-23'], 0, 0), []);
  assert.deepEqual(lib.breakfastLines([], 2, 0), []);
});

test('parking: one line with the nights as quantity, dated within the stay', () => {
  const stay = { arrival: '2026-12-22', departure: '2026-12-25' };
  assert.equal(lib.stayNights(stay.arrival, stay.departure), 3);
  const date = (today) => lib.parkingLines(stay, 3, today)[0].date;
  assert.deepEqual(lib.parkingLines(stay, 3, '2026-12-23'), [{ concept: 'PAO3', price: 22, quantity: 3, date: '2026-12-23' }]);
  assert.equal(date('2026-12-01'), '2026-12-22');
  assert.equal(date('2026-12-30'), '2026-12-25');
  assert.deepEqual(lib.parkingLines(stay, 0, '2026-12-23'), []);
});

test('the buttons take the free spot furthest to the right in the top bar', () => {
  const bar = { left: 0, right: 1000 };
  assert.equal(lib.freeSpotRight(bar, [], 200), 988);
  assert.equal(lib.freeSpotRight(bar, [{ left: 900, right: 990 }, { left: 0, right: 100 }], 200), 888);
  assert.equal(lib.freeSpotRight(bar, [{ left: 900, right: 990 }, { left: 700, right: 800 }], 200), 688);
  assert.equal(lib.freeSpotRight(bar, [{ left: 150, right: 990 }], 200), null);
});

const PATH = "/Reservations(HotelId='CHBRNPR',ReservationId='0190000001')";
const utc = (day) => new Date(`${day}T00:00:00Z`);

/** Stand-in for EMMA's folio app: UI5 registry, one page element and the OData model. */
async function folioApp({ bound = PATH, answer, visible = true, entity = {} } = {}) {
  const calls = [];
  const refreshes = [];
  const data = {
    [PATH]: {
      ArrivalDate: utc('2026-12-22'),
      DepartureDate: utc('2026-12-25'),
      NumPax1: ' 2',
      NumPax2: ' 1',
      NumPax3: ' 1',
      NumPax4: ' 0',
      EnableAddCharge: true,
      ...entity,
    },
    [`${PATH}/FolioDetails`]: ['a', 'b', 'c', 'd'],
    '/a': { Concept: 'RO', Quantity: '1', Amount: '80', ProductionDate: utc('2026-12-22') },
    '/b': { Concept: 'UPBKFS', Quantity: '2', Amount: '44', ProductionDate: utc('2026-12-23') },
    '/c': { Concept: 'UPBKFS', Quantity: '1', Amount: '-22', ProductionDate: utc('2026-12-23') },
    '/d': { Concept: 'PAO3', Quantity: '1', Amount: '22', CancelBy: 'SOMEONE', ProductionDate: utc('2026-12-23') },
  };
  const model = {
    getProperty: (path) => data[path],
    refresh: (force) => refreshes.push(force),
    callFunction: (path, params) => {
      calls.push({ path, ...params });
      queueMicrotask(() => answer(params, calls.length));
    },
  };
  const context = { getPath: () => bound, getModel: () => model };
  const el = {
    getAttribute: () => 'page',
    getClientRects: () => (visible ? [{}] : []),
    querySelectorAll: () => [],
  };
  // A list row inherits a context, but has no binding of its own.
  const control = {
    getDomRef: () => el,
    getBindingContext: () => context,
    getObjectBinding: () => (bound ? { getBoundContext: () => context } : undefined),
  };
  const app = {
    getManifestEntry: (key) => (key === '/sap.app/id' ? 'ey.fiori.tms.reservations.folio' : {}),
    getRootControl: () => control,
  };
  const other = { getManifestEntry: () => 'ey.fiori.tms.checkin', getRootControl: () => control };
  const modules = {
    'sap/ui/core/ComponentRegistry': { all: () => ({ other, app }) },
    'sap/ui/core/Element': { getElementById: () => control },
  };
  globalThis.document = new EventTarget();
  globalThis.window = { setTimeout: () => 0, sap: { ui: { require: (name) => modules[name] } } };
  globalThis.CustomEvent ??= class extends Event {
    constructor(type, init) {
      super(type);
      this.detail = init.detail;
    }
  };
  folioApp.copies = (folioApp.copies ?? 0) + 1;
  await import(`${pageScript}#${folioApp.copies}`);

  const ask = (event, detail) =>
    new Promise((resolve) => {
      document.addEventListener(`${event}-done`, (e) => resolve(e.detail), { once: true });
      document.dispatchEvent(new CustomEvent(event, { detail: { requestId: 'r1', ...detail } }));
    });
  return {
    calls,
    refreshes,
    read: () => ask('prize-folio-read', { concepts: ['PAO3', 'UPBKFS'] }).then((d) => d.reservation),
    add: (lines, reservationId = '0190000001') => ask('prize-folio-add', { reservationId, lines }).then((d) => d.result),
  };
}

const LINES = [
  { concept: 'UPBKFS', price: 22, quantity: 1, date: '2026-12-28' },
  { concept: 'PAO3', price: 22, quantity: 3, date: '2026-12-27' },
];
const books = (params) =>
  params.success({ Amount: String(Number(params.urlParameters.Price) * Number(params.urlParameters.Quantity)) }, { headers: {} });

test('reads stay, guests and charges that are already booked', async () => {
  const app = await folioApp({ answer: books });
  assert.deepEqual(await app.read(), {
    hotelId: 'CHBRNPR',
    reservationId: '0190000001',
    arrival: '2026-12-22',
    departure: '2026-12-25',
    adults: 2,
    children: 2, // child and baby
    booked: [
      { concept: 'UPBKFS', date: '2026-12-23', quantity: 2 },
      { concept: 'UPBKFS', date: '2026-12-23', quantity: -1 }, // reversed; the cancelled parking is left out
    ],
  });
});

test('one night stays one night when EMMA has set a date to midnight in Switzerland', async () => {
  const stay = async (ArrivalDate, DepartureDate) => {
    const { arrival, departure } = await (await folioApp({ entity: { ArrivalDate, DepartureDate } })).read();
    return { arrival, departure };
  };
  const winter = { arrival: '2026-12-29', departure: '2026-12-30' };
  const swiss = [new Date('2026-12-28T23:00:00Z'), new Date('2026-12-29T23:00:00Z')];
  assert.deepEqual(await stay(utc('2026-12-29'), utc('2026-12-30')), winter);
  assert.deepEqual(await stay(swiss[0], utc('2026-12-30')), winter);
  assert.deepEqual(await stay(utc('2026-12-29'), swiss[1]), winter);
  assert.deepEqual(await stay(...swiss), winter);
  assert.deepEqual(await stay('/Date(1798502400000)/', '/Date(1798588800000)/'), winter);
  assert.deepEqual(lib.breakfastDays(winter.arrival, winter.departure), ['2026-12-30']);
  assert.deepEqual(await stay(new Date('2026-06-30T22:00:00Z'), utc('2026-07-02')), {
    arrival: '2026-07-01',
    departure: '2026-07-02',
  });
});

test('nothing to book on a list, on a hidden page or before EMMA has loaded', async () => {
  assert.equal(await (await folioApp({ bound: '' })).read(), null);
  assert.equal(await (await folioApp({ visible: false })).read(), null);
  assert.equal(await (await folioApp({ entity: { ArrivalDate: undefined } })).read(), null);
});

test('books on folio 1 with the same values as EMMA’s own dialog, all lines in one change set', async () => {
  const app = await folioApp({ answer: books });
  assert.deepEqual(await app.add(LINES), { error: null, message: null, amount: 88 });
  assert.equal(app.calls.length, 2);
  assert.deepEqual(app.calls[0].urlParameters, {
    HotelId: 'CHBRNPR',
    ReservationId: '0190000001',
    NumFolio: '1',
    Price: '22',
    Quantity: '1',
    ServiceDate: '20261228',
    ConceptId: 'UPBKFS',
    Remarks: '',
    Currency: 'CHF',
    TaxIncluded: 'X',
    TillId: '',
    Employee: '',
  });
  assert.equal(new Set(app.calls.map((c) => `${c.path} ${c.method} ${c.groupId} ${c.changeSetId}`)).size, 1);
  assert.deepEqual(app.refreshes, [true]);
});

test('a checked-in guest can be charged too, whatever EMMA’s own EnableAddCharge says', async () => {
  const app = await folioApp({ answer: books, entity: { EnableAddCharge: false } });
  assert.equal((await app.read()).reservationId, '0190000001');
  assert.deepEqual(await app.add(LINES), { error: null, message: null, amount: 88 });
  assert.equal(app.calls.length, 2);
});

test('never books on another reservation than the one that was confirmed', async () => {
  const app = await folioApp({ answer: books });
  assert.equal((await app.add(LINES, '0190000002')).error, 'reservation');
  assert.equal(app.calls.length, 0);
});

test('a refusal is told apart from an answer that leaves open whether it was booked', async () => {
  const fail = (error) => (params) => params.error(error);
  const message = JSON.stringify({ error: { message: { value: 'Service date is not allowed' } } });
  const result = async (answer) => (await folioApp({ answer })).add(LINES);

  assert.deepEqual(await result(fail({ statusCode: '400', responseText: message })), {
    error: 'rejected',
    message: 'Service date is not allowed',
    amount: null,
  });
  assert.equal((await result(fail({ statusCode: '500', responseText: message }))).error, 'rejected');
  assert.equal((await result(fail({ statusCode: 504, responseText: '<html>' }))).error, 'unknown');
  assert.equal((await result(fail({ statusCode: 0 }))).error, 'unknown');
  // 200, but SAP refuses in the header.
  const refused = (params) => params.success({}, { headers: { 'sap-message': '{"severity":"error","message":"Folio closed"}' } });
  assert.deepEqual(await result(refused), { error: 'rejected', message: 'Folio closed', amount: null });
  // One line booked, one refused.
  assert.equal((await result((params, n) => (params.urlParameters.ConceptId === 'PAO3' ? books(params) : refused(params, n)))).error, 'unknown');
});

test('two installed copies of the extension book only once', async () => {
  const app = await folioApp({ answer: books });
  await import(`${pageScript}#second-copy`);
  await app.add(LINES);
  assert.equal(app.calls.length, 2);
});
