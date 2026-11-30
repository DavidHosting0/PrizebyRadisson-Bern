import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ReservationEmmaFolioBundle, ReservationSensitivePayload } from '@housekeeping/shared';
import { buildEmmaUpdateDossier } from './emma-update-dossier';
import { renderEmmaUpdatePdf } from './emma-update-pdf';

const sensitive = {
  mainGuestName: 'Ada Lovelace',
  mainGuestId: '1',
  mainClientName: null,
  cardHolder: 'ADA LOVELACE',
  creditCard: '************4242',
  cardExpiry: '12/28',
  preAuthAmount: '200',
  vipDesc: null,
  groupName: null,
  groupId: null,
  bookingFileId: null,
  companyName: 'Analytical Engines',
  travelAgent: null,
  rateCode: 'BAR',
  sourceCode: null,
  marketCode: null,
  balance: '180',
  comments: null,
  draftStatus: null,
  draftLockedBy: null,
  stays: null,
  guests: null,
  ciStatusSigned: false,
  stayover: false,
  noMove: false,
  originalRoomType: null,
  roomTypeUpg: null,
  numPax2: null,
  numPax3: null,
  numPax4: null,
  checkInQDate: null,
  expectedDepartureTime: null,
  emmaStatus: '09',
  ocoDone: false,
} satisfies ReservationSensitivePayload;

const folio = {
  fetchedAt: '2026-11-30T10:00:00.000Z',
  reservation: { Currency: 'CHF', TotalAmountDueFolios: '180.00' },
  folios: [{ Id: '01', AmountDue: '180.00', Currency: 'CHF' }],
  charges: [],
  folioDetailsHeader: [
    {
      Folio: '01',
      FolioDetailsLine: {
        results: [
          {
            Id: '000001',
            Concept: 'ROOM',
            Description: 'Übernachtung',
            ProductionDate: '2026-11-30',
            Amount: '180.00',
            Currency: 'CHF',
            StatusCharge: '01',
          },
        ],
      },
    },
  ],
  amount: null,
  mainCustomer: null,
  mainGuest: null,
  loanedItems: [],
  notices: [],
  messages: [],
  remarks: null,
} satisfies ReservationEmmaFolioBundle;

describe('buildEmmaUpdateDossier', () => {
  it('builds room, guest, rate, folio charges, balance and a masked card', async () => {
    const dossier = buildEmmaUpdateDossier({
      reservationId: 'R100',
      roomId: '0021',
      arrivalDate: new Date('2026-11-30T00:00:00.000Z'),
      departureDate: new Date('2026-12-02T00:00:00.000Z'),
      nightsStay: 2,
      roomType: 'DBL',
      mealPlan: 'BB',
      numPax: 2,
      sensitive,
      detail: {
        fetchedAt: '2026-11-30T10:00:00.000Z',
        reservation: { Currency: 'CHF', Rate: 'BAR', RateDesc: 'Best available', RoomTypeDesc: 'Double' },
        guests: [
          {
            MainGuest: true,
            Title: 'Ms',
            FirstName: 'Ada',
            Surname: 'Lovelace',
            Mail: 'ada@example.com',
            Telephone: '+41 31 000 00 00',
            Street: 'Bärenplatz',
            HouseNumber: '1',
            PostalCode: '3011',
            City: 'Bern',
            Country: 'CH',
            Nationality: 'CH',
            BirthDate: '1815-12-10',
            DocType: 'Passport',
            NumDoc: 'X123',
            DocExpiryDate: '2030-01-01',
          },
          {
            GuestId: '02',
            FirstName: 'Charles',
            Surname: 'Babbage',
            CardNumber: '4242424242424242',
          },
        ],
        creditCards: [
          {
            Holder: 'ADA LOVELACE',
            Mask: '4242424242424242',
            TypeDesc: 'Visa',
            Expiry: '12/28',
            Token: 'secret-token',
            IsVCC: false,
          },
        ],
        preauthorizations: [{ Amount: '200', Currency: 'CHF', StatusDesc: 'Approved' }],
        roomList: [],
        loyaltyBenefits: [],
        policeRecords: [],
      },
      folio,
      warning: null,
      refreshedAt: '2026-11-30T12:00:00.000Z',
    });

    assert.equal(dossier.roomNumber, '21');
    assert.equal(dossier.guestName, 'Ada Lovelace');
    assert.equal(dossier.rateCode, 'BAR');
    assert.equal(dossier.rateDescription, 'Best available');
    assert.equal(dossier.roomType, 'Double');
    assert.equal(dossier.guests.length, 2);
    assert.equal(dossier.guests[0].main, true);
    assert.equal(dossier.guests[0].mail, 'ada@example.com');
    assert.equal(dossier.guests[1].docNumber, null);
    assert.equal(dossier.cards.length, 1);
    assert.equal(dossier.cards[0].mask, null);
    assert.equal(dossier.cards[0].holder, 'ADA LOVELACE');
    assert.equal(dossier.cards[0].brand, 'Visa');
    assert.equal('Token' in dossier.cards[0], false);
    assert.equal(dossier.folios.length, 1);
    assert.equal(dossier.folios[0].folioId, '01');
    assert.equal(dossier.folios[0].charges.length, 1);
    assert.match(dossier.folios[0].charges[0].amount ?? '', /180/);
    assert.match(dossier.openBalance ?? '', /180/);
    assert.equal(dossier.preAuths.length, 1);
    assert.equal(dossier.company, 'Analytical Engines');

    const pdf = await renderEmmaUpdatePdf({
      createdAt: new Date('2026-11-30T12:00:00.000Z'),
      dossiers: [dossier],
    });
    assert.equal(pdf.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(pdf.length > 500);
  });
});
