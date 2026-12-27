import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ReservationEmmaDetailBundle } from '@housekeeping/shared';
import PDFDocument from 'pdfkit';
import { fontRuns, registerPrintFonts } from './pdf-text';
import { buildRegistrationCard, cardDate, countryName, guestTotal, maskedCard, nationalityName } from './registration-card-data';
import { renderRegistrationCardPdf } from './registration-card-pdf';
import { hotelHeaderLines } from './registration-card-text';
import { RegistrationCardService } from './registration-card.service';

const day = (iso: string) => `/Date(${Date.parse(`${iso}T00:00:00Z`)})/`;

/** Invented guest, EMMA's field names. */
function bundle(over: Partial<ReservationEmmaDetailBundle> = {}): ReservationEmmaDetailBundle {
  return {
    fetchedAt: '2026-12-19T22:00:00.000Z',
    reservation: {
      ReservationId: '0175000001',
      RoomId: '0214',
      ArrivalDate: day('2026-12-19'),
      DepartureDate: day('2026-12-21'),
      NumPax1: ' 2',
      NumPax2: ' 1',
      MealPlan: 'RO',
      MainClientName: 'EXAMPLE TRAVEL AG',
      ExternalReference: '5550001112,1AB2C3D4',
      TotalAmountFolios: '126.780000',
    },
    guests: [
      { GuestId: '02', FirstName: 'Łukasz', Surname: 'Nowak' },
      {
        GuestId: '01',
        MainGuest: true,
        Title: 'Ms.',
        FirstName: 'Anna',
        Surname: 'MUSTER',
        Mail: 'ANNA.MUSTER@EXAMPLE.COM',
        Street: 'Beispielweg',
        HouseNumber: '4',
        PostalCode: '3000',
        City: 'Bern',
        Country: 'CH',
        Nationality: 'CH',
        BirthDate: day('1990-01-31'),
        NumDoc: 'X0000000',
      },
    ],
    creditCards: [{ Mask: '************1111' }, { Mask: '************2222' }],
    preauthorizations: [],
    roomList: [],
    loyaltyBenefits: [],
    policeRecords: [],
    ...over,
  };
}

/** A portal booking: the guest owes the city tax, the portal pays the room. */
const FOLIOS = [
  { Id: '02', AmountTotal: '118.180000', Currency: 'CHF' },
  { Id: '01', AmountTotal: '8.600000', Currency: 'CHF' },
];

const pageCount = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;

describe('registration card data', () => {
  it('takes the main guest, the stay and the other guests', () => {
    const card = buildRegistrationCard(bundle(), FOLIOS);
    assert.equal(card.salutation, 'Ms.');
    assert.equal(card.firstName, 'ANNA');
    assert.equal(card.lastName, 'MUSTER');
    assert.equal(card.email, 'anna.muster@example.com');
    assert.equal(card.documentNumber, 'X0000000');
    assert.equal(card.street, 'Beispielweg 4');
    assert.equal(card.company, 'EXAMPLE TRAVEL AG');
    assert.equal(card.country, 'Switzerland');
    assert.equal(card.nationality, 'Swiss');
    assert.equal(card.birthDate, '31 Jan 1990');
    assert.equal(card.accompaniedBy, 'NOWAK, ŁUKASZ');
    assert.equal(card.room, '0214');
    assert.equal(card.checkIn, '19 Dec 2026');
    assert.equal(card.checkOut, '21 Dec 2026');
    assert.equal(card.guests, '3');
    assert.equal(card.mealPlan, 'Room Only');
    assert.equal(card.paymentMethod, '************1111');
  });

  it('prints the booking number the guest knows', () => {
    const code = (ExternalReference: string) => buildRegistrationCard(bundle({ reservation: { ExternalReference } }), null).reservation;
    assert.equal(code('5550001112,1AB2C3D4'), '5550001112');
    assert.equal(code('1AB2C3D4'), '1AB2C3D4');
    assert.equal(code(''), null);
  });

  it('prints only what the guest pays, never the sum with the portal folio', () => {
    assert.equal(buildRegistrationCard(bundle(), FOLIOS).totalPrice, '8.60 CHF');
    assert.equal(buildRegistrationCard(bundle(), null).totalPrice, null);
    assert.equal(guestTotal([]), null);
    assert.equal(guestTotal([FOLIOS[0]]), null);
  });

  it('leaves unknown fields empty instead of guessing', () => {
    const card = buildRegistrationCard(bundle({ reservation: { ReservationId: '0175000001', MainGuestName: 'WEB GUEST' }, guests: [], creditCards: [] }), null);
    for (const key of ['salutation', 'firstName', 'lastName', 'email', 'birthDate', 'room', 'checkIn', 'guests', 'totalPrice', 'paymentMethod'] as const) {
      assert.equal(card[key], null, key);
    }
  });

  it('prints no placeholder name and no internal title code', () => {
    const card = buildRegistrationCard(bundle({ guests: [{ MainGuest: 'X', Title: '0002', FirstName: 'WEB', Surname: 'GUEST' }] }), null);
    assert.equal(buildRegistrationCard(bundle({ guests: [{ Title: 'Other' }] }), null).salutation, null);
    assert.equal(card.salutation, null);
    assert.equal(card.firstName, null);
    assert.equal(card.lastName, null);
  });

  it('splits a name that only exists in one field', () => {
    const card = buildRegistrationCard(bundle({ reservation: { MainGuestName: 'MUSTER, Anna Maria' }, guests: [] }), null);
    assert.equal(card.firstName, 'ANNA MARIA');
    assert.equal(card.lastName, 'MUSTER');
  });

  it('leaves a document number empty that EMMA only shows as asterisks', () => {
    assert.equal(buildRegistrationCard(bundle({ guests: [{ NumDoc: '*********' }] }), null).documentNumber, null);
  });

  it('never prints a full card number', () => {
    assert.equal(maskedCard('4111111111111111'), null);
    assert.equal(maskedCard('4111 1111 1111 1111'), null);
    assert.equal(maskedCard('XXXX-XXXX-XXXX-1111'), '************1111');
    assert.equal(maskedCard(''), null);
  });

  it('formats dates and countries', () => {
    assert.equal(cardDate(day('1965-09-01')), '1 Sep 1965');
    assert.equal(cardDate('/Date(-62135596800000)/'), null);
    assert.equal(cardDate(null), null);
    assert.equal(countryName('DE'), 'Germany');
    assert.equal(countryName('US'), 'USA');
    assert.equal(nationalityName('DE'), 'German');
    assert.equal(nationalityName(''), null);
    assert.equal(countryName('ZQ'), 'ZQ');
  });
});

describe('registration card PDF', () => {
  it('prints the hotel IBAN only when the server has one', () => {
    assert.equal(hotelHeaderLines('').at(-1), 'CHE-212.248.660');
    assert.equal(hotelHeaderLines(' CH00 0000 TEST ').at(-1), 'CHE-212.248.660   CH00 0000 TEST');
  });

  it('is always one page, also with very long values', async () => {
    const card = buildRegistrationCard(bundle(), FOLIOS);
    assert.equal(pageCount(await renderRegistrationCardPdf(card)), 1);
    const long = Object.fromEntries(Object.keys(card).map((key) => [key, 'Sehr langer Wert '.repeat(30)])) as typeof card;
    assert.equal(pageCount(await renderRegistrationCardPdf(long)), 1);
  });

  it('has the letters of every alphabet used in Europe', () => {
    const doc = new PDFDocument({ size: 'A4' });
    registerPrintFonts(doc);
    for (const name of ['Łukasz Żółć', 'Şahin İğdır', 'Nguyễn Thị Hạnh', 'Юлія Їжак', 'Ελένη Παπαδοπούλου', 'Ørsted Þór', 'Dvořák']) {
      const runs = fontRuns(doc, name, 400);
      assert.equal(runs.map((r) => r.text).join(''), name.normalize('NFC'));
    }
    assert.equal(fontRuns(doc, '李 Li', 400).map((r) => r.text).join(''), '? Li');
  });
});

describe('RegistrationCardService', () => {
  function service(
    emma: () => Promise<{ bundle: ReservationEmmaDetailBundle; folios: Record<string, unknown>[] | null }>,
    stored: { detailEnc: string | null; detailFetchedAt: Date | null } | null,
  ) {
    const asked: string[] = [];
    const s = new RegistrationCardService(
      { fetchReservationDetailFromEmma: (id: string) => (asked.push(id), emma()) } as never,
      { reservationSnapshot: { findUnique: async () => stored } } as never,
      { decryptSafe: (v: string) => v } as never,
    );
    (s as unknown as { log: { warn(): void } }).log = { warn() {} };
    return { s, asked };
  }

  it('asks EMMA with the ten-digit number', async () => {
    const { s, asked } = service(async () => ({ bundle: bundle(), folios: FOLIOS }), null);
    const file = await s.pdf('175000001');
    assert.deepEqual(asked, ['0175000001']);
    assert.equal(file.storedAt, null);
    assert.equal(file.filename, 'registration-card-175000001.pdf');
    assert.equal(file.body.subarray(0, 5).toString(), '%PDF-');
  });

  it('uses the stored data when EMMA fails, and says from when it is', async () => {
    const at = new Date('2026-12-19T20:00:00Z');
    const { s } = service(() => Promise.reject(new Error('down')), { detailEnc: JSON.stringify(bundle()), detailFetchedAt: at });
    assert.equal((await s.pdf('0175000001')).storedAt, at);
  });

  it('fails clearly when there is no data at all', async () => {
    const { s } = service(() => Promise.reject(new Error('down')), null);
    await assert.rejects(s.pdf('175000001'), /EMMA antwortet nicht/);
  });

  it('refuses anything that is not a reservation number', async () => {
    const { s, asked } = service(async () => ({ bundle: bundle(), folios: FOLIOS }), null);
    for (const bad of ['', '12', "1' or '1'='1", '0175000001/Guests', '01750000012']) {
      await assert.rejects(s.pdf(bad), /Reservationsnummer/);
    }
    assert.deepEqual(asked, []);
  });
});
