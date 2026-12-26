import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream, PDFString, degrees } from 'pdf-lib';
import PdfKit from 'pdfkit';
import { InvoicePdfError, changeRecipient, cleanRecipient, readInvoice } from '../../src/invoice-pdf/invoice-pdf';
import { lockOf, sameName } from '../../src/invoice-pdf/invoice-recipient';
import { SAMPLE_HOLDER, SAMPLE_NUMBER, SAMPLE_RECIPIENT, sampleInvoice } from './sample-invoice';

const KNOWN = { holder: SAMPLE_HOLDER, invoiceNumber: SAMPLE_NUMBER };
const NEW = ['Beispiel Reisen GmbH', 'z. H. Erika Muster', 'Beispielweg 7', '3011 Bern', 'VAT No.: CHE-000.000.000 MWST'];

const textsOf = async (pdf: Uint8Array) => (await readInvoice(pdf, KNOWN)).lines.map((l) => l.text);
const change = async (pdf: Buffer, lines = NEW, lineIds?: string[]) => changeRecipient(pdf, { lineIds: lineIds ?? (await readInvoice(pdf, KNOWN)).recipient!.lineIds, lines }, KNOWN);
const refused = (text: RegExp) => (e: unknown) => e instanceof InvoicePdfError && text.test(e.message);

/** Everything in the file, unpacked: to be sure that nothing old is left in it. */
async function allBytes(pdf: Buffer): Promise<string> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const streams = doc.context.enumerateIndirectObjects().flatMap(([, o]) => {
    if (!(o instanceof PDFRawStream)) return [];
    try {
      return [inflateSync(o.contents).toString('latin1')];
    } catch {
      return [Buffer.from(o.contents).toString('latin1')];
    }
  });
  return [pdf.toString('latin1'), ...streams].join('\n');
}
const hexOf = (s: string) => Buffer.from(s, 'latin1').toString('hex').toUpperCase();

test('the recipient is found by the name EMMA has', async () => {
  const view = await readInvoice(await sampleInvoice(), KNOWN);
  assert.deepEqual(view.recipient?.lines, SAMPLE_RECIPIENT);
  assert.equal(view.recipient?.sure, true);
  assert.deepEqual(view.alsoNamed, []);
});

test('without the name it is only a guess, and a wrong name gives no certainty', async () => {
  const pdf = await sampleInvoice();
  const guess = (await readInvoice(pdf, { invoiceNumber: SAMPLE_NUMBER })).recipient;
  assert.deepEqual([guess?.lines, guess?.sure], [SAMPLE_RECIPIENT, false]);
  assert.equal((await readInvoice(pdf, { holder: 'Somebody Else AG' })).recipient?.sure, false);
});

test('a second address with the same name: a person has to choose', async () => {
  const pdf = await sampleInvoice({ extra: 'BT /F1 9 Tf 60 200 Td (SAMPLE TRAVEL BV) Tj 0 -11 Td (Musterkade 12) Tj ET' });
  const view = await readInvoice(pdf, KNOWN);
  assert.equal(view.recipient?.sure, false);
  assert.deepEqual(view.alsoNamed, [SAMPLE_HOLDER]);
});

test('the new recipient stands there, everything else is unchanged', async () => {
  const pdf = await sampleInvoice({ pages: 2 });
  const before = await textsOf(pdf);
  const out = await change(pdf);
  const after = await textsOf(out);
  assert.deepEqual(
    after.filter((l) => !NEW.includes(l)),
    before.filter((l) => !SAMPLE_RECIPIENT.includes(l)),
  );
  assert.deepEqual((await readInvoice(out, { holder: NEW[0], invoiceNumber: SAMPLE_NUMBER })).recipient?.lines, NEW);
  assert.equal((await PDFDocument.load(out)).getPageCount(), 2);
});

for (const form of [false, true]) {
  test(`the old recipient is no longer in the file${form ? ' (own part of the page)' : ''}`, async () => {
    const pdf = await sampleInvoice({ form });
    const old = await allBytes(pdf);
    const now = await allBytes(await change(pdf));
    for (const line of SAMPLE_RECIPIENT) {
      assert.ok(old.includes(hexOf(line)), line);
      assert.ok(!now.includes(hexOf(line)) && !now.includes(line), line);
    }
  });
}

test('copies of the text for screen readers go as well', async () => {
  const pdf = await sampleInvoice({
    recipient: [],
    extra: '/P <</ActualText (SAMPLE TRAVEL BV)>> BDC BT /F1 9 Tf 60 700 Td (SAMPLE TRAVEL BV) Tj 0 -11 Td (Musterkade 12) Tj ET EMC',
    before: (doc) => doc.context.register(doc.context.obj({ Type: 'StructElem', S: PDFName.of('P'), ActualText: PDFString.of('SAMPLE TRAVEL BV') })),
  });
  assert.ok(!(await allBytes(await change(pdf))).includes('SAMPLE TRAVEL'));
});

test('letters from all of Europe', async () => {
  const lines = ['Żółta Łódź Sp. z o.o.', 'Şimşek Çağrı', 'Őri Tűzoltó', 'Müller & Söhne', 'Straße 5'];
  const out = await change(await sampleInvoice(), lines);
  assert.deepEqual((await textsOf(out)).filter((l) => lines.includes(l)).sort(), [...lines].sort());
  await assert.rejects(change(await sampleInvoice(), ['東京旅行']), refused(/lateinischer Schrift/));
});

test('amounts, dates, numbers and the hotel are locked', async () => {
  const pdf = await sampleInvoice();
  const { lines } = await readInvoice(pdf, KNOWN);
  const lockedTexts = lines.filter((l) => l.locked).map((l) => l.text);
  for (const text of ['Prize by Radisson, Bern City', SAMPLE_NUMBER, '03.11.2026', 'Accommodation', '110.00', 'City Tax', '-115.30', 'VAT 3.8 %', '4.03']) {
    assert.ok(lockedTexts.includes(text), text);
    await assert.rejects(change(pdf, ['Other'], [lines.find((l) => l.text === text)!.id]), refused(/darf nicht geändert werden/));
  }
  for (const text of SAMPLE_RECIPIENT) assert.ok(!lockedTexts.includes(text), text);
});

test('only lines right below each other can be replaced', async () => {
  const pdf = await sampleInvoice();
  const ids = (await readInvoice(pdf, KNOWN)).recipient!.lineIds;
  await assert.rejects(change(pdf, ['X'], [ids[0], ids[2]]), refused(/nicht direkt untereinander/));
  await assert.rejects(change(pdf, ['X'], []), refused(/auswählen/));
  await assert.rejects(change(pdf, ['X'], ['9-9']), refused(/auswählen/));
});

test('too much text is refused instead of running into other text', async () => {
  const pdf = await sampleInvoice({ extra: '60 650 m 535 650 l S' });
  await assert.rejects(change(pdf, Array.from({ length: 9 }, (_, i) => `Zeile ${i}`)), refused(/kein Platz/));
  await assert.rejects(change(pdf, ['MUSTERWERKE '.repeat(7).trim()]), refused(/zu lang für den Platz/));
  assert.ok(await change(pdf, ['Eins', 'Zwei', 'Drei', 'Vier', 'Fünf']));
});

test('protected, signed, electronic, turned and broken files are refused', async () => {
  const signed = await sampleInvoice({ before: (doc) => doc.catalog.set(PDFName.of('AcroForm'), doc.context.obj({ SigFlags: 3, Fields: [] })) });
  await assert.rejects(change(signed), refused(/signiert/));
  const doc = await PDFDocument.load(await sampleInvoice());
  await doc.attach(Buffer.from('<x/>'), 'factur-x.xml');
  await assert.rejects(change(Buffer.from(await doc.save())), refused(/elektronische Rechnung/));
  const turned = await sampleInvoice({ before: (d) => d.getPage(0).setRotation(degrees(90)) });
  await assert.rejects(change(turned), refused(/gedreht/));
  await assert.rejects(readInvoice(Buffer.from('%PDF-1.4 nothing')), refused(/nicht gelesen/));
  const locked = new PdfKit({ ownerPassword: 'x', permissions: {} });
  const chunks: Buffer[] = [];
  locked.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise((r) => locked.on('end', r));
  locked.text('SAMPLE TRAVEL BV').end();
  await done;
  await assert.rejects(readInvoice(Buffer.concat(chunks)), refused(/geschützt/));
});

test('a book is not an invoice', async () => {
  await assert.rejects(readInvoice(await sampleInvoice({ pages: 31 })), refused(/mehr als 30 Seiten/));
});

test('a scan without text has no recipient', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const view = await readInvoice(Buffer.from(await doc.save()));
  assert.deepEqual(view, { pages: 1, lines: [], recipient: null, alsoNamed: [] });
});

test('a page that does not start at 0/0', async () => {
  const pdf = await sampleInvoice({ before: (d) => d.getPage(0).setMediaBox(-20, 30, 595.28, 811.89) });
  assert.ok((await textsOf(await change(pdf))).includes(NEW[0]));
});

test('a changed invoice can be changed again', async () => {
  const once = await change(await sampleInvoice());
  const known = { holder: NEW[0], invoiceNumber: SAMPLE_NUMBER };
  const twice = await changeRecipient(once, { lineIds: (await readInvoice(once, known)).recipient!.lineIds, lines: SAMPLE_RECIPIENT }, known);
  const texts = await textsOf(twice);
  assert.ok(SAMPLE_RECIPIENT.every((l) => texts.includes(l)) && !texts.includes(NEW[0]));
});

test('typed lines are cleaned', () => {
  assert.deepEqual(cleanRecipient(['  A\u0000B ', '', 'C\u202eD']), ['A B', 'C D']);
  assert.throws(() => cleanRecipient([]), refused(/leer/));
  assert.throws(() => cleanRecipient('x'), refused(/fehlen/));
  assert.throws(() => cleanRecipient(['x'.repeat(200)]), refused(/zu lang/));
  assert.throws(() => cleanRecipient(Array(12).fill('x')), refused(/Höchstens/));
});

test('names and locks', () => {
  assert.equal(lockOf('Postal address:'), 'label');
  assert.ok(sameName('Muster, Erika', 'Frau Erika Muster'));
  assert.ok(sameName('Beispiel Reisen International Gmb', 'BEISPIEL REISEN INTERNATIONAL GMBH'));
  assert.ok(sameName('Beispiel B.V.', 'BEISPIEL BV'));
  assert.ok(!sameName('Muster', 'Muster Reisen'));
  assert.ok(!sameName('', 'x'));
  for (const text of ['12 Marktgasse 3011', 'Total Musterenergie SE', 'Gast & Partner AG', 'VAT No.: CHE-000.000.000 MWST', 'NL 0000.00.000.B00', '1011 AB Amsterdam', 'Mr. Date Muster']) assert.equal(lockOf(text), null, text);
  for (const [text, lock] of [["1'234.50", 'amount'], ['MWST 3.8 %', 'amount'], ['3 Nov 2026', 'date'], ['November 3, 2026', 'date'], ['Rechnung Nr. 5', 'label'], ['Guest Name Muster', 'label'], ['CH00 0000 0000 0000 0000 0', 'number']] as const) assert.equal(lockOf(text), lock, text);
});

test('other programs read the new text too', (t) => {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
  } catch {
    return t.skip('pdftotext is not installed');
  }
  return sampleInvoice()
    .then((pdf) => change(pdf))
    .then((out) => {
      const text = execFileSync('pdftotext', ['-layout', '-', '-'], { input: out }).toString();
      for (const line of [...NEW, 'Accommodation', '-115.30']) assert.ok(text.includes(line), line);
      assert.ok(!text.includes(SAMPLE_HOLDER));
    });
});
