import type { SnapshotReader, SnapshotRow } from '../../src/puzzle/puzzel-stored-reservations';
import type { Prisma } from '@prisma/client';

/**
 * A made-up hotel for the test mails (mails.ts): the reservations the mails are
 * about, between 1500 other made-up stays, stored the way the EMMA sync stores
 * them (names in capitals, "LAST, FIRST", company in the client field).
 * No real guest, number or address is in here; keep it that way, the
 * repository is public.
 */

type Names = { guest: string; client?: string; company?: string; group?: string; bookingFile?: string };
/** mails and others: in the details of the reservation, which PrizeBern has only for some. */
type Contacts = { mails?: string[]; others?: string[] };
/** What only EMMA itself knows (emma.ts): invoice numbers, the platform's booking number and code, and stays that are still to come. */
type OnlyInEmma = { invoices?: string[]; platformNumber?: string; notStored?: boolean; /** The booking code beside it. */ platformCode?: string };
type More = Partial<Names> & Contacts & OnlyInEmma;
export type MadeUpStay = Names & Contacts & OnlyInEmma & { id: string; arrival: string; departure: string; room: string | null };

let next = 1;
const stay = (guest: string, arrival: string, departure: string, room: string | null, more: More = {}): MadeUpStay => ({
  id: `01900${String(next++).padStart(5, '0')}`,
  guest,
  arrival,
  departure,
  room,
  ...more,
});

/** The reservations the test mails mean (or could be mistaken for), by a short key. */
export const STAYS = {
  // Plain cases
  hofstetter: stay('HOFSTETTER, NINA', '2026-11-16', '2026-11-18', '412'),
  whitcombe: stay('WHITCOMBE, GERALD', '2026-12-02', '2026-12-05', '520', { client: 'Booking.com' }),
  marchand: stay('MARCHAND, ELODIE', '2026-11-20', '2026-11-22', '431'),
  teamA: stay('ODERMATT, REMO', '2026-11-23', '2026-11-25', '440', { client: 'Nordlicht Bau AG' }),
  teamB: stay('ZIMMERLI, PETRA', '2026-11-23', '2026-11-26', '441', { client: 'Nordlicht Bau AG' }),
  teamC: stay('ABEGGLEN, URS', '2026-11-24', '2026-11-26', '442', { client: 'Nordlicht Bau AG' }),
  rossetti: stay('ROSSETTI, CHIARA', '2026-10-28', '2026-10-30', '415'),
  strangersNumber: stay('VONLANTHEN, BEAT', '2026-11-02', '2026-11-03', '416'),
  delacroix: stay('DELACROIX, HUGO', '2026-11-03', '2026-11-05', '417', { client: 'Expedia' }),
  followUp: stay('GRUENENFELDER, SVEN', '2026-06-20', '2026-06-22', '418'),
  // Letters EMMA writes differently
  wojcik: stay('WOJCIK, PAWEL', '2026-11-09', '2026-11-11', '421'),
  kjaer: stay('KJAER, SOEREN', '2026-12-07', '2026-12-09', '422', { client: 'Booking.com' }),
  yildiz: stay('YILDIZ, ISIK', '2026-10-19', '2026-10-22', '423'),
  dordevic: stay('DORDEVIC, MILOS', '2026-11-30', '2026-12-01', '424'),
  obrien: stay('OBRIEN, SIOBHAN', '2026-11-12', '2026-11-14', '425'),
  vandenberg: stay('VANDENBERG, PIETER', '2026-10-05', '2026-10-07', '426'),
  garcia: stay('GARCIA, MARIA', '2026-11-27', '2026-11-29', '427'),
  juerg: stay('MUELLER, JUERG', '2026-12-10', '2026-12-11', '428'),
  // Spelled differently than in the mail
  meier: stay('MEIER, ANNA-LENA', '2026-11-18', '2026-11-20', '501'),
  schmidt: stay('SCHMIDT, KATHARINA', '2026-10-12', '2026-10-15', '502'),
  lindemann: stay('LINDEMANN, OSKAR', '2026-12-04', '2026-12-06', '503'),
  annaMaria: stay('TOBLER, ANNA MARIA', '2026-11-05', '2026-11-07', '504'),
  // Companies
  alpenkran: stay('INDERBITZIN, KURT', '2026-11-11', '2026-11-13', '510', { client: 'Alpenkran Montage GmbH' }),
  seeblick: stay('WYSS, DORIS', '2026-10-21', '2026-10-22', '511', { client: 'Seeblick Treuhand AG' }),
  choir: stay('AMSTUTZ, HEIDI', '2026-11-06', '2026-11-08', '512', { group: 'Kammerchor Birkenau' }),
  privateStay: stay('RIEDER, JONAS', '2026-10-09', '2026-10-11', '513'),
  companyStay: stay('RIEDER, JONAS', '2026-11-25', '2026-11-26', '514', { client: 'Quellwerk Software AG' }),
  // Several that could be meant
  regular1: stay('BAUMGARTNER, STEFAN', '2026-10-06', '2026-10-08', '520'),
  regular2: stay('BAUMGARTNER, STEFAN', '2026-11-03', '2026-11-05', '521'),
  regular3: stay('BAUMGARTNER, STEFAN', '2026-12-01', '2026-12-03', '522'),
  freiAnna: stay('FREI, ANNA', '2026-11-28', '2026-11-30', '523'),
  freiUrs: stay('FREI, URS', '2026-11-28', '2026-11-30', '524'),
  twoRooms1: stay('LANGENEGGER, FABIO', '2026-12-05', '2026-12-07', '525'),
  twoRooms2: stay('LANGENEGGER, FABIO', '2026-12-05', '2026-12-07', '526'),
  brunnschweiler: stay('BRUNNSCHWEILER, HANS', '2026-12-08', '2026-12-10', '527'),
  // Dates, room, period, other guests
  offByOne: stay('CATTANEO, LUCA', '2026-11-13', '2026-11-15', '530'),
  swapped: stay('HARGREAVES, EMILY', '2026-11-12', '2026-11-14', '531'),
  roomOnly: stay('SCHAFFHAUSER, NOEMI', '2026-12-09', '2026-12-10', '532'),
  october: stay('ENGELHARDT, MORITZ', '2026-10-14', '2026-10-16', '533'),
  bookedByHusband: stay('KELLENBERGER, TOM', '2026-11-21', '2026-11-23', '534'),
  boss: stay('STEINEGGER, ROLF', '2026-12-01', '2026-12-02', '535', { client: 'Hochufer Immobilien AG' }),
  inHouse: stay('PELLEGRINI, SARA', '2026-12-13', '2026-12-17', '536'),
  doubleCharge: stay('NOVOTNY, JAN', '2026-11-29', '2026-12-01', '537', { client: 'Trivago', bookingFile: 'TRV-5582034' }),
  otaNumber: stay('ANDERSSON, LINNEA', '2026-11-14', '2026-11-16', '538', { client: 'Booking.com', platformNumber: '4417882310' }),
  disputedCharge: stay('BLENKINSOP, HARRIET', '2026-11-28', '2026-11-30', '597'),
  brokenLift: stay('ZWAHLEN, REGULA', '2026-12-01', '2026-12-03', '598'),
  portalCard: stay('RUCKSTUHL, FERDINAND', '2026-11-24', '2026-11-26', '596', { client: 'Musterportal GmbH', platformNumber: '7340055128' }),
  invoiceOnly: stay('KAUFMANN, RETO', '2026-11-04', '2026-11-05', '539', { invoices: ['880412'] }),
  emailOnly: stay('FANKHAUSER, MIRJAM', '2026-12-03', '2026-12-04', '540', { mails: ['mirjam.fankhauser@example.com'] }),
  sevenMonths: stay('ZURBRUEGG, ALAIN', '2026-05-11', '2026-05-13', '541'),
  agency1: stay('LEHTINEN, AINO', '2026-12-06', '2026-12-08', '542', { client: 'Fernweh Reisen GmbH' }),
  agency2: stay('KORHONEN, EERO', '2026-12-06', '2026-12-08', '543', { client: 'Fernweh Reisen GmbH' }),
  // Who may get the invoice
  namesake: stay('ROTHENFLUH, DANIELA', '2026-11-17', '2026-11-19', '550', { client: 'Booking.com', mails: ['daniela.rothenfluh@gmx.example.com'] }),
  relayMail: stay('BOSSHARDT, NILS', '2026-11-26', '2026-11-28', '551', { client: 'Booking.com', mails: ['nbossh.482913@guest.booking.com'] }),
  colleague: stay('TSCHUDIN, MARLENE', '2026-12-02', '2026-12-04', '552', { mails: ['m.tschudin@steinbock-druck.example.com'] }),
  travelsTogether: stay('ZELLWEGER, PASCAL', '2026-11-13', '2026-11-15', '553', { others: ['Indergand, Rahel'] }),
  forwarded: stay('STUDHALTER, IVO', '2026-12-06', '2026-12-07', '554'),
  competitor: stay('HUGENTOBLER, SILVIA', '2026-11-30', '2026-12-02', '555', { client: 'Glarisegg Elektro AG' }),
  // Mail addresses and other guests
  future: stay('SCHWARZENBACH, BETTINA', '2027-01-20', '2027-01-22', null, { notStored: true }),
  addressDates: stay('ZGRAGGEN, LEO', '2026-11-19', '2026-11-21', '560', { mails: ['leo.zgraggen@example.com'] }),
  addressTwice1: stay('OBERHOLZER, TIM', '2026-10-20', '2026-10-22', '561', { mails: ['tim.oberholzer@example.com'] }),
  addressTwice2: stay('OBERHOLZER, TIM', '2026-11-24', '2026-11-25', '562', { mails: ['tim.oberholzer@example.com'] }),
  addressInText: stay('FELDER, SVENJA', '2026-11-17', '2026-11-18', '563', { mails: ['svenja.felder@example.com'] }),
  otherWithNumber: stay('HEUBERGER, MAX', '2026-12-04', '2026-12-06', '564', { others: ['Sonderegger, Lia'] }),
  twinA: stay('BUEHLMANN, SARA', '2026-11-12', '2026-11-13', '565', { mails: ['sara.buehlmann@example.com'] }),
  twinB: stay('BUEHLMANN, SARA', '2026-11-25', '2026-11-27', '566', { mails: ['sbuehlmann@bergahorn.example.com'] }),
  knownOnce1: stay('TANNER, JOEL', '2026-10-13', '2026-10-15', '567', { mails: ['joel.tanner@example.com'] }),
  knownOnce2: stay('TANNER, JOEL', '2026-11-29', '2026-11-30', '568'),
  accountantsOwn: stay('BIERI, CLAUDIA', '2026-11-05', '2026-11-06', '569', { client: 'Rosenberg Optik AG', mails: ['c.bieri@rosenberg-optik.example.com'] }),
  accountantsFirm: stay('AESCHLIMANN, ROLAND', '2026-11-26', '2026-11-27', '570', { client: 'Rosenberg Optik AG' }),
  sharedAddress: stay('LEUENBERGER, KARL', '2026-11-10', '2026-11-12', '571', { mails: ['buero.leuenberger@example.com'] }),
  // All stays of one guest, and somebody else with the same name
  oftenAugust: stay('AEBISCHER, LENA', '2026-08-10', '2026-08-12', '572', { mails: ['lena.aebischer@example.com'] }),
  oftenOctober1: stay('AEBISCHER, LENA', '2026-10-12', '2026-10-14', '573', { mails: ['lena.aebischer@example.com'] }),
  oftenOctober2: stay('AEBISCHER, LENA', '2026-10-28', '2026-10-30', '574', { mails: ['lena.aebischer@example.com'] }),
  oftenNamesake: stay('AEBISCHER, LENA', '2026-11-05', '2026-11-06', '575', { mails: ['aebischer.l@nussbaum.example.com'] }),
  oftenNovember: stay('AEBISCHER, LENA', '2026-11-17', '2026-11-19', '576', { client: 'Booking.com' }),
  oftenDecember: stay('AEBISCHER, LENA', '2026-12-02', '2026-12-04', '577', { mails: ['lena.aebischer@example.com'] }),
  // Three rooms under one booking number
  rooms1: stay('NIEDERBERGER, TIMO', '2026-11-20', '2026-11-22', '578', { client: 'Booking.com', platformNumber: '5120099812' }),
  rooms2: stay('NIEDERBERGER, TIMO', '2026-11-20', '2026-11-22', '579', { client: 'Booking.com', platformNumber: '5120099812' }),
  rooms3: stay('STUCKI, EVELYNE', '2026-11-20', '2026-11-22', '590', { client: 'Booking.com', platformNumber: '5120099812' }),
  // One guest, several rooms, each booked with a code of its own
  codes1: stay('IMBODEN, SELINA', '2026-11-27', '2026-11-29', '591', { client: 'Booking.com', platformNumber: '6230114401', platformCode: '1X23Y4ZQ' }),
  codes2: stay('IMBODEN, SELINA', '2026-11-27', '2026-11-29', '592', { client: 'Booking.com', platformNumber: '6230114402', platformCode: '5X67Y8ZQ' }),
  codesOther: stay('IMBODEN, SELINA', '2026-09-04', '2026-09-05', '593', { client: 'Booking.com', platformNumber: '6230114403', platformCode: '7K81M2WR' }),
  // Booked for others, with the hotel itself: the code is the voucher.
  team1: stay('ZUMSTEIN, ALOIS', '2026-11-16', '2026-11-18', '594', { platformNumber: '3B64H7TX' }),
  team2: stay('ODERMATT, FLURINA', '2026-11-16', '2026-11-18', '595', { platformNumber: '8D20R5LK' }),
} satisfies Record<string, MadeUpStay>;

/** An agency books with its own address: that address says nothing about one stay. */
export const AGENCY_STAYS: MadeUpStay[] = ['ABDERHALDEN, IDA', 'BLATTER, NICO', 'CAMENZIND, EVI', 'DUBACH, JAN', 'ESCHMANN, LUZ', 'FLUECKIGER, BEN', 'GASSER, TIA'].map((guest, i) =>
  stay(guest, '2026-11-18', '2026-11-20', String(580 + i), { mails: ['buchung@wanderfalk-reisen.example.com'] }),
);
const NAMED_STAYS: MadeUpStay[] = [...Object.values<MadeUpStay>(STAYS), ...AGENCY_STAYS];

export type StayKey = keyof typeof STAYS;

// ---------------------------------------------------------------------------
// The other guests: always the same 1500 stays, 13 months, rooms 101-399
// ---------------------------------------------------------------------------

const FIRST = 'Anna Peter Maria Thomas Laura Daniel Sandra Markus Julia Martin Nicole Andreas Claudia Michael Sarah Christian Monika Stefan Eva Patrick Karin Marco Barbara Lukas Simone David Ursula Simon Katharina Alexander Sofia James Emma Paul Marie Pierre Giulia Matteo Olga Ivan'.split(' ');
const LAST = 'Müller Meier Schmid Keller Weber Huber Schneider Meyer Steiner Fischer Gerber Brunner Baumann Frei Zimmermann Moser Widmer Wyss Graf Roth Baumgartner Suter Kunz Bachmann Maurer Ammann Hofer Egli Koch Lehmann Schmidt Wagner Becker Hoffmann Schulz Smith Johnson Brown Taylor Wilson Martin Bernard Dubois Rossi Russo Ferrari Bianchi Silva Santos Garcia Lopez Nowak Kowalski Novak Jansen Berg Olsen Petrov Kaya Demir'.split(' ');
const CLIENTS = ['Booking.com', 'Expedia', 'Agoda', 'Radisson Direct', null, null, null, 'Bergwind Logistik AG', 'Muster Verlag AG'];

/** Small fixed random generator, so every run sees the same hotel. */
function generator(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const emmaText = (s: string) => s.toUpperCase().replace(/Ü/g, 'UE').replace(/Ö/g, 'OE').replace(/Ä/g, 'AE');

export function otherStays(count: number): MadeUpStay[] {
  const random = generator(20261215);
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];
  return Array.from({ length: count }, (_, i) => {
    const arrival = addDays('2025-12-01', Math.floor(random() * 380));
    return {
      id: `01910${String(i).padStart(5, '0')}`,
      guest: `${emmaText(pick(LAST))}, ${emmaText(pick(FIRST))}`,
      client: pick(CLIENTS) ?? undefined,
      arrival,
      departure: addDays(arrival, 1 + Math.floor(random() * 4)),
      room: String(101 + Math.floor(random() * 299)),
    };
  });
}

// ---------------------------------------------------------------------------
// As the database would answer
// ---------------------------------------------------------------------------

const toRow = (s: MadeUpStay): SnapshotRow => ({
  id: s.id,
  reservationId: s.id,
  arrivalDate: new Date(`${s.arrival}T00:00:00.000Z`),
  departureDate: new Date(`${s.departure}T00:00:00.000Z`),
  roomId: s.room,
  sensitiveEnc: JSON.stringify({
    mainGuestName: s.guest,
    mainClientName: s.client ?? null,
    companyName: s.company ?? null,
    groupName: s.group ?? null,
    groupId: null,
    bookingFileId: s.bookingFile ?? null,
    emmaStatus: '03',
  }),
});

/** All stays, or those that PrizeBern has stored. */
export const allStays = (others = 1500): MadeUpStay[] => [...NAMED_STAYS, ...otherStays(others)];

/** Answers the queries StoredReservationSource makes, from the made-up stays. */
export function madeUpDatabase(stays = allStays().filter((s) => !s.notStored)): SnapshotReader {
  const rows = stays.map(toRow).sort((a, b) => a.id.localeCompare(b.id));
  return {
    reservationSnapshot: {
      findFirst: async (args: Prisma.ReservationSnapshotFindFirstArgs) => {
        const s = NAMED_STAYS.find((x) => x.id === args.where?.reservationId);
        if (!s?.mails && !s?.others) return { detailEnc: null };
        const guests = [...(s.mails ?? []).map((Mail) => ({ Name: s.guest, Mail })), ...(s.others ?? []).map((Name) => ({ Name, Mail: '' }))];
        return { detailEnc: JSON.stringify({ guests }) };
      },
      findMany: async (args: Prisma.ReservationSnapshotFindManyArgs) => {
        const where = args.where as { reservationId?: { in: string[] }; arrivalDate?: { lte: Date }; departureDate?: { gte: Date } };
        const cursor = (args.cursor as { id?: string } | undefined)?.id;
        const out = rows.filter(
          (r) =>
            (!where.reservationId || where.reservationId.in.includes(r.reservationId)) &&
            (!where.arrivalDate || r.arrivalDate <= where.arrivalDate.lte) &&
            (!where.departureDate || r.departureDate >= where.departureDate.gte) &&
            (!cursor || r.id > cursor),
        );
        return args.take ? out.slice(0, args.take) : out;
      },
    },
  };
}
