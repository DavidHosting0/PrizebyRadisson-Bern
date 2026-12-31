import type { InvoiceAction, ReservationKeys, SenderReason, TicketTopic } from '../../src/puzzle/puzzel-guest-request';
import { STAYS, type StayKey } from './hotel';

/**
 * Made-up test mails for the ticket analysis and the reservation search, with
 * what a careful person would read in them and which reservation they mean
 * (hotel.ts). Every name, number and address is invented (example.com, or a
 * made-up company or mail provider under it); never put a real guest mail here, the repository is public.
 *
 * "reads" is what the AI should write down. The search is measured with it
 * (free, runs as a test) or with what the real AI wrote (run-with-ai.ts).
 */

/** What the search should bring for one reservation. */
export type Goal =
  /** Exactly this reservation, found without a person. */
  | { found: StayKey }
  /** Offered to a person, all of them; taking one alone would be a guess. */
  | { choose: StayKey[] }
  /** Nothing: there is no such reservation, or nothing to search with. */
  | 'nothing';

export type ExpectedRequest = {
  action: InvoiceAction;
  reservation: Partial<ReservationKeys>;
  goal: Goal;
  /** The guest means every stay that fits, not one. */
  allStays?: true;
  /** The sender wants to know something that stands on the invoice. */
  question?: true;
  /** For a reservation that is found: why the sender fits it, or why not (puzzel-sender-check). */
  sender?: SenderReason;
  /** Not possible with what PrizeBern has stored, only with EMMA itself (emma.ts). */
  later?: 'EMMA';
};

export type TestMail = {
  id: string;
  /** What this mail tests. */
  about: string;
  subject: string;
  from: { name: string; address: string };
  /** Who signs, where that is not the name in "from", and the company they write for. */
  signed?: { name?: string; company?: string };
  /** Oldest first; sent is hotel time, YYYY-MM-DD. by: who wrote it (default: the guest). */
  mails: { sent: string; body: string; by?: 'hotel' }[];
  topic: TicketTopic;
  requests: ExpectedRequest[];
};

const guest = (name: string, address: string) => ({ name, address: `${address}@example.com` });

export const TEST_MAILS: TestMail[] = [
  // ------------------------------------------------------------------ plain
  {
    id: 'number-without-zeros',
    about: 'Reservation number without the leading zero',
    subject: 'Rechnung',
    from: guest('Nina Hofstetter', 'nina.h'),
    mails: [{ sent: '2026-12-01', body: 'Guten Tag\n\nKönnen Sie mir bitte die Rechnung zu meiner Reservierung 190000001 noch einmal schicken?\n\nFreundliche Grüsse\nNina Hofstetter' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Nina Hofstetter', reservationNumber: '190000001' }, goal: { found: 'hofstetter' }, sender: 'name' }],
  },
  {
    id: 'name-and-dates',
    about: 'Full name with both dates, English',
    subject: 'Invoice request',
    from: guest('Gerald Whitcombe', 'g.whitcombe'),
    mails: [{ sent: '2026-12-10', body: 'Dear team,\n\nI stayed with you from 2 to 5 December 2026. Could you please email me the invoice?\n\nKind regards,\nGerald Whitcombe' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Gerald Whitcombe', arrivalDate: '2026-12-02', departureDate: '2026-12-05' },
        goal: { found: 'whitcombe' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'name-only',
    about: 'Only the name, French: found in the three months before the mail',
    subject: 'Facture',
    from: guest('Élodie Marchand', 'elodie.m'),
    mails: [{ sent: '2026-12-14', body: "Bonjour,\n\nPourriez-vous m'envoyer la facture de mon dernier séjour, s'il vous plaît ?\n\nMerci d'avance\nÉlodie Marchand" }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Élodie Marchand' }, goal: { found: 'marchand' }, sender: 'name_only' }],
  },
  {
    id: 'three-in-one-mail',
    about: 'Three reservations in one mail, each with its own guest and dates',
    subject: 'Rechnungen Projektteam',
    from: guest('Buchhaltung Nordlicht Bau AG', 'buchhaltung.nordlicht'),
    mails: [
      {
        sent: '2026-12-09',
        body: 'Guten Tag\n\nWir benötigen die Rechnungen für folgende Übernachtungen, alle auf die Nordlicht Bau AG:\n\n- Remo Odermatt, 23.11. bis 25.11.2026\n- Petra Zimmerli, 23.11. bis 26.11.2026\n- Urs Abegglen, 24.11. bis 26.11.2026\n\nBesten Dank\nBuchhaltung Nordlicht Bau AG',
      },
    ],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Remo Odermatt', arrivalDate: '2026-11-23', departureDate: '2026-11-25', companyName: 'Nordlicht Bau AG' },
        goal: { found: 'teamA' },
        sender: 'company',
      },
      {
        action: 'resend_only',
        reservation: { guestName: 'Petra Zimmerli', arrivalDate: '2026-11-23', departureDate: '2026-11-26', companyName: 'Nordlicht Bau AG' },
        goal: { found: 'teamB' },
        sender: 'company',
      },
      {
        action: 'resend_only',
        reservation: { guestName: 'Urs Abegglen', arrivalDate: '2026-11-24', departureDate: '2026-11-26', companyName: 'Nordlicht Bau AG' },
        goal: { found: 'teamC' },
        sender: 'company',
      },
    ],
  },
  {
    id: 'wrong-number-right-name',
    about: 'The number does not exist, name and dates are right',
    subject: 'Fattura soggiorno',
    from: guest('Chiara Rossetti', 'chiara.r'),
    mails: [{ sent: '2026-11-19', body: 'Buongiorno,\n\navrei bisogno della fattura del mio soggiorno dal 28 al 30 ottobre 2026, prenotazione 0177777777.\n\nGrazie\nChiara Rossetti' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Chiara Rossetti', reservationNumber: '0177777777', arrivalDate: '2026-10-28', departureDate: '2026-10-30' },
        goal: { found: 'rossetti' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'number-of-someone-else',
    about: 'The number belongs to another guest: a person has to look',
    subject: 'Facture 0190000008',
    from: guest('Hugo Delacroix', 'hugo.d'),
    mails: [{ sent: '2026-11-25', body: 'Bonjour,\n\nmerci de me renvoyer la facture, réservation 0190000008, arrivée le 3 novembre 2026.\n\nCordialement\nHugo Delacroix' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Hugo Delacroix', reservationNumber: '0190000008', arrivalDate: '2026-11-03' },
        goal: { choose: ['delacroix'] },
      },
    ],
  },
  {
    id: 'second-mail-months-later',
    about: 'The guest asks again months later: the first mail counts',
    subject: 'Rechnung Aufenthalt',
    from: guest('Sven Grünenfelder', 'sven.g'),
    mails: [
      { sent: '2026-07-08', body: 'Guten Tag\n\nBitte senden Sie mir die Rechnung meines Aufenthalts.\n\nSven Grünenfelder' },
      { sent: '2026-12-11', body: 'Guten Tag\n\nIch habe die Rechnung leider nie erhalten. Können Sie das bitte prüfen?\n\nSven Grünenfelder' },
    ],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Sven Grünenfelder' }, goal: { found: 'followUp' }, sender: 'name_only' }],
  },
  // ------------------------------------------------- letters EMMA writes differently
  {
    id: 'polish-l',
    about: 'ł in the mail, L in EMMA',
    subject: 'Faktura',
    from: guest('Paweł Wójcik', 'pawel.w'),
    mails: [{ sent: '2026-11-24', body: 'Dzień dobry,\n\nproszę o przesłanie faktury za pobyt 9–11 listopada 2026.\n\nPozdrawiam\nPaweł Wójcik' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Paweł Wójcik', arrivalDate: '2026-11-09', departureDate: '2026-11-11' }, goal: { found: 'wojcik' }, sender: 'name' },
    ],
  },
  {
    id: 'danish-o',
    about: 'ø and æ in the mail, OE and AE in EMMA',
    subject: 'Receipt for my stay',
    from: guest('Søren Kjær', 'soren.k'),
    mails: [{ sent: '2026-12-12', body: 'Hello,\n\nI need a receipt for my stay, I arrived on 7 December.\n\nBest regards\nSøren Kjær' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Søren Kjær', arrivalDate: '2026-12-07' }, goal: { found: 'kjaer' }, sender: 'name' }],
  },
  {
    id: 'turkish-i',
    about: 'ı without a dot in the mail, only the name',
    subject: 'Fatura talebi',
    from: guest('Işık Yıldız', 'isik.y'),
    mails: [{ sent: '2026-11-26', body: 'Merhaba,\n\nson konaklamamın faturasını gönderebilir misiniz?\n\nTeşekkürler\nIşık Yıldız' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Işık Yıldız' }, goal: { found: 'yildiz' }, sender: 'name_only' }],
  },
  {
    id: 'serbian-d',
    about: 'Đ in the mail, D in EMMA',
    subject: 'Invoice',
    from: guest('Miloš Đorđević', 'milos.d'),
    mails: [{ sent: '2026-12-08', body: 'Hello,\n\nplease send me the invoice, arrival was 30 November 2026.\n\nThanks\nMiloš Đorđević' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Miloš Đorđević', arrivalDate: '2026-11-30' }, goal: { found: 'dordevic' }, sender: 'name' }],
  },
  {
    id: 'apostrophe',
    about: "O'Brien in the mail, OBRIEN in EMMA",
    subject: 'Invoice November',
    from: guest("Siobhan O'Brien", 'siobhan.ob'),
    mails: [{ sent: '2026-12-02', body: "Hi there,\n\ncould you resend the invoice for my stay 12-14 November 2026?\n\nMany thanks,\nSiobhan O'Brien" }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: "Siobhan O'Brien", arrivalDate: '2026-11-12', departureDate: '2026-11-14' },
        goal: { found: 'obrien' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'name-in-several-words',
    about: '"van den Berg" in the mail, VANDENBERG in EMMA',
    subject: 'Factuur',
    from: guest('Pieter van den Berg', 'pieter.vdb'),
    mails: [{ sent: '2026-11-02', body: 'Goedendag,\n\nkunt u mij de factuur sturen van mijn verblijf, aankomst 5 oktober 2026?\n\nMet vriendelijke groet\nPieter van den Berg' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Pieter van den Berg', arrivalDate: '2026-10-05' }, goal: { found: 'vandenberg' }, sender: 'name' }],
  },
  {
    id: 'double-surname',
    about: 'Two surnames in the mail, one in EMMA',
    subject: 'Factura',
    from: guest('María García López', 'maria.gl'),
    mails: [{ sent: '2026-12-10', body: 'Buenos días:\n\nNecesito la factura de mi estancia del 27 al 29 de noviembre de 2026.\n\nUn saludo\nMaría García López' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'María García López', arrivalDate: '2026-11-27', departureDate: '2026-11-29' },
        goal: { found: 'garcia' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'umlaut',
    about: 'ü in the mail, UE in EMMA',
    subject: 'Quittung',
    from: guest('Jürg Müller', 'juerg.m'),
    mails: [{ sent: '2026-12-14', body: 'Guten Tag\n\nIch brauche noch die Quittung vom 10. auf den 11. Dezember.\n\nGruss\nJürg Müller' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Jürg Müller', arrivalDate: '2026-12-10', departureDate: '2026-12-11' }, goal: { found: 'juerg' }, sender: 'name' },
    ],
  },
  // ---------------------------------------------------- spelled differently: suggest, never take
  {
    id: 'meyer-meier',
    about: 'Meyer in the mail, MEIER in EMMA, same dates',
    subject: 'Rechnungskopie',
    from: guest('Sekretariat', 'sekretariat'),
    mails: [{ sent: '2026-12-03', body: 'Guten Tag\n\nBitte senden Sie uns die Rechnung von Frau Anna-Lena Meyer, Aufenthalt vom 18. bis 20. November 2026.\n\nFreundliche Grüsse\nSekretariat' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Anna-Lena Meyer', arrivalDate: '2026-11-18', departureDate: '2026-11-20' },
        goal: { choose: ['meier'] },
      },
    ],
  },
  {
    id: 'schmitt-schmidt',
    about: 'First and last name spelled differently, no date',
    subject: 'Rechnung für Katarina Schmitt',
    from: guest('Reisestelle', 'reisestelle'),
    mails: [{ sent: '2026-11-20', body: 'Guten Tag\n\nWir bitten um die Rechnung für den Aufenthalt von Katarina Schmitt.\n\nBesten Dank\nReisestelle' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Katarina Schmitt' }, goal: { choose: ['schmidt'] } }],
  },
  {
    id: 'typing-mistake',
    about: 'Typing mistake in the last name, with the arrival date',
    subject: 'Rechnung',
    from: guest('Empfang', 'empfang'),
    mails: [{ sent: '2026-12-14', body: 'Hallo\n\nBrauche die Rechnung von Oskar Lindeman, Anreise 4.12.2026.\n\nDanke' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Oskar Lindeman', arrivalDate: '2026-12-04' }, goal: { choose: ['lindemann'] } }],
  },
  {
    id: 'other-second-name',
    about: 'Another second first name than in EMMA',
    subject: 'Beleg',
    from: guest('Anna Sophie Tobler', 'anna.t'),
    mails: [{ sent: '2026-11-28', body: 'Guten Tag\n\nIch war vom 5. bis 7. November 2026 bei Ihnen und brauche den Beleg.\n\nAnna Sophie Tobler' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Anna Sophie Tobler', arrivalDate: '2026-11-05', departureDate: '2026-11-07' },
        goal: { choose: ['annaMaria'] },
      },
    ],
  },
  {
    id: 'nobody-by-that-name',
    about: 'The guest was never here: nothing may be offered as if it fitted',
    subject: 'Invoice missing',
    from: guest('Oliver Hartwigsen', 'oliver.h'),
    mails: [{ sent: '2026-12-10', body: 'Hello,\n\nI am still missing the invoice for my stay from 24 to 26 November 2026.\n\nOliver Hartwigsen' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Oliver Hartwigsen', arrivalDate: '2026-11-24', departureDate: '2026-11-26' }, goal: 'nothing' },
    ],
  },
  // ------------------------------------------------------------------ companies
  {
    id: 'company-with-dates',
    about: 'Only the company and the dates; EMMA has the company as the client',
    subject: 'Rechnung Alpenkran Montage',
    from: guest('Alpenkran Montage GmbH', 'office.alpenkran'),
    mails: [{ sent: '2026-12-01', body: 'Sehr geehrte Damen und Herren\n\nBitte senden Sie uns die Rechnung für die Übernachtung unseres Monteurs vom 11. bis 13. November 2026.\n\nAlpenkran Montage GmbH' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { companyName: 'Alpenkran Montage GmbH', arrivalDate: '2026-11-11', departureDate: '2026-11-13' },
        goal: { choose: ['alpenkran'] },
      },
    ],
  },
  {
    id: 'company-only',
    about: 'Only the company, no date and no guest',
    subject: 'Rechnungskopie',
    from: guest('Seeblick Treuhand AG', 'info.seeblick'),
    mails: [{ sent: '2026-11-17', body: 'Guten Tag\n\nUns fehlt die Rechnung für eine Übernachtung auf die Firma Seeblick Treuhand AG. Können Sie diese bitte nochmals senden?\n\nFreundliche Grüsse' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { companyName: 'Seeblick Treuhand AG' }, goal: { choose: ['seeblick'] } }],
  },
  {
    id: 'group-name',
    about: 'The name of the group',
    subject: 'Abrechnung Kammerchor',
    from: guest('Kammerchor Birkenau', 'kasse.chor'),
    mails: [{ sent: '2026-11-22', body: 'Guten Tag\n\nFür unsere Vereinskasse brauchen wir die Rechnung vom 6. bis 8. November 2026, gebucht als Kammerchor Birkenau.\n\nHerzliche Grüsse' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { companyName: 'Kammerchor Birkenau', arrivalDate: '2026-11-06', departureDate: '2026-11-08' },
        goal: { choose: ['choir'] },
      },
    ],
  },
  {
    id: 'company-decides-between-two',
    about: 'Same guest twice, once private and once for the company named in the mail',
    subject: 'Rechnung Quellwerk Software AG',
    from: guest('Jonas Rieder', 'jonas.r'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nBitte schicken Sie mir die Rechnung meines Aufenthalts für die Quellwerk Software AG.\n\nJonas Rieder' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Jonas Rieder', companyName: 'Quellwerk Software AG' }, goal: { found: 'companyStay' }, sender: 'company' }],
  },
  // -------------------------------------------------------- several that could be meant
  {
    id: 'regular-guest',
    about: 'Three stays in three months, no date: a person chooses',
    subject: 'Rechnung',
    from: guest('Stefan Baumgartner', 'stefan.b'),
    mails: [{ sent: '2026-12-13', body: 'Guten Tag\n\nKönnen Sie mir bitte die Rechnung schicken?\n\nStefan Baumgartner' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Stefan Baumgartner' }, goal: { choose: ['regular1', 'regular2', 'regular3'] } }],
  },
  {
    id: 'all-invoices-of-two-months',
    about: 'One guest wants all invoices of two months: every stay in them is offered, also one of a namesake',
    subject: 'Rechnungen Oktober und November',
    from: guest('Lena Aebischer', 'lena.aebischer'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nIch war im Oktober und November mehrmals bei Ihnen. Können Sie mir bitte alle meine Rechnungen aus diesen zwei Monaten schicken?\n\nFreundliche Grüsse\nLena Aebischer' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Lena Aebischer', guestEmail: 'lena.aebischer@example.com', periodFrom: '2026-10-01', periodTo: '2026-11-30' },
        allStays: true,
        goal: { choose: ['oftenOctober1', 'oftenOctober2', 'oftenNamesake', 'oftenNovember'] },
      },
    ],
  },
  {
    id: 'all-invoices-exact-days',
    about: 'The same in English, the period with exact days and a new address for all of them',
    subject: 'All invoices',
    from: guest('Lena Aebischer', 'lena.aebischer'),
    mails: [{ sent: '2026-12-08', body: 'Hello,\n\nfor my tax return I need all my invoices from 1 October to 30 November 2026, please. Could you put my company on them: Beispiel Consulting GmbH, Musterweg 4, 3011 Bern.\n\nBest regards\nLena Aebischer' }],
    topic: 'invoice',
    requests: [
      {
        action: 'correct_and_reissue',
        reservation: { guestName: 'Lena Aebischer', guestEmail: 'lena.aebischer@example.com', periodFrom: '2026-10-01', periodTo: '2026-11-30' },
        allStays: true,
        goal: { choose: ['oftenOctober1', 'oftenOctober2', 'oftenNamesake', 'oftenNovember'] },
      },
    ],
  },
  {
    id: 'all-invoices-no-period',
    about: 'All invoices without a period: the year before the mail',
    subject: 'Meine Rechnungen',
    from: guest('Lena Aebischer', 'lena.aebischer'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nBitte schicken Sie mir sämtliche Rechnungen meiner Aufenthalte bei Ihnen.\n\nLena Aebischer' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Lena Aebischer', guestEmail: 'lena.aebischer@example.com' },
        allStays: true,
        goal: { choose: ['oftenAugust', 'oftenOctober1', 'oftenOctober2', 'oftenNamesake', 'oftenNovember', 'oftenDecember'] },
      },
    ],
  },
  {
    id: 'three-rooms-one-booking',
    about: 'The invoices of all rooms of one Booking.com number, one of them under another name',
    subject: 'Rechnungen Buchung 5120099812',
    from: guest('Timo Niederberger', 'timo.n'),
    mails: [{ sent: '2026-12-01', body: 'Guten Tag\n\nWir hatten drei Zimmer unter der Booking.com-Nummer 5120099812. Bitte senden Sie mir die Rechnungen für alle Zimmer.\n\nTimo Niederberger' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Timo Niederberger', bookingReference: '5120099812', bookingPlatform: 'Booking.com' },
        allStays: true,
        goal: { choose: ['rooms1', 'rooms2', 'rooms3'] },
        later: 'EMMA',
      },
    ],
  },
  {
    id: 'same-last-name',
    about: 'Two guests with the same last name and dates: the first name decides',
    subject: 'Rechnung Zimmer Frei',
    from: guest('Urs Frei', 'urs.f'),
    mails: [{ sent: '2026-12-09', body: 'Guten Tag\n\nBitte die Rechnung für mein Zimmer, 28. bis 30. November 2026.\n\nUrs Frei' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Urs Frei', arrivalDate: '2026-11-28', departureDate: '2026-11-30' }, goal: { found: 'freiUrs' }, sender: 'name' }],
  },
  {
    id: 'two-rooms',
    about: 'Two rooms in the same name for the same nights',
    subject: 'Fattura',
    from: guest('Fabio Langenegger', 'fabio.l'),
    mails: [{ sent: '2026-12-14', body: 'Guten Tag\n\nIch war vom 5. bis 7. Dezember 2026 bei Ihnen und bräuchte die Rechnung.\n\nFabio Langenegger' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Fabio Langenegger', arrivalDate: '2026-12-05', departureDate: '2026-12-07' },
        goal: { choose: ['twoRooms1', 'twoRooms2'] },
      },
    ],
  },
  {
    id: 'last-name-only',
    about: 'Only a last name and "last week"',
    subject: 'Rechnung Brunnschweiler',
    from: guest('Assistenz', 'assistenz'),
    mails: [{ sent: '2026-12-15', body: 'Guten Tag\n\nHerr Brunnschweiler war letzte Woche bei Ihnen. Bitte senden Sie uns seine Rechnung.\n\nBesten Dank' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Herr Brunnschweiler', periodFrom: '2026-12-07', periodTo: '2026-12-13', datesText: 'letzte Woche' },
        goal: { choose: ['brunnschweiler'] },
      },
    ],
  },
  // ------------------------------------------------------ dates, room, period, other guests
  {
    id: 'one-day-off',
    about: 'The arrival date is one day off',
    subject: 'Fattura',
    from: guest('Luca Cattaneo', 'luca.c'),
    mails: [{ sent: '2026-12-01', body: 'Buongiorno,\n\nmi serve la fattura, sono arrivato il 14 novembre 2026.\n\nSaluti\nLuca Cattaneo' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Luca Cattaneo', arrivalDate: '2026-11-14' }, goal: { found: 'offByOne' }, sender: 'name' }],
  },
  {
    id: 'day-and-month-swapped',
    about: '12/11 read as 11 December: the name is right, the date is not',
    subject: 'Invoice for my stay 11/12/2026',
    from: guest('Emily Hargreaves', 'emily.h'),
    mails: [{ sent: '2026-12-14', body: 'Hi,\n\nplease send the invoice for my stay, check-in 11/12/2026.\n\nEmily Hargreaves' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Emily Hargreaves', arrivalDate: '2026-12-11' }, goal: { choose: ['swapped'] } }],
  },
  {
    id: 'room-and-date',
    about: 'Lost item: only the room and the night',
    subject: 'Ladegerät vergessen',
    from: guest('N. S.', 'ns.reisen'),
    mails: [{ sent: '2026-12-11', body: 'Hallo\n\nIch habe in Zimmer 532 mein Ladegerät liegen lassen (Nacht vom 9. auf den 10. Dezember 2026). Haben Sie es gefunden?\n\nDanke' }],
    topic: 'lost_and_found',
    requests: [
      { action: 'lost_item', reservation: { roomNumber: '532', arrivalDate: '2026-12-09', departureDate: '2026-12-10' }, goal: { found: 'roomOnly' }, sender: 'stranger' },
    ],
  },
  {
    id: 'in-october',
    about: 'Full name and "in October"',
    subject: 'Spesenabrechnung',
    from: guest('Moritz Engelhardt', 'moritz.e'),
    mails: [{ sent: '2026-12-09', body: 'Guten Tag\n\nFür meine Spesen brauche ich die Rechnung von meinem Aufenthalt im Oktober.\n\nMoritz Engelhardt' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Moritz Engelhardt', periodFrom: '2026-10-01', periodTo: '2026-10-31', datesText: 'im Oktober' },
        goal: { found: 'october' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'booked-by-husband',
    about: 'The booking is in the name of the other guest',
    subject: 'Beschwerde Zimmer',
    from: guest('Lea Kellenberger', 'lea.k'),
    mails: [
      {
        sent: '2026-11-25',
        body: 'Guten Tag\n\nMein Mann Tom Kellenberger und ich waren vom 21. bis 23. November 2026 bei Ihnen. Die Heizung ging beide Nächte nicht. Das ist sehr enttäuschend.\n\nLea Kellenberger',
      },
    ],
    topic: 'complaint',
    requests: [
      {
        action: 'complaint',
        reservation: { guestName: 'Lea Kellenberger', otherGuestNames: 'Tom Kellenberger', arrivalDate: '2026-11-21', departureDate: '2026-11-23' },
        goal: { found: 'bookedByHusband' },
        sender: 'last_name',
      },
    ],
  },
  {
    id: 'assistant-writes',
    about: 'An assistant writes for the guest and wants another address on the invoice',
    subject: 'Rechnungsadresse ändern',
    from: guest('Brigitte Aeschlimann', 'b.aeschlimann'),
    mails: [
      {
        sent: '2026-12-08',
        body: 'Guten Tag\n\nBitte stellen Sie die Rechnung von Herrn Rolf Steinegger (Anreise 1. Dezember 2026) auf die Hochufer Immobilien AG, Uferweg 9, 3000 Bern aus.\n\nFreundliche Grüsse\nBrigitte Aeschlimann, Assistenz',
      },
    ],
    topic: 'invoice',
    requests: [
      {
        action: 'correct_and_reissue',
        reservation: { guestName: 'Rolf Steinegger', arrivalDate: '2026-12-01', companyName: 'Hochufer Immobilien AG' },
        goal: { found: 'boss' },
        sender: 'company',
      },
    ],
  },
  {
    id: 'still-in-house',
    about: 'Complaint while the guest is still here',
    subject: 'Noise',
    from: guest('Sara Pellegrini', 'sara.p'),
    mails: [{ sent: '2026-12-15', body: 'Hello,\n\nI am in room 536 and it has been extremely loud every night since I arrived. Please do something.\n\nSara Pellegrini' }],
    topic: 'complaint',
    requests: [{ action: 'complaint', reservation: { guestName: 'Sara Pellegrini', roomNumber: '536' }, goal: { found: 'inHouse' }, sender: 'name' }],
  },
  {
    id: 'older-stay',
    about: 'Stay seven months ago, only the name: offered, not taken',
    subject: 'Rechnung für die Steuererklärung',
    from: guest('Alain Zurbrügg', 'alain.z'),
    mails: [{ sent: '2026-12-14', body: 'Guten Tag\n\nFür die Steuern brauche ich noch die Rechnung von meinem Aufenthalt in diesem Jahr.\n\nAlain Zurbrügg' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Alain Zurbrügg' }, goal: { choose: ['sevenMonths'] } }],
  },
  {
    id: 'agency-two-guests',
    about: 'Travel agency with two guests, one date is wrong by days',
    subject: 'Rechnungen Fernweh Reisen',
    from: guest('Fernweh Reisen GmbH', 'fernweh'),
    mails: [
      {
        sent: '2026-12-15',
        body: 'Guten Tag\n\nBitte senden Sie uns die Rechnungen für:\n1) Aino Lehtinen, Anreise 6. Dezember 2026\n2) Eero Korhonen, Anreise 1. Dezember 2026\n\nFernweh Reisen GmbH',
      },
    ],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Aino Lehtinen', arrivalDate: '2026-12-06', companyName: 'Fernweh Reisen GmbH' },
        goal: { found: 'agency1' },
        sender: 'company',
      },
      {
        action: 'resend_only',
        reservation: { guestName: 'Eero Korhonen', arrivalDate: '2026-12-01', companyName: 'Fernweh Reisen GmbH' },
        goal: { choose: ['agency2'] },
      },
    ],
  },
  // ------------------------------------------------------------ who may get the invoice
  {
    id: 'same-name-other-address',
    about: 'Same name as a guest, no date, and the reservation has another address: maybe not the guest',
    subject: 'Rechnung',
    from: guest('Daniela Rothenfluh', 'd.rothenfluh77'),
    mails: [{ sent: '2026-12-10', body: 'Guten Tag\n\nBitte senden Sie mir die Rechnung meines Aufenthalts.\n\nDaniela Rothenfluh' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestName: 'Daniela Rothenfluh' }, goal: { found: 'namesake' }, sender: 'other_email' }],
  },
  {
    id: 'platform-address-on-file',
    about: 'The reservation only has the address of the booking platform: says nothing about the sender',
    subject: 'Invoice',
    from: guest('Nils Bosshardt', 'nils.b'),
    mails: [{ sent: '2026-12-10', body: 'Hello,\n\ncould you send me the invoice for my stay from 26 to 28 November 2026?\n\nNils Bosshardt' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Nils Bosshardt', arrivalDate: '2026-11-26', departureDate: '2026-11-28' },
        goal: { found: 'relayMail' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'colleague-of-the-guest',
    about: 'Someone else with an address of the same company',
    subject: 'Rechnung Hotel',
    from: { name: 'Einkauf', address: 'einkauf@steinbock-druck.example.com' },
    mails: [{ sent: '2026-12-10', body: 'Guten Tag\n\nBitte senden Sie uns die Rechnung für Marlene Tschudin, 2. bis 4. Dezember 2026.\n\nFreundliche Grüsse\nEinkauf' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Marlene Tschudin', arrivalDate: '2026-12-02', departureDate: '2026-12-04' },
        goal: { found: 'colleague' },
        sender: 'colleague',
      },
    ],
  },
  {
    id: 'second-guest-writes',
    about: 'The other guest of the room writes, with another last name',
    subject: 'Facture',
    from: guest('Rahel Indergand', 'rahel.i'),
    mails: [{ sent: '2026-11-20', body: 'Guten Tag\n\nIch war mit Pascal Zellweger vom 13. bis 15. November 2026 bei Ihnen. Können Sie mir die Rechnung senden?\n\nRahel Indergand' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Pascal Zellweger', otherGuestNames: 'Rahel Indergand', arrivalDate: '2026-11-13', departureDate: '2026-11-15' },
        goal: { found: 'travelsTogether' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'forwarded-by-the-hotel',
    about: 'A colleague of the hotel forwards the wish of a guest',
    subject: 'WG: Rechnung Studhalter',
    from: { name: 'Front Office', address: 'front.office@radissonhotels.com' },
    mails: [{ sent: '2026-12-10', body: 'Hallo zusammen\n\nHerr Ivo Studhalter (Anreise 6. Dezember 2026) braucht seine Rechnung noch einmal.\n\nDanke und Gruss' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Ivo Studhalter', arrivalDate: '2026-12-06' },
        goal: { found: 'forwarded' },
        sender: 'hotel',
      },
    ],
  },
  {
    id: 'another-company-asks',
    about: 'A company that has nothing to do with the reservation wants the invoice of a guest',
    subject: 'Rechnungskopie',
    from: { name: 'Oliver Zgraggen', address: 'o.zgraggen@rheintal-elektro.example.com' },
    signed: { company: 'Rheintal Elektro GmbH' },
    mails: [
      {
        sent: '2026-12-10',
        body: 'Guten Tag\n\nBitte senden Sie mir die Rechnung von Silvia Hugentobler, Aufenthalt 30. November bis 2. Dezember 2026.\n\nOliver Zgraggen\nRheintal Elektro GmbH',
      },
    ],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestName: 'Silvia Hugentobler', arrivalDate: '2026-11-30', departureDate: '2026-12-02' },
        goal: { found: 'competitor' },
        sender: 'stranger',
      },
    ],
  },
  // ------------------------------------------------------------ numbers and other topics
  {
    id: 'charged-twice',
    about: 'Refund with a booking number that is on the reservation',
    subject: 'Double charge',
    from: guest('Accounts', 'accounts.jn'),
    mails: [{ sent: '2026-12-10', body: 'Hello,\n\nwe were charged twice for booking TRV 5582034. Please refund one of the payments.\n\nRegards' }],
    topic: 'refund',
    requests: [{ action: 'payment_refund', reservation: { bookingReference: 'TRV 5582034' }, goal: { found: 'doubleCharge' }, sender: 'stranger' }],
  },
  {
    id: 'which-card-was-charged',
    about: 'A booking portal asks which card was charged: the invoice answers that. Its own ticket number is no booking number',
    subject: '[Ticket#5550012345] Buchung 7340055128 / Abreise 26.11.2026',
    from: { name: 'Musterportal Abrechnung', address: 'abrechnung@musterportal.example.com' },
    signed: { name: 'Petra Vorlage', company: 'Musterportal GmbH' },
    mails: [
      {
        sent: '2026-12-10',
        body: 'Sehr geehrte Damen und Herren,\n\nkönnten Sie uns bitte sagen, ob Sie die Kreditkarte des Gastes oder eine Kreditkarte von Musterportal belastet haben? Wir möchten den Vorgang prüfen.\n\nMit freundlichen Grüssen\nPetra Vorlage\nMusterportal GmbH, Abrechnung',
      },
    ],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        question: true,
        reservation: { bookingReference: '7340055128', bookingPlatform: 'Musterportal', departureDate: '2026-11-26' },
        goal: { found: 'portalCard' },
        sender: 'company',
        later: 'EMMA',
      },
    ],
  },
  {
    id: 'disputed-charge-which-card',
    about: 'Asks which card was charged too, but disputes a charge and wants money back: no invoice settles that',
    subject: 'Two charges on my statement',
    from: guest('Harriet Blenkinsop', 'h.blenkinsop'),
    mails: [
      {
        sent: '2026-12-09',
        body: 'Hello,\n\nmy statement shows two charges from your hotel for my stay from 28 to 30 November 2026. Which card did you charge? I only agreed to one payment, please refund the other one.\n\nKind regards,\nHarriet Blenkinsop',
      },
    ],
    topic: 'refund',
    requests: [
      {
        action: 'payment_refund',
        reservation: { guestName: 'Harriet Blenkinsop', arrivalDate: '2026-11-28', departureDate: '2026-11-30' },
        goal: { found: 'disputedCharge' },
        sender: 'name',
      },
    ],
  },
  {
    id: 'complaint-and-invoice',
    about: 'Complains and wants the invoice of the same stay: two entries for one reservation',
    subject: 'Aufenthalt Anfang Dezember',
    from: guest('Regula Zwahlen', 'regula.zwahlen'),
    mails: [
      {
        sent: '2026-12-09',
        body: 'Guten Tag\n\nIch war vom 1. bis 3. Dezember 2026 bei Ihnen. Der Lift war beide Tage defekt, das war mühsam. Bitte senden Sie mir ausserdem noch die Rechnung.\n\nFreundliche Grüsse\nRegula Zwahlen',
      },
    ],
    topic: 'invoice',
    requests: (['complaint', 'resend_only'] as const).map((action) => ({
      action,
      reservation: { guestName: 'Regula Zwahlen', arrivalDate: '2026-12-01', departureDate: '2026-12-03' },
      goal: { found: 'brokenLift' as const },
      sender: 'name' as const,
    })),
  },
  {
    id: 'platform-number-only',
    about: 'Only a Booking.com number that is not on the stored reservation',
    subject: 'Invoice booking 4417.882.310',
    from: guest('Guest', 'guest.4417'),
    mails: [{ sent: '2026-12-01', body: 'Dear Sir or Madam,\n\nplease send the invoice for Booking.com reservation 4417882310.\n\nThank you' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { bookingReference: '4417882310', bookingPlatform: 'Booking.com' },
        goal: { found: 'otaNumber' },
        sender: 'stranger',
        later: 'EMMA',
      },
    ],
  },
  {
    id: 'one-invoice-for-several-codes',
    about: 'One invoice for several rooms, each named only by a code; EMMA shows the codes on the single reservation and has one of them not at all',
    subject: 'Invoice for our booking',
    from: guest('Selina Imboden', 'selina.imboden'),
    mails: [
      {
        sent: '2026-12-02',
        body: 'Hello,\n\ncould you please send me one invoice for the whole booking? The confirmation codes are:\n\n1X23Y4ZQ\n5X67Y8ZQ\n9T45P6NV\n\nKind regards\nSelina Imboden',
      },
    ],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { bookingReference: '1X23Y4ZQ' }, goal: { found: 'codes1' }, sender: 'name', later: 'EMMA' },
      // The analysis may take such a code for the hotel's own number.
      { action: 'resend_only', reservation: { reservationNumber: '5X67Y8ZQ' }, goal: { found: 'codes2' }, sender: 'name', later: 'EMMA' },
      { action: 'resend_only', reservation: { reservationNumber: '9T45P6NV' }, goal: 'nothing' },
    ],
  },
  {
    id: 'booking-codes-of-others',
    about: 'Somebody writes for a whole team and names only the codes',
    subject: 'Invoice for our team',
    from: guest('Noemi Kalbermatten', 'noemi.kalbermatten'),
    mails: [
      {
        sent: '2026-11-20',
        body: 'Hello,\n\nwe need one invoice for our team. The confirmation codes are:\n\n3B64H7TX\n8D20R5LK\n\nKind regards\nNoemi Kalbermatten',
      },
    ],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { bookingReference: '3B64H7TX' }, goal: { found: 'team1' }, sender: 'code', later: 'EMMA' },
      { action: 'resend_only', reservation: { bookingReference: '8D20R5LK' }, goal: { found: 'team2' }, sender: 'code', later: 'EMMA' },
    ],
  },
  {
    id: 'invoice-number-only',
    about: 'Only the invoice number',
    subject: 'Rechnung 880412',
    from: guest('Kreditoren', 'kreditoren'),
    mails: [{ sent: '2026-11-30', body: 'Guten Tag\n\nZu Ihrer Rechnung 880412 fehlt uns die MwSt.-Nummer. Bitte senden Sie uns eine korrigierte Rechnung.\n\nKreditorenbuchhaltung' }],
    topic: 'invoice',
    requests: [{ action: 'correct_and_reissue', reservation: { invoiceNumber: '880412' }, goal: { found: 'invoiceOnly' }, sender: 'stranger', later: 'EMMA' }],
  },
  {
    id: 'future-stay',
    about: 'Cancellation of a stay that is still to come: not stored yet',
    subject: 'Stornierung',
    from: guest('Bettina Schwarzenbach', 'bettina.s'),
    mails: [{ sent: '2026-12-14', body: 'Guten Tag\n\nIch muss meine Reservierung vom 20. bis 22. Januar 2027 leider stornieren.\n\nBettina Schwarzenbach' }],
    topic: 'cancellation',
    requests: [
      {
        action: 'cancellation',
        reservation: { guestName: 'Bettina Schwarzenbach', arrivalDate: '2027-01-20', departureDate: '2027-01-22' },
        // The sync stores a reservation only from its arrival on.
        goal: { found: 'future' },
        sender: 'name',
        later: 'EMMA',
      },
    ],
  },
  {
    id: 'email-address-only',
    about: 'No name anywhere, only the sender address',
    subject: 'Rechnung letzter Aufenthalt',
    from: guest('', 'mirjam.fankhauser'),
    mails: [{ sent: '2026-12-10', body: 'Guten Tag\n\nBitte senden Sie mir die Rechnung meines letzten Aufenthalts an diese Adresse.\n\nDanke und Gruss' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestEmail: 'mirjam.fankhauser@example.com' }, goal: { found: 'emailOnly' }, sender: 'email' },
    ],
  },
  // ------------------------------------------ mail addresses and other guests
  {
    id: 'address-and-dates',
    about: 'Dates but no name; the reservation has the sender address',
    subject: 'Rechnung',
    from: guest('', 'leo.zgraggen'),
    mails: [{ sent: '2026-12-08', body: 'Hallo\n\nich war vom 19. bis 21. November 2026 bei euch, könnt ihr mir die Rechnung schicken?\n\nDanke' }],
    topic: 'invoice',
    requests: [
      {
        action: 'resend_only',
        reservation: { guestEmail: 'leo.zgraggen@example.com', arrivalDate: '2026-11-19', departureDate: '2026-11-21' },
        goal: { found: 'addressDates' },
        sender: 'email',
      },
    ],
  },
  {
    id: 'address-with-two-stays',
    about: 'Only the sender address, and that guest was here twice',
    subject: 'Rechnung',
    from: guest('', 'tim.oberholzer'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nKönnen Sie mir die Rechnung für meinen Aufenthalt senden?\n\nGruss' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestEmail: 'tim.oberholzer@example.com' }, goal: { choose: ['addressTwice1', 'addressTwice2'] } }],
  },
  {
    id: 'address-of-someone-else',
    about: 'Somebody asks for the invoice of another address: only a person may decide',
    subject: 'Rechnung',
    from: guest('Assistenz', 'assistenz.sf'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nBitte senden Sie uns die Rechnung zur Buchung, die auf svenja.felder@example.com läuft.\n\nDanke' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestEmail: 'svenja.felder@example.com' }, goal: { choose: ['addressInText'] } }],
  },
  {
    id: 'address-but-other-name',
    about: 'The address is on a reservation, but the mail names another guest',
    subject: 'Rechnung',
    from: guest('Yvonne Marthaler', 'buero.leuenberger'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nBitte senden Sie mir die Rechnung für meinen Aufenthalt.\n\nYvonne Marthaler' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Yvonne Marthaler', guestEmail: 'buero.leuenberger@example.com' }, goal: { choose: ['sharedAddress'] }, later: 'EMMA' },
    ],
  },
  {
    id: 'agency-address',
    about: 'An agency that booked many rooms with its address: no use to offer all of them',
    subject: 'Rechnung',
    from: { name: 'Wanderfalk Reisen', address: 'buchung@wanderfalk-reisen.example.com' },
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nUns fehlt noch eine Rechnung zu einer unserer Buchungen.\n\nWanderfalk Reisen' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { guestEmail: 'buchung@wanderfalk-reisen.example.com' }, goal: 'nothing' }],
  },
  {
    id: 'other-guest-with-number',
    about: 'The other guest of the room writes with the number; the reservation is under another name',
    subject: 'Rechnung',
    from: guest('Lia Sonderegger', 'lia.s'),
    mails: [{ sent: '2026-12-10', body: `Guten Tag\n\nIch brauche die Rechnung zu Reservierung ${STAYS.otherWithNumber.id}.\n\nLia Sonderegger` }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Lia Sonderegger', reservationNumber: STAYS.otherWithNumber.id }, goal: { found: 'otherWithNumber' }, sender: 'name' },
    ],
  },
  {
    id: 'same-name-address-decides',
    about: 'Two guests with the same name; the address is on one of the reservations',
    subject: 'Rechnung',
    from: guest('Sara Bühlmann', 'sara.buehlmann'),
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nBitte schicken Sie mir die Rechnung zu meinem Aufenthalt.\n\nSara Bühlmann' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Sara Bühlmann', guestEmail: 'sara.buehlmann@example.com' }, goal: { found: 'twinA' }, sender: 'email' },
    ],
  },
  {
    id: 'address-known-once',
    about: 'A guest who came twice, with the address on the older stay only: the newer one may be meant',
    subject: 'Rechnung',
    from: guest('Joel Tanner', 'joel.tanner'),
    mails: [{ sent: '2026-12-08', body: 'Hallo\n\nkönnen Sie mir bitte die Rechnung schicken?\n\nJoel Tanner' }],
    topic: 'invoice',
    requests: [
      { action: 'resend_only', reservation: { guestName: 'Joel Tanner', guestEmail: 'joel.tanner@example.com' }, goal: { choose: ['knownOnce1', 'knownOnce2'] } },
    ],
  },
  {
    id: 'accountant-with-own-stay',
    about: 'The accountant stayed here too, but asks for the stays of the company',
    subject: 'Rechnung Rosenberg Optik AG',
    from: { name: 'Claudia Bieri', address: 'c.bieri@rosenberg-optik.example.com' },
    signed: { name: 'Claudia Bieri', company: 'Rosenberg Optik AG' },
    mails: [{ sent: '2026-12-08', body: 'Guten Tag\n\nUns fehlt die Rechnung zum letzten Aufenthalt unseres Mitarbeiters.\n\nClaudia Bieri\nRosenberg Optik AG' }],
    topic: 'invoice',
    requests: [{ action: 'resend_only', reservation: { companyName: 'Rosenberg Optik AG' }, goal: { choose: ['accountantsFirm', 'accountantsOwn'] } }],
  },
  {
    id: 'parking-question',
    about: 'General question without any reservation',
    subject: 'Parkplatz',
    from: guest('Dominik Rütimann', 'dominik.r'),
    mails: [{ sent: '2026-12-10', body: 'Guten Tag\n\nHaben Sie Parkplätze für Elektroautos und was kosten sie?\n\nDanke' }],
    topic: 'information',
    requests: [{ action: 'general_question', reservation: {}, goal: 'nothing' }],
  },
  {
    id: 'agency-reconfirmation',
    about: 'An agency wants a coming reservation confirmed, sent automatically: forwarded, nothing to search',
    subject: 'Reminder: hotel reconfirmation wxyz12ab',
    from: { name: 'Reconfirmation Team', address: 'reconfirmation@sample-travel.example.com' },
    mails: [
      {
        sent: '2026-12-14',
        body: 'Dear Reservations Team,\n\nWe kindly remind you of the reconfirmation request we sent for the reservation below. Please confirm in writing that all details are recorded correctly in your system.\n\nPNR\twxyz12ab\nGuest Name\tTestgast Muster\nCheck-in\t15 Feb 2027\nCheck-out\t17 Feb 2027 (2 nights)\nRoom Type\tDesign Room\nBoard\tRoom Only (RO)\nBooked via\tSample Portal\n\nPlease send us:\n1. That the reservation is active\n2. Your own confirmation number\n3. The payment status and the payment method\n4. Any arrival information the guest should know\n\nIf there are local taxes or deposits to be paid at the hotel, please state them separately.\n\nThis email was generated and sent by our automated reconfirmation team.',
      },
    ],
    topic: 'reconfirmation',
    requests: [],
  },
  {
    id: 'newsletter',
    about: 'Advertising: nothing to search',
    subject: 'Boost your hotel revenue by 40%',
    from: guest('Revenue Boosters', 'newsletter'),
    mails: [{ sent: '2026-12-10', body: 'Dear hotelier,\n\nour platform increases your direct bookings by 40%. Book a free demo today!\n\nUnsubscribe' }],
    topic: 'advertising',
    requests: [],
  },
];
