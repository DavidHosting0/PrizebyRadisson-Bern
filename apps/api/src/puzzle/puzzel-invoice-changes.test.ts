import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reservationInvoiceListPath, invoicePdfPath } from '../emma/emma-odata-client';
import { invoicePdfFrom, invoicesFromRows, type EmmaInvoice } from '../emma/emma-invoice-fetch';
import { readInvoice } from '../invoice-pdf/invoice-pdf';
import { SAMPLE_HOLDER, SAMPLE_NUMBER, SAMPLE_RECIPIENT, sampleInvoice } from '../../test/invoice-pdf/sample-invoice';
import { EMMA_ADDRESS, EMMA_NUMBER, GUEST_ADDRESS, sampleEmmaInvoice } from '../../test/invoice-pdf/sample-emma-invoice';
import { EmmaInvoiceBridge, chooseInvoices } from './puzzel-emma-invoices';
import { emptyReservation, type ChangeField, type GuestRequest, type StoredSearchResult } from './puzzel-guest-request';
import { invoicesOn, runInvoiceStep, withEdited, type InvoicePdf, type InvoiceStepOutcome, type PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { addressLines, inEmma, leftWishes, missingForWishes, proposeRecipient } from './puzzel-invoice-changes';
import { platformInList, platformNamed, platformOnInvoice } from './puzzel-platform-invoices';

// All names, numbers and addresses below are made up.

const wishes = (...changes: [ChangeField, string | null][]): GuestRequest => ({
  action: 'correct_and_reissue',
  label: 'Rechnung ändern',
  reservation: emptyReservation(),
  changes: changes.map(([field, value]) => ({ field, value, note: null })),
  sendTo: null,
  allStays: false,
});
const COMPANY = wishes(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern, Schweiz'], ['vat_number', 'CHE-000.000.000'], ['reference', 'PO-123']);
/** A booking platform as EMMA prints it; the address is made up. */
const EXPEDIA = ['EXPEDIA TRAVEL', 'SAMPLE STREET 1', '1011 AB', 'AMSTERDAM - Netherlands'];
/** What the reply asks for when a company comes without its address. */
const ADDRESS = 'vollständige Rechnungsadresse (Strasse, Postleitzahl, Ort, Land)';
const CLEAR = { doubts: [], missing: [], hints: [] };
const COMPANY_LINES = ['Beispiel AG', 'Beispielweg 7', '3011 Bern', 'Schweiz', 'VAT No.: CHE-000.000.000', 'Ref.: PO-123'];

test('who the invoice is for goes into the PDF, money and dates belong to EMMA', () => {
  assert.deepEqual(inEmma(COMPANY), []);
  assert.deepEqual(inEmma(wishes(['company_name', 'X'], ['split', null], ['amount', '5'], ['billing_email', 'a@example.org'])), ['Aufteilung', 'Betrag']);
  assert.deepEqual(inEmma(wishes()), ['Korrektur laut Mail']);
  assert.deepEqual(inEmma({ ...wishes(), action: 'resend_only' }), []);
  // One invoice for several reservations: the hotel has none, so there is nothing to change either.
  assert.deepEqual(inEmma(wishes(['combined', null])), []);
  // For staff and for the reply, in the guest's words.
  assert.deepEqual(leftWishes(wishes(['company_name', 'X'], ['amount', 'CHF  100'], ['other', 'x'.repeat(80)], ['stay_dates', null])), ['Betrag (CHF 100)', `Sonstiges (${'x'.repeat(59)}…)`, 'Aufenthaltsdaten']);
  assert.deepEqual([leftWishes(COMPANY), leftWishes(wishes())], [[], ['Korrektur laut Mail']]);
});

test('addresses are split into lines', () => {
  assert.deepEqual(addressLines('Beispielweg 7, 3011 Bern'), ['Beispielweg 7', '3011 Bern']);
  assert.deepEqual(addressLines('Beispielweg 7\n3011, Bern; Schweiz'), ['Beispielweg 7', '3011 Bern', 'Schweiz']);
  assert.deepEqual(addressLines('1 Sample St, Sampletown, IL 00000, USA'), ['1 Sample St', 'Sampletown, IL 00000', 'USA']);
});

test('a new company replaces the booking platform with its address', () => {
  assert.deepEqual(proposeRecipient(SAMPLE_RECIPIENT, COMPANY), { lines: COMPANY_LINES, changed: true, ...CLEAR });
  const both = proposeRecipient(SAMPLE_RECIPIENT, wishes(['recipient_name', 'Erika Muster'], ['company_name', 'Beispiel AG'], ['address', 'Beispiel AG, Beispielweg 7, 3011 Bern']));
  assert.deepEqual(both.lines, ['Beispiel AG', 'Erika Muster', 'Beispielweg 7', '3011 Bern']);
});

test('the old address stays only with the same recipient', () => {
  const now = ['Erika Muster', 'Beispielweg 7', '3011 Bern'];
  assert.deepEqual(proposeRecipient(now, wishes(['recipient_name', 'Erika Muster-Beispiel'])), { lines: ['Erika Muster-Beispiel', 'Beispielweg 7', '3011 Bern'], changed: true, ...CLEAR });
  for (const other of ['Erika Vorlage', 'Muster Immobilien AG']) {
    const p = proposeRecipient(now, wishes(['company_name', other]));
    assert.deepEqual(p, { lines: [other], changed: true, doubts: ['Die Adresse des neuen Empfängers fehlt'], missing: [ADDRESS], hints: [] }, other);
  }
  // A guest who wants their own name on it does not have to send an address.
  assert.deepEqual(proposeRecipient(now, wishes(['recipient_name', 'Max Vorlage'])), { lines: ['Max Vorlage'], changed: true, ...CLEAR, hints: ['Ohne Adresse, die Mail nennt keine'] });
  assert.deepEqual(proposeRecipient(now, wishes(['vat_number', 'UID CHE-000.000.000'])).lines, [...now, 'UID CHE-000.000.000']);
  assert.deepEqual(proposeRecipient([...now, 'VAT No.: OLD1'], wishes(['vat_number', 'NEW2'])).lines, [...now, 'VAT No.: NEW2']);
});

test("in EMMA's own form the new recipient stands in EMMA's order", () => {
  const p = proposeRecipient(EMMA_ADDRESS, COMPANY, true);
  assert.deepEqual(p, { lines: ['CHE-000.000.000', 'Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland', 'Ref.: PO-123'], changed: true, ...CLEAR });
  const of = (...changes: [ChangeField, string | null][]) => proposeRecipient(EMMA_ADDRESS, wishes(...changes), true);
  assert.deepEqual(of(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern']), { lines: ['Beispiel AG', 'Beispielweg 7', '3011', 'Bern'], changed: true, ...CLEAR, hints: ['Das Land ist nicht genannt'] });
  // The same company: its numbers stay, a new VAT number replaces the old one.
  assert.deepEqual(of(['address', 'Neuweg 1, 1012 AB Amsterdam, NL']).lines.slice(0, 5), ['NL000000000B00', '00000000', 'SAMPLE TRAVEL BV', 'Neuweg 1', '1012 AB']);
  assert.deepEqual(of(['vat_number', 'VAT: NL111111111B11']).lines, ['NL111111111B11', ...EMMA_ADDRESS.slice(1)]);
  assert.equal(of(['company_name', 'Sample Travel BV'], ['address', 'Musterkade 12-3, 1011 AB Amsterdam, Netherlands'], ['vat_number', 'NL000000000B00']).changed, false);
  assert.deepEqual(of(['company_name', 'Beispiel AG']).doubts, ['Die Adresse des neuen Empfängers fehlt']);
  const town = of(['company_name', 'Beispiel AG'], ['address', 'Bern']);
  assert.deepEqual([town.doubts, town.missing], [['Die Adresse ist unvollständig'], [ADDRESS]]);
  // Not to be sorted into EMMA's form, and a number EMMA does not know: written as the guest has them, nobody has to do it by hand.
  const odd = of(['company_name', 'Beispiel AG'], ['address', 'Halle 7 beim Musterhof'], ['vat_number', 'folgt 123']);
  assert.deepEqual([odd.lines, odd.doubts], [['Beispiel AG', 'Halle 7 beim Musterhof', 'VAT No.: folgt 123'], []]);
  assert.deepEqual(odd.hints, ['Die Adresse steht so da, wie sie in der Mail steht', 'Die USt-Nummer steht so da, wie sie in der Mail steht']);
});

test('nothing to do when the invoice already is as wanted', () => {
  assert.equal(proposeRecipient(['BEISPIEL AG', 'Beispielweg 7', 'CH-3011 Bern'], wishes(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern'])).changed, false);
});

test('what only the guest can clear up is asked for', async () => {
  const of = (r: GuestRequest) => {
    const { doubts, missing } = proposeRecipient(SAMPLE_RECIPIENT, r);
    return [doubts.join('; '), missing.join('; ')];
  };
  const [noName, askName] = of(wishes(['company_name', null], ['address', 'Weg 1, 3000 Bern']));
  assert.match(noName, /Firma ist nicht genannt/);
  assert.equal(askName, 'Name der Firma, auf die die Rechnung lauten soll');
  const [twice, askWhich] = of(wishes(['company_name', 'A AG'], ['company_name', 'B AG'], ['address', 'Weg 1, 3000 Bern']));
  assert.match(twice, /mehrmals verschieden/);
  assert.match(askWhich, /welche Angabe gilt$/);
  assert.deepEqual(of(wishes(['company_name', 'A AG'], ['address', 'Bern'])), ['Die Adresse ist unvollständig', ADDRESS]);

  // The same on the invoice itself. A PDF nobody can read is nothing the guest could help with.
  const known = { holder: SAMPLE_HOLDER, invoiceNumber: SAMPLE_NUMBER };
  const pdf = await sampleInvoice({ number: SAMPLE_NUMBER });
  assert.deepEqual(await missingForWishes(pdf, wishes(['company_name', 'Beispiel AG']), known), [ADDRESS]);
  for (const r of [COMPANY, wishes(['amount', '100']), wishes()]) assert.deepEqual(await missingForWishes(pdf, r, known), []);
  assert.deepEqual(await missingForWishes(Buffer.from('%PDF-1.4 x'), wishes(['company_name', 'Beispiel AG']), known), []);
});

test('what the PDF cannot show does not hold the invoice back: attached, and the note names it', async () => {
  const one = await invoice();
  const out = await runInvoiceStep(bridge([one]), [{ ...COMPANY, changes: [...COMPANY.changes, { field: 'amount', value: 'CHF 100', note: null }, { field: 'other', value: 'als PDF', note: null }] }], [confirmed(0)]);
  assert.equal(out.step, 'DONE');
  if (out.step !== 'DONE') return;
  assert.deepEqual(await recipientOf(out.files[0].data, 'Beispiel AG'), COMPANY_LINES);
  assert.equal(out.note, 'Nicht geändert, das geht nur in EMMA: Betrag (CHF 100), Sonstiges (als PDF).');
  // Only such wishes, or none that is clear: the invoice as it is.
  for (const r of [wishes(['amount', '100']), wishes()]) {
    const plain = await runInvoiceStep(bridge([one]), [r], [confirmed(0)]);
    assert.ok(plain.step === 'DONE' && Buffer.from(plain.files[0].data).equals(one.pdf));
    assert.match(plain.step === 'DONE' ? (plain.note ?? '') : '', /^Nicht geändert, das geht nur in EMMA: /);
    assert.deepEqual(invoicesOn(plain.step === 'DONE' && plain.reservations).map((i) => [i.recipient[0], i.before]), [['SAMPLE TRAVEL BV', null]]);
  }
  // Several reservations, one invoice wanted: each has its own.
  const combined = await runInvoiceStep(bridge([one]), [{ ...wishes(['combined', null]), action: 'resend_only' }], [confirmed(0)]);
  assert.deepEqual([combined.step, combined.step === 'DONE' && combined.note], ['DONE', null]);
});

// --- The whole step, with a hotel system that has real PDFs ---------------------

const bridge = (invoices: InvoicePdf[], platform: string | null = null): PuzzelInvoiceBridge => ({
  name: 'Fake',
  isConnected: async () => true,
  invoicesOf: async () => ({ invoices, platform }),
});
const invoice = async (number = SAMPLE_NUMBER, over: Partial<InvoicePdf> = {}): Promise<InvoicePdf> => ({ fileName: `Rechnung ${number}.pdf`, pdf: await sampleInvoice({ number }), holder: SAMPLE_HOLDER, invoiceNumber: number, ...over });
const confirmed = (requestIndex: number, reservationId = '0100000001'): StoredSearchResult => ({
  requestIndex,
  status: 'found',
  via: null,
  match: { reservationId, label: 'Muster', stay: null },
  confirmed: true,
  more: [],
  candidates: [],
  sender: null,
  note: null,
  steps: [],
});
const recipientOf = async (data: Uint8Array, holder: string) => (await readInvoice(data, { holder })).recipient?.lines;

test('both invoices of a stay come with the new recipient', async () => {
  const out = await runInvoiceStep(bridge([await invoice('AIS0TEST01'), await invoice('AIS0TEST02')]), [COMPANY], [confirmed(0)]);
  assert.equal(out.step, 'DONE');
  if (out.step !== 'DONE') return;
  assert.equal(out.files.length, 2);
  for (const f of out.files) assert.deepEqual(await recipientOf(f.data, 'Beispiel AG'), COMPANY_LINES);
  assert.equal(out.note, null);
  // For the person who checks: before and after, per file.
  const on = invoicesOn(out.reservations);
  assert.deepEqual(on.map((i) => i.fileName), out.files.map((f) => f.fileName));
  for (const i of on) assert.deepEqual([i.recipient, i.before?.[0], i.hint], [COMPANY_LINES, 'SAMPLE TRAVEL BV', null]);

  // A person edits one of them in the invoice editor.
  const { fileName, before } = on[0];
  const after = (recipient: string[]) => invoicesOn(withEdited(out.reservations, fileName, recipient));
  assert.deepEqual(after(['Andere AG']), [{ fileName, recipient: ['Andere AG'], before, hint: null }, on[1]]);
  assert.deepEqual(after(before!)[0], { fileName, recipient: before, before: null, hint: null }, 'as EMMA wrote it');
  assert.deepEqual(after([]), [on[1]], 'cannot be read: nothing is said about it');
  assert.deepEqual(withEdited(out.reservations, 'andere.pdf', ['X AG']), out.reservations);
  assert.deepEqual([invoicesOn(null), invoicesOn([{ reservationId: '1' }])], [[], []], 'replies from before');
});

const BOOKING = ['BOOKING.COM BV', 'SAMPLE STREET 2', '1011 AB', 'AMSTERDAM - Netherlands'];
const LEFT_OUT = 'Nicht angehängt: die Rechnung für das, was im Voraus über Expedia bezahlt wurde. Die bekommt der Gast direkt von Expedia.';
/** EMMA with these invoices of the stay; pdfs: the numbers whose PDF was asked for. */
function emmaBridge(invoices: { number: string; holder: string; address: string[]; status?: string; paid?: boolean }[]) {
  const pdfs: string[] = [];
  const emma = {
    isReady: async () => true,
    fetchReservationInvoices: async (reservationId: string): Promise<EmmaInvoice[]> =>
      invoices.map((i) => ({ invoiceNumber: i.number, reservationId, folioId: '01', date: null, holder: i.holder, total: null, currency: null, status: i.status ?? 'Billed' })),
    fetchInvoicePdfs: async (numbers: string[]) => {
      pdfs.push(...numbers);
      const of = (n: string) => invoices.find((i) => i.number === n)!;
      return Promise.all(numbers.map((n) => sampleEmmaInvoice({ address: of(n).address, paid: of(n).paid, pages: of(n).paid ? 2 : 1 })));
    },
  };
  return { bridge: new EmmaInvoiceBridge(emma as never), pdfs };
}
const GUEST = ['ERIKA MUSTER', 'MUSTERWEG 1', '3011', 'BERN - Switzerland'];
// The sample PDF always shows EMMA_NUMBER, so that is the one that can be changed.
const PREPAID = { number: 'AIS0TEST02', holder: 'EXPEDIA TRAVEL', address: EXPEDIA };
const ON_ARRIVAL = { number: EMMA_NUMBER, holder: 'ERIKA MUSTER', address: GUEST };
const linesOf = async (out: InvoiceStepOutcome) => (out.step === 'DONE' ? Promise.all(out.files.map(async (f) => (await readInvoice(f.data)).recipient?.lines)) : out);

test('paid in advance through Expedia: only the invoice for what was paid on arrival is sent', async () => {
  const wanted = ['CHE-000.000.000', 'Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland', 'Ref.: PO-123'];
  // The state of the invoice made out to Expedia does not matter.
  for (const status of ['Billed', 'Draft']) {
    const { bridge: emma, pdfs } = emmaBridge([{ ...PREPAID, status }, ON_ARRIVAL]);
    const out = await runInvoiceStep(emma, [COMPANY], [confirmed(0)]);
    assert.deepEqual(await linesOf(out), [wanted]);
    assert.deepEqual(pdfs, status === 'Billed' ? ['AIS0TEST02', EMMA_NUMBER] : [EMMA_NUMBER]);
    assert.equal(out.step === 'DONE' && out.note, LEFT_OUT);
    assert.deepEqual(invoicesOn(out.step === 'DONE' && out.reservations).map((i) => [i.recipient, i.before, i.hint]), [[wanted, GUEST, null]]);
  }

  const only = emmaBridge([PREPAID]);
  const nothing = await runInvoiceStep(only.bridge, [COMPANY], [confirmed(0)]);
  assert.deepEqual(nothing, { step: 'TODO', note: `${LEFT_OUT} Bitte prüfen, ob der Text dazu passt.` });
  // "Fetch it as it is" does not get around the rule.
  assert.deepEqual(await runInvoiceStep(only.bridge, [COMPANY], [confirmed(0)], { asItIs: true }), nothing);
});

test('only the address top left on the invoice counts, not how the stay was booked', async () => {
  const COPY: GuestRequest = { ...wishes(), action: 'resend_only' };
  // Booked through Expedia, as the reservation and the mail say, but made out to the guest: sent.
  const stay = { guestName: null, arrivalDate: null, departureDate: null, roomNumber: null, companies: ['EXPEDIA TRAVEL'], references: ['EXPEDIA 1'] };
  const booked = { ...confirmed(0), match: { ...confirmed(0).match!, stay } };
  const inMail = { ...COPY, reservation: { ...COPY.reservation, bookingPlatform: 'Expedia' } };
  const sent = await runInvoiceStep(emmaBridge([ON_ARRIVAL]).bridge, [inMail], [booked]);
  assert.deepEqual([await linesOf(sent), sent.step === 'DONE' && sent.note], [[GUEST], null]);

  // EMMA's list and the invoice name somebody else: the invoice decides.
  assert.deepEqual(await linesOf(await runInvoiceStep(emmaBridge([{ ...ON_ARRIVAL, holder: 'EXPEDIA TRAVEL' }]).bridge, [COPY], [booked])), [GUEST]);
  assert.equal((await runInvoiceStep(emmaBridge([{ ...PREPAID, number: EMMA_NUMBER, holder: 'ERIKA MUSTER' }]).bridge, [COPY], [booked])).step, 'TODO');
  // With company numbers above the name, and when nothing can be read.
  const view = (lines: string[], over = {}, text = lines) => ({
    recipient: { lineIds: [], lines, name: '', sure: true, emma: true, ...over },
    lines: text.map((t, i) => ({ id: String(i), text: t, locked: null })),
  });
  assert.equal(platformOnInvoice(view(['NL000000000B00', '00000000', ...EXPEDIA]), null), 'Expedia');
  // The address is not found: the holder counts when the invoice names it too, or has no text.
  const unsure = { sure: false, emma: false };
  assert.equal(platformOnInvoice(view(GUEST, unsure, [...GUEST, 'EXPEDIA TRAVEL']), 'EXPEDIA TRAVEL'), 'Expedia');
  assert.equal(platformOnInvoice(view(GUEST, unsure), 'EXPEDIA TRAVEL'), null);
  assert.equal(platformOnInvoice({ ...view(GUEST), recipient: null }, 'EXPEDIA TRAVEL'), null);
  assert.equal(platformOnInvoice(view([], unsure), 'EXPEDIA TRAVEL'), 'Expedia');
  assert.equal(platformOnInvoice(null, 'EXPEDIA TRAVEL'), 'Expedia');
  assert.equal(platformOnInvoice(null, null), null);
});

test('as in the real EMMA: its list names Expedia for both, the one paid at the hotel shows the guest', async () => {
  const paid = { number: EMMA_NUMBER, holder: 'EXPEDIA TRAVEL', address: GUEST_ADDRESS, status: 'Paid', paid: true };
  const wanted = ['CHE-000.000.000', 'Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland', 'Ref.: PO-123'];
  const out = await runInvoiceStep(emmaBridge([paid, PREPAID]).bridge, [COMPANY], [confirmed(0)]);
  assert.deepEqual(await linesOf(out), [wanted]);
  // The guest is still in the second address, on the right: staff are told.
  assert.equal(out.step === 'DONE' && out.note, LEFT_OUT);
  assert.equal(invoicesOn(out.step === 'DONE' && out.reservations)[0].hint, 'Der alte Name steht noch an anderer Stelle: «ERIKA MUSTER».');

  // Only another address for the same guest: the name stays, and so does the number above it.
  const moved = await runInvoiceStep(emmaBridge([paid]).bridge, [wishes(['address', 'Beispielweg 7, 3011 Bern, Schweiz'])], [confirmed(0)]);
  assert.deepEqual(await linesOf(moved), [['X1A23B45', 'ERIKA MUSTER', 'Beispielweg 7', '3011', 'Bern - Switzerland']]);

  // Two stays in one request: the rule counts for each of them.
  const two = { ...confirmed(0), more: [{ reservationId: '0100000002', label: 'Muster', stay: null }] };
  const both = await runInvoiceStep(emmaBridge([paid, PREPAID]).bridge, [COMPANY], [two]);
  assert.deepEqual(await linesOf(both), [wanted, wanted]);
  assert.match(both.step === 'DONE' ? (both.note ?? '') : '', /Reservierung 0100000001, Reservierung 0100000002: Nicht angehängt: die Rechnung für das, was im Voraus über Expedia/);
});

test('the other booking platforms are like Expedia', async () => {
  const address = ['AGODA COMPANY PTE. LTD', 'SAMPLE STREET 3', '000000', 'SINGAPORE - Singapore'];
  const out = await runInvoiceStep(emmaBridge([{ number: 'AIS0TEST02', holder: address[0], address }, ON_ARRIVAL]).bridge, [COMPANY], [confirmed(0)]);
  assert.equal(out.step === 'DONE' && out.files.length, 1);
  assert.match(out.step === 'DONE' ? (out.note ?? '') : '', /im Voraus über Agoda bezahlt wurde\. Die bekommt der Gast direkt von Agoda\.$/);
});

test('Booking.com: the invoice is always sent, and changed when the guest wants that', async () => {
  const booking = { number: EMMA_NUMBER, holder: 'BOOKING.COM BV', address: BOOKING };
  const plain = await runInvoiceStep(emmaBridge([booking, { ...ON_ARRIVAL, number: 'AIS0TEST03' }]).bridge, [{ ...wishes(), action: 'resend_only' }], [confirmed(0)]);
  assert.deepEqual([await linesOf(plain), plain.step === 'DONE' && plain.note], [[BOOKING, GUEST], null]);
  const changed = await linesOf(await runInvoiceStep(emmaBridge([booking]).bridge, [COMPANY], [confirmed(0)]));
  assert.deepEqual(changed, [['CHE-000.000.000', 'Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland', 'Ref.: PO-123']]);
});

test('the platforms by name', () => {
  const inList = (status: string | null, holder = 'EXPEDIA GROUP INC') => platformInList({ holder, status });
  assert.deepEqual([inList('Billed'), inList(null), inList('Paid'), inList('Billed', 'ERIKA MUSTER')], ['Expedia', 'Expedia', null, null]);
  const of = (...names: (string | null)[]) => names.map(platformNamed);
  assert.deepEqual(of('EXPEDIA TRAVEL', 'Expedia, Inc.', 'expedia.de', 'VACATIONSPOT SL'), Array(4).fill('Expedia'));
  assert.deepEqual(of('AGODA', 'HOTELS.COM LP', 'Airbnb Ireland UC', 'TRIP.COM TRAVEL', 'HRS GmbH', 'HRS - Hotel Reservation Service'), ['Agoda', 'Hotels.com', 'Airbnb', 'Trip.com', 'HRS', 'HRS']);
  // Always from the hotel: Booking.com, Radisson, guests, and companies that only sound similar.
  const ours = ['BOOKING.COM BV', 'Booking', 'RADISSON HOTELS', 'WEB GUEST', 'DIRECT', 'ERIKA MUSTER', 'HRS Beispielbau AG', 'Hotels Muster AG', 'Trip Muster', '', null];
  assert.deepEqual(of(...ours), ours.map(() => null));
});

test('several requests: about one stay, or about two', async () => {
  const prepaid = { ...(await invoice(EMMA_NUMBER)), holder: 'SAMPLE TRAVEL BV', pdf: await sampleEmmaInvoice() };
  const onArrival = { ...(await invoice(EMMA_NUMBER)), holder: 'ERIKA MUSTER', pdf: await sampleEmmaInvoice({ address: GUEST }) };
  const wanted = ['CHE-000.000.000', 'Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland', 'Ref.: PO-123'];
  // The mail names both invoices: two requests about one stay, with the wish in both or only in one.
  const plain: GuestRequest = { ...wishes(), action: 'resend_only' };
  for (const requests of [[COMPANY, COMPANY], [COMPANY, plain], [plain, COMPANY]]) {
    assert.deepEqual(await linesOf(await runInvoiceStep(bridge([prepaid, onArrival]), requests, [confirmed(0), confirmed(1)])), [wanted, wanted]);
  }

  // Two stays, Expedia sends the invoice of the second one.
  const two: PuzzelInvoiceBridge = { ...bridge([]), invoicesOf: async ({ reservationId }) => (reservationId === 'R1' ? { invoices: [onArrival], platform: null } : { invoices: [], platform: 'Expedia' }) };
  const out = await runInvoiceStep(two, [plain, { ...plain }], [confirmed(0, 'R1'), confirmed(1, 'R2')]);
  assert.deepEqual([out.step === 'DONE' && out.files.length, out.step === 'DONE' && out.note], [1, `Anfrage 2: ${LEFT_OUT}`]);
});

test("an address or VAT number without a name does not go under a booking platform's name", () => {
  const of = (current: string[], ...changes: [ChangeField, string | null][]) => proposeRecipient(current, wishes(...changes), true).doubts;
  assert.deepEqual(of(BOOKING, ['vat_number', 'CHE-000.000.000']), ['Der Name des neuen Empfängers fehlt']);
  assert.deepEqual(of(BOOKING, ['address', 'Beispielweg 7, 3011 Bern, Schweiz']), ['Der Name des neuen Empfängers fehlt']);
  assert.deepEqual(of(BOOKING, ['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern, Schweiz']), []);
  assert.deepEqual(of(BOOKING, ['reference', 'PO-123']), []);
  assert.deepEqual(of(['ERIKA MUSTER', 'MUSTERWEG 1', '3011', 'BERN - Switzerland'], ['vat_number', 'CHE-000.000.000']), []);
});

test('a plain copy is not touched', async () => {
  const one = await invoice();
  const out = await runInvoiceStep(bridge([one]), [{ ...wishes(), action: 'resend_only' }], [confirmed(0)]);
  assert.ok(out.step === 'DONE' && out.note === null && Buffer.from(out.files[0].data).equals(one.pdf));
});

test('when the recipient cannot be written, a person gets the editor, or the invoice as it is', async () => {
  const noAddress = wishes(['company_name', 'Beispiel AG']);
  const one = await invoice();
  const wait = await runInvoiceStep(bridge([one]), [noAddress], [confirmed(0)]);
  assert.ok(wait.step === 'TODO');
  assert.equal(wait.note, 'Der Empfänger konnte nicht von selbst geändert werden: Die Adresse des neuen Empfängers fehlt. Bitte im Rechnungs-Editor eintragen.');
  // Attached from the editor afterwards, the page can say what was changed.
  const { reservationId, open } = wait.reservations![0];
  const [read] = invoicesOn(wait.reservations);
  assert.deepEqual([open, read.recipient[0], read.before], [true, 'SAMPLE TRAVEL BV', null]);
  const [byHand] = withEdited(wait.reservations!, read.fileName, ['Beispiel AG'], reservationId);
  assert.deepEqual(['open' in byHand, byHand.invoices], [false, [{ fileName: read.fileName, recipient: ['Beispiel AG'], before: read.recipient, hint: null }]]);
  const [renamed] = withEdited(wait.reservations!, 'andere.pdf', ['Beispiel AG'], reservationId);
  assert.deepEqual(['open' in renamed, renamed.invoices], [false, [read]]);
  const asIs = await runInvoiceStep(bridge([one]), [noAddress], [confirmed(0)], { asItIs: true });
  assert.ok(asIs.step === 'DONE' && Buffer.from(asIs.files[0].data).equals(one.pdf));
  assert.match(asIs.step === 'DONE' ? (asIs.note ?? '') : '', /nicht geändert/);

  const unknownHolder = await runInvoiceStep(bridge([await invoice(SAMPLE_NUMBER, { holder: null })]), [COMPANY], [confirmed(0)]);
  assert.match(unknownHolder.step === 'TODO' ? unknownHolder.note : '', /nicht eindeutig zu erkennen/);
  const broken = await runInvoiceStep(bridge([await invoice(SAMPLE_NUMBER, { pdf: Buffer.from('%PDF-1.4 x') })]), [COMPANY], [confirmed(0)]);
  assert.match(broken.step === 'TODO' ? broken.note : '', /kann nicht gelesen werden\. Bitte im Rechnungs-Editor eintragen\.$/);
  const other = wishes(['company_name', 'Vorlage GmbH'], ['address', 'Musterweg 1, 3011 Bern']);
  const twoWishes = await runInvoiceStep(bridge([one]), [COMPANY, other], [confirmed(0), confirmed(1)]);
  assert.match(twoWishes.step === 'TODO' ? twoWishes.note : '', /Firma ist mehrmals verschieden genannt/);
});

// --- EMMA ---------------------------------------------------------------------

const row = (over: Record<string, unknown> = {}) => ({
  InvoiceNumber: 'AIS0TEST01',
  HotelId: 'TEST',
  ReservationId: '0100000001',
  FolioId: '01',
  InvoiceDate: '/Date(1793664000000)/',
  NameHolder: 'SAMPLE TRAVEL BV',
  Total: '115.30',
  Status: 'Billed',
  Currency: 'CHF',
  ...over,
});

test("EMMA's invoice list", () => {
  assert.deepEqual(invoicesFromRows([row(), row({ InvoiceNumber: '' }), row({ ReservationId: '0100000009' })], '0100000001'), [
    { invoiceNumber: 'AIS0TEST01', reservationId: '0100000001', folioId: '01', date: '2026-11-03', holder: 'SAMPLE TRAVEL BV', total: '115.30', currency: 'CHF', status: 'Billed' },
  ]);
  assert.equal(
    decodeURIComponent(reservationInvoiceListPath('TEST', '0100000001', '100')),
    "Invoice?sap-client=100&$skip=0&$top=999&$filter=HotelId eq 'TEST' and ReservationId eq '0100000001'",
  );
  assert.equal(invoicePdfPath('TEST', "A'/../B", '100'), 'Invoice(InvoiceNumber=%27A%27%27%2F..%2FB%27,HotelId=%27TEST%27)/$value?sap-client=100');
});

test('only a PDF is taken as the invoice', () => {
  const res = (bytes: string, status = 200, contentType = 'application/octet-stream') => ({ status, contentType, bytes: Buffer.from(bytes) });
  assert.equal(invoicePdfFrom(res('\n%PDF-1.7 x')).toString(), '%PDF-1.7 x');
  assert.throws(() => invoicePdfFrom(res('', 404)), /HTTP 404/);
  assert.throws(() => invoicePdfFrom(res('', 302)), /HTTP 302/);
  assert.throws(() => invoicePdfFrom(res('<html>', 200, 'text/html; charset=utf-8')), /etwas anderes geliefert \(text\/html\)/);
});

test('all finished invoices of the stay are looked at', () => {
  const inv = (invoiceNumber: string, status: string | null = 'Billed'): EmmaInvoice => ({ invoiceNumber, reservationId: 'R', folioId: '01', date: null, holder: null, total: null, currency: null, status });
  const numbers = (list: EmmaInvoice[]) => chooseInvoices(list).finished.map((i) => i.invoiceNumber);
  assert.deepEqual(numbers([inv('A1'), inv('A2', 'Paid')]), ['A1', 'A2']);
  assert.deepEqual(numbers([inv('A1', 'Cancelled'), inv('A2')]), ['A2']);
  assert.deepEqual(numbers([]), []);
  for (const status of ['Draft', null]) assert.throws(() => numbers([inv('A1', status)]), /Rechnungs-Editor auswählen/);
});

test("the wishes go into EMMA's own invoice by themselves", async () => {
  const one = { ...(await invoice(EMMA_NUMBER)), pdf: await sampleEmmaInvoice() };
  const out = await runInvoiceStep(bridge([one]), [wishes(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern'])], [confirmed(0)]);
  assert.equal(out.step, 'DONE');
  if (out.step !== 'DONE') return;
  assert.deepEqual([out.note, invoicesOn(out.reservations)[0].hint], [null, 'Das Land ist nicht genannt.']);
  assert.deepEqual((await readInvoice(out.files[0].data)).recipient?.lines, ['Beispiel AG', 'Beispielweg 7', '3011', 'Bern']);
});
