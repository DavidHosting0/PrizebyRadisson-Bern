import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coerceReservation,
  coerceReservationSearch,
  coerceTopics,
  emptyReservation,
  normalizeAnalysisDetails,
  reservationLookup,
  requestsNeedingInvoice,
  type GuestRequest,
  type ReservationKeys,
  type StoredSearchResult,
} from './puzzel-guest-request';
import { cleanDraftText, draftState, guestWroteAgain, planDraft, sendStateOf, suggestedStatus, type DraftPlanInput } from './puzzel-draft-logic';
import { CONFIRM_NOTE, NOT_CONNECTED_NOTE, NotConnectedInvoiceBridge, leftOutRequestsNote, runInvoiceStep, type PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { readEach } from './puzzel-sync-logic';
import { buildSearchPlan, findReservation, lastNameOf, runSearchPlan } from './puzzel-search-plan';
import {
  isPlaceholderName,
  sameCompany,
  sameGuest,
  similarGuest,
  sameRoom,
  stayFits,
  stayWindow,
  type NumberKind,
  type ReservationCandidate,
  type ReservationSource,
} from './puzzel-reservation-match';

// All names, numbers and addresses below are made up.

const EMPTY: ReservationKeys = emptyReservation();

const request = (over: Partial<GuestRequest> = {}, res: Partial<ReservationKeys> = {}): GuestRequest => ({
  action: 'resend_only',
  label: 'Kopie senden',
  reservation: { ...EMPTY, ...res },
  changes: [],
  sendTo: null,
  allStays: false,
  ...over,
});

// ---------------------------------------------------------------------------
// Finding the reservation
// ---------------------------------------------------------------------------

test('reservationLookup lists the best keys first and knows when they are enough', () => {
  const full = reservationLookup({
    ...EMPTY,
    guestName: 'Mia Beispiel',
    reservationNumber: 'R-1001',
    invoiceNumber: 'INV-77',
    bookingReference: '4455667788',
    bookingPlatform: 'Booking.com',
    arrivalDate: '2027-03-12',
    departureDate: '2027-03-14',
  });
  assert.deepEqual(
    full.keys.map((k) => `${k.kind}:${k.strength}`),
    ['reservationNumber:exact', 'invoiceNumber:exact', 'bookingReference:strong', 'guestArrival:strong'],
  );
  assert.deepEqual(full.keys[2].values, { bookingReference: '4455667788', bookingPlatform: 'Booking.com' });
  assert.deepEqual(full.keys[3].values, { guestName: 'Mia Beispiel', arrivalDate: '2027-03-12', departureDate: '2027-03-14' });
  assert.equal(full.enough, true);

  const byDeparture = reservationLookup({ ...EMPTY, guestName: 'Mia Beispiel', departureDate: '2027-03-14' });
  assert.deepEqual(byDeparture.keys.map((k) => k.kind), ['guestDeparture']);
  assert.equal(byDeparture.enough, true);

  const weak = reservationLookup({ ...EMPTY, guestName: 'Mia Beispiel', datesText: 'mid March', companyName: 'Muster AG' });
  assert.deepEqual(weak.keys.map((k) => `${k.kind}:${k.strength}`), ['guestName:weak']);
  assert.deepEqual(weak.keys[0].values, { guestName: 'Mia Beispiel', datesText: 'mid March' });
  assert.equal(weak.enough, false);

  assert.deepEqual(reservationLookup(EMPTY), { keys: [], enough: false });
});

test('requestsNeedingInvoice: copies, corrections and new invoices, VAT only with a change', () => {
  const list = [
    request({ action: 'resend_only' }),
    request({ action: 'payment_refund' }),
    request({ action: 'vat_tax_legal' }),
    request({ action: 'vat_tax_legal', changes: [{ field: 'vat_number', value: 'CHE-000.000.000', note: null }] }),
    request({ action: 'correct_and_reissue' }),
  ];
  assert.deepEqual(requestsNeedingInvoice(list).map((r) => list.indexOf(r)), [0, 3, 4]);
});

test('normalizeAnalysisDetails turns an older analysis into one request', () => {
  const d = normalizeAnalysisDetails({
    invoiceAction: 'correct_and_reissue',
    urgency: 'high',
    issueLabel: 'Firmenadresse ergänzen',
    booking: { guestName: 'Mia Beispiel', reservationNumber: 'R-1001', checkInDate: '12.03.2027', checkOutDate: '2027-03-14' },
    companyBilling: {
      intent: 'yes',
      requestedOnInvoice: { companyName: true, vatNumber: false },
      extracted: { companyName: 'Muster AG', street: 'Beispielweg', houseNumber: '1', postalCode: '3000', city: 'Bern' },
    },
    guestLanguage: 'en',
  });
  assert.equal(d.schemaVersion, 3);
  assert.deepEqual(d.topics, [], 'older analyses have no topics');
  assert.equal(d.reservationSearch, null);
  assert.equal(d.replyKind, null);
  assert.equal(d.requests.length, 1);
  const r = d.requests[0];
  assert.equal(r.action, 'correct_and_reissue');
  assert.equal(r.reservation.reservationNumber, 'R-1001');
  assert.equal(r.reservation.arrivalDate, null, 'not an ISO date');
  assert.equal(r.reservation.departureDate, '2027-03-14');
  assert.equal(r.reservation.datesText, '12.03.2027 – 2027-03-14');
  assert.deepEqual(r.changes, [
    { field: 'company_name', value: 'Muster AG', note: null },
    { field: 'address', value: 'Beispielweg 1 3000 Bern', note: null },
  ]);
  assert.deepEqual(normalizeAnalysisDetails({}).requests, []);
  assert.equal(normalizeAnalysisDetails({ schemaVersion: 2, replyKind: 'invoice_attached', requests: [{}] }).requests[0].action, 'unclear');
  const v2 = normalizeAnalysisDetails({ schemaVersion: 2, requests: [{ action: 'resend_only', reservation: { guestName: 'Mia Beispiel' } }] });
  assert.equal(v2.requests[0].reservation.guestName, 'Mia Beispiel');
  assert.equal(v2.requests[0].reservation.periodFrom, null, 'new fields are empty');
  assert.deepEqual(v2.topics, []);
});

test('coerceReservation: periods in order, e-mail and nights cleaned', () => {
  const r = coerceReservation({
    guestName: ' Mia Beispiel ',
    periodFrom: '2027-05-31',
    periodTo: '2027-05-01',
    guestEmail: 'not mail',
    nights: '3 Nächte',
    otherGuestNames: 'Leo Beispiel',
  });
  assert.equal(r.guestName, 'Mia Beispiel');
  assert.equal(r.periodFrom, '2027-05-01');
  assert.equal(r.periodTo, '2027-05-31');
  assert.equal(r.guestEmail, null);
  assert.equal(r.nights, '3');
  assert.equal(r.otherGuestNames, 'Leo Beispiel');
  assert.equal(coerceReservation({ nights: '0' }).nights, null);
  assert.equal(coerceReservation({ periodFrom: '2027-02-30' }).periodFrom, null);
  assert.equal(coerceReservation({ guestEmail: 'mia@example.com' }).guestEmail, 'mia@example.com');
});

test('coerceTopics keeps known topics once, at most three', () => {
  assert.deepEqual(coerceTopics(['complaint', 'refund', 'complaint', 'teleport', 5, 'invoice', 'other']), ['complaint', 'refund', 'invoice']);
  assert.deepEqual(coerceTopics('invoice'), []);
});

test('coerceReservationSearch reads a stored result and drops junk', () => {
  assert.equal(coerceReservationSearch(null), null);
  assert.equal(coerceReservationSearch({ results: 'x' }), null);
  const step = {
    kind: 'guestMailWindow',
    strength: 'strong',
    query: { by: 'stay', from: '2026-10-05', to: '2027-01-06', lastName: 'Beispiel', roomNumber: null },
    match: { names: ['Mia Beispiel'], arrivalDate: 'soon' },
    text: 'Name suchen',
    outcome: 'teleport',
    hits: -3,
  };
  const s = coerceReservationSearch({
    searchedAt: '2027-01-05T10:00:00.000Z',
    source: 'stored',
    mailDay: '2027-01-05',
    results: [
      {
        requestIndex: 1.7,
        status: 'found',
        via: 'guestMailWindow',
        match: { reservationId: '0100000001', label: 'M. B. · 12.03.–14.03.2027' },
        candidates: [{ reservationId: '' }, { reservationId: '0100000002', label: 'x', stay: { guestName: 'Mia Beispiel', arrivalDate: '2027-03-12', departureDate: 'soon', companies: ['Muster AG', 7] } }],
        note: null,
        steps: [step, { ...step, kind: 'nonsense' }, { ...step, query: { by: 'stay', from: 'x', to: 'y' } }],
      },
      { status: 'weird', via: 'nonsense' },
    ],
  });
  assert.ok(s);
  assert.equal(s.mailDay, '2027-01-05');
  assert.equal(s.results[0].requestIndex, 1);
  assert.equal(s.results[0].via, 'guestMailWindow');
  assert.equal(s.results[0].match?.reservationId, '0100000001');
  assert.deepEqual([s.results[0].match?.stay, s.results[0].confirmed], [null, false], 'stored before there were stay details and decisions');
  assert.deepEqual(s.results[0].candidates, [
    {
      reservationId: '0100000002',
      label: 'x',
      stay: { guestName: 'Mia Beispiel', arrivalDate: '2027-03-12', departureDate: null, roomNumber: null, companies: ['Muster AG'], references: [] },
    },
  ]);
  assert.equal(s.results[0].steps.length, 1, 'unknown kinds and broken windows are dropped');
  assert.deepEqual(s.results[0].steps[0].match, {
    names: ['Mia Beispiel'],
    companyName: null,
    roomNumber: null,
    reference: null,
    arrivalDate: null,
    departureDate: null,
  });
  assert.equal(s.results[0].steps[0].outcome, 'skipped');
  assert.equal(s.results[0].steps[0].hits, 0);
  assert.equal(s.results[1].status, 'not_found');
  assert.equal(s.results[1].via, null);
});

// ---------------------------------------------------------------------------
// Draft rules
// ---------------------------------------------------------------------------

const plan = (over: Partial<DraftPlanInput>) =>
  planDraft({ existing: null, analysisHash: 'h2', replyText: 'Dear guest', ticketActive: true, latestInbound: true, ...over });
const open = { status: 'OPEN' as const, messagesHash: 'h1', edited: false, sendState: 'none' as const };

test('planDraft: a draft only when the guest wrote last on an active ticket', () => {
  assert.equal(plan({}), 'create');
  assert.equal(plan({ latestInbound: false }), 'keep');
  assert.equal(plan({ ticketActive: false }), 'keep');
  assert.equal(plan({ replyText: '  ' }), 'keep');
});

test('planDraft: a person who asks for a reply gets one, also when the hotel wrote last', () => {
  assert.equal(plan({ latestInbound: false, force: true }), 'create');
  assert.equal(plan({ ticketActive: false, force: true }), 'create');
  assert.equal(plan({ replyText: null, force: true }), 'keep');
});

test('planDraft: a new analysis replaces an untouched draft but keeps an edited one', () => {
  assert.equal(plan({ existing: open }), 'replace');
  assert.equal(plan({ existing: { ...open, messagesHash: 'h2' } }), 'keep');
  assert.equal(plan({ existing: { ...open, edited: true } }), 'keep');
  assert.equal(plan({ existing: { ...open, edited: true }, force: true }), 'replace');
});

test('planDraft: a reply written again for the same mails replaces only an untouched, unsent draft', () => {
  const same = { ...open, messagesHash: 'h2' };
  assert.equal(plan({ existing: same, renewed: true }), 'replace');
  assert.equal(plan({ existing: { ...same, sendState: 'failed' }, renewed: true }), 'replace');
  assert.equal(plan({ existing: { ...same, edited: true }, renewed: true }), 'keep');
  assert.equal(plan({ existing: same, renewed: true, replyText: null }), 'keep');
  assert.equal(plan({ existing: same, renewed: true, ticketActive: false }), 'replace', 'asked for on a closed ticket');
  assert.equal(plan({ existing: same, renewed: true, latestInbound: false }), 'replace', 'asked for after the hotel wrote last');
  for (const sendState of ['pending', 'sent', 'unclear'] as const) assert.equal(plan({ existing: { ...same, sendState }, renewed: true }), 'keep');
  assert.equal(plan({ existing: { ...same, status: 'DISCARDED' }, renewed: true }), 'keep');
});

test('planDraft: answered in Puzzel or closed makes an open draft superseded', () => {
  assert.equal(plan({ existing: open, latestInbound: false }), 'supersede');
  assert.equal(plan({ existing: { ...open, edited: true }, ticketActive: false }), 'supersede');
});

test('planDraft: a sent draft stays until the guest writes again; a sending one is never touched', () => {
  const sent = { ...open, sendState: 'sent' as const };
  assert.equal(plan({ existing: sent, latestInbound: false }), 'keep');
  assert.equal(plan({ existing: sent }), 'replace');
  assert.equal(plan({ existing: { ...open, sendState: 'pending' }, force: true }), 'keep');
  assert.equal(plan({ existing: { ...open, status: 'DISCARDED' } }), 'replace');
  assert.equal(plan({ existing: { ...open, status: 'DISCARDED', messagesHash: 'h2' } }), 'keep');
  assert.equal(plan({ existing: { ...open, status: 'DISCARDED', messagesHash: 'h2' }, force: true }), 'replace');
});

test('draftState names what the person has to do next', () => {
  const base = { status: 'OPEN' as const, invoiceStep: 'NOT_NEEDED' as const, hasInvoiceFile: false, outdated: false, sendState: 'none' as const };
  assert.equal(draftState(base), 'ready');
  assert.equal(draftState({ ...base, invoiceStep: 'TODO' }), 'needs_invoice');
  assert.equal(draftState({ ...base, invoiceStep: 'TODO', hasInvoiceFile: true }), 'ready');
  assert.equal(draftState({ ...base, invoiceStep: 'RUNNING' }), 'invoice_running');
  assert.equal(draftState({ ...base, invoiceStep: 'FAILED' }), 'invoice_failed');
  assert.equal(draftState({ ...base, outdated: true }), 'outdated');
  assert.equal(draftState({ ...base, sendState: 'failed' }), 'send_failed');
  assert.equal(draftState({ ...base, sendState: 'pending', outdated: true }), 'sending');
  assert.equal(draftState({ ...base, sendState: 'sent', status: 'SUPERSEDED' }), 'sent');
  assert.equal(draftState({ ...base, sendState: 'sent', guestWroteAgain: true }), 'superseded', 'the new mail is not answered');
  assert.equal(draftState({ ...base, sendState: 'unclear', guestWroteAgain: true }), 'send_unclear');
  assert.equal(draftState({ ...base, status: 'DISCARDED' }), 'discarded');
  assert.equal(sendStateOf('SUCCEEDED'), 'sent');
  assert.equal(sendStateOf(undefined), 'none');
});

test('guestWroteAgain: a newer mail of the guest than the reply that was sent', () => {
  const at = (time: string) => new Date(`2027-01-05T${time}:00.000Z`);
  const mail = (puzzelEmailId: number, direction: string, time: string) => ({ puzzelEmailId, direction, sentAt: at(time) });
  const answered = [mail(1, 'INBOUND', '08:00'), mail(2, 'OUTBOUND', '09:00')];
  const sent = { result: { emailId: '2' }, finishedAt: at('09:00') };
  assert.equal(guestWroteAgain(answered, sent), false);
  assert.equal(guestWroteAgain([answered[0]], sent), false, 'our reply is not loaded yet');
  assert.equal(guestWroteAgain([...answered, mail(3, 'INBOUND', '10:00')], sent), true);
  assert.equal(guestWroteAgain([...answered, mail(3, 'INBOUND', '10:00'), mail(4, 'OUTBOUND', '10:01')], sent), true, 'only the automatic confirmation came after it');
  assert.equal(guestWroteAgain([...answered, mail(3, 'INBOUND', '10:00'), mail(4, 'OUTBOUND', '11:00')], sent), false, 'somebody answered in Puzzel');
  assert.equal(guestWroteAgain([mail(1, 'INBOUND', '08:59'), mail(2, 'OUTBOUND', '09:00')], sent), false, 'answered within a minute');
  // Older actions may not have the number of the mail.
  const byTime = { result: null, finishedAt: at('09:00') };
  assert.deepEqual([guestWroteAgain([...answered, mail(3, 'INBOUND', '10:00')], byTime), guestWroteAgain([answered[0]], byTime)], [true, false]);
  assert.equal(guestWroteAgain([], byTime), false);
});

test('suggestedStatus: resolved only when the reply finishes the matter', () => {
  const analysis = (over: object = {}, wish: object = {}) =>
    normalizeAnalysisDetails({ schemaVersion: 3, topics: ['invoice'], requests: [{ action: 'resend_only', label: 'x', reservation: emptyReservation(), changes: [], ...wish }], ...over });
  const status = (details: ReturnType<typeof analysis> | null, over: Partial<Parameters<typeof suggestedStatus>[0]> = {}) =>
    suggestedStatus({ kind: 'invoice_attached', invoiceStep: 'DONE', hasInvoiceFile: true, details, ...over });
  assert.equal(status(analysis()), 'RESOLVED');
  assert.equal(status(analysis({ topics: [] })), 'RESOLVED', 'older analyses have no topics');
  assert.equal(status(analysis({}, { action: 'correct_and_reissue', changes: [{ field: 'company_name', value: 'Muster AG', note: null }] })), 'RESOLVED', 'the PDF shows what the guest wants');

  assert.equal(status(null), 'PENDING', 'the analysis is of other mails');
  assert.equal(status(analysis(), { hasInvoiceFile: false }), 'PENDING');
  assert.equal(status(analysis(), { invoiceStep: 'FAILED' }), 'PENDING');
  assert.equal(status(analysis({}, { changes: [{ field: 'amount', value: '100', note: null }] })), 'PENDING', 'only EMMA can change that');
  assert.equal(status(analysis({ topics: ['invoice', 'complaint'] })), 'PENDING');
  assert.equal(status(analysis({ requestsLeftOut: 2 })), 'PENDING');
  assert.equal(status(analysis({ invoiceGaps: [{ reservationId: 'R1', none: true, ask: [] }] })), 'PENDING', 'one invoice follows');

  const text = { invoiceStep: 'NOT_NEEDED' as const, hasInvoiceFile: false };
  assert.equal(status(analysis(), { ...text, kind: 'ask_for_details' }), 'PENDING');
  assert.equal(status(analysis(), { ...text, kind: 'answer_only' }), 'RESOLVED', 'Expedia sends the invoice, or it was a thank-you');
  assert.equal(status(analysis({}, { action: 'payment_refund' }), { ...text, kind: 'answer_only' }), 'PENDING', 'the hotel looks into it');
  assert.equal(status(analysis({ topics: ['information'], requests: [] }), { ...text, kind: 'answer_only' }), 'PENDING');
  assert.equal(status(null, { ...text, kind: 'decline' }), 'RESOLVED');
});

test('cleanDraftText trims and refuses empty or huge text', () => {
  assert.equal(cleanDraftText(' Hello  \r\nWorld \n'), 'Hello\nWorld');
  assert.equal(cleanDraftText('   '), null);
  assert.equal(cleanDraftText(5), null);
  assert.equal(cleanDraftText('x'.repeat(20_001)), null);
});

// ---------------------------------------------------------------------------
// Matching a reservation
// ---------------------------------------------------------------------------

test('sameGuest compares names loosely: accents, order, titles, initials', () => {
  assert.equal(sameGuest('Anna Müller', ['MUELLER, ANNA']), true);
  assert.equal(sameGuest('Frau Muller', ['Anna Müller']), true);
  assert.equal(sameGuest('A. Mueller', ['Anna Müller']), true);
  assert.equal(sameGuest('Jean-Luc Côté', ['COTE/JEAN LUC MR']), true);
  assert.equal(sameGuest('Anna Maria Müller-Beispiel', ['Anna Müller']), true);
  assert.equal(sameGuest('Peter Müller', ['Anna Müller']), false, 'another first name');
  assert.equal(sameGuest('Anna Müller', ['Anna Meier', 'Peter Müller']), false);
  assert.equal(sameGuest('Web Guest', ['WEB GUEST']), false, 'a placeholder never matches');
  // Letters hotel systems write differently
  assert.equal(sameGuest('Paweł Wójcik', ['WOJCIK, PAWEL']), true);
  assert.equal(sameGuest('Søren Kjær', ['KJAER, SOREN']), true);
  assert.equal(sameGuest('Søren Kjær', ['KJAER, SOEREN']), true);
  assert.equal(sameGuest('Işık Yıldız', ['YILDIZ, ISIK']), true);
  assert.equal(sameGuest('Miloš Đorđević', ['DORDEVIC, MILOS']), true);
  // One word or several
  assert.equal(sameGuest('Siobhan O’Brien', ['OBRIEN, SIOBHAN']), true);
  assert.equal(sameGuest("Siobhan O'Brien", ['O BRIEN, SIOBHAN']), true);
  assert.equal(sameGuest('Pieter van den Berg', ['VANDENBERG, PIETER']), true);
  assert.equal(sameGuest('Anna-Maria Muster', ['MUSTER, ANNAMARIA']), true);
  assert.equal(sameGuest('Anna Meyer', ['MEIER, ANNA']), false, 'only similar');
  assert.equal(isPlaceholderName('WEB GUEST'), true);
  assert.equal(isPlaceholderName('Mr. X'), true);
  assert.equal(isPlaceholderName('Mia Beispiel'), false);
});

test('similarGuest: other spellings and typing mistakes, but not other people', () => {
  for (const [given, name] of [
    ['Anna Meyer', 'MEIER, ANNA'],
    ['Anna Mayer', 'MEIER, ANNA'],
    ['Katarina Schmitt', 'SCHMIDT, KATHARINA'],
    ['Stefan Filipp', 'PHILIPP, STEPHAN'],
    ['Oskar Lindeman', 'LINDEMANN, OSKAR'],
    ['James Smtih', 'SMITH, JAMES'],
    ['A. Meyer', 'MEIER, ANNA'],
    ['Anna Sophie Muster', 'MUSTER, ANNA MARIA'],
    ['Anna Meyer', 'MEIER, ANNA'],
  ]) {
    assert.equal(similarGuest(given, [name]), true, `${given} / ${name}`);
    assert.equal(similarGuest(given, [name], false), true, `${given} / ${name}, without dates`);
  }
  for (const [given, name] of [
    ['Peter Meyer', 'MEIER, ANNA'],
    ['Hans Peter Müller', 'MEIER, HANS PETER'],
    ['Anna Weber', 'HUBER, ANNA'],
    ['Mia Beispiel', 'BEISPIEL, LIA'],
    ['Anna Meyer', 'WEB GUEST'],
    ['A.', 'ANNA MEIER'],
  ]) {
    assert.equal(similarGuest(given, [name]), false, `${given} / ${name}`);
  }
  // Two people as often as a typing mistake: only offered when the dates fit too.
  assert.equal(similarGuest('Daniel Weber', ['WEBER, DANIELA']), true);
  assert.equal(similarGuest('Daniel Weber', ['WEBER, DANIELA'], false), false);
});

test('sameRoom and sameCompany ignore labels, zeros and legal forms', () => {
  assert.equal(sameRoom('Zimmer 0512', '512'), true);
  assert.equal(sameRoom('512', '513'), false);
  assert.equal(sameRoom(null, '512'), false);
  assert.equal(sameCompany('Beispiel AG', 'BEISPIEL'), true);
  assert.equal(sameCompany('Muster Holding AG', 'Muster Holding'), true);
  assert.equal(sameCompany('Beispiel AG', 'Muster AG'), false);
});

test('stayFits allows one day off and a single date inside the stay', () => {
  const stay = { arrivalDate: '2027-03-12', departureDate: '2027-03-14' };
  assert.equal(stayFits({ arrivalDate: '2027-03-12', departureDate: '2027-03-14' }, stay), true);
  assert.equal(stayFits({ arrivalDate: '2027-03-11', departureDate: '2027-03-15' }, stay), true);
  assert.equal(stayFits({ arrivalDate: '2027-03-10', departureDate: '2027-03-14' }, stay), false);
  assert.equal(stayFits({ arrivalDate: '2027-03-13', departureDate: null }, { arrivalDate: '2027-03-10', departureDate: '2027-03-15' }), true);
  assert.equal(stayFits({ arrivalDate: '2027-03-17', departureDate: null }, stay), false);
  assert.equal(stayFits({ arrivalDate: null, departureDate: '2027-03-14' }, stay), true);
  assert.equal(stayFits({ arrivalDate: null, departureDate: null }, stay), true);
  assert.deepEqual(stayWindow({ arrivalDate: '2027-03-01', departureDate: '2027-03-04' }), { from: '2027-02-28', to: '2027-03-05' });
  assert.deepEqual(stayWindow({ arrivalDate: null, departureDate: '2027-01-01' }), { from: '2026-12-31', to: '2027-01-02' });
  assert.equal(stayWindow({ arrivalDate: null, departureDate: null }), null);
});

type FakeReservation = ReservationCandidate & { numbers?: Partial<Record<NumberKind, string>> };

const HOTEL: FakeReservation[] = [
  {
    reservationId: 'E1',
    label: 'Beispiel, 12.–14.03.2027, Zimmer 512',
    guestNames: ['BEISPIEL, MIA'],
    arrivalDate: '2027-03-12',
    departureDate: '2027-03-14',
    roomNumber: '512',
    numbers: { reservationNumber: 'R-1001' },
  },
  {
    reservationId: 'E2',
    label: 'WEB GUEST, 12.–15.03.2027',
    guestNames: ['WEB GUEST'],
    arrivalDate: '2027-03-12',
    departureDate: '2027-03-15',
    numbers: { bookingReference: '4455667788' },
  },
  {
    reservationId: 'E3',
    label: 'Müller, 20.–22.03.2027, Zimmer 301',
    guestNames: ['Anna Müller', 'Peter Müller'],
    arrivalDate: '2027-03-20',
    departureDate: '2027-03-22',
    roomNumber: '301',
    companyNames: ['Muster Holding AG'],
    numbers: { reservationNumber: 'R-2002', invoiceNumber: 'INV-2' },
  },
  {
    reservationId: 'E4',
    label: 'Müller, 20.–22.03.2027, Zimmer 302',
    guestNames: ['Anna Müller'],
    arrivalDate: '2027-03-20',
    departureDate: '2027-03-22',
    roomNumber: '302',
    companyNames: ['Muster Holding AG'],
  },
];

/** A made-up hotel system that answers the two searches like EMMA would. */
function fakeSource(hotel: FakeReservation[] = HOTEL): ReservationSource & { stayCalls: string[] } {
  const stayCalls: string[] = [];
  const plain = ({ numbers: _n, ...c }: FakeReservation): ReservationCandidate => c;
  return {
    stayCalls,
    findByNumber: async (kind, value) => hotel.filter((h) => h.numbers?.[kind] === value).map(plain),
    findByStay: async (from, to) => {
      stayCalls.push(`${from}..${to}`);
      return hotel.filter((h) => h.arrivalDate! <= to && h.departureDate! >= from).map(plain);
    },
  };
}

const keys = (res: Partial<ReservationKeys>): ReservationKeys => ({ ...EMPTY, ...res });

test('findReservation: the reservation number alone is enough', async () => {
  const out = await findReservation(fakeSource(), keys({ reservationNumber: 'R-1001' }));
  assert.equal(out.status, 'found');
  if (out.status !== 'found') return;
  assert.equal(out.match.reservationId, 'E1');
  assert.equal(out.via, 'reservationNumber');
  assert.equal(out.note, null);
});

test('findReservation: without a number, the name with arrival or departure finds it', async () => {
  const source = fakeSource();
  const byArrival = await findReservation(source, keys({ guestName: 'Mia Beispiel', arrivalDate: '2027-03-12', departureDate: '2027-03-14' }));
  assert.equal(byArrival.status, 'found');
  if (byArrival.status === 'found') {
    assert.equal(byArrival.match.reservationId, 'E1');
    assert.equal(byArrival.via, 'guestArrival');
    assert.equal(byArrival.note, 'Gefunden über Name und Anreise.');
  }
  assert.deepEqual(source.stayCalls, ['2027-03-11..2027-03-15']);

  const byDeparture = await findReservation(fakeSource(), keys({ guestName: 'Frau Beispiel', departureDate: '2027-03-14' }));
  assert.equal(byDeparture.status === 'found' && byDeparture.match.reservationId, 'E1');
  assert.equal(byDeparture.status === 'found' && byDeparture.via, 'guestDeparture');

  // One day off, as guests often write it.
  const offByOne = await findReservation(fakeSource(), keys({ guestName: 'Mia Beispiel', arrivalDate: '2027-03-13' }));
  assert.equal(offByOne.status === 'found' && offByOne.match.reservationId, 'E1');
});

test('findReservation: a wrong number falls back to name and dates and says so', async () => {
  const out = await findReservation(fakeSource(), keys({ reservationNumber: 'R-1010', guestName: 'Mia Beispiel', arrivalDate: '2027-03-12' }));
  assert.equal(out.status, 'found');
  if (out.status !== 'found') return;
  assert.equal(out.match.reservationId, 'E1');
  assert.equal(out.note, 'Gefunden über Name und Anreise; Reservierungsnummer R-1010 nicht gefunden.');
});

test('findReservation: a number that belongs to someone else is not taken', async () => {
  const out = await findReservation(fakeSource(), keys({ reservationNumber: 'R-2002', guestName: 'Mia Beispiel', arrivalDate: '2027-03-12' }));
  assert.equal(out.status, 'choose');
  if (out.status !== 'choose') return;
  assert.deepEqual(out.candidates.map((c) => c.reservationId), ['E1', 'E3']);
  assert.match(out.note, /Reservierungsnummer R-2002 gehört zu einer Reservierung mit anderem Namen oder anderen Daten/);
  assert.match(out.note, /widersprechen sich/);

  const alone = await findReservation(fakeSource(), keys({ reservationNumber: 'R-2002', guestName: 'Mia Beispiel' }));
  assert.equal(alone.status, 'choose');
  if (alone.status === 'choose') assert.deepEqual(alone.candidates.map((c) => c.reservationId), ['E3']);
});

test('findReservation: a reservation still on "WEB GUEST" is found by its booking number', async () => {
  const out = await findReservation(fakeSource(), keys({ bookingReference: '4455667788', guestName: 'Tom Example', arrivalDate: '2027-03-12' }));
  assert.equal(out.status === 'found' && out.match.reservationId, 'E2');
  // By name it cannot be found: the hotel system does not know the name yet.
  const byName = await findReservation(fakeSource(), keys({ guestName: 'Tom Example', arrivalDate: '2027-03-12' }));
  assert.equal(byName.status, 'not_found');
  if (byName.status === 'not_found') assert.equal(byName.note, 'Keine passende Reservierung gefunden.');
});

test('findReservation: two rooms of the same guest need the room number or a person', async () => {
  const both = await findReservation(fakeSource(), keys({ guestName: 'Anna Müller', arrivalDate: '2027-03-20' }));
  assert.equal(both.status, 'choose');
  if (both.status === 'choose') {
    assert.deepEqual(both.candidates.map((c) => c.reservationId), ['E3', 'E4']);
    assert.equal(both.note, 'Mehrere Reservierungen passen zu Name und Anreise.');
  }
  const withRoom = await findReservation(fakeSource(), keys({ guestName: 'Anna Müller', arrivalDate: '2027-03-20', roomNumber: 'Zimmer 302' }));
  assert.equal(withRoom.status === 'found' && withRoom.match.reservationId, 'E4');
});

test('findReservation: weak details only suggest, and a name alone is not searched', async () => {
  const company = await findReservation(fakeSource(), keys({ companyName: 'Muster Holding', arrivalDate: '2027-03-20' }));
  assert.equal(company.status, 'choose');
  if (company.status === 'choose') assert.match(company.note, /Nur über Firma und Daten gefunden/);

  const source = fakeSource();
  const nameOnly = await findReservation(source, keys({ guestName: 'Mia Beispiel', datesText: 'mid March' }));
  assert.deepEqual(nameOnly, {
    status: 'not_found',
    note: 'Zu wenig Angaben, es fehlt: An- oder Abreisedatum (oder Reservierungsnummer), um die Reservierung zu finden.',
    steps: [],
  });
  assert.deepEqual(source.stayCalls, []);
  assert.equal((await findReservation(fakeSource(), EMPTY)).status, 'not_found');
});

// ---------------------------------------------------------------------------
// Search plan: fallbacks and the time around the mail
// ---------------------------------------------------------------------------

/** Stays before and after a mail of 5 January 2027. */
const PAST: FakeReservation[] = [
  {
    reservationId: 'P1',
    label: 'Beispiel, 10.–12.11.2026, Zimmer 410',
    guestNames: ['BEISPIEL, MIA'],
    arrivalDate: '2026-11-10',
    departureDate: '2026-11-12',
    roomNumber: '410',
    references: ['BK-778899'],
  },
  { reservationId: 'P2', label: 'Muster, 01.–03.06.2026', guestNames: ['Leo Muster'], arrivalDate: '2026-06-01', departureDate: '2026-06-03' },
  { reservationId: 'P3', label: 'Müller, 14.–16.02.2027', guestNames: ['Anna Müller'], arrivalDate: '2027-02-14', departureDate: '2027-02-16' },
  { reservationId: 'P4', label: 'Beispiel, 01.–03.12.2026', guestNames: ['Tom Beispiel'], arrivalDate: '2026-12-01', departureDate: '2026-12-03' },
];
const MAIL_DAY = '2027-01-05';

test('buildSearchPlan: numbers first, then names with dates, the period, the time before the mail', () => {
  const plan = buildSearchPlan(
    keys({
      reservationNumber: '0100000001',
      invoiceNumber: '88001',
      bookingReference: 'BK-778899',
      bookingPlatform: 'Booking.com',
      guestName: 'Frau Mia Beispiel',
      otherGuestNames: 'Leo Beispiel; Mia Beispiel',
      arrivalDate: '2026-11-10',
      roomNumber: '410',
      companyName: 'Muster AG',
      periodFrom: '2026-11-01',
      periodTo: '2026-11-30',
    }),
    { mailDay: MAIL_DAY },
  );
  assert.deepEqual(plan.steps.map((st) => `${st.kind}:${st.strength}`), [
    'reservationNumber:exact',
    // The same number as a booking number.
    'bookingReference:strong',
    'invoiceNumber:exact',
    'bookingReference:strong',
    'bookingReferenceStay:strong',
    'guestArrival:strong',
    'otherGuestStay:strong',
    'roomArrival:strong',
    'companyArrival:weak',
    'guestPeriod:strong',
    'guestMailWindow:strong',
    'otherGuestMailWindow:weak',
    'companyMailWindow:weak',
    'similarStay:weak',
    'guestEarlier:weak',
  ]);
  const byKind = Object.fromEntries(plan.steps.map((st) => [st.kind, st]));
  assert.deepEqual(byKind.guestArrival.query, { by: 'stay', from: '2026-11-09', to: '2026-11-11', lastName: 'Beispiel', roomNumber: null });
  assert.deepEqual(byKind.guestMailWindow.query, { by: 'stay', from: '2026-10-05', to: '2027-01-06', lastName: 'Beispiel', roomNumber: null });
  assert.deepEqual(byKind.guestEarlier.query, { by: 'stay', from: '2026-01-05', to: '2026-10-04', lastName: 'Beispiel', roomNumber: null });
  assert.deepEqual(byKind.otherGuestStay.match.names, ['Leo Beispiel'], 'the guest is not listed twice');
  assert.equal(byKind.bookingReference.text, 'Buchungsnummer BK-778899 (Booking.com) suchen');
  assert.equal(byKind.guestMailWindow.text, 'Name «Frau Mia Beispiel» in Aufenthalten vom 05.10.2026 bis 06.01.2027 suchen (3 Monate vor der E-Mail)');

  // Without the day of the mail, a name alone gives no step.
  assert.deepEqual(buildSearchPlan(keys({ guestName: 'Mia Beispiel' })).steps, []);
  // The nights fill in the other date.
  const nights = buildSearchPlan(keys({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-10', nights: '2' }));
  assert.equal(nights.keys.departureDate, '2026-11-12');
  assert.equal(nights.steps[0].match.departureDate, '2026-11-12');
});

test('lastNameOf takes the word a name search needs', () => {
  assert.equal(lastNameOf('Frau Mia Beispiel'), 'Beispiel');
  assert.equal(lastNameOf('BEISPIEL, MIA'), 'BEISPIEL');
  assert.equal(lastNameOf('von Arx, Hans'), 'Arx');
  assert.equal(lastNameOf('Dr.'), null);
});

test('findReservation: a full name alone is found in the three months before the mail', async () => {
  const source = fakeSource(PAST);
  const out = await findReservation(source, keys({ guestName: 'Mia Beispiel' }), { mailDay: MAIL_DAY });
  assert.equal(out.status, 'found');
  if (out.status !== 'found') return;
  assert.equal(out.match.reservationId, 'P1');
  assert.equal(out.via, 'guestMailWindow');
  assert.equal(out.note, 'Gefunden über Name in den 3 Monaten vor der E-Mail.');
  assert.deepEqual(source.stayCalls, ['2026-10-05..2027-01-06']);
  assert.deepEqual(out.steps.map((st) => [st.kind, st.outcome, st.hits]), [
    ['guestMailWindow', 'found', 1],
    ['guestEarlier', 'skipped', 0],
    ['similarPeriod', 'skipped', 0],
  ]);
});

test('findReservation: a last name alone or an older stay is only offered to a person', async () => {
  const last = await findReservation(fakeSource(PAST), keys({ guestName: 'Herr Beispiel' }), { mailDay: MAIL_DAY });
  assert.equal(last.status, 'choose');
  if (last.status === 'choose') {
    assert.deepEqual(last.candidates.map((c) => c.reservationId), ['P1', 'P4']);
    assert.equal(last.note, 'Nur über Name in den 3 Monaten vor der E-Mail gefunden, das reicht nicht sicher.');
  }
  const older = await findReservation(fakeSource(PAST), keys({ guestName: 'Leo Muster' }), { mailDay: MAIL_DAY });
  assert.equal(older.status, 'choose');
  if (older.status === 'choose') {
    assert.deepEqual(older.candidates.map((c) => c.reservationId), ['P2']);
    assert.equal(older.note, 'Nur über Name 3 bis 12 Monate vor der E-Mail gefunden, das reicht nicht sicher.');
  }
});

test('findReservation: wrong dates fall back to the name before the mail, and a person checks', async () => {
  const out = await findReservation(fakeSource(PAST), keys({ guestName: 'Mia Beispiel', arrivalDate: '2026-12-20' }), { mailDay: MAIL_DAY });
  assert.equal(out.status, 'choose');
  if (out.status !== 'choose') return;
  assert.deepEqual(out.candidates.map((c) => c.reservationId), ['P1']);
  assert.equal(out.note, 'Name in den 3 Monaten vor der E-Mail gehört zu einer Reservierung mit anderem Namen oder anderen Daten.');
  assert.deepEqual(out.steps.map((st) => st.outcome), ['none', 'conflict', 'none', 'none']);
});

test('findReservation: a similar name is only offered, next to the exact name at another time', async () => {
  const meier: FakeReservation = { reservationId: 'M1', label: 'MEIER, ANNA', guestNames: ['MEIER, ANNA'], arrivalDate: '2026-12-10', departureDate: '2026-12-12' };
  const meyer: FakeReservation = { reservationId: 'M2', label: 'MEYER, ANNA', guestNames: ['MEYER, ANNA'], arrivalDate: '2026-11-20', departureDate: '2026-11-21' };
  const given = keys({ guestName: 'Anna Meyer', arrivalDate: '2026-12-10' });
  const only = await findReservation(fakeSource([meier]), given, { mailDay: MAIL_DAY });
  assert.equal(only.status, 'choose', 'one hit, still a person decides');
  if (only.status === 'choose') {
    assert.deepEqual(only.candidates.map((c) => c.reservationId), ['M1']);
    assert.equal(only.note, 'Nur über Ähnlicher Name und Daten gefunden, das reicht nicht sicher.');
  }
  const both = await findReservation(fakeSource([meier, meyer]), given, { mailDay: MAIL_DAY });
  assert.deepEqual(both.status === 'choose' && both.candidates.map((c) => c.reservationId), ['M1', 'M2']);

  const noDate = await findReservation(fakeSource([meier]), keys({ guestName: 'Anna Meyer' }), { mailDay: MAIL_DAY });
  assert.deepEqual([noDate.status, noDate.steps.map((st) => st.kind)], ['choose', ['guestMailWindow', 'guestEarlier', 'similarPeriod']]);
  // A last name alone without dates: no such step, it would fit too many.
  assert.ok(!buildSearchPlan(keys({ guestName: 'Meyer' }), { mailDay: MAIL_DAY }).steps.some((st) => st.kind === 'similarPeriod'));
});

test('findReservation: colleagues of the same company are not offered for a guest nobody knows', async () => {
  const staff: FakeReservation[] = Array.from({ length: 7 }, (_, i) => ({
    reservationId: `F${i}`,
    label: `Firma ${i}`,
    guestNames: [`Kollege ${'abcdefg'[i]}xx`],
    arrivalDate: `2026-12-1${i}`,
    departureDate: `2026-12-2${i}`,
    companyNames: ['Muster Holding AG'],
  }));
  const given = keys({ guestName: 'Mia Beispiel', companyName: 'Muster Holding' });
  assert.equal((await findReservation(fakeSource(staff), given, { mailDay: MAIL_DAY })).status, 'not_found');
  // A few can be looked through by a person.
  const few = await findReservation(fakeSource(staff.slice(0, 2)), given, { mailDay: MAIL_DAY });
  assert.equal(few.status === 'choose' && few.candidates.length, 2);
});

test('findReservation: cancellations look after the mail, a period is searched as given', async () => {
  const cancel = await findReservation(fakeSource(PAST), keys({ guestName: 'Anna Müller' }), { mailDay: MAIL_DAY, action: 'cancellation' });
  assert.equal(cancel.status === 'found' && cancel.via, 'guestAfterMail');
  assert.equal(cancel.status === 'found' && cancel.match.reservationId, 'P3');
  assert.ok(!cancel.steps.some((st) => st.kind === 'guestEarlier'));

  const source = fakeSource(PAST);
  const period = await findReservation(source, keys({ guestName: 'Mia Beispiel', periodFrom: '2026-11-01', periodTo: '2026-11-30' }), {
    mailDay: MAIL_DAY,
  });
  assert.equal(period.status === 'found' && period.via, 'guestPeriod');
  assert.deepEqual(source.stayCalls, ['2026-10-31..2026-12-01']);
});

test('findReservation: a booking number the source cannot look up is found among the stays', async () => {
  const source = { ...fakeSource(PAST), canFindByNumber: (k: NumberKind) => k === 'reservationNumber' };
  const out = await findReservation(source, keys({ bookingReference: 'bk 778899', guestName: 'Tom Example' }), { mailDay: MAIL_DAY });
  assert.equal(out.status, 'choose', 'the name on the reservation is another one');
  const plain = await findReservation(source, keys({ bookingReference: 'bk 778899' }), { mailDay: MAIL_DAY });
  assert.equal(plain.status, 'found');
  if (plain.status !== 'found') return;
  assert.equal(plain.via, 'bookingReferenceStay');
  assert.deepEqual(plain.steps.map((st) => st.outcome), ['unsupported', 'found']);
});

test('findReservation: a failing step is noted and the next one is tried', async () => {
  const broken = { ...fakeSource(PAST), findByNumber: async () => Promise.reject(new Error('offline')) };
  const out = await findReservation(broken, keys({ reservationNumber: '0100000009', guestName: 'Mia Beispiel' }), { mailDay: MAIL_DAY });
  assert.equal(out.status === 'found' && out.match.reservationId, 'P1');
  assert.equal(out.steps[0].outcome, 'error');

  const down = {
    findByNumber: async () => Promise.reject(new Error('offline')),
    findByStay: async () => Promise.reject(new Error('offline')),
  };
  const none = await findReservation(down, keys({ reservationNumber: '0100000009', guestName: 'Mia Beispiel' }), { mailDay: MAIL_DAY });
  assert.deepEqual([none.status, none.note], ['not_found', '5 Suchschritte fehlgeschlagen; Keine passende Reservierung gefunden.']);
});

test('findReservation: a weak step with too many results does not stop the search', async () => {
  const many: FakeReservation[] = Array.from({ length: 7 }, (_, i) => ({
    reservationId: `C${i}`,
    label: `Firma ${i}`,
    guestNames: [`Gast ${'abcdefg'[i]}xx`],
    arrivalDate: `2026-12-1${i}`,
    departureDate: `2026-12-2${i}`,
    companyNames: ['Muster Holding AG'],
  }));
  const out = await findReservation(fakeSource(many), keys({ companyName: 'Muster Holding' }), { mailDay: MAIL_DAY });
  assert.deepEqual([out.status, out.note], ['not_found', 'Firma rund um das E-Mail-Datum: 7 Treffer, zu viele für einen Vorschlag; Keine passende Reservierung gefunden.']);
});

test('all stays of a guest: every one in the period is offered, nothing is narrowed down', async () => {
  const stay = (n: number, guest: string, arrivalDate: string, departureDate: string, more: Partial<FakeReservation> = {}): FakeReservation => ({ reservationId: `010000010${n}`, label: guest, guestNames: [guest], arrivalDate, departureDate, ...more });
  const list = [
    stay(1, 'BEISPIEL, MIA', '2026-12-08', '2026-12-10', { companyNames: ['Muster AG'] }),
    stay(2, 'BEISPIEL, MIA', '2026-11-02', '2026-11-04'),
    stay(3, 'BEISPIEL, MIA', '2026-10-30', '2026-11-01'),
    stay(4, 'BEISPIEL, MIA', '2026-08-01', '2026-08-02'),
    stay(5, 'BEISPIEL, MIA', '2026-10-29', '2026-10-31'),
    stay(6, 'MUSTER, LEO', '2026-11-02', '2026-11-04'),
  ];
  const find = (over: Partial<ReservationKeys>, ctx = {}) => findReservation(fakeSource(list), keys({ guestName: 'Mia Beispiel', ...over }), { mailDay: MAIL_DAY, allStays: true, ...ctx });
  const ids = (out: Awaited<ReturnType<typeof find>>) => out.status === 'choose' && out.candidates.map((c) => c.reservationId.slice(-1)).join('');

  const period = { periodFrom: '2026-11-01', periodTo: '2026-12-31' };
  const two = await find({ ...period, companyName: 'Muster AG' });
  assert.equal(ids(two), '321', 'by arrival, up to the edges of the period; the company leaves none out');
  assert.equal(two.note, 'Alle Aufenthalte sind gemeint: 3 gefunden über Name im genannten Zeitraum (01.11.2026 bis 31.12.2026).');
  assert.equal(ids(await find({ ...period, reservationNumber: '0100000102' })), '321', 'a number that is named as an example does not end the search');
  assert.equal(ids(await find({})), '45321', 'without a period: the year before the mail');
  assert.equal(ids(await find({ periodFrom: '2026-10-30' })), '5321', 'open at the end: up to the mail');
  const one = await find({ periodFrom: '2026-12-01', periodTo: '2026-12-31' });
  assert.equal(one.status === 'found' && one.match.reservationId, '0100000101');
  // Without the flag nothing changes.
  assert.equal(ids(await find({ ...period, companyName: 'Muster AG' }, { allStays: false })), false);
});

test('runSearchPlan asks for a date window once when a wider one was already listed', async () => {
  const source = fakeSource(PAST);
  const plan = buildSearchPlan(keys({ guestName: 'Mia Beispiel' }), { mailDay: MAIL_DAY });
  const wide = { ...plan.steps[0], match: { ...plan.steps[0].match, names: ['Nobody Here'] } };
  const narrow = { ...plan.steps[0], query: { ...plan.steps[0].query, from: '2026-11-01', to: '2026-11-30' } };
  const out = await runSearchPlan(source, { ...plan, steps: [wide, narrow] });
  assert.equal(out.status === 'found' && out.match.reservationId, 'P1');
  assert.deepEqual(source.stayCalls, ['2026-10-05..2027-01-06']);
});

// ---------------------------------------------------------------------------
// Invoice step
// ---------------------------------------------------------------------------

const PDF = Buffer.from('%PDF-1.7\nmade up\n%%EOF');

/** A hotel system with these invoices per reservation; keeps what it was asked for. */
function fakeBridge(invoices: Record<string, Buffer[]> = { E1: [PDF], E3: [PDF, PDF] }): PuzzelInvoiceBridge & { asked: string[] } {
  const asked: string[] = [];
  return {
    name: 'Fake',
    asked,
    isConnected: async () => true,
    invoicesOf: async ({ reservationId }) => {
      asked.push(reservationId);
      return { invoices: (invoices[reservationId] ?? []).map((pdf, n) => ({ fileName: `Rechnung ${reservationId}-${n + 1}.pdf`, pdf })), platform: null };
    },
  };
}

const result = (requestIndex: number, reservationId: string | null, confirmed = true): StoredSearchResult => ({
  requestIndex,
  status: reservationId ? 'found' : 'not_found',
  via: null,
  match: reservationId ? { reservationId, label: `Gast ${reservationId}`, stay: null } : null,
  confirmed: confirmed && !!reservationId,
  more: [],
  candidates: [],
  sender: null,
  note: null,
  steps: [],
});

test('runInvoiceStep without EMMA asks for the PDF by hand', async () => {
  const out = await runInvoiceStep(new NotConnectedInvoiceBridge(), [request()], [result(0, 'E1')]);
  assert.deepEqual(out, { step: 'TODO', note: NOT_CONNECTED_NOTE });
});

test('runInvoiceStep fetches all invoices of the confirmed reservations, once each', async () => {
  const bridge = fakeBridge();
  const requests = [request(), request({ action: 'payment_refund' }), request(), request()];
  const out = await runInvoiceStep(bridge, requests, [result(0, 'E1'), result(1, 'E9'), result(2, 'E3'), result(3, 'E3')]);
  assert.equal(out.step, 'DONE');
  if (out.step !== 'DONE') return;
  assert.deepEqual(bridge.asked, ['E1', 'E3'], 'the refund needs no invoice, and the same stay is asked for once');
  assert.deepEqual(out.files.map((f) => [f.fileName, f.mimeType]), [
    ['Rechnung E1-1.pdf', 'application/pdf'],
    ['Rechnung E3-1.pdf', 'application/pdf'],
    ['Rechnung E3-2.pdf', 'application/pdf'],
  ]);
  // These PDFs have no text: that does not hold them back, it is only not known who they are made out to.
  const on = (fileName: string) => ({ fileName, recipient: [], before: null, hint: null });
  assert.deepEqual(out.reservations, [
    { requestIndex: 0, requests: [0], reservationId: 'E1', label: 'Gast E1', invoices: [on('Rechnung E1-1.pdf')] },
    { requestIndex: 2, requests: [2, 3], reservationId: 'E3', label: 'Gast E3', invoices: [on('Rechnung E3-1.pdf'), on('Rechnung E3-2.pdf')] },
  ]);
});

test('runInvoiceStep: one request for several stays brings the invoices of all of them', async () => {
  const bridge = fakeBridge({ E1: [PDF], E3: [PDF, PDF], E4: [PDF] });
  const several = { ...result(0, 'E1'), more: [result(0, 'E3').match!, result(0, 'E4').match!] };
  const out = await runInvoiceStep(bridge, [request({ allStays: true })], [several]);
  assert.deepEqual([out.step === 'DONE' && out.files.length, bridge.asked], [4, ['E1', 'E3', 'E4']]);
  assert.deepEqual(out.step === 'DONE' && out.reservations.map((r) => [r.requestIndex, r.reservationId]), [[0, 'E1'], [0, 'E3'], [0, 'E4']]);

  // The second one has no invoice yet: the others are attached, and the note says which one it is.
  const some = await runInvoiceStep(fakeBridge({ E1: [PDF], E4: [PDF] }), [request({ allStays: true })], [several]);
  assert.deepEqual(some.step === 'DONE' && [some.files.length, some.note], [2, 'Reservierung E3: In Fake gibt es noch keine Rechnung.']);

  // Expedia sends two of them: said once, for both.
  const expedia: PuzzelInvoiceBridge = { ...bridge, invoicesOf: async ({ reservationId }) => (reservationId === 'E1' ? { invoices: [{ fileName: 'a.pdf', pdf: PDF }], platform: null } : { invoices: [], platform: 'Expedia' }) };
  const part = await runInvoiceStep(expedia, [request({ allStays: true })], [several]);
  assert.match(part.step === 'DONE' ? (part.note ?? '') : '', /^Reservierung E3, Reservierung E4: Nicht angehängt: .* direkt von Expedia\.$/);
});

test('readEach: in order, the first one alone, a few at a time, and it stops after a failure', async () => {
  let running = 0;
  const most: number[] = [];
  const read = async (n: number) => {
    most.push(++running);
    await new Promise((r) => setTimeout(r, 2));
    running--;
    if (n === 7) throw new Error('offline');
    return n * 10;
  };
  const all = await readEach([1, 2, 3, 4, 5, 6], read);
  assert.deepEqual(all.map((r) => r.status === 'fulfilled' && r.value), [10, 20, 30, 40, 50, 60]);
  assert.deepEqual([most[0], Math.max(...most)], [1, 4]);
  const failed = await readEach([7, 1, 2], read);
  assert.deepEqual(failed.map((r) => r.status), ['rejected'], 'the others are not asked for');
  assert.deepEqual(await readEach([], read), []);
});

test('leftOutRequestsNote: only when the mail names more than the system takes', () => {
  assert.equal(leftOutRequestsNote(0), null);
  assert.equal(leftOutRequestsNote(1), 'Die E-Mail nennt mehr als 12 Reservierungen: 1 fehlt hier und muss von Hand erledigt werden.');
  assert.match(leftOutRequestsNote(8) ?? '', /8 fehlen hier und müssen/);
});

test('runInvoiceStep waits for the confirmation: a reservation that was only found gives no invoice', async () => {
  const bridge = fakeBridge();
  for (const results of [[result(0, 'E1'), result(1, 'E3', false)], [result(0, 'E1'), result(1, null)], [result(0, 'E1')], []]) {
    assert.deepEqual(await runInvoiceStep(bridge, [request(), request()], results), { step: 'TODO', note: CONFIRM_NOTE });
  }
  assert.deepEqual(bridge.asked, [], 'the hotel system is not even asked');
});

test('runInvoiceStep: a wish only EMMA can fulfil does not hold the invoice back', async () => {
  const bridge = fakeBridge();
  const amount = request({
    changes: [
      { field: 'company_name', value: 'Muster AG', note: null },
      { field: 'amount', value: '100', note: null },
    ],
  });
  // Here the PDF cannot be changed either: then a person has to look, because the reply says it was.
  const stuck = await runInvoiceStep(bridge, [amount], [result(0, 'E1')]);
  assert.match(stuck.step === 'TODO' ? stuck.note : '', /^Der Empfänger konnte nicht von selbst geändert werden: /);
  const asItIs = await runInvoiceStep(bridge, [amount], [result(0, 'E1')], { asItIs: true });
  assert.match(asItIs.step === 'DONE' ? (asItIs.note ?? '') : '', /nicht geändert .*Nicht geändert, das geht nur in EMMA: Betrag \(100\)\.$/);
  const vague = await runInvoiceStep(bridge, [request({ action: 'correct_and_reissue' })], [result(0, 'E1')]);
  assert.deepEqual([vague.step, vague.step === 'DONE' && vague.note], ['DONE', 'Nicht geändert, das geht nur in EMMA: Korrektur laut Mail.']);
});

test('runInvoiceStep: a stay without an invoice yet, and one that cannot be read', async () => {
  const two = [request(), request()];
  const results = [result(0, 'E1'), result(1, 'E2')];
  const part = await runInvoiceStep(fakeBridge(), two, results);
  assert.deepEqual(part.step === 'DONE' && [part.files.length, part.note], [1, 'Anfrage 2: In Fake gibt es noch keine Rechnung.']);
  const none = await runInvoiceStep(fakeBridge(), [request()], [result(0, 'E2')]);
  assert.deepEqual(none, { step: 'TODO', note: 'In Fake gibt es noch keine Rechnung. Bitte prüfen, ob der Text dazu passt.' });
  const html = await runInvoiceStep(fakeBridge({ E1: [Buffer.from('<html>')] }), [request()], results);
  assert.match(html.step === 'FAILED' ? html.note : '', /^Rechnung konnte nicht geholt werden: .*kein PDF/);
  const many = await runInvoiceStep(fakeBridge({ E1: Array(16).fill(PDF) }), [request()], results);
  assert.match(many.step === 'FAILED' ? many.note : '', /16 Rechnungen, eine Antwort kann höchstens 15/);
  assert.equal((await runInvoiceStep(fakeBridge(), [], [])).step, 'TODO');
});
