import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFArray, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { bareNumber, countryOf, emmaAddress, vatCountry } from '../../src/invoice-pdf/emma-address';
import { isCompanyNumber } from '../../src/invoice-pdf/emma-form';
import { InvoicePdfError, changeRecipient, readInvoice } from '../../src/invoice-pdf/invoice-pdf';
import { PageReader, linesOf } from '../../src/invoice-pdf/pdf-text';
import { EMMA_ADDRESS, EMMA_NUMBER, GUEST_ADDRESS, sampleEmmaInvoice } from './sample-emma-invoice';

// All names, numbers and addresses below are made up.

const KNOWN = { holder: 'Sample Travel BV', invoiceNumber: EMMA_NUMBER };
const NEW = ['CHE-000.000.000', 'Müller & Söhne Beispiel AG', 'Beispielweg 7', '3011', 'Bern - Switzerland'];
const refused = (text: RegExp) => (e: unknown) => e instanceof InvoicePdfError && text.test(e.message);

const change = async (pdf: Buffer, lines: string[]) => changeRecipient(pdf, { lineIds: (await readInvoice(pdf, KNOWN)).recipient!.lineIds, lines }, KNOWN);
const pagesOf = async (pdf: Uint8Array) => {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const reader = new PageReader(doc);
  return doc.getPages().map((p, i) => reader.read(p, i));
};
const instructions = async (pdf: Uint8Array) => {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const stream = doc.getPage(0).node.Contents() as PDFRawStream;
  return Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1');
};
const words = (s: string) => s.replace(/\s+/g, ' ').trim();

test("EMMA's form: the address is found by itself, everything else is locked", async () => {
  const view = await readInvoice(await sampleEmmaInvoice(), KNOWN);
  assert.deepEqual({ ...view.recipient, lineIds: 0 }, { lineIds: 0, lines: EMMA_ADDRESS, name: 'SAMPLE TRAVEL BV', sure: true, emma: true });
  assert.deepEqual(view.lines.filter((l) => !l.locked).map((l) => l.text), EMMA_ADDRESS);
  // The form is enough, but another invoice than the one asked for is for a person.
  assert.equal((await readInvoice(await sampleEmmaInvoice())).recipient?.sure, true);
  assert.equal((await readInvoice(await sampleEmmaInvoice(), { invoiceNumber: 'AIS0OTHER' })).recipient?.sure, false);
});

test('the form is known in other languages and with short addresses', async () => {
  const german = await sampleEmmaInvoice({ heading: 'Steuerinformation:', labels: ['Partner ', 'Reservierung: '], address: ['Erika Muster', 'Beispielweg 7', '3011', 'Bern - Schweiz'] });
  assert.deepEqual((await readInvoice(german)).recipient?.lines, ['Erika Muster', 'Beispielweg 7', '3011', 'Bern - Schweiz']);
});

test('the same address written again gives the same instructions', async () => {
  const pdf = await sampleEmmaInvoice();
  const again = await change(pdf, (await readInvoice(pdf, KNOWN)).recipient!.lines);
  assert.equal(words(await instructions(again)), words(await instructions(pdf)));
});

test('the new address is written with the fonts, size and distances of the invoice', async () => {
  const pdf = await sampleEmmaInvoice();
  const [before] = await pagesOf(pdf);
  const out = await change(pdf, NEW);
  const [after] = await pagesOf(out);
  const lines = linesOf(after, 0).slice(1, 6);
  assert.deepEqual(lines.map((l) => l.text), NEW);
  lines.forEach((l, i) => {
    assert.equal(l.size, 5.6);
    assert.ok(Math.abs(l.y - (706.9 - 9.6 * i)) < 0.01);
    assert.ok(l.runs.every((r) => r.font === 'Helvetica' && !r.stream.form));
  });
  // Umlauts come from the second font, everything in the page's own instructions: nothing laid over it.
  assert.match(await instructions(out), /\/C004 5\.60 Tf <FC>Tj \/C002 5\.60 Tf <6C6C6572/);
  const doc = await PDFDocument.load(out);
  assert.ok(!(doc.getPage(0).node.get(PDFName.of('Contents')) instanceof PDFArray));
  // One line less: only the rows with labels right below move up, by one line.
  const place = (p: typeof before, text: RegExp) => linesOf(p, 0).find((l) => text.test(l.text))!.y;
  for (const moved of [/^Party/, /^Branch/, /^Reservation/, /^(Reservation.*)?Voucher/]) assert.ok(Math.abs(place(after, moved) - place(before, moved) - 9.6) < 0.01, String(moved));
  const rest = (p: typeof before) => linesOf(p, 0).filter((l) => l.y < 600 || l.y > 710).map((l) => [l.text, l.x, l.y]);
  assert.deepEqual(rest(after), rest(before));
});

test('nothing of the old address is left in the file', async () => {
  const out = await change(await sampleEmmaInvoice(), NEW);
  const all = `${out.toString('latin1')}${await instructions(out)}`;
  for (const l of EMMA_ADDRESS.filter((x) => /[A-Z]{2}/.test(x))) assert.ok(!all.includes(Buffer.from(l, 'latin1').toString('hex').toUpperCase()), l);
});

test('a longer address pushes the rows below down, until there is no room', async () => {
  const pdf = await sampleEmmaInvoice();
  const nine = ['CHE-000.000.000', 'Beispiel AG', 'Erika Müster', 'c/o Tést', 'Beispielweg 7', 'Postfäch', '3011', 'Bern - Switzerland', 'Ref.: PO-123'];
  const out = await change(pdf, nine);
  assert.deepEqual((await readInvoice(out, KNOWN)).recipient?.lines, nine);
  // And back again.
  assert.deepEqual((await readInvoice(await change(out, EMMA_ADDRESS), KNOWN)).recipient?.lines, EMMA_ADDRESS);
  await assert.rejects(change(await sampleEmmaInvoice({ note: 'Thank you for your stay' }), nine), refused(/kein Platz/));
});

test('without a company number the address moves up, and back down with one', async () => {
  const guest = ['Erika Muster', 'Beispielweg 7', '3011', 'Bern - Switzerland'];
  // Written into an invoice with both numbers, it looks like one that never had any.
  const fromCompany = await change(await sampleEmmaInvoice(), guest);
  const printed = await sampleEmmaInvoice({ address: guest });
  const places = async (pdf: Buffer) => linesOf((await pagesOf(pdf))[0], 0).map((l) => [l.text, l.x.toFixed(2), l.y.toFixed(2), l.size]);
  assert.deepEqual(await places(fromCompany), await places(printed));
  assert.deepEqual(await places(await change(printed, EMMA_ADDRESS)), await places(await sampleEmmaInvoice()));
});

test('paid at the hotel: only the address on the left changes, on every page', async () => {
  const known = { holder: 'ERIKA MUSTER', invoiceNumber: EMMA_NUMBER };
  const pdf = await sampleEmmaInvoice({ paid: true, pages: 2 });
  const view = await readInvoice(pdf, known);
  assert.deepEqual({ ...view.recipient, lineIds: 0 }, { lineIds: 0, lines: GUEST_ADDRESS, name: 'ERIKA MUSTER', sure: true, emma: true });
  assert.deepEqual(view.lines.filter((l) => !l.locked).map((l) => l.text), GUEST_ADDRESS);
  assert.deepEqual(view.alsoNamed, ['ERIKA MUSTER', 'ERIKA MUSTER'], 'the second address, on both pages');

  const [before, after] = [pdf, await changeRecipient(pdf, { lineIds: view.recipient!.lineIds, lines: NEW }, known)];
  const all = async (p: Buffer, i: number) => linesOf((await pagesOf(p))[i], i).map((l) => ({ text: l.text, x: l.x, y: l.y }));
  for (const i of [0, 1]) {
    const [was, is] = [await all(before, i), await all(after, i)];
    const left = (l: { x: number; y: number }) => l.x < 322 && l.y < 710 && l.y > 600;
    assert.deepEqual(is.filter((l) => !left(l)), was.filter((l) => !left(l)), 'the second address and everything else stay where they were');
    const block = is.filter(left).map((l) => l.text);
    assert.deepEqual(block.slice(0, NEW.length), NEW);
    assert.deepEqual(block.slice(NEW.length), was.filter(left).map((l) => l.text).slice(GUEST_ADDRESS.length));
    // Two lines more: the rows below went down by two.
    const y = (ls: typeof is) => ls.find((l) => left(l) && /^Party/.test(l.text))!.y;
    assert.ok(Math.abs(y(was) - y(is) - 19.2) < 0.01);
  }
  // The number of the guest's document is gone with the guest.
  assert.ok(!(await instructions(after)).includes(Buffer.from('X1A23B45').toString('hex').toUpperCase()));
  // The same again: the page is as EMMA wrote it.
  const same = await changeRecipient(pdf, { lineIds: view.recipient!.lineIds, lines: GUEST_ADDRESS }, known);
  assert.deepEqual(await all(same, 0), await all(pdf, 0));
  // A long line ends before the second address.
  await assert.rejects(changeRecipient(pdf, { lineIds: view.recipient!.lineIds, lines: ['Beispiel '.repeat(13).trim(), 'Beispielweg 7'] }, known), refused(/zu lang/));
});

test('the second address is never taken for the first', async () => {
  // Nothing but the name on the left: that is not the form any more, so a person has to look.
  for (const address of [['ERIKA MUSTER'], ['X1A23B45', 'ERIKA MUSTER', '- Switzerland']]) {
    const view = await readInvoice(await sampleEmmaInvoice({ paid: true, address }), { holder: 'ERIKA MUSTER', invoiceNumber: EMMA_NUMBER });
    assert.equal(view.recipient?.sure, address.length > 1);
    assert.ok(!view.recipient?.lines.some((l) => l.endsWith(':')));
    if (address.length > 1) assert.deepEqual(view.recipient?.lines, address);
  }
});

test('letters EMMA has not are drawn in between', async () => {
  const polish = ['PL0000000000', 'Przykład “Test” Sp. z o.o.', 'ul. Świętokrzyska 5', '00-950', 'Łódź - Poland'];
  const view = await readInvoice(await change(await sampleEmmaInvoice(), polish), KNOWN);
  assert.deepEqual(view.recipient?.lines, polish.map((l) => l.replace(/[“”]/g, '"')));
  await assert.rejects(change(await sampleEmmaInvoice(), ['東京', 'Beispielweg 7']), refused(/Zeichen/));
});

test('the address changes on every page that shows it', async () => {
  const out = await change(await sampleEmmaInvoice({ pages: 3 }), NEW);
  for (const [i, p] of (await pagesOf(out)).entries()) assert.deepEqual(linesOf(p, i).slice(1, 6).map((l) => l.text), NEW);
  await assert.rejects(change(await sampleEmmaInvoice({ pages: 2, second: ['Erika Muster', 'Beispielweg 7', '3011', 'Bern'] }), NEW), refused(/andere Anschrift/));
});

test('only the whole address, and nothing else', async () => {
  const pdf = await sampleEmmaInvoice();
  const view = await readInvoice(pdf, KNOWN);
  await assert.rejects(changeRecipient(pdf, { lineIds: view.recipient!.lineIds.slice(2), lines: NEW }, KNOWN), refused(/ganze Anschrift/));
  for (const text of [/^Party/, /^Muster, Erika/, /^01\.11/, /^110,00/, /Voucher/]) {
    const id = view.lines.find((l) => text.test(l.text))!.id;
    await assert.rejects(changeRecipient(pdf, { lineIds: [id], lines: ['X'] }, KNOWN), refused(/darf nicht geändert werden/), String(text));
  }
});

test("addresses in EMMA's order", () => {
  const lines = (parts: string[], opts = {}) => emmaAddress(parts, opts).lines;
  assert.deepEqual(emmaAddress(['Beispielweg 7', '3011 Bern', 'Schweiz']), { lines: ['Beispielweg 7', '3011', 'Bern - Switzerland'], clear: true, noCountry: false });
  assert.deepEqual(emmaAddress(['Beispielweg 7', '3011 Bern']), { lines: ['Beispielweg 7', '3011', 'Bern'], clear: true, noCountry: true });
  assert.deepEqual(lines(['Beispielweg 7', '3011 Bern'], { vat: 'CHE-000.000.000' }), ['Beispielweg 7', '3011', 'Bern - Switzerland']);
  assert.deepEqual(lines(['Musterstr. 1a', 'D-10115 Berlin']), ['Musterstr. 1a', '10115', 'Berlin - Germany']);
  assert.deepEqual(lines(['Musterkade 12', '1011 AB Amsterdam', 'Niederlande']), ['Musterkade 12', '1011 AB', 'Amsterdam - Netherlands']);
  assert.deepEqual(lines(['Musterkade 12', '1011 AB Amsterdam', 'NL']), ['Musterkade 12', '1011 AB', 'Amsterdam - Netherlands']);
  assert.deepEqual(lines(['Musterweg 3', '9000 ST GALLEN']), ['Musterweg 3', '9000', 'ST GALLEN']);
  assert.deepEqual(lines(['1 Sample Street', 'London', 'SW1A 1AA', 'UK']), ['1 Sample Street', 'SW1A 1AA', 'London - United Kingdom']);
  assert.deepEqual(lines(['1 Sample St', 'Sampletown, IL 00000', 'USA']), ['1 Sample St', '00000', 'Sampletown, IL - USA']);
  assert.deepEqual(lines(['Testgatan 5', '114 55 Stockholm', 'Sverige']), ['Testgatan 5', '114 55', 'Stockholm - Sweden']);
  // The country in the language of the invoice.
  assert.deepEqual(lines(['Musterweg 1', '1010 Wien', 'Austria'], { current: ['AMSTERDAM - Niederlande'] }), ['Musterweg 1', '1010', 'Wien - Österreich']);
  for (const unclear of [['Bern'], ['Beispielweg 7 3011 Bern'], ['3011 Bern'], ['Beispielweg 7', '3011 Bern', 'Kanton Bern']]) assert.equal(emmaAddress(unclear).clear, false, unclear.join());
});

test('company numbers without their label', () => {
  assert.equal(bareNumber('UID: CHE-000.000.000 MWST'), 'CHE-000.000.000 MWST');
  assert.equal(bareNumber('UST-ID DE000000000'), 'DE000000000');
  assert.equal(bareNumber('00000000'), '00000000');
  // Above the name; the last two are names.
  assert.deepEqual(['NL000000000B00', 'X1A23B45', 'C01X00T47', '00AB00000', 'BEISPIEL24', 'ERIKA MUSTER'].map(isCompanyNumber), [true, true, true, true, false, false]);
  assert.deepEqual(['CHE-000.000.000 MWST', 'NL000000000B00', '00000000'].map(vatCountry), ['CH', 'NL', null]);
  assert.deepEqual(['Suisse', 'DEUTSCHLAND', 'The Netherlands', 'Bern'].map(countryOf), ['CH', 'DE', 'NL', null]);
});
