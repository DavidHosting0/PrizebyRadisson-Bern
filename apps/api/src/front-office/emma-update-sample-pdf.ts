import { writeFileSync } from 'node:fs';
import type { EmmaUpdateDossier } from '@housekeeping/shared';
import { renderEmmaUpdatePdf } from './emma-update-pdf';

const refreshedAt = '2026-11-30T12:40:00.000Z';

const dossiers: EmmaUpdateDossier[] = [
  {
    reservationId: '481920',
    roomNumber: '412',
    guestName: 'Anna Müller',
    arrivalDate: '2026-11-28',
    departureDate: '2026-12-02',
    nights: 4,
    roomType: 'Superior Double',
    mealPlan: 'Frühstück',
    adults: 2,
    company: null,
    travelAgent: null,
    rateCode: 'BAR',
    rateDescription: 'Best available rate',
    currency: 'CHF',
    guests: [
      {
        main: true,
        title: 'Frau',
        firstName: 'Anna',
        surname: 'Müller',
        name: 'Anna Müller',
        mail: 'anna.mueller@example.com',
        telephone: '+41 31 555 01 20',
        mobile: '+41 79 123 45 67',
        street: 'Kramgasse',
        houseNumber: '12',
        postalCode: '3011',
        city: 'Bern',
        country: 'CH',
        nationality: 'CH',
        birthDate: '1986-04-12',
        docType: 'Identitätskarte',
        docNumber: 'E3928110',
        docExpiry: '2030-04-11',
        vip: null,
      },
      {
        main: false,
        title: 'Herr',
        firstName: 'Lukas',
        surname: 'Müller',
        name: 'Lukas Müller',
        mail: null,
        telephone: null,
        mobile: '+41 79 765 43 21',
        street: 'Kramgasse',
        houseNumber: '12',
        postalCode: '3011',
        city: 'Bern',
        country: 'CH',
        nationality: 'CH',
        birthDate: '1984-09-03',
        docType: 'Pass',
        docNumber: 'X44821',
        docExpiry: '2029-01-20',
        vip: null,
      },
    ],
    cards: [
      {
        holder: 'ANNA MUELLER',
        mask: '************4242',
        brand: 'Visa',
        expiry: '08/28',
        virtual: false,
      },
    ],
    preAuths: [{ amount: '400.00 CHF', status: 'Genehmigt', date: '2026-11-28' }],
    folios: [
      {
        folioId: '01',
        amountDue: '286.50 CHF',
        charges: [
          { date: '2026-11-28', concept: 'ROOM', description: 'Logis Superior Double', amount: '210.00 CHF' },
          { date: '2026-11-29', concept: 'ROOM', description: 'Logis Superior Double', amount: '210.00 CHF' },
          { date: '2026-11-29', concept: 'MINIBAR', description: 'Mineralwasser', amount: '6.50 CHF' },
          { date: '2026-11-29', concept: 'PAY', description: 'Anzahlung Karte', amount: '-140.00 CHF' },
        ],
      },
      {
        folioId: '02',
        amountDue: '48.00 CHF',
        charges: [
          { date: '2026-11-29', concept: 'FB', description: 'Abendessen Restaurant', amount: '48.00 CHF' },
        ],
      },
    ],
    openBalance: '334.50 CHF',
    warning: null,
    refreshedAt,
  },
  {
    reservationId: '482104',
    roomNumber: '215',
    guestName: 'Booking.com Virtual Card',
    arrivalDate: '2026-11-30',
    departureDate: '2026-12-01',
    nights: 1,
    roomType: 'Standard Queen',
    mealPlan: 'Nur Übernachtung',
    adults: 1,
    company: 'Booking.com',
    travelAgent: 'Booking.com',
    rateCode: 'OTA',
    rateDescription: 'OTA prepaid',
    currency: 'CHF',
    guests: [
      {
        main: true,
        title: 'Herr',
        firstName: 'Jonas',
        surname: 'Keller',
        name: 'Jonas Keller',
        mail: 'jonas.keller@guest.booking.com',
        telephone: null,
        mobile: '+49 170 222 33 44',
        street: 'Beispielstrasse',
        houseNumber: '4',
        postalCode: '10115',
        city: 'Berlin',
        country: 'DE',
        nationality: 'DE',
        birthDate: '1992-07-19',
        docType: 'Pass',
        docNumber: 'C91K2218',
        docExpiry: '2031-07-18',
        vip: null,
      },
    ],
    cards: [
      {
        holder: 'BOOKING.COM',
        mask: '************1881',
        brand: 'Mastercard',
        expiry: '03/27',
        virtual: true,
      },
    ],
    preAuths: [{ amount: '189.00 CHF', status: 'Offen', date: '2026-11-30' }],
    folios: [
      {
        folioId: '01',
        amountDue: '0.00 CHF',
        charges: [
          { date: '2026-11-30', concept: 'ROOM', description: 'Logis Standard Queen', amount: '189.00 CHF' },
          { date: '2026-11-30', concept: 'PAY', description: 'VCC Zahlung', amount: '-189.00 CHF' },
        ],
      },
    ],
    openBalance: '0.00 CHF',
    warning: 'both',
    refreshedAt,
  },
];

async function main() {
  const pdf = await renderEmmaUpdatePdf({
    createdAt: new Date('2026-11-30T12:40:00.000Z'),
    dossiers,
  });
  const out = process.argv[2];
  if (!out) throw new Error('missing output path');
  writeFileSync(out, pdf);
  console.log(out);
}

void main();
