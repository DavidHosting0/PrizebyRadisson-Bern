import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyReservation, type ReservationKeys, type SearchStepKind } from './puzzel-guest-request';
import type { ReservationCandidate, ReservationContacts } from './puzzel-reservation-match';
import { checkSender, newestSender, type MailSender } from './puzzel-sender-check';

// All names and addresses below are made up.

const stay = (over: Partial<ReservationCandidate> = {}): ReservationCandidate => ({
  reservationId: '0100000001',
  label: 'x',
  guestNames: ['BEISPIEL, MIA'],
  companyNames: [],
  arrivalDate: '2026-11-10',
  departureDate: '2026-11-12',
  roomNumber: '410',
  references: [],
  ...over,
});

type Case = {
  address?: string;
  name?: string | null;
  signedName?: string | null;
  signedCompany?: string | null;
  codes?: string[];
  match?: Partial<ReservationCandidate>;
  contacts?: Partial<ReservationContacts>;
  via?: SearchStepKind;
  reservation?: Partial<ReservationKeys>;
};

function check(c: Case): string {
  const sender: MailSender = { address: c.address ?? 'someone@gmail.com', name: c.name ?? null, signedName: c.signedName ?? null, signedCompany: c.signedCompany ?? null, codes: c.codes ?? [] };
  const r = checkSender({
    sender,
    request: { reservation: { ...emptyReservation(), ...c.reservation } },
    match: stay(c.match),
    via: c.via ?? 'guestArrival',
    contacts: { names: [], mails: [], ...c.contacts },
  });
  return `${r?.fits ? 'fits' : 'no'}:${r?.reason}`;
}

test('sender: their address is on the reservation, or a colleague has one there', () => {
  assert.equal(check({ address: 'mia@gmail.com', contacts: { mails: [' Mia@Gmail.com '] } }), 'fits:email');
  assert.equal(check({ address: 'office@nordlicht.example', contacts: { mails: ['mia@nordlicht.example'] } }), 'fits:colleague');
  // The same mail provider is no company.
  assert.equal(check({ address: 'other@gmail.com', contacts: { mails: ['mia@gmail.com'] } }), 'fits:stranger');
  assert.equal(check({ address: 'other@bluewin.ch', contacts: { mails: ['mia@bluewin.ch'] } }), 'fits:stranger');
  // Two guests with an address from the booking platform have nothing to do with each other.
  assert.equal(check({ address: 'a.111@guest.booking.com', contacts: { mails: ['b.222@guest.booking.com'] } }), 'fits:stranger');
  assert.equal(check({ address: 'front.office@radissonhotels.com' }), 'fits:hotel');
  assert.equal(check({ address: 'front.office@radissonhotels.com.example' }), 'fits:stranger');
});

test('sender: they write for the company on the reservation', () => {
  const match = { guestNames: ['BEISPIEL, MIA', 'Nordlicht Bau AG'], companyNames: ['Nordlicht Bau AG'] };
  assert.equal(check({ match, signedCompany: 'Nordlicht Bau' }), 'fits:company');
  assert.equal(check({ match, name: 'Buchhaltung Nordlicht Bau AG' }), 'fits:company');
  assert.equal(check({ match, address: 'rechnung@nordlicht-bau.example' }), 'fits:company');
  assert.equal(check({ match, address: 'rechnung@nordlichtbau.example' }), 'fits:company');
  assert.equal(check({ match, address: 'rechnung@mail.nordlicht.example' }), 'fits:company');
  assert.equal(check({ match, address: 'info@nordlicht-reisen.example' }), 'fits:stranger');
  assert.equal(check({ match, address: 'info@suedwind.example', signedCompany: 'Südwind AG' }), 'fits:stranger');
  // A booking platform in the client field is nobody's employer.
  const platform = { guestNames: ['BEISPIEL, MIA', 'Booking.com'], companyNames: ['Booking.com'] };
  assert.equal(check({ match: platform, address: 'noreply@booking.com' }), 'fits:stranger');
  assert.equal(check({ match: platform, signedCompany: 'Booking.com' }), 'fits:stranger');
  // The guest as their own client is a person, not a company.
  assert.equal(check({ match: { guestNames: ['BEISPIEL, MIA', 'BEISPIEL, MIA'], companyNames: ['BEISPIEL, MIA'] }, address: 'info@beispiel.example' }), 'fits:stranger');
});

test('sender: the name counts when the mail also knows something about the stay', () => {
  assert.equal(check({ signedName: 'Mia Beispiel' }), 'fits:name');
  assert.equal(check({ name: 'Beispiel Mia' }), 'fits:name');
  assert.equal(check({ address: 'mia.beispiel77@gmail.com' }), 'fits:name');
  assert.equal(check({ signedName: 'Anna Probe', contacts: { names: ['PROBE, ANNA'] } }), 'fits:name', 'the other guest of the room');
  assert.equal(check({ signedName: 'Mia Beispiel', via: 'reservationNumber' }), 'fits:name');
  // Only the name: anyone could write that.
  assert.equal(check({ signedName: 'Mia Beispiel', via: 'guestMailWindow' }), 'no:name_only');
  assert.equal(check({ signedName: 'Mia Beispiel', via: 'guestMailWindow', reservation: { roomNumber: '410' } }), 'fits:name');
  assert.equal(check({ signedName: 'Mia Beispiel', via: 'guestMailWindow', reservation: { roomNumber: '411' } }), 'no:name_only');
  assert.equal(check({ signedName: 'Mia Beispiel', via: 'guestMailWindow', contacts: { mails: ['mia@bluewin.ch'] } }), 'no:other_email');
  // An address from the booking platform on file is not another address of the guest.
  assert.equal(check({ signedName: 'Mia Beispiel', via: 'guestMailWindow', contacts: { mails: ['x.1@guest.booking.com'] } }), 'no:name_only');
});

test('sender: a last name alone is not the guest; who has nothing in common writes for them, and nobody is warned', () => {
  assert.equal(check({ signedName: 'Mia' }), 'fits:stranger');
  assert.equal(check({ signedName: 'Mia Muster' }), 'fits:stranger');
  assert.equal(check({ signedName: 'Leo Beispiel' }), 'no:last_name');
  assert.equal(check({ name: 'Web Guest', match: { guestNames: ['WEB GUEST'] } }), 'fits:stranger');
});

test('sender: whoever wrote the code of the confirmation is told apart, and only for that reservation', () => {
  const match = { references: ['4417882310', '1X23Y4ZQ'] };
  assert.equal(check({ match, codes: ['5X67Y8ZQ', '1X23Y4ZQ'] }), 'fits:code');
  assert.equal(check({ match, codes: ['5X67Y8ZQ'] }), 'fits:stranger');
  assert.equal(check({ match: { references: ['0X23Y4ZQ'] }, codes: ['0X23Y4ZQ'] }), 'fits:code', 'a zero in front is part of the code');
  // It also settles a doubt about the name.
  assert.equal(check({ match, codes: ['1X23Y4ZQ'], signedName: 'Mia Beispiel', via: 'guestMailWindow' }), 'fits:code');
  assert.equal(check({ match, codes: ['1X23Y4ZQ'], signedName: 'Leo Beispiel' }), 'fits:code');
  // Numbers stay what they were: they can be guessed or counted on.
  assert.equal(check({ match, codes: ['4417882310'] }), 'fits:stranger');
  assert.equal(check({ match: { references: ['PO123456'] }, codes: ['PO123456'] }), 'fits:stranger');
  assert.equal(check({ match, reservation: { bookingReference: '1X23Y4ZQ' }, via: 'bookingReference' }), 'fits:stranger', 'the code came from somebody else in the ticket');
});

test('newestSender: the codes they wrote themselves, in any of their mails', () => {
  const mail = (puzzelEmailId: number, fromAddress: string, bodyText: string, bodyHtml: string | null = null, direction = 'INBOUND') => ({ puzzelEmailId, direction, fromAddress, fromName: null, bodyText, bodyHtml });
  const codes = (...mails: ReturnType<typeof mail>[]) => newestSender(mails, { name: null, company: null })?.codes;
  assert.deepEqual(codes(mail(1, 'Mia@example.com', 'Codes:\n1x23y4zq, 5X67Y8ZQ\nBooking 4417882310, room 12345678, INVOICES'), mail(2, 'mia@example.com', 'Any news? 5X67Y8ZQ')), ['5X67Y8ZQ', '1X23Y4ZQ']);
  assert.deepEqual(codes(mail(1, 'mia@example.com', '', '<p>Codes</p><ul><li>1X23Y4ZQ</li></ul><table><tr><th>Room</th><th>Code</th></tr><tr><td>1</td><td>5X67Y8ZQ</td></tr></table>')), ['1X23Y4ZQ', '5X67Y8ZQ']);
  // Not what somebody else wrote: another sender, the hotel, or the hotel quoted below their own words.
  assert.deepEqual(codes(mail(1, 'mia@example.com', '1X23Y4ZQ'), mail(2, 'leo@example.com', 'Please send it to me.')), []);
  assert.deepEqual(codes(mail(2, 'hotel@example.com', '1X23Y4ZQ', null, 'OUTBOUND'), mail(3, 'leo@example.com', 'Thank you, please send the invoice.\n\nOn 5 January 2027 the hotel wrote:\n\n> Your code is 1X23Y4ZQ')), []);
  assert.deepEqual(codes(mail(3, 'leo@example.com', '', '<p>Thank you</p><div class="gmail_quote"><p>Your code is 1X23Y4ZQ</p></div>')), []);
});

test('newestSender: the newest mail from outside, as the reply goes there', () => {
  const mail = (puzzelEmailId: number, direction: string, fromAddress: string | null, fromName: string | null = null) => ({ puzzelEmailId, direction, fromAddress, fromName, bodyText: '', bodyHtml: null });
  const signed = { name: 'Mia Beispiel', company: null };
  assert.deepEqual(newestSender([mail(3, 'OUTBOUND', 'hotel@example.com'), mail(2, 'INBOUND', ' Mia@Example.com ', ' Mia '), mail(1, 'INBOUND', 'old@example.com')], signed), {
    address: 'mia@example.com',
    name: 'Mia',
    signedName: 'Mia Beispiel',
    signedCompany: null,
    codes: [],
  });
  assert.equal(newestSender([mail(1, 'OUTBOUND', 'hotel@example.com'), mail(2, 'INBOUND', null)], signed), null);
});
