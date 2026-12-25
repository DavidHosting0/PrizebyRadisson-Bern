import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reservationInvoiceListPath, invoicePdfPath } from '../emma/emma-odata-client';
import { invoicePdfFrom, invoicesFromRows, type EmmaInvoice } from '../emma/emma-invoice-fetch';
import { readInvoice } from '../invoice-pdf/invoice-pdf';
import { SAMPLE_HOLDER, SAMPLE_NUMBER, SAMPLE_RECIPIENT, sampleInvoice } from '../../test/invoice-pdf/sample-invoice';
import { EMMA_ADDRESS, EMMA_NUMBER, sampleEmmaInvoice } from '../../test/invoice-pdf/sample-emma-invoice';
import { chooseInvoices } from './puzzel-emma-invoices';
import { emptyReservation, type ChangeField, type GuestRequest, type StoredSearchResult } from './puzzel-guest-request';
import { NOT_IN_EMMA_NOTE, runInvoiceStep, type InvoicePdf, type PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { addressLines, inEmma, proposeRecipient } from './puzzel-invoice-changes';

// All names, numbers and addresses below are made up.

const wishes = (...changes: [ChangeField, string | null][]): GuestRequest => ({
  action: 'correct_and_reissue',
  label: 'Rechnung ändern',
  reservation: emptyReservation(),
  changes: changes.map(([field, value]) => ({ field, value, note: null })),
  sendTo: null,
});
const COMPANY = wishes(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern, Schweiz'], ['vat_number', 'CHE-000.000.000'], ['reference', 'PO-123']);
const COMPANY_LINES = ['Beispiel AG', 'Beispielweg 7', '3011 Bern', 'Schweiz', 'VAT No.: CHE-000.000.000', 'Ref.: PO-123'];

test('who the invoice is for goes into the PDF, money and dates belong to EMMA', () => {
  assert.deepEqual(inEmma(COMPANY), []);
  assert.deepEqual(inEmma(wishes(['company_name', 'X'], ['split', null], ['amount', '5'], ['billing_email', 'a@example.org'])), ['Aufteilung', 'Betrag']);
  assert.deepEqual(inEmma(wishes()), ['Korrektur laut Mail']);
  assert.deepEqual(inEmma({ ...wishes(), action: 'resend_only' }), []);
});

test('addresses are split into lines', () => {
  assert.deepEqual(addressLines('Beispielweg 7, 3011 Bern'), ['Beispielweg 7', '3011 Bern']);
  assert.deepEqual(addressLines('Beispielweg 7\n3011, Bern; Schweiz'), ['Beispielweg 7', '3011 Bern', 'Schweiz']);
  assert.deepEqual(addressLines('1 Sample St, Sampletown, IL 00000, USA'), ['1 Sample St', 'Sampletown, IL 00000', 'USA']);
});

test('a new company replaces the booking platform with its address', () => {
  assert.deepEqual(proposeRecipient(SAMPLE_RECIPIENT, COMPANY), { lines: COMPANY_LINES, changed: true, doubts: [], hints: [] });
  const both = proposeRecipient(SAMPLE_RECIPIENT, wishes(['recipient_name', 'Erika Muster'], ['company_name', 'Beispiel AG'], ['address', 'Beispiel AG, Beispielweg 7, 3011 Bern']));
  assert.deepEqual(both.lines, ['Beispiel AG', 'Erika Muster', 'Beispielweg 7', '3011 Bern']);
});

test('the old address stays only with the same recipient', () => {
  const now = ['Erika Muster', 'Beispielweg 7', '3011 Bern'];
  assert.deepEqual(proposeRecipient(now, wishes(['recipient_name', 'Erika Muster-Beispiel'])), { lines: ['Erika Muster-Beispiel', 'Beispielweg 7', '3011 Bern'], changed: true, doubts: [], hints: [] });
  for (const other of ['Erika Vorlage', 'Muster Immobilien AG']) {
    const p = proposeRecipient(now, wishes(['company_name', other]));
    assert.deepEqual(p, { lines: [other], changed: true, doubts: ['Die Adresse des neuen Empfängers fehlt'], hints: [] }, other);
  }
  assert.deepEqual(proposeRecipient(now, wishes(['vat_number', 'UID CHE-000.000.000'])).lines, [...now, 'UID CHE-000.000.000']);
  assert.deepEqual(proposeRecipient([...now, 'VAT No.: OLD1'], wishes(['vat_number', 'NEW2'])).lines, [...now, 'VAT No.: NEW2']);
});

test("in EMMA's own form the new recipient stands in EMMA's order", () => {
  const p = proposeRecipient(EMMA_ADDRESS, COMPANY, true);
  assert.deepEqual(p, { lines: ['CHE-000.000.000', 'Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland', 'Ref.: PO-123'], changed: true, doubts: [], hints: [] });
  const of = (...changes: [ChangeField, string | null][]) => proposeRecipient(EMMA_ADDRESS, wishes(...changes), true);
  assert.deepEqual(of(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern']), { lines: ['Beispiel AG', 'Beispielweg 7', '3011', 'Bern'], changed: true, doubts: [], hints: ['Das Land ist nicht genannt'] });
  // The same company: its numbers stay, a new VAT number replaces the old one.
  assert.deepEqual(of(['address', 'Neuweg 1, 1012 AB Amsterdam, NL']).lines.slice(0, 5), ['NL000000000B00', '00000000', 'SAMPLE TRAVEL BV', 'Neuweg 1', '1012 AB']);
  assert.deepEqual(of(['vat_number', 'VAT: NL111111111B11']).lines, ['NL111111111B11', ...EMMA_ADDRESS.slice(1)]);
  assert.equal(of(['company_name', 'Sample Travel BV'], ['address', 'Musterkade 12-3, 1011 AB Amsterdam, Netherlands'], ['vat_number', 'NL000000000B00']).changed, false);
  assert.deepEqual(of(['company_name', 'Beispiel AG']).doubts, ['Die Adresse des neuen Empfängers fehlt']);
  assert.deepEqual(of(['company_name', 'Beispiel AG'], ['address', 'Bern']).doubts, ['Die Adresse ist unvollständig oder nicht eindeutig']);
});

test('nothing to do when the invoice already is as wanted', () => {
  assert.equal(proposeRecipient(['BEISPIEL AG', 'Beispielweg 7', 'CH-3011 Bern'], wishes(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern'])).changed, false);
});

test('unclear wishes are for a person', () => {
  const doubts = (r: GuestRequest) => proposeRecipient(SAMPLE_RECIPIENT, r).doubts.join('; ');
  assert.match(doubts(wishes(['company_name', null])), /Firma ist nicht genannt/);
  assert.match(doubts(wishes(['company_name', 'A AG'], ['company_name', 'B AG'], ['address', 'Weg 1, 3000 Bern'])), /mehrmals verschieden/);
  assert.match(doubts(wishes(['company_name', 'A AG'], ['address', 'Bern'])), /unvollständig/);
});

// --- The whole step, with a hotel system that has real PDFs ---------------------

const bridge = (invoices: InvoicePdf[]): PuzzelInvoiceBridge => ({ name: 'Fake', isConnected: async () => true, invoicesOf: async () => invoices });
const invoice = async (number = SAMPLE_NUMBER, over: Partial<InvoicePdf> = {}): Promise<InvoicePdf> => ({ fileName: `Rechnung ${number}.pdf`, pdf: await sampleInvoice({ number }), holder: SAMPLE_HOLDER, invoiceNumber: number, ...over });
const confirmed = (requestIndex: number, reservationId = '0100000001'): StoredSearchResult => ({
  requestIndex,
  status: 'found',
  via: null,
  match: { reservationId, label: 'Muster', stay: null },
  confirmed: true,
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
  assert.equal(out.note, `AIS0TEST01, AIS0TEST02: Empfänger «Beispiel AG» statt «SAMPLE TRAVEL BV». ${NOT_IN_EMMA_NOTE}`);
});

test('a plain copy is not touched', async () => {
  const one = await invoice();
  const out = await runInvoiceStep(bridge([one]), [{ ...wishes(), action: 'resend_only' }], [confirmed(0)]);
  assert.ok(out.step === 'DONE' && out.note === null && Buffer.from(out.files[0].data).equals(one.pdf));
});

test('when it is not clear, a person gets the editor, or the invoice as it is', async () => {
  const noAddress = wishes(['company_name', 'Beispiel AG']);
  const one = await invoice();
  const wait = await runInvoiceStep(bridge([one]), [noAddress], [confirmed(0)]);
  assert.deepEqual(wait, { step: 'TODO', note: 'Bitte im Rechnungs-Editor prüfen: Die Adresse des neuen Empfängers fehlt.' });
  const asIs = await runInvoiceStep(bridge([one]), [noAddress], [confirmed(0)], { changesDone: true });
  assert.ok(asIs.step === 'DONE' && Buffer.from(asIs.files[0].data).equals(one.pdf));
  assert.match(asIs.step === 'DONE' ? (asIs.note ?? '') : '', /nicht geändert/);

  const unknownHolder = await runInvoiceStep(bridge([await invoice(SAMPLE_NUMBER, { holder: null })]), [COMPANY], [confirmed(0)]);
  assert.match(unknownHolder.step === 'TODO' ? unknownHolder.note : '', /nicht eindeutig zu erkennen/);
  const broken = await runInvoiceStep(bridge([await invoice(SAMPLE_NUMBER, { pdf: Buffer.from('%PDF-1.4 x') })]), [COMPANY], [confirmed(0)]);
  assert.match(broken.step === 'TODO' ? broken.note : '', /kann nicht gelesen werden\.$/);
  const twoWishes = await runInvoiceStep(bridge([one]), [COMPANY, noAddress], [confirmed(0), confirmed(1)]);
  assert.match(twoWishes.step === 'TODO' ? twoWishes.note : '', /mehrere Rechnungen mit Änderungen/);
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

test('which invoices the guest gets', () => {
  const inv = (invoiceNumber: string, status: string | null = 'Billed'): EmmaInvoice => ({ invoiceNumber, reservationId: 'R', folioId: '01', date: null, holder: null, total: null, currency: null, status });
  const numbers = (list: EmmaInvoice[], wanted: string | null = null) => chooseInvoices(list, wanted).map((i) => i.invoiceNumber);
  assert.deepEqual(numbers([inv('A1'), inv('A2', 'Paid')]), ['A1', 'A2']);
  assert.deepEqual(numbers([inv('A1'), inv('A2')], 'a 2'), ['A2']);
  assert.deepEqual(numbers([inv('A1'), inv('A2')], 'other'), ['A1', 'A2']);
  assert.deepEqual(numbers([inv('A1', 'Cancelled'), inv('A2')]), ['A2']);
  assert.deepEqual(numbers([]), []);
  for (const status of ['Draft', null]) assert.throws(() => numbers([inv('A1', status)]), /Rechnungs-Editor auswählen/);
});

test("the wishes go into EMMA's own invoice by themselves", async () => {
  const one = { ...(await invoice(EMMA_NUMBER)), pdf: await sampleEmmaInvoice() };
  const out = await runInvoiceStep(bridge([one]), [wishes(['company_name', 'Beispiel AG'], ['address', 'Beispielweg 7, 3011 Bern'])], [confirmed(0)]);
  assert.equal(out.step, 'DONE');
  if (out.step !== 'DONE') return;
  assert.equal(out.note, `Empfänger «Beispiel AG» statt «SAMPLE TRAVEL BV». Das Land ist nicht genannt. ${NOT_IN_EMMA_NOTE}`);
  assert.deepEqual((await readInvoice(out.files[0].data)).recipient?.lines, ['Beispiel AG', 'Beispielweg 7', '3011', 'Bern']);
});
