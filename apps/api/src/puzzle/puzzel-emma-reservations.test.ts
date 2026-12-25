import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { EMMA_BROWSER, PuzzelEmmaReaderService, needsSignIn, type EmmaReservationReader, type EmmaRow } from './puzzel-emma-reader.service';
import { EmmaReservationSource, MAX_EMMA_READS, candidateFromEmma, emmaReservationNumber } from './puzzel-emma-reservations';
import type { ReservationCandidate, ReservationSource } from './puzzel-reservation-match';

/** All reservations, names and addresses are made up. */

const DAY = (iso: string) => `/Date(${Date.parse(`${iso}T00:00:00Z`)})/`;
const emmaRow = (over: EmmaRow = {}): EmmaRow => ({
  HotelId: 'CHBRNPR',
  ReservationId: '0100000001',
  ArrivalDate: DAY('2027-03-12'),
  DepartureDate: DAY('2027-03-14'),
  RoomId: '0512',
  MainGuestName: 'BEISPIEL, MIA',
  MainClientName: 'Muster AG',
  BookingFileId: 'BF-77',
  Status: '03',
  ...over,
});
const stored = (id: string, label = 'gespeichert'): ReservationCandidate => ({ reservationId: id, label, guestNames: [], arrivalDate: null, departureDate: null });

test('emmaReservationNumber: ten digits with leading zeros, also with spaces; nothing else', () => {
  assert.equal(emmaReservationNumber('100 000 001'), '0100000001');
  assert.equal(emmaReservationNumber('0100000001'), '0100000001');
  for (const v of ['12345', '12345678901', 'AIS6X', '']) assert.equal(emmaReservationNumber(v), null, v);
});

test('candidateFromEmma: the data of the reservation, days in hotel time', () => {
  const c = candidateFromEmma(emmaRow(), '0100000001')!;
  assert.deepEqual([c.arrivalDate, c.departureDate, c.roomNumber, c.guestNames], ['2027-03-12', '2027-03-14', '512', ['BEISPIEL, MIA', 'Muster AG']]);
  assert.deepEqual([c.companyNames, c.references], [['Muster AG'], ['BF-77']]);
  assert.match(c.label, /12\.03\.–14\.03\.2027 · Zimmer 512/);
});

test('candidateFromEmma: not another reservation, no lost web booking, nothing without dates', () => {
  assert.equal(candidateFromEmma(emmaRow(), '0100000002'), null);
  assert.equal(candidateFromEmma(emmaRow({ Status: '04' }), '0100000001'), null);
  assert.equal(candidateFromEmma(emmaRow({ ArrivalDate: null }), '0100000001'), null);
  assert.equal(candidateFromEmma({}, '0100000001'), null);
  assert.equal(candidateFromEmma(null, '0100000001'), null);
});

function twoSources(emma: Partial<EmmaReservationReader>) {
  const asked: string[] = [];
  const errors: unknown[] = [];
  const reader: EmmaReservationReader = {
    isAvailable: async () => true,
    reservation: async (hotel, id) => {
      asked.push(`emma ${hotel} ${id}`);
      return emma.reservation ? emma.reservation(hotel, id) : null;
    },
    guests: async (hotel, id) => {
      asked.push(`emma-guests ${id}`);
      return emma.guests ? emma.guests(hotel, id) : [];
    },
  };
  const behind: ReservationSource = {
    canFindByNumber: (kind) => kind === 'reservationNumber',
    findByNumber: async (_, value) => (asked.push(`stored ${value}`), [stored(value)]),
    findByStay: async (from, to) => (asked.push(`stored ${from}..${to}`), [stored('stay')]),
    contactsOf: async (id) => (asked.push(`stored-guests ${id}`), { names: ['Gespeichert'], mails: [] }),
  };
  return { source: new EmmaReservationSource(reader, behind, 'CHBRNPR', (e) => errors.push(e)), asked, errors };
}

test('a number is asked in EMMA, the stored reservations only when EMMA has none', async () => {
  const has = twoSources({ reservation: async () => emmaRow() });
  assert.deepEqual((await has.source.findByNumber('reservationNumber', '100000001')).map((c) => c.arrivalDate), ['2027-03-12']);
  assert.deepEqual([has.asked, has.source.answered], [['emma CHBRNPR 0100000001'], true]);

  const none = twoSources({});
  assert.deepEqual((await none.source.findByNumber('reservationNumber', '100000001')).map((c) => c.label), ['gespeichert']);
  assert.deepEqual(none.asked, ['emma CHBRNPR 0100000001', 'stored 100000001']);
});

test('what EMMA cannot be asked for yet stays with the stored reservations', async () => {
  const { source, asked } = twoSources({ reservation: async () => emmaRow() });
  await source.findByStay('2027-03-01', '2027-03-31');
  await source.findByNumber('reservationNumber', 'ABC');
  assert.equal(source.canFindByNumber('invoiceNumber'), false);
  assert.deepEqual([asked, source.answered], [['stored 2027-03-01..2027-03-31', 'stored ABC'], false]);
});

test('guests and their addresses come from EMMA', async () => {
  const { source } = twoSources({ guests: async () => [{ Surname: 'BEISPIEL', FirstName: 'MIA', Mail: ' mia@example.com ' }, { Name: 'Muster Tom', Mail: '' }] });
  assert.deepEqual(await source.contactsOf('0100000001'), { names: ['BEISPIEL, MIA', 'Muster Tom'], mails: ['mia@example.com'] });
});

test('EMMA does not answer: the stored reservations do, and EMMA is left alone for this ticket', async () => {
  const { source, asked, errors } = twoSources({ reservation: async () => Promise.reject(new Error('offline')) });
  assert.equal((await source.findByNumber('reservationNumber', '100000001'))[0].label, 'gespeichert');
  assert.deepEqual(await source.contactsOf('0100000001'), { names: ['Gespeichert'], mails: [] });
  assert.deepEqual(asked, ['emma CHBRNPR 0100000001', 'stored 100000001', 'stored-guests 0100000001']);
  assert.deepEqual([errors.length, source.answered], [1, false]);
});

test('one ticket reads only so much from EMMA, then the stored reservations answer', async () => {
  const { source, asked } = twoSources({ guests: async () => [{ Name: 'Mia Beispiel' }] });
  for (let i = 0; i < MAX_EMMA_READS + 2; i++) await source.contactsOf(String(100000000 + i));
  assert.deepEqual([asked.filter((a) => a.startsWith('emma')).length, asked.filter((a) => a.startsWith('stored')).length], [MAX_EMMA_READS, 2]);
});

// ---------------------------------------------------------------------------
// The reader
// ---------------------------------------------------------------------------

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Answer = { status: number; type?: string; body?: string };
function reader(answers: Answer[], opts: { enabled?: boolean; cookies?: number; refresh?: () => Promise<unknown> } = {}) {
  const calls: { method: string; url: string; cookie: string }[] = [];
  let signIns = 0;
  globalThis.fetch = (async (url: URL, init: RequestInit) => {
    calls.push({ method: init.method ?? 'GET', url: String(url), cookie: (init.headers as Record<string, string>).Cookie });
    const a = answers.shift() ?? { status: 500 };
    return new Response(a.body ?? '', { status: a.status, headers: { 'content-type': a.type ?? 'application/json' } });
  }) as typeof fetch;
  const settings = {
    isEmmaIntegrationEnabled: async () => opts.enabled ?? true,
    getEmmaHttpSession: async () => ({ savedAt: 'now', cookies: Array.from({ length: opts.cookies ?? 1 }, () => ({ name: 'SID', value: `v${signIns}`, domain: 'emma.example.com', path: '/' })) }),
    getEmmaLoginSecrets: async () => ({ baseUrl: 'https://emma.example.com/sap/bc/ui2/flp' }),
  };
  const emma = {
    refreshHttpSession: async () => {
      signIns++;
      return opts.refresh?.();
    },
  };
  return { reader: new PuzzelEmmaReaderService(settings as never, emma as never), calls, signIns: () => signIns };
}
const json = (d: unknown): Answer => ({ status: 200, body: JSON.stringify({ d }) });

test('reader: plain GETs for one reservation and its guests, nothing else', async () => {
  const { reader: r, calls } = reader([json(emmaRow()), json({ results: [{ Name: 'Mia', Mail: 'mia@example.com' }] })]);
  assert.equal((await r.reservation('CHBRNPR', '0100000001'))?.ReservationId, '0100000001');
  assert.equal((await r.guests('CHBRNPR', '0100000001')).length, 1);
  assert.deepEqual(
    calls.map((c) => [c.method, decodeURIComponent(c.url), c.cookie]),
    [
      ['GET', "https://emma.example.com/sap/opu/odata/sap/ZEYUI_RSRVS_SRV/Reservations(HotelId='CHBRNPR',ReservationId='0100000001')?sap-client=100", 'SID=v0'],
      ['GET', "https://emma.example.com/sap/opu/odata/sap/ZEYUI_RSRVS_SRV/Reservations(HotelId='CHBRNPR',ReservationId='0100000001')/Guests?sap-client=100&$select=Name,FirstName,Surname,Mail", 'SID=v0'],
    ],
  );
  await assert.rejects(r.reservation('CHBRNPR', "1') or true"), /ungültige/);
  assert.equal(calls.length, 2);
});

test('reader: unknown number is no error; an error never carries the text from EMMA', async () => {
  const { reader: r } = reader([{ status: 404 }, { status: 404 }, { status: 400, body: 'Reservation of BEISPIEL, MIA is locked' }]);
  assert.equal(await r.reservation('CHBRNPR', '0100000001'), null);
  assert.deepEqual(await r.guests('CHBRNPR', '0100000001'), []);
  await assert.rejects(r.reservation('CHBRNPR', '0100000001'), (e: Error) => e.message === 'EMMA antwortet mit HTTP 400.');
});

test('reader: signs in once when the sign-in ran out, together for all who wait, and not again right after', async () => {
  const expired: Answer = { status: 302 };
  const two = reader([expired, expired, json(emmaRow()), json(emmaRow())]);
  const rows = await Promise.all([two.reader.reservation('CHBRNPR', '0100000001'), two.reader.reservation('CHBRNPR', '0100000001')]);
  assert.deepEqual([rows.every(Boolean), two.signIns(), two.calls.at(-1)?.cookie], [true, 1, 'SID=v1']);

  const broken = reader([expired, expired, expired], { refresh: async () => Promise.reject(new Error('Passwort falsch')) });
  for (let i = 0; i < 3; i++) await assert.rejects(broken.reader.reservation('CHBRNPR', '0100000001'), /Anmeldung abgelaufen/);
  assert.equal(broken.signIns(), 1, 'a wrong password must not be tried again and again');
});

test('reader: goes by the same browser name as the sign-in', () => {
  assert.ok(readFileSync(join(__dirname, '../emma/emma-http-auth.ts'), 'utf8').includes(`'${EMMA_BROWSER}'`));
});

test('needsSignIn: 401, a redirect or a page instead of data', () => {
  assert.deepEqual(
    [needsSignIn(401, null), needsSignIn(302, 'text/html'), needsSignIn(200, 'text/html'), needsSignIn(200, 'application/json;charset=utf-8'), needsSignIn(404, 'text/html')],
    [true, true, true, false, false],
  );
});

test('reader: EMMA is only asked when it is switched on, signed in, and not during the night audit', async () => {
  const noon = new Date('2027-01-05T11:00:00Z');
  const night = new Date('2027-01-05T02:30:00Z');
  assert.equal(await reader([]).reader.isAvailable(noon), true);
  assert.equal(await reader([]).reader.isAvailable(night), false);
  assert.equal(await reader([], { enabled: false }).reader.isAvailable(noon), false);
  assert.equal(await reader([], { cookies: 0 }).reader.isAvailable(noon), false);
});
