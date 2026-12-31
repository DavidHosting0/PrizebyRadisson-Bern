import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { EMMA_BROWSER, PuzzelEmmaReaderService, needsSignIn, type EmmaReservationReader, type EmmaRow } from './puzzel-emma-reader.service';
import {
  EmmaReservationSource,
  MANY_OF_A_NAME,
  MAX_EMMA_READS,
  bookingNumberQueries,
  candidateFromEmma,
  emmaInvoiceNumber,
  emmaReservationNumber,
  maxEmmaReads,
  nameQueries,
} from './puzzel-emma-reservations';
import { emptyReservation, type ReservationKeys, type SearchMatch } from './puzzel-guest-request';
import { isBookingCode, type ReservationCandidate, type ReservationSource } from './puzzel-reservation-match';
import { buildSearchPlan, findReservation, namesInAddress } from './puzzel-search-plan';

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

test('a booking code is not the hotel number, whatever digits are in it', () => {
  for (const v of ['1X23Y4ZQ', 'AB123456', 'Res.-Nr. 1X23Y4ZQ', 'TRV-5582034']) assert.deepEqual([isBookingCode(v), emmaReservationNumber(v)], [true, null], v);
  for (const v of ['0100000001', 'Reservation No. 0100000001', 'R-0100000001', '100 000 001', '# 0100000001']) assert.deepEqual([isBookingCode(v), emmaReservationNumber(v)], [false, '0100000001'], v);
  assert.deepEqual(bookingNumberQueries('Confirmation: 1X23Y4ZQ'), ['1X23Y4ZQ']);
  assert.deepEqual(bookingNumberQueries('1x23y4zq'), ['1X23Y4ZQ']);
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

test('candidateFromEmma: the platform number stands in the single reservation, twice', () => {
  assert.deepEqual(candidateFromEmma(emmaRow({ Voucher: '4417882310', ExternalReference: '4417882310,1A23B4CD' }), '0100000001')!.references, ['4417882310', '1A23B4CD', 'BF-77']);
});

test('invoice and booking numbers as EMMA wants them', () => {
  assert.deepEqual(['AIS0TEST01', 'ais 0test-01', '880412', 'Rechnung', 'AIS0TEST012', ''].map(emmaInvoiceNumber), ['AIS0TEST01', 'AIS0TEST01', '0000880412', null, null, null]);
  assert.deepEqual(bookingNumberQueries('4417.882.310'), ['4417882310']);
  assert.deepEqual(bookingNumberQueries(' TRV-5582034 '), ['TRV5582034', 'TRV-5582034']);
  for (const v of ['', '123', 'Booking', "1' or '1"]) assert.deepEqual(bookingNumberQueries(v), [], v);
});

test('nameQueries: the ways EMMA finds a name', () => {
  const cases: [string, string[]][] = [
    ['Mia Beispiel', ['Beispiel, Mia*', 'Mia Beispiel']],
    ['BEISPIEL, MIA', ['Beispiel, Mia*', 'Mia Beispiel']],
    ['Frau Dr. Mia Beispiel', ['Beispiel, Mia*', 'Mia Beispiel']],
    ['Müller, Jörg', ['Müller, Jörg*', 'Mueller, Joerg*', 'Muller, Jorg*', 'Jörg Müller']],
    ['Søren Lévy', ['Lévy, Søren*', 'Levy, Soeren*', 'Søren Lévy']],
    ['Jan van der Berg', ['Berg, Jan*', 'van der Berg, Jan*', 'Jan Berg']],
    ['van der Berg, Jan', ['van der Berg, Jan*', 'Jan van der Berg']],
    ["Siobhan O'Brien", ["O'Brien, Siobhan*", "Siobhan O'Brien"]],
    ['M. Beispiel', ['Beispiel, M*']],
    ['Beispiel', ['Beispiel*']],
    ['*', []],
    ['M.', []],
  ];
  for (const [name, wanted] of cases) assert.deepEqual(nameQueries(name), wanted, name);
});

function twoSources(emma: Partial<EmmaReservationReader>, has = (_id: string) => true) {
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
    staysOn: async (hotel, which, day) => (asked.push(`emma ${which} ${day}`), emma.staysOn ? emma.staysOn(hotel, which, day) : []),
    staysOfName: async (hotel, name) => (asked.push(`emma name ${name}`), emma.staysOfName ? emma.staysOfName(hotel, name) : []),
    staysOfNumber: async (hotel, number) => (asked.push(`emma number ${number}`), emma.staysOfNumber ? emma.staysOfNumber(hotel, number) : []),
    reservationOfInvoice: async (hotel, number) => (asked.push(`emma invoice ${number}`), emma.reservationOfInvoice ? emma.reservationOfInvoice(hotel, number) : null),
  };
  const behind: ReservationSource = {
    canFindByNumber: (kind) => kind === 'reservationNumber',
    findByNumber: async (_, value) => (asked.push(`stored ${value}`), has(value) ? [stored(value)] : []),
    findByStay: async (from, to) => (asked.push(`stored ${from}..${to}`), has('stay') ? [stored('stay')] : []),
    contactsOf: async (id) => (asked.push(`stored-guests ${id}`), { names: ['Gespeichert'], mails: [] }),
  };
  return { source: new EmmaReservationSource(reader, behind, 'CHBRNPR', (e) => errors.push(e)), asked, errors, reader };
}

test('a number is asked in EMMA, the stored reservations only when EMMA has none', async () => {
  const has = twoSources({ reservation: async () => emmaRow() });
  assert.deepEqual((await has.source.findByNumber('reservationNumber', '100000001')).map((c) => c.arrivalDate), ['2027-03-12']);
  assert.deepEqual([has.asked, has.source.answered], [['emma CHBRNPR 0100000001'], true]);

  const none = twoSources({});
  assert.deepEqual((await none.source.findByNumber('reservationNumber', '100000001')).map((c) => c.label), ['gespeichert']);
  assert.deepEqual(none.asked, ['emma CHBRNPR 0100000001', 'stored 100000001']);
});

test('a window of weeks comes from the stored reservations, EMMA cannot list it', async () => {
  const { source, asked } = twoSources({ reservation: async () => emmaRow() });
  await source.findByStay('2027-03-01', '2027-03-31');
  await source.findByNumber('reservationNumber', 'ABC');
  assert.deepEqual([asked, source.answered], [['stored 2027-03-01..2027-03-31', 'stored ABC'], false]);
});

const NOTHING: SearchMatch = { names: [], companyName: null, roomNumber: null, reference: null, arrivalDate: null, departureDate: null };
const window = (from: string, to: string) => ({ by: 'stay' as const, from, to, lastName: null, roomNumber: null });

test('with a date: the day and its neighbours, each asked once per ticket', async () => {
  const { source, asked } = twoSources({ staysOn: async (_, which, day) => (which === 'ArrivalDate' && day === '2027-03-12' ? [emmaRow(), emmaRow({ ReservationId: '0100000009', Status: '04' })] : []) });
  const q = window('2027-03-11', '2027-03-15');
  const arrival = await source.findForStep(q, { ...NOTHING, names: ['Mia Beispiel'], arrivalDate: '2027-03-12', departureDate: '2027-03-14' });
  assert.deepEqual([arrival.list.map((c) => c.reservationId), arrival.complete], [['0100000001'], true], 'without the declined web booking');
  await source.findForStep(q, { ...NOTHING, roomNumber: '512', arrivalDate: '2027-03-12' });
  assert.deepEqual(asked, ['emma ArrivalDate 2027-03-11', 'emma ArrivalDate 2027-03-12', 'emma ArrivalDate 2027-03-13']);

  asked.length = 0;
  await source.findForStep(q, { ...NOTHING, names: ['Mia Beispiel'], departureDate: '2027-03-14' });
  assert.deepEqual(asked, ['emma DepartureDate 2027-03-13', 'emma DepartureDate 2027-03-14', 'emma DepartureDate 2027-03-15']);
});

test('without a date: by name, and only what really has this name', async () => {
  // EMMA does not know the name: it lists any reservations and says nothing.
  const anything = Array.from({ length: 100 }, (_, i) => emmaRow({ ReservationId: String(200000000 + i), MainGuestName: 'MUSTER, TOM' }));
  const unknown = twoSources({ staysOfName: async () => anything });
  assert.deepEqual(await unknown.source.findForStep(window('2027-01-01', '2027-03-31'), { ...NOTHING, names: ['Mia Beispiel'] }), { list: [], complete: true });

  const known = twoSources({ staysOfName: async (_, name) => (name === 'Beispiel, Mia*' ? [emmaRow()] : anything) });
  const q = window('2027-01-01', '2027-03-31');
  const found = await known.source.findForStep(q, { ...NOTHING, names: ['Mia Beispiel'] });
  assert.deepEqual([found.list.map((c) => c.reservationId), found.complete], [['0100000001'], true]);
  await known.source.findForStep(window('2026-01-01', '2026-12-31'), { ...NOTHING, names: ['Mia Beispiel'] });
  assert.deepEqual(known.asked, ['emma name Beispiel, Mia*', 'emma name Mia Beispiel'], 'the other window needs no new question');

  // Spelled differently, or only a company: EMMA has no search for that.
  for (const m of [{ names: ['Mia Beispiel'], similar: true }, { companyName: 'Muster AG' }]) assert.deepEqual((await known.source.findForStep(q, { ...NOTHING, ...m })).list, []);
  assert.equal(known.asked.length, 2);
});

const keys = (over: Partial<ReservationKeys>): ReservationKeys => ({ ...emptyReservation(), ...over });
const noStored = (source: EmmaReservationSource): ReservationSource => ({
  findByNumber: (kind, value) => source.findByNumber(kind, value),
  canFindByNumber: (kind) => source.canFindByNumber(kind),
  findForStep: (q, m) => source.findForStep(q, m),
  contactsOf: (id) => source.contactsOf(id),
  findByStay: async () => [],
});

test('a very common name: EMMA shows only some, so one hit is offered and not taken', async () => {
  const old = Array.from({ length: MANY_OF_A_NAME }, (_, i) => emmaRow({ ReservationId: String(300000000 + i), ArrivalDate: DAY('2024-05-01'), DepartureDate: DAY('2024-05-02') }));
  const staysOfName = async () => [...old, emmaRow()];
  const ask = (emma: Partial<EmmaReservationReader>, more: Partial<ReservationKeys> = {}) =>
    findReservation(noStored(twoSources({ staysOfName, ...emma }).source), keys({ guestName: 'Mia Beispiel', ...more }), { mailDay: '2027-03-20', senderAddress: 'mia@example.com' });

  const unsure = await ask({});
  assert.deepEqual([unsure.status, unsure.note], ['choose', 'Über Name in den 3 Monaten vor der E-Mail gefunden, aber EMMA zeigt zu diesem Namen nicht alle Reservierungen.']);
  assert.deepEqual(unsure.status === 'choose' && unsure.candidates.map((c) => c.reservationId), ['0100000001']);
  // The guest's own address is on it: then it is the one.
  assert.equal((await ask({ guests: async () => [{ Name: 'Mia Beispiel', Mail: 'mia@example.com' }] })).status, 'found');
  // Only old stays shown: say that there may be more.
  const none = await findReservation(noStored(twoSources({ staysOfName: async () => old }).source), keys({ guestName: 'Mia Beispiel' }), { mailDay: '2027-03-20' });
  assert.deepEqual([none.status, /nicht alle Reservierungen/.test(none.note ?? '')], ['not_found', true]);
});

test('namesInAddress: first and last name, both ways round, nothing for a mailbox', () => {
  const both = ['Mia Beispiel', 'Beispiel Mia'];
  for (const a of ['mia.beispiel@example.com', 'mia_beispiel84@example.com', 'mia-beispiel+hotel@example.com']) assert.deepEqual(namesInAddress(a), both, a);
  assert.deepEqual(namesInAddress('anna.maria.tobler@example.com'), ['Anna Maria Tobler', 'Maria Tobler Anna']);
  for (const a of ['info@example.com', 'mbeispiel@example.com', 'm.beispiel@example.com', 'mbeisp.123456@example.com', 'a.b.c@example.com', 'eins.zwei.drei.vier@example.com']) {
    assert.deepEqual(namesInAddress(a), [], a);
  }
});

test('no name in the mail: the name in the address finds the stay, the address on it proves it', async () => {
  const address = 'mia.beispiel@example.com';
  const at = { mailDay: '2027-03-20', senderAddress: address };
  const mail = (Mail: string, asked: string[] = []): ReservationSource => {
    const two = twoSources({ staysOfName: async () => [emmaRow()], staysOn: async () => [emmaRow()], guests: async () => [{ Name: 'Mia Beispiel', Mail }] });
    return { ...noStored(two.source), contactsOf: (id) => (asked.push(id), two.source.contactsOf(id)) };
  };
  for (const more of [{}, { arrivalDate: '2027-03-12' }]) {
    const found = await findReservation(mail(address), keys({ guestEmail: address, ...more }), at);
    assert.deepEqual([found.status, found.status === 'found' && found.via, found.note], ['found', 'addressName', 'Gefunden über Name aus der E-Mail-Adresse.']);
  }
  // No address on it, a platform's or another one: a person decides.
  for (const other of ['', 'mbeis.123@guest.booking.com', 'someone@example.com']) {
    assert.equal((await findReservation(mail(other), keys({ guestEmail: address }), at)).status, 'choose', other);
  }
  // The address only stands in the text of somebody else's mail, or nobody knows who wrote.
  for (const senderAddress of ['office@example.com', null]) {
    assert.equal((await findReservation(mail(address), keys({ guestEmail: address }), { ...at, senderAddress })).status, 'choose', String(senderAddress));
  }
  // With a name in the mail, that one counts.
  const kinds = buildSearchPlan(keys({ guestEmail: address, guestName: 'Tom Muster' }), at).steps.map((s) => s.kind);
  assert.ok(kinds.includes('addressPeriod') && !kinds.includes('addressName'));
});

test('a booking number: the search field finds it, the opened reservation proves it', async () => {
  const withNumber = emmaRow({ Voucher: '4417882310', ExternalReference: '4417882310,1A23B4CD' });
  const right = twoSources({ staysOfNumber: async () => [emmaRow()], reservation: async () => withNumber });
  assert.deepEqual((await right.source.findByNumber('bookingReference', '4417.882.310')).map((c) => c.reservationId), ['0100000001']);
  assert.deepEqual(right.asked, ['emma number 4417882310', 'emma CHBRNPR 0100000001']);

  // The number is something else on that reservation, e.g. a phone number.
  const other = twoSources({ staysOfNumber: async () => [emmaRow()], reservation: async () => emmaRow() });
  assert.deepEqual(await other.source.findByNumber('bookingReference', '4417882310'), []);
  // EMMA lists just anything: that is no answer.
  const any = twoSources({ staysOfNumber: async () => Array.from({ length: 100 }, () => emmaRow()) });
  await assert.rejects(any.source.findByNumber('bookingReference', '4417882310'), /zu viele Treffer/);
  assert.equal(any.asked.length, 1);
});

test('a booking code of letters and digits: found by itself, whoever writes', async () => {
  // Booked with a platform: the code is the second number. Booked with the hotel: it is the voucher.
  const rows: Record<string, EmmaRow> = {
    '1X23Y4ZQ': emmaRow({ ReservationId: '0100000001', Voucher: '4417882310', ExternalReference: '4417882310,1X23Y4ZQ' }),
    '5X67Y8ZQ': emmaRow({ ReservationId: '0100000002', MainGuestName: 'Muster, Leo', Voucher: '5X67Y8ZQ', ExternalReference: '5X67Y8ZQ' }),
  };
  const { source, asked } = twoSources(
    {
      staysOfNumber: async (_, number) => (rows[number] ? [{ ...rows[number], Voucher: '', ExternalReference: '' }] : []),
      reservation: async (_, id) => Object.values(rows).find((r) => r.ReservationId === id) ?? null,
    },
    () => false,
  );
  const mail = { mailDay: '2027-03-20', senderAddress: 'office@example.org' };
  const first = await findReservation(source, { ...emptyReservation(), bookingReference: '1X23Y4ZQ' }, mail);
  assert.deepEqual([first.status === 'found' && first.match.reservationId, first.status === 'found' && first.via], ['0100000001', 'bookingReference']);
  assert.deepEqual(asked.filter((a) => a.startsWith('emma')), ['emma number 1X23Y4ZQ', 'emma CHBRNPR 0100000001']);
  // The analysis may take the code for the hotel's own number.
  const second = await findReservation(source, { ...emptyReservation(), reservationNumber: '5x67y8zq' }, mail);
  assert.equal(second.status === 'found' && second.match.reservationId, '0100000002');

  asked.length = 0;
  const unknown = await findReservation(source, { ...emptyReservation(), bookingReference: '9T45P6NV' }, mail);
  assert.equal(unknown.status, 'not_found');
  assert.deepEqual(asked.filter((a) => a.startsWith('emma')), ['emma number 9T45P6NV']);
  // The mail names another guest than the reservation: a person decides.
  const other = await findReservation(source, { ...emptyReservation(), guestName: 'Leo Muster', bookingReference: '1X23Y4ZQ' }, mail);
  assert.equal(other.status, 'choose');
});

test('a "booking number" that is the hotel number is offered, not taken', async () => {
  const { source } = twoSources({ reservation: async () => emmaRow() });
  const found = await findReservation(source, { ...emptyReservation(), bookingReference: '100000001' }, { mailDay: '2027-03-20' });
  assert.deepEqual([found.status, found.status === 'choose' && found.candidates.map((c) => c.reservationId)], ['choose', ['0100000001']]);
});

test('an invoice number leads to its reservation', async () => {
  const has = twoSources({ reservationOfInvoice: async () => '0100000001', reservation: async () => emmaRow() });
  assert.deepEqual((await has.source.findByNumber('invoiceNumber', 'AIS 0TEST01')).map((c) => c.reservationId), ['0100000001']);
  assert.deepEqual(has.asked, ['emma invoice AIS0TEST01', 'emma CHBRNPR 0100000001']);
  const none = twoSources({});
  assert.deepEqual(await none.source.findByNumber('invoiceNumber', 'AIS0TEST01'), []);
  assert.deepEqual(await none.source.findByNumber('invoiceNumber', 'keine Nummer'), []);
  assert.deepEqual(none.asked, ['emma invoice AIS0TEST01']);
});

test('EMMA does not answer: a step only EMMA can do has failed, it did not "find nothing"', async () => {
  const { source, errors } = twoSources({ reservationOfInvoice: async () => Promise.reject(new Error('offline')) });
  assert.equal(source.canFindByNumber('invoiceNumber'), true);
  await assert.rejects(source.findByNumber('invoiceNumber', 'AIS0TEST01'), /nicht geantwortet/);
  assert.equal(source.canFindByNumber('invoiceNumber'), false, 'now only the stored reservations are left');
  assert.deepEqual(await source.findForStep(window('2027-03-11', '2027-03-15'), { ...NOTHING, arrivalDate: '2027-03-12' }), { list: [], complete: true });
  assert.equal(errors.length, 1);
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
  assert.equal(source.leftOut, 2);
});

test('a mail with many reservations may read more; a list that was left out is noticed each time', async () => {
  assert.deepEqual([1, 4, 5, 12].map(maxEmmaReads), [60, 60, 70, 140]);
  const { asked, reader } = twoSources({});
  const one = new EmmaReservationSource(reader, null, 'CHBRNPR', undefined, 1);
  await one.findByNumber('reservationNumber', '100000001');
  const step = { by: 'stay', from: '2027-03-01', to: '2027-03-31', lastName: null, roomNumber: null } as const;
  const match = { names: ['Mia Beispiel'], companyName: null, roomNumber: null, reference: null, arrivalDate: null, departureDate: null };
  await assert.rejects(one.findForStep(step, match), /nicht geantwortet/);
  await assert.rejects(one.findForStep(step, match), /nicht geantwortet/);
  assert.deepEqual([one.leftOut, one.down, asked.length], [2, false, 1]);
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
  const calls: { method: string; url: string; cookie: string; page?: string }[] = [];
  let signIns = 0;
  globalThis.fetch = (async (url: URL, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    calls.push({ method: init.method ?? 'GET', url: String(url), cookie: headers.Cookie, page: headers['tms-fioriapp'] });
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

test('reader: the lists are asked for the way EMMA understands', async () => {
  const list = json({ results: [emmaRow()] });
  const { reader: r, calls } = reader([list, list, list, list, json({ InvoiceNumber: 'AIS0TEST01', ReservationId: '0100000001' }), { status: 404 }]);
  assert.equal((await r.staysOn('CHBRNPR', 'ArrivalDate', '2027-03-12')).length, 1);
  await r.staysOn('CHBRNPR', 'DepartureDate', '2027-03-14');
  await r.staysOfName('CHBRNPR', "O'Brien, Siobhan*");
  await r.staysOfNumber('CHBRNPR', '4417882310');
  assert.equal(await r.reservationOfInvoice('CHBRNPR', 'AIS0TEST01'), '0100000001');
  assert.equal(await r.reservationOfInvoice('CHBRNPR', 'AIS0TEST02'), null);
  assert.deepEqual([...new Set(calls.map((c) => c.method))], ['GET']);
  // Only the search field needs the name of EMMA's page: without it, it finds no booking codes.
  assert.deepEqual(calls.map((c) => c.page), [undefined, undefined, undefined, 'Reservations', undefined, undefined]);
  const asked = calls.map((c) => {
    const url = new URL(c.url);
    return [decodeURIComponent(url.pathname.split('/').pop()!), url.searchParams.get('search'), url.searchParams.get('$filter'), url.searchParams.get('$top')];
  });
  assert.deepEqual(asked, [
    ['Reservations', null, "HotelId eq 'CHBRNPR' and ArrivalDate eq datetime'2027-03-12T00:00:00'", '500'],
    ['Reservations', null, "HotelId eq 'CHBRNPR' and DepartureDate eq datetime'2027-03-14T00:00:00'", '500'],
    ['Reservations', null, "HotelId eq 'CHBRNPR' and MainGuestName eq 'O''Brien, Siobhan*'", '100'],
    ['Reservations', '4417882310', "HotelId eq 'CHBRNPR'", '100'],
    ["Invoice(InvoiceNumber='AIS0TEST01',HotelId='CHBRNPR')", null, null, null],
    ["Invoice(InvoiceNumber='AIS0TEST02',HotelId='CHBRNPR')", null, null, null],
  ]);
  await assert.rejects(r.staysOn('CHBRNPR', 'ArrivalDate', "2027' or"), /ungültiges Datum/);
  await assert.rejects(r.reservationOfInvoice('CHBRNPR', "AIS0'TEST0"), /ungültige Rechnungsnummer/);
  assert.equal(calls.length, 6);
});

test('reader: a day with more than one page is read to the end', async () => {
  const page = (n: number) => json({ results: Array.from({ length: n }, () => emmaRow()) });
  const { reader: r, calls } = reader([page(500), page(3)]);
  assert.equal((await r.staysOn('CHBRNPR', 'ArrivalDate', '2027-03-12')).length, 503);
  assert.deepEqual(calls.map((c) => new URL(c.url).searchParams.get('$skip')), [null, '500']);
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
