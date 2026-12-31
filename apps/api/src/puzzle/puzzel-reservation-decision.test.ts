import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { MAX_STAYS, emptyReservation, hideReservationDetails, type GuestRequest, type ReservationKeys, type StoredReservationSearch, type StoredSearchResult } from './puzzel-guest-request';
import {
  DecisionInputError,
  assignConfirmed,
  confirmedStays,
  parseChoice,
  parseChoices,
  reservationIdFrom,
  searchQuality,
  searchedAs,
  type DecisionRow,
  type ReservationDecision,
} from './puzzel-reservation-decision';
import { PuzzelReservationDecisionService } from './puzzel-reservation-decision.service';
import { PuzzelDraftService, withoutReservations } from './puzzel-draft.service';
import { readOnce, withEdited, type PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';
import { PuzzleService } from './puzzle.service';
import { PuzzelReplyService } from './puzzel-reply.service';
import type { ReservationCandidate, ReservationSource } from './puzzel-reservation-match';
import { searchRequests } from './puzzel-reservation-search.service';
import { MAX_LOOK_INTO, buildSearchPlan, runSearchPlan } from './puzzel-search-plan';
import { messagesHash } from './puzzel-sync-logic';

// All names and numbers below are made up.

/** No hotel but Bern has an EMMA sign-in here. */
const onlyBern = new PuzzelTicketHotelService({} as never, {} as never, {} as never, { of: async () => null } as never);
const invoicesFrom = (bridge: PuzzelInvoiceBridge) => ({ bridgeOf: async () => bridge }) as unknown as PuzzelTicketHotelService;

const request = (reservation: Partial<ReservationKeys>, action: GuestRequest['action'] = 'resend_only'): GuestRequest => ({
  action,
  label: 'x',
  reservation: { ...emptyReservation(), ...reservation },
  allStays: false,
  changes: [],
  sendTo: null,
});

const stay = (n: number, guest: string, arrivalDate: string, departureDate: string, more: Partial<ReservationCandidate> = {}): ReservationCandidate => ({
  reservationId: `010000000${n}`,
  label: `${guest} · ${arrivalDate}`,
  guestNames: [guest],
  arrivalDate,
  departureDate,
  ...more,
});

const MIA_1 = stay(1, 'BEISPIEL, MIA', '2026-11-10', '2026-11-12', { roomNumber: '410', companyNames: ['BEISPIEL, MIA', 'Muster AG'], references: ['BK-1'] });
const MIA_2 = stay(2, 'BEISPIEL, MIA', '2026-12-01', '2026-12-03');
const LEO = stay(3, 'MUSTER, LEO', '2026-12-20', '2026-12-22');

function hotel(list: ReservationCandidate[]): ReservationSource & { opened: string[]; listed: number } {
  const source = {
    opened: [] as string[],
    listed: 0,
    findByNumber: async (_kind: string, value: string) => list.filter((c) => c.reservationId === value),
    findByStay: async (from: string, to: string) => {
      source.listed++;
      return list.filter((c) => c.arrivalDate! <= to && c.departureDate! >= from);
    },
    contactsOf: async (id: string) => {
      source.opened.push(id);
      return { names: [], mails: [] };
    },
  };
  return source;
}

const confirmed = (reservationId: string, requestIndex = 0): ReservationDecision => ({ reservationId, requestIndex, decision: 'CONFIRMED' });
const rejected = (reservationId: string, requestIndex = 0): ReservationDecision => ({ reservationId, requestIndex, decision: 'REJECTED' });

test('reservationIdFrom: as people type it, and nothing else', () => {
  assert.equal(reservationIdFrom('0123456789'), '0123456789');
  assert.equal(reservationIdFrom(' 123 456 789 '), '0123456789');
  assert.equal(reservationIdFrom(123456), '0000123456');
  for (const bad of ['', '12345', '12345678901', 'BK-123456', "0123456789' or 1", null, undefined, {}, ['0123456789']]) {
    assert.throws(() => reservationIdFrom(bad), DecisionInputError, String(bad));
  }
});

test('parseChoices: one or several reservations per request, only requests that exist', () => {
  assert.deepEqual(parseChoices([{ requestIndex: 0, reservationId: '100000001' }, { requestIndex: 1, reservationId: '0100000002' }], 2), [
    { requestIndex: 0, reservationId: '0100000001' },
    { requestIndex: 1, reservationId: '0100000002' },
  ]);
  assert.deepEqual(parseChoice({ reservationId: '100000001' }, 1), { requestIndex: 0, reservationId: '0100000001' });
  const one = { requestIndex: 0, reservationId: '100000001' };
  assert.deepEqual(parseChoices([one, { ...one, reservationId: '100000002' }, one], 1).map((c) => c.reservationId), ['0100000001', '0100000002'], 'the same one twice counts once');
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ requestIndex: 0, reservationId: String(100000001 + i) }));
  assert.equal(parseChoices(many(MAX_STAYS), 1).length, MAX_STAYS);
  for (const bad of [undefined, 'x', [], many(MAX_STAYS + 1), [{ ...one, requestIndex: 2 }], [{ ...one, requestIndex: '0' }], [{ ...one, requestIndex: -1 }], [null]]) {
    assert.throws(() => parseChoices(bad, 2), DecisionInputError, JSON.stringify(bad));
  }
  assert.throws(() => parseChoice(one, 0), DecisionInputError, 'the analysis has no request');
});

test('assignConfirmed: by number, then the same request, then where it fits', () => {
  const at = (requests: GuestRequest[], list: { c: ReservationCandidate; index: number }[]) =>
    [...assignConfirmed(requests, list.map(({ c, index }) => ({ reservationId: c.reservationId, requestIndex: index, candidate: c })))].flatMap(([i, stays]) => stays.map((c) => [i, c.reservationId]));
  // One request: always this one, also when the mail names other dates (the person has seen both).
  assert.deepEqual(at([request({ guestName: 'Nina Niemand' })], [{ c: LEO, index: 0 }]), [[0, LEO.reservationId]]);
  // A newer analysis has the requests in another order.
  const mia = request({ guestName: 'Mia Beispiel' });
  const leo = request({ guestName: 'Leo Muster' });
  assert.deepEqual(at([leo, mia], [{ c: MIA_1, index: 0 }, { c: LEO, index: 1 }]), [[1, MIA_1.reservationId], [0, LEO.reservationId]]);
  assert.deepEqual(at([mia, request({ reservationNumber: '100000003' })], [{ c: LEO, index: 0 }]), [[1, LEO.reservationId]], 'the mail names its number');
  assert.deepEqual(at([mia, leo], [{ c: MIA_1, index: 5 }]), [[0, MIA_1.reservationId]], 'the request it was made for is gone');
  assert.deepEqual(at([mia, leo], [{ c: MIA_1, index: 0 }, { c: MIA_2, index: 0 }]), [[0, MIA_1.reservationId], [0, MIA_2.reservationId]], 'both were confirmed for the first one');
  // The newer analysis has a request for each of them.
  const second = request({ guestName: 'Mia Beispiel', arrivalDate: '2026-12-01' });
  assert.deepEqual(at([request({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-10' }), second], [{ c: MIA_1, index: 0 }, { c: MIA_2, index: 0 }]), [[0, MIA_1.reservationId], [1, MIA_2.reservationId]]);
  assert.deepEqual(at([leo, mia], [{ c: MIA_1, index: 7 }, { c: MIA_2, index: 7 }]), [[1, MIA_1.reservationId], [1, MIA_2.reservationId]], 'both go where they fit');
  // A number that is not known here cannot be compared: it stays where it was confirmed.
  assert.deepEqual([...assignConfirmed([mia, leo], [{ reservationId: '0999999999', requestIndex: 1, candidate: null }]).keys()], [1]);
});

test('assignConfirmed: the guest has written again and names another stay', () => {
  const at = (requests: GuestRequest[], beforeNewestMail: boolean, candidate: ReservationCandidate | null = MIA_1) =>
    [...assignConfirmed(requests, [{ reservationId: MIA_1.reservationId, requestIndex: 0, candidate, beforeNewestMail }]).keys()];
  const others: [string, GuestRequest][] = [
    ['number', request({ guestName: 'Mia Beispiel', reservationNumber: '100000002' })],
    ['number, with the dates of the first one', request({ reservationNumber: '100000002', arrivalDate: '2026-11-10' })],
    ['dates', request({ guestName: 'Mia Beispiel', arrivalDate: '2026-12-01', departureDate: '2026-12-03' })],
    ['period', request({ guestName: 'Mia Beispiel', periodFrom: '2026-12-01', periodTo: '2026-12-31' })],
    ['booking number', request({ bookingReference: '4417882310' })],
  ];
  for (const [what, r] of others) assert.deepEqual([at([r], true), at([r], false)], [[], [0]], what);
  const same = [
    request({}),
    request({ guestName: 'Nina Niemand' }),
    request({ reservationNumber: '100 000 001', arrivalDate: '2026-12-01' }),
    request({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-11' }),
    request({ periodFrom: '2026-11-01', periodTo: '2026-11-30' }),
    request({ bookingReference: 'Buchung BK-1' }),
    request({ reservationNumber: 'unbekannt' }),
  ];
  for (const r of same) assert.deepEqual(at([r], true), [0], JSON.stringify(r.reservation));
  // The first one is still in the mails, behind the new one: it goes there.
  assert.deepEqual(at([others[0][1], request({ guestName: 'Mia Beispiel' })], true), [1]);
  // Not readable now: only the number of the hotel tells.
  assert.deepEqual([at([others[0][1]], true, null), at([others[2][1]], true, null), at([others[4][1]], true, null)], [[], [0], [0]]);
});

test('assignConfirmed: several stays confirmed for one request stay together when the next mail names one of them', () => {
  const at = (r: GuestRequest, ...list: [ReservationCandidate, number][]) =>
    (assignConfirmed([r], list.map(([c, requestIndex]) => ({ reservationId: c.reservationId, requestIndex, candidate: c, beforeNewestMail: true }))).get(0) ?? []).map((c) => c.reservationId);
  const first = request({ guestName: 'Mia Beispiel', reservationNumber: '100000001' });
  // Two rooms: the mail names only the number of the first one.
  assert.deepEqual(at(first, [MIA_1, 0], [MIA_2, 0]), [MIA_1.reservationId, MIA_2.reservationId]);
  // The second one was confirmed for another request.
  assert.deepEqual(at(first, [MIA_1, 0], [MIA_2, 1]), [MIA_1.reservationId]);
});

test('searchRequests: a new mail about another stay is searched, not answered with the one confirmed before', async () => {
  const source = hotel([MIA_1, MIA_2, LEO]);
  const before = { ...confirmed(MIA_1.reservationId), beforeNewestMail: true };
  const second = request({ guestName: 'Mia Beispiel', reservationNumber: '0100000002' });
  const [one] = await searchRequests(source, [second], '2027-01-05', null, [before]);
  assert.deepEqual([one.match?.reservationId, one.confirmed, one.more], [MIA_2.reservationId, false, []], 'a person has to confirm it');
  const both = await searchRequests(source, [second, request({ reservationNumber: '0100000001' })], '2027-01-05', null, [before]);
  assert.deepEqual(both.map((r) => [r.match?.reservationId, r.confirmed]), [[MIA_2.reservationId, false], [MIA_1.reservationId, true]]);
  // Decided with this mail at hand: a wrong number in it is corrected.
  const [corrected] = await searchRequests(source, [second], '2027-01-05', null, [confirmed(MIA_1.reservationId)]);
  assert.deepEqual([corrected.match?.reservationId, corrected.confirmed], [MIA_1.reservationId, true]);
});

test('searchRequests: a confirmed reservation that cannot be read keeps what was known, above all the doubt about the sender', async () => {
  const sender = { address: 'x@example.com', name: 'Nina Muster', signedName: null, signedCompany: null, codes: [] };
  const requests = [request({ reservationNumber: LEO.reservationId })];
  const found = await searchRequests(hotel([LEO]), requests, '2027-01-05', sender);
  assert.deepEqual([found[0].confirmed, found[0].sender], [false, { fits: false, reason: 'last_name' }]);

  const silent = { ...hotel([]), findByNumber: async () => Promise.reject(new Error('offline')) };
  const [kept] = await searchRequests(silent, requests, '2027-01-05', sender, [confirmed(LEO.reservationId)], found);
  assert.deepEqual([kept.confirmed, kept.match, kept.sender], [true, found[0].match, { fits: false, reason: 'last_name' }]);
  const [again] = await searchRequests(silent, requests, '2027-01-05', sender, [confirmed(LEO.reservationId)], [kept]);
  assert.deepEqual(again.sender, kept.sender, 'also the next time');

  // One of several offered, each with its own check.
  const doubt = { fits: false, reason: 'other_email' as const };
  const offered = { ...found[0], status: 'choose' as const, match: null, sender: null, candidates: [{ ...found[0].match!, sender: doubt }] };
  assert.deepEqual((await searchRequests(silent, requests, '2027-01-05', sender, [confirmed(LEO.reservationId)], [offered]))[0].sender, doubt);
  const [unknown] = await searchRequests(silent, requests, '2027-01-05', sender, [confirmed('0999999999')], found);
  assert.deepEqual([unknown.match, unknown.sender], [{ reservationId: '0999999999', label: 'Reservierung 0999999999', stay: null }, null]);
});

test('searchRequests: a confirmed reservation is taken without a search and shown with its data', async () => {
  const source = hotel([MIA_1, MIA_2, LEO]);
  const requests = [request({ guestName: 'Mia Beispiel' })];
  const before = await searchRequests(source, requests, '2027-01-05');
  assert.deepEqual([before[0].status, before[0].confirmed, before[0].candidates.length], ['choose', false, 2]);
  assert.deepEqual(before[0].candidates[0].stay, {
    guestName: 'BEISPIEL, MIA',
    arrivalDate: '2026-11-10',
    departureDate: '2026-11-12',
    roomNumber: '410',
    companies: ['Muster AG'],
    references: ['BK-1'],
  });

  source.listed = 0;
  const [r] = await searchRequests(source, requests, '2027-01-05', null, [confirmed(MIA_2.reservationId)]);
  assert.deepEqual([r.status, r.confirmed, r.match?.reservationId, r.candidates, r.steps, source.listed], ['found', true, MIA_2.reservationId, [], [], 0]);

  const [typed] = await searchRequests(source, requests, '2027-01-05', null, [confirmed('0999999999')]);
  assert.deepEqual(typed.match, { reservationId: '0999999999', label: 'Reservierung 0999999999', stay: null }, 'need not be stored in PrizeBern');
});

test('searchRequests: a rejected reservation is not offered again, and lets the other one be found', async () => {
  const requests = [request({ guestName: 'Mia Beispiel' })];
  const [r] = await searchRequests(hotel([MIA_1, MIA_2]), requests, '2027-01-05', null, [rejected(MIA_1.reservationId)]);
  assert.deepEqual([r.status, r.confirmed, r.match?.reservationId], ['found', false, MIA_2.reservationId], 'found, but a person still has to say so');
  const [none] = await searchRequests(hotel([MIA_1]), [request({ reservationNumber: '0100000001' })], '2027-01-05', null, [rejected(MIA_1.reservationId)]);
  assert.equal(none.status, 'not_found');
});

test('all stays of a guest: offered with a look at the sender, confirmed together, each stays with its request', async () => {
  const MIA_3 = stay(4, 'BEISPIEL, MIA', '2026-11-20', '2026-11-21');
  const sender = { address: 'mia@example.com', name: 'Mia Beispiel', signedName: 'Mia Beispiel', signedCompany: null, codes: [] };
  const requests = [{ ...request({ guestName: 'Mia Beispiel', periodFrom: '2026-11-01', periodTo: '2026-12-31' }), allStays: true }, request({ guestName: 'Leo Muster' })];
  const source = emma([MIA_2, MIA_1, LEO, MIA_3], { [MIA_1.reservationId]: { mails: ['mia@example.com'] }, [MIA_3.reservationId]: { mails: ['mia.b@other.example.com'] } });
  const [all, leo] = await searchRequests(source, requests, '2027-01-05', sender);
  assert.deepEqual([all.status, all.more, all.sender], ['choose', [], null]);
  assert.deepEqual(all.candidates.map((c) => [c.reservationId, c.sender]), [
    [MIA_1.reservationId, { fits: true, reason: 'email' }],
    [MIA_3.reservationId, { fits: false, reason: 'other_email' }],
    [MIA_2.reservationId, { fits: false, reason: 'name_only' }],
  ]);
  assert.equal(leo.match?.sender, undefined, 'one reservation: the check stands at the request');

  // A colleague of the hotel forwarded it: nobody knows whose stays these are.
  const [forwarded] = await searchRequests(source, requests, '2027-01-05', { ...sender, address: 'front.office@radissonhotels.com' });
  assert.deepEqual(forwarded.candidates.map((c) => c.sender), [null, null, null]);

  const [done] = await searchRequests(source, requests, '2027-01-05', sender, [confirmed(MIA_2.reservationId), confirmed('0999999999'), confirmed(MIA_1.reservationId)]);
  assert.deepEqual([done.status, done.confirmed, done.candidates], ['found', true, []]);
  assert.deepEqual(confirmedStays(done).map((s) => s.reservationId), [MIA_1.reservationId, MIA_2.reservationId, '0999999999'], 'by arrival, unknown ones last');
  assert.deepEqual(done.sender?.fits, true);
  const [doubt] = await searchRequests(source, requests, '2027-01-05', { ...sender, address: 'x@example.com', name: 'Nina Beispiel', signedName: null }, [confirmed(MIA_1.reservationId), confirmed(MIA_2.reservationId)]);
  assert.equal(doubt.sender?.fits, false);
  const hidden = hideReservationDetails({ searchedAt: 'now', source: 'x', mailDay: null, results: [done, all] });
  assert.doesNotMatch(JSON.stringify(hidden.results.map((r) => ({ ...r, steps: [] }))), /01000000|0999999999|BEISPIEL|other_email/);
});

test('more reservations than can be shown: the person is told', async () => {
  const many = Array.from({ length: MAX_STAYS + 3 }, (_, i) => ({ ...MIA_2, reservationId: String(200000001 + i).padStart(10, '0') }));
  const [r] = await searchRequests(hotel(many), [request({ guestName: 'Mia Beispiel' })], '2027-01-05');
  assert.equal(r.candidates.length, MAX_STAYS);
  assert.match(r.note ?? '', /Von 18 werden nur die ersten 15 gezeigt\.$/);
});

test('searchRequests: two requests about one stay need one confirmation, others are still searched', async () => {
  const requests = [request({ reservationNumber: '0100000003' }), request({ reservationNumber: '0100000003' }, 'complaint'), request({ reservationNumber: '0100000002' })];
  const results = await searchRequests(hotel([MIA_1, MIA_2, LEO]), requests, '2027-01-05', null, [confirmed(LEO.reservationId)]);
  assert.deepEqual(results.map((r) => [r.match?.reservationId, r.confirmed]), [
    [LEO.reservationId, true],
    [LEO.reservationId, true],
    [MIA_2.reservationId, false],
  ]);
});

test('one reservation for two requests: a choice counts for the request it was made for, also when the mail says something else there', async () => {
  // The first request names another guest, so the search only offers Mia's stay for it.
  const requests = [request({ bookingReference: 'BK-1', guestName: 'Nina Niemand', arrivalDate: '2026-11-10' }), request({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-10' })];
  const source = { ...hotel([MIA_1, LEO]), findByNumber: async (_kind: string, value: string) => [MIA_1, LEO].filter((c) => c.reservationId === value || !!c.references?.includes(value)) };
  const [mia, leo] = [MIA_1.reservationId, LEO.reservationId];
  const search = (decisions: ReservationDecision[], before: StoredSearchResult[], change = {}) => searchRequests(source, requests, '2027-01-05', null, decisions, before, change);
  const seen = (results: StoredSearchResult[]) => results.map((r) => (r.confirmed ? confirmedStays(r).map((h) => h.reservationId).join() : `${r.status}:${[r.match, ...r.candidates].flatMap((h) => h?.reservationId ?? []).join()}`));

  const first = await search([confirmed(mia, 1)], []);
  assert.deepEqual(seen(first), [`choose:${mia}`, mia]);
  // The decision is stored once per reservation, with the request it was made for last.
  const chosen = await search([confirmed(mia, 0)], first, { chosen: [{ requestIndex: 0, reservationId: mia }] });
  assert.deepEqual(seen(chosen), [mia, mia]);
  assert.deepEqual(seen(await search([confirmed(mia, 0)], chosen)), [mia, mia], 'searched again');
  assert.deepEqual(seen(await search([confirmed(mia, 0)], first, {})), [`choose:${mia}`, mia], 'without the click nobody knows');

  // Corrected: the first request gets another one, the second one keeps its own.
  const corrected = await search([confirmed(mia, 1), confirmed(leo, 0)], chosen, { chosen: [{ requestIndex: 0, reservationId: leo }] });
  assert.deepEqual(seen(corrected), [leo, mia]);
  // "Wrong reservation" at the first request only: it is not offered there again.
  const released = await search([confirmed(mia, 1)], chosen, { released: { requestIndex: 0, reservationId: mia } });
  assert.deepEqual([seen(released), released[0].notThis], [['not_found:', mia], [mia]]);
  const again = await search([confirmed(mia, 1)], released);
  assert.deepEqual([seen(again), again[0].notThis], [['not_found:', mia], [mia]]);
  const back = await search([confirmed(mia, 0)], again, { chosen: [{ requestIndex: 0, reservationId: mia }] });
  assert.deepEqual([seen(back), back[0].notThis], [[mia, mia], undefined]);
  // Taken back, or the guest has written again: nothing is held on to.
  assert.deepEqual(seen(await search([], chosen)), [`choose:${mia}`, `found:${mia}`]);
  assert.deepEqual(seen(await search([{ ...confirmed(mia, 0), beforeNewestMail: true }], [])), [`choose:${mia}`, mia]);
  assert.doesNotMatch(JSON.stringify(hideReservationDetails({ searchedAt: 'now', source: 'x', mailDay: null, results: released })), /0100000001/);
});

test('one reservation for several requests: "Wrong reservation" counts for the request it was said at', async () => {
  const [one, two] = [MIA_1.reservationId, MIA_2.reservationId];
  const at = (requestIndex: number, reservationId: string) => ({ requestIndex, reservationId });
  const rejected = (id: string): ReservationDecision => ({ ...confirmed(id, 0), decision: 'REJECTED' });
  const requests = [request({ guestName: 'Mia Beispiel', arrivalDate: '2026-11-10' }), request({ guestName: 'Mia Beispiel' })];
  const search = (decisions: ReservationDecision[], before: StoredSearchResult[], change = {}) => searchRequests(hotel([MIA_1, MIA_2]), requests, '2027-01-05', null, decisions, before, change);
  const seen = (results: StoredSearchResult[]) => results.map((r) => `${r.confirmed ? 'yes' : r.status}:${[r.match, ...r.candidates].flatMap((h) => h?.reservationId ?? []).join()}`);

  const first = await search([], []);
  assert.deepEqual(seen(first), [`found:${one}`, `choose:${one},${two}`]);
  // It is still offered for the second one: with one left, the page would take that by itself.
  const wrong = await search([rejected(one)], first, { released: at(0, one) });
  assert.deepEqual([seen(wrong)[1], wrong[0].match?.reservationId === one], [`choose:${one},${two}`, false]);
  assert.deepEqual(seen(await search([rejected(one)], wrong)), seen(wrong), 'searched again');
  assert.equal((await search([rejected(one)], []))[1].match?.reservationId, two, 'after a new analysis it is left out for the ticket');
  // Chosen for the second one: it does not come back at the first one.
  const chosen = await search([confirmed(one, 1)], wrong, { chosen: [at(1, one)] });
  assert.deepEqual([chosen[0].match?.reservationId === one, seen(chosen)[1]], [false, `yes:${one}`]);
  // Taken back: as in the beginning.
  assert.deepEqual(seen(await search([], wrong, { forgiven: one })), seen(first));
});

test('what a person has decided for one request does not change with the next search', async () => {
  // Both name the number, but another guest.
  const requests = [request({ reservationNumber: LEO.reservationId, guestName: 'Mia Beispiel' }), request({ guestName: 'Leo Muster', arrivalDate: '2026-11-10' }), request({ reservationNumber: LEO.reservationId, guestName: 'Mia Beispiel' })];
  const search = (decisions: ReservationDecision[], before: StoredSearchResult[], change = {}) => searchRequests(hotel([LEO]), requests, '2027-01-05', null, decisions, before, change);
  const first = await search([], []);
  const chosen = await search([confirmed(LEO.reservationId, 1)], first, { chosen: [{ requestIndex: 1, reservationId: LEO.reservationId }] });
  assert.deepEqual(chosen.map((r) => r.confirmed), [false, true, false]);
  assert.deepEqual((await search([confirmed(LEO.reservationId, 1)], chosen)).map((r) => r.confirmed), [false, true, false]);

  // Confirmed before the newest mail, and shown for its analysis: a click elsewhere does not take one of the two away.
  const [mia, second] = [MIA_1.reservationId, MIA_2.reservationId];
  const two = [request({ guestName: 'Nina Niemand' }), request({ reservationNumber: mia, guestName: 'Mia Beispiel' })];
  const old = [mia, second].map((id) => ({ ...confirmed(id, 1), beforeNewestMail: true }));
  const shown = await searchRequests(hotel([MIA_1, MIA_2]), two, '2027-01-05', null, old, []);
  assert.deepEqual(confirmedStays(shown[1]).map((h) => h.reservationId).sort(), [mia, second].sort());
  const after = await searchRequests(hotel([MIA_1, MIA_2]), two, '2027-01-05', null, [confirmed(mia, 0), old[1]], shown, { chosen: [{ requestIndex: 0, reservationId: mia }] });
  assert.deepEqual(after.map((r) => confirmedStays(r).map((h) => h.reservationId).sort()), [[mia], [mia, second].sort()]);
});

test('"Wrong reservation" at a request whose mail names that very number', async () => {
  const requests = [request({ reservationNumber: LEO.reservationId }), request({ reservationNumber: LEO.reservationId })];
  const mine = LEO.reservationId;
  const both = await searchRequests(hotel([LEO]), requests, '2027-01-05', null, [confirmed(mine, 0)]);
  assert.deepEqual(both.map((r) => r.confirmed), [true, true]);
  const results = await searchRequests(hotel([LEO]), requests, '2027-01-05', null, [confirmed(mine, 1)], both, { released: { requestIndex: 0, reservationId: mine } });
  assert.deepEqual(results.map((r) => [r.status, r.confirmed]), [['not_found', false], ['found', true]]);
});

test('a confirmed reservation is compared with the sender, and hidden from people without the right', async () => {
  const sender = { address: 'x@example.com', name: 'Nina Niemand', signedName: null, signedCompany: null, codes: [] };
  const results = await searchRequests(hotel([LEO]), [request({})], '2027-01-05', sender, [confirmed(LEO.reservationId)]);
  assert.deepEqual(results[0].sender, { fits: true, reason: 'stranger' });
  const hidden = hideReservationDetails({ searchedAt: 'now', source: 'x', mailDay: null, results });
  assert.doesNotMatch(JSON.stringify(hidden), /0100000003|MUSTER/);
});

// ---------------------------------------------------------------------------
// Instructions for a source that can search by mail address and open reservations (EMMA)
// ---------------------------------------------------------------------------

const ctx = (senderAddress: string | null = null) => ({ mailDay: '2027-01-05', action: 'resend_only' as const, senderAddress });
const keys = (over: Partial<ReservationKeys>): ReservationKeys => ({ ...emptyReservation(), ...over });
const kinds = (over: Partial<ReservationKeys>, sender?: string) => buildSearchPlan(keys(over), ctx(sender)).steps.map((s) => `${s.kind}:${s.strength}`);

test('plan: the guest address is searched with the dates, then in the time of the mail', () => {
  const guestEmail = 'mia@example.com';
  assert.deepEqual(kinds({ guestEmail, arrivalDate: '2026-11-10' }), ['addressStay:strong', 'addressPeriod:weak']);
  assert.deepEqual(kinds({ guestEmail }, 'Mia@Example.com'), ['addressPeriod:strong'], 'the reply goes to this address anyway');
  assert.deepEqual(kinds({ guestName: 'Mia Beispiel' }, guestEmail).filter((k) => k.startsWith('address')), [], 'the sender may write for somebody else');
  assert.deepEqual(kinds({ guestEmail: 'front.office@radissonhotels.com' }), [], 'a colleague is not the guest');
  const [step] = buildSearchPlan(keys({ guestEmail, periodFrom: '2026-11-01', periodTo: '2026-11-30' }), ctx()).steps;
  assert.deepEqual(step.query, { by: 'address', address: guestEmail, from: '2026-10-31', to: '2026-12-01' });
});

/** Like EMMA: finds addresses and tells who is on a reservation. */
function emma(list: ReservationCandidate[], contacts: Record<string, { names?: string[]; mails?: string[] }>) {
  const source = hotel(list);
  return Object.assign(source, {
    findByAddress: async (address: string) => list.filter((c) => contacts[c.reservationId]?.mails?.includes(address)),
    contactsOf: async (id: string) => {
      source.opened.push(id);
      return { names: contacts[id]?.names ?? [], mails: contacts[id]?.mails ?? [] };
    },
  });
}

test('search by address: found with it, skipped where the source cannot', async () => {
  const plan = () => buildSearchPlan(keys({ guestEmail: 'leo@example.com' }), ctx('leo@example.com'));
  const r = await runSearchPlan(emma([MIA_1, LEO], { [LEO.reservationId]: { mails: ['leo@example.com'] } }), plan());
  assert.ok(r.status === 'found' && r.match.reservationId === LEO.reservationId && r.via === 'addressPeriod');
  const stored = await runSearchPlan(hotel([MIA_1, LEO]), plan());
  assert.deepEqual([stored.status, stored.steps[0].outcome], ['not_found', 'unsupported']);
});

test('the address or the other guest on the reservation decides between equal names', async () => {
  const two = [MIA_1, MIA_2];
  const byAddress = await runSearchPlan(emma(two, { [MIA_1.reservationId]: { mails: ['other@example.com'] }, [MIA_2.reservationId]: { mails: ['mia@example.com'] } }), buildSearchPlan(keys({ guestName: 'Mia Beispiel' }), ctx('mia@example.com')));
  assert.ok(byAddress.status === 'found' && byAddress.match.reservationId === MIA_2.reservationId);
  const together = buildSearchPlan(keys({ guestName: 'Mia Beispiel', otherGuestNames: 'Jan Probe' }), ctx());
  const byGuest = await runSearchPlan(emma(two, { [MIA_1.reservationId]: { names: ['PROBE, JAN'] }, [MIA_2.reservationId]: { names: ['ANDERS, KIM'] } }), together);
  assert.ok(byGuest.status === 'found' && byGuest.match.reservationId === MIA_1.reservationId);
  // Nothing is known about one of them: a person has to look.
  const unknown = await runSearchPlan(emma(two, { [MIA_1.reservationId]: { names: ['BEISPIEL, MIA'] } }), buildSearchPlan(keys({ guestName: 'Mia Beispiel' }), ctx('mia@example.com')));
  assert.equal(unknown.status, 'choose');
});

test('a long list is not opened one by one, and an address on many stays is not a guest', async () => {
  const many = Array.from({ length: MAX_LOOK_INTO + 1 }, (_, i) => ({ ...MIA_2, reservationId: `020000000${i}` }));
  const contacts = Object.fromEntries(many.map((c) => [c.reservationId, { mails: ['agency@example.com'] }]));
  const source = emma(many, contacts);
  await runSearchPlan(source, buildSearchPlan(keys({ guestName: 'Mia Beispiel' }), ctx()));
  assert.deepEqual(source.opened, []);
  const agency = await runSearchPlan(emma(many, contacts), buildSearchPlan(keys({ guestEmail: 'agency@example.com' }), ctx('agency@example.com')));
  assert.equal(agency.status, 'not_found');
});

// ---------------------------------------------------------------------------
// Hit rate
// ---------------------------------------------------------------------------

const searched = (over: Partial<StoredSearchResult>): StoredReservationSearch => ({
  searchedAt: 'now',
  source: 'x',
  mailDay: null,
  results: [{ requestIndex: 0, status: 'not_found', via: null, match: null, more: [], confirmed: false, candidates: [], sender: null, note: null, steps: [], ...over }],
});
const hit = (id: string) => ({ reservationId: id, label: '', stay: null });

test('searchedAs: what the search had said, only as long as nobody had decided', () => {
  const choice = { requestIndex: 0, reservationId: 'A' };
  assert.deepEqual(searchedAs(searched({ status: 'found', via: 'guestArrival', match: hit('A') }), choice), { searchStatus: 'found', searchVia: 'guestArrival', suggested: true });
  assert.deepEqual(searchedAs(searched({ status: 'found', via: 'guestArrival', match: hit('B') }), choice), { searchStatus: 'found', searchVia: 'guestArrival', suggested: false });
  assert.deepEqual(searchedAs(searched({ status: 'choose', candidates: [hit('B'), hit('A')] }), choice), { searchStatus: 'choose', searchVia: null, suggested: true });
  const nothing = { searchStatus: null, searchVia: null, suggested: false };
  assert.deepEqual(searchedAs(searched({ status: 'found', match: hit('A'), confirmed: true }), choice), nothing);
  assert.deepEqual(searchedAs(null, choice), nothing);
});

test('searchQuality counts each request once', () => {
  const row = (ticketId: string, decision: DecisionRow['decision'], searchStatus: string | null, suggested: boolean, requestIndex = 0): DecisionRow => ({
    ticketId,
    reservationId: `${ticketId}-${decision}-${suggested}`,
    decision,
    requestIndex,
    searchStatus,
    suggested,
  });
  assert.deepEqual(searchQuality([]), { right: 0, suggested: 0, wrong: 0, notFound: 0 });
  assert.deepEqual(
    searchQuality([
      row('right', 'CONFIRMED', 'found', true),
      row('right', 'CONFIRMED', 'found', true, 1),
      row('picked', 'CONFIRMED', 'choose', true),
      row('picked', 'REJECTED', 'choose', true),
      row('typed', 'CONFIRMED', 'not_found', false),
      row('typedOverOffers', 'CONFIRMED', 'choose', false),
      row('typedOverFound', 'CONFIRMED', 'found', false),
      row('wrongThenRight', 'REJECTED', 'found', true),
      row('wrongThenRight', 'CONFIRMED', 'found', true),
      row('wrongOnly', 'REJECTED', 'found', true),
      row('offerRefused', 'REJECTED', 'choose', true),
      row('oneRefusedOtherTaken', 'REJECTED', 'choose', true),
      row('oneRefusedOtherTaken', 'CONFIRMED', 'found', true),
      row('neverSearched', 'CONFIRMED', null, false),
      // Several for one request: found, and one more typed in; picked from the offers.
      row('foundAndOneMore', 'CONFIRMED', 'found', false),
      row('foundAndOneMore', 'CONFIRMED', 'found', true),
      row('allOffered', 'CONFIRMED', 'choose', true),
      row('allOffered', 'CONFIRMED', 'choose', true),
    ]),
    { right: 3, suggested: 3, wrong: 3, notFound: 2 },
  );
});

// ---------------------------------------------------------------------------
// Services, with a small in-memory database
// ---------------------------------------------------------------------------

type Row = { ticketId: string; reservationId: string; decision: string; requestIndex: number; searchStatus: string | null; searchVia: string | null; suggested: boolean; decidedByUserId: string; createdAt: Date; updatedAt: Date };

function decisionService(search: StoredReservationSearch | null, team = 'PZ | Billing Bern', requests = [request({ guestName: 'Mia Beispiel' })]) {
  const rows: Row[] = [];
  const table = {
    findMany: async ({ where }: { where: { ticketId?: string; decision?: string; reservationId?: { in: string[] } } }) =>
      rows.filter((r) => (!where.ticketId || r.ticketId === where.ticketId) && (!where.decision || r.decision === where.decision) && (!where.reservationId || where.reservationId.in.includes(r.reservationId))),
    deleteMany: async ({ where }: { where: { ticketId: string; decision?: string; requestIndex?: { in: number[] }; reservationId: string | { in?: string[]; notIn?: string[] } } }) => {
      const id = typeof where.reservationId === 'string' ? { in: [where.reservationId] } : where.reservationId;
      const isMeant = (r: Row) => (!id.in || id.in.includes(r.reservationId)) && !('notIn' in id && id.notIn?.includes(r.reservationId)) && (!where.requestIndex || where.requestIndex.in.includes(r.requestIndex));
      const gone = rows.filter((r) => r.ticketId === where.ticketId && isMeant(r) && (!where.decision || r.decision === where.decision));
      for (const g of gone) rows.splice(rows.indexOf(g), 1);
    },
    updateMany: async ({ where, data }: { where: { ticketId: string; reservationId: string; requestIndex: { in: number[] } }; data: Partial<Row> }) => {
      for (const r of rows) if (r.ticketId === where.ticketId && r.reservationId === where.reservationId && where.requestIndex.in.includes(r.requestIndex)) Object.assign(r, data);
    },
    upsert: async ({ where, create, update }: { where: { ticketId_reservationId: { ticketId: string; reservationId: string } }; create: Row; update: Partial<Row> }) => {
      const key = where.ticketId_reservationId;
      const known = rows.find((r) => r.ticketId === key.ticketId && r.reservationId === key.reservationId);
      if (known) Object.assign(known, update);
      else rows.push({ ...create, createdAt: new Date(), updatedAt: new Date() });
    },
  };
  const prisma = {
    puzzelTicket: { findUnique: async () => ({ team: { name: team }, analysis: { details: { schemaVersion: 3, requests, reservationSearch: search } } }) },
    puzzelTicketReservation: table,
    user: { findMany: async () => [{ id: 'u1', name: 'Anna Probe' }] },
    $transaction: async (fn: (tx: unknown) => Promise<void>) => fn(prisma),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { service: new PuzzelReservationDecisionService(prisma as any, onlyBern), rows };
}

test('confirm, correct and undo: one confirmed reservation per request, with what the search had said', async () => {
  const { service, rows } = decisionService(searched({ status: 'found', via: 'guestMailWindow', match: hit('0100000001') }));
  await service.confirm('t1', 'u1', [{ requestIndex: 0, reservationId: '100000001' }]);
  assert.deepEqual(rows.map((r) => [r.reservationId, r.decision, r.searchStatus, r.searchVia, r.suggested]), [['0100000001', 'CONFIRMED', 'found', 'guestMailWindow', true]]);
  assert.deepEqual((await service.quality()).right, 1);

  const seen = await service.view('t1');
  assert.deepEqual(seen.confirmed.map((c) => [c.reservationId, c.byName]), [['0100000001', 'Anna Probe']]);
  await service.undo('t1', '0100000001');
  assert.deepEqual(rows, []);
});

test('several for one request: what is sent is what counts afterwards', async () => {
  const known = searched({ status: 'found', match: hit('0100000001'), more: [hit('0100000002')], confirmed: true });
  const { service, rows } = decisionService(known);
  const all = (...ids: string[]) => ids.map((reservationId) => ({ requestIndex: 0, reservationId }));
  await service.confirm('t1', 'u1', all('0100000001', '0100000002'));
  assert.deepEqual(rows.map((r) => r.reservationId), ['0100000001', '0100000002']);
  await service.confirm('t1', 'u1', all('0100000002', '0100000003'));
  assert.deepEqual(rows.map((r) => r.reservationId).sort(), ['0100000002', '0100000003'], 'the first one is no longer ticked');
  await service.undo('t1', '0100000003');
  assert.deepEqual(rows.map((r) => r.reservationId), ['0100000002']);
});

test('a correction after the first click replaces it and counts as a wrong hit', async () => {
  const { service, rows } = decisionService(searched({ status: 'found', match: hit('0100000001'), confirmed: true }));
  rows.push({ ticketId: 't1', reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, searchStatus: 'found', searchVia: 'guestMailWindow', suggested: true, decidedByUserId: 'u1', createdAt: new Date(), updatedAt: new Date() });
  await service.confirm('t1', 'u1', [{ requestIndex: 0, reservationId: '0100000002' }]);
  assert.deepEqual(rows.map((r) => [r.reservationId, r.searchStatus, r.suggested]), [['0100000002', 'found', false]]);
  const { days, ...quality } = await service.quality();
  assert.deepEqual([quality, days], [{ right: 0, suggested: 0, wrong: 1, notFound: 0 }, 90]);
});

test('confirmed for a new mail: the reservation of the mail before does not come back beside it with the third one', async () => {
  // The second mail names 0100000002, so 0100000001 is not used for it, and the search found the other one.
  const { service, rows } = decisionService(searched({ status: 'found', via: 'reservationNumber', match: hit(MIA_2.reservationId) }));
  const old = { ticketId: 't1', decision: 'CONFIRMED', requestIndex: 0, searchStatus: 'found', searchVia: null, suggested: true, decidedByUserId: 'u1', createdAt: new Date(), updatedAt: new Date() };
  rows.push({ ...old, reservationId: MIA_1.reservationId });
  await service.confirm('t1', 'u1', [{ requestIndex: 0, reservationId: MIA_2.reservationId }]);
  // The third mail names no number at all.
  const decisions = rows.map((r) => ({ ...confirmed(r.reservationId, r.requestIndex), beforeNewestMail: true }));
  const [r] = await searchRequests(hotel([MIA_1, MIA_2]), [request({ guestName: 'Mia Beispiel' })], '2027-01-05', null, decisions);
  assert.deepEqual(confirmedStays(r).map((h) => h.reservationId), [MIA_2.reservationId]);
  assert.deepEqual(rows.map((x) => [x.reservationId, x.searchStatus, x.suggested]), [[MIA_2.reservationId, 'found', true]], 'a new hit, not a corrected one');
});

test('confirm: one that is used for another request stays', async () => {
  const known = searched({ status: 'found', match: hit(MIA_2.reservationId) });
  known.results.push({ ...known.results[0], requestIndex: 1, match: hit(MIA_1.reservationId), confirmed: true });
  const { service, rows } = decisionService(known, undefined, [request({}), request({})]);
  rows.push({ ticketId: 't1', reservationId: MIA_1.reservationId, decision: 'CONFIRMED', requestIndex: 0, searchStatus: null, searchVia: null, suggested: false, decidedByUserId: 'u1', createdAt: new Date(), updatedAt: new Date() });
  await service.confirm('t1', 'u1', [{ requestIndex: 0, reservationId: MIA_2.reservationId }]);
  assert.deepEqual(rows.map((r) => r.reservationId), [MIA_1.reservationId, MIA_2.reservationId]);
});

test('one reservation for two requests: whoever corrects one of them leaves it to the other', async () => {
  const known = searched({ status: 'found', match: hit(MIA_1.reservationId), confirmed: true });
  known.results.push({ ...known.results[0], requestIndex: 1 });
  const at = (requestIndex: number, reservationId: string) => ({ requestIndex, reservationId });
  const start = async () => {
    const { service, rows } = decisionService(known, undefined, [request({}), request({})]);
    assert.deepEqual(await service.confirm('t1', 'u1', [at(0, MIA_1.reservationId)]), { chosen: [at(0, MIA_1.reservationId)] });
    return { service, now: () => rows.map((r) => [r.reservationId, r.decision, r.requestIndex]) };
  };
  const other = await start();
  await other.service.confirm('t1', 'u1', [at(0, LEO.reservationId)]);
  assert.deepEqual(other.now(), [[MIA_1.reservationId, 'CONFIRMED', 1], [LEO.reservationId, 'CONFIRMED', 0]]);
  const wrong = await start();
  assert.deepEqual(await wrong.service.reject('t1', 'u1', at(0, MIA_1.reservationId)), { released: at(0, MIA_1.reservationId) });
  assert.deepEqual(wrong.now(), [[MIA_1.reservationId, 'CONFIRMED', 1]]);
  // Nobody else has it: it is wrong for the ticket.
  const single = decisionService(searched({ status: 'found', match: hit(MIA_1.reservationId), confirmed: true }));
  await single.service.reject('t1', 'u1', at(0, MIA_1.reservationId));
  assert.deepEqual(single.rows.map((r) => r.decision), ['REJECTED']);
});

test('decisions: only for the own hotel, and only with sensible values', async () => {
  const other = decisionService(null, 'PZ | Billing Hamburg-City');
  await assert.rejects(other.service.confirm('t1', 'u1', [{ requestIndex: 0, reservationId: '0100000001' }]), BadRequestException);
  const { service, rows } = decisionService(null);
  await assert.rejects(service.confirm('t1', 'u1', undefined), BadRequestException);
  await assert.rejects(service.reject('t1', 'u1', { requestIndex: 3, reservationId: '0100000001' }), BadRequestException);
  await assert.rejects(service.undo('t1', 'nonsense'), BadRequestException);
  assert.deepEqual(rows, []);
});

// ---------------------------------------------------------------------------
// After the click: the invoices
// ---------------------------------------------------------------------------

const PDF = Buffer.from('%PDF-1.7\nmade up\n%%EOF');
type File = { source: string; fileName: string; mimeType: string; uploadedByUserId?: string | null };

/** One open draft with its files, as far as the invoice step uses it. emma: can be switched while a test runs. */
type DraftWhere = { invoiceStep?: string | { in: string[] }; updatedAt?: Date };

function draftService(connected = true, ...wanted: GuestRequest[]) {
  const emma = { connected, down: false, platform: null as string | null, ours: true };
  const draft = { id: 'd1', ticketId: 't1', status: 'OPEN', messagesHash: 'h', invoiceStep: 'TODO', invoiceNote: null as string | null, reservations: null as unknown, sentAction: null, updatedAt: new Date() };
  const files: File[] = [];
  const results: StoredSearchResult[] = [];
  const asked: string[] = [];
  const read = () => ({ ...draft, attachments: files.map((_, id) => ({ id })), ticket: { analysis: { details: { schemaVersion: 3, requests: wanted.length ? wanted : [request({})], reservationSearch: { searchedAt: 'now', source: 'x', results } } } } });
  const table = {
    findUnique: async () => read(),
    updateMany: async ({ where, data }: { where: DraftWhere & { OR?: DraftWhere[] }; data: Record<string, unknown> }) => {
      const fits = ({ invoiceStep: s, updatedAt }: DraftWhere) => (!s || (typeof s === 'string' ? s === draft.invoiceStep : s.in.includes(draft.invoiceStep))) && (!updatedAt || +updatedAt === +draft.updatedAt);
      if (!fits(where) || (where.OR && !where.OR.some(fits))) return { count: 0 };
      Object.assign(draft, { updatedAt: new Date() }, data);
      return { count: 1 };
    },
    update: async ({ data }: { data: Record<string, unknown> }) => void Object.assign(draft, data),
  };
  const prisma = {
    puzzelReplyDraft: table,
    puzzelAttachment: {
      create: async ({ data }: { data: File }) => void files.push(data),
      findMany: async ({ where }: { where: { source: string } }) => files.filter((f) => f.source === where.source),
      count: async ({ where }: { where: { source: string } }) => files.filter((f) => f.source === where.source && f.uploadedByUserId).length,
      deleteMany: async ({ where }: { where: { source: string } }) => {
        for (const f of files.filter((x) => x.source === where.source)) files.splice(files.indexOf(f), 1);
      },
    },
    $transaction: async (work: ((tx: unknown) => Promise<void>) | Promise<unknown>[]) => (typeof work === 'function' ? work(prisma) : Promise.all(work)),
  };
  const bridge: PuzzelInvoiceBridge = {
    name: 'EMMA',
    isConnected: async () => emma.connected,
    invoicesOf: async ({ reservationId }) => {
      if (emma.down) throw new Error('EMMA antwortet nicht.');
      asked.push(reservationId);
      return { invoices: emma.ours ? [{ fileName: `${reservationId}.pdf`, pdf: PDF }] : [], platform: emma.platform };
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new PuzzelDraftService(prisma as any, invoicesFrom(bridge));
  const found = (reservationId: string, isConfirmed: boolean) => {
    results.splice(0, results.length, { ...searched({}).results[0], status: 'found', match: hit(reservationId), confirmed: isConfirmed });
    return results;
  };
  return { service, draft, files, asked, found, emma, prisma, read };
}

/** The whole click: the page's service with the real reply and draft services. Only EMMA, the AI and the database are made up. */
function clickService() {
  const s = draftService();
  const mail = { puzzelEmailId: 1, direction: 'INBOUND', sentAtText: null, fromName: 'Mia Beispiel', fromAddress: 'mia@example.com', subject: 'Rechnung', bodyText: 'Bitte die Rechnungen', attachmentCount: 0 };
  const hash = messagesHash([mail]);
  Object.assign(s.draft, { messagesHash: hash, kind: 'invoice_attached', text: 'alt', aiText: 'alt' });
  let written = 0;
  let suggestedReply = 'alt';
  let kept: object = { replyKind: 'invoice_attached', replyBasis: 'found' };
  const details = () => ({ ...s.read().ticket.analysis.details, ...kept });
  const prisma = Object.assign(s.prisma, {
    puzzelTicket: {
      findUnique: async () => ({
        id: 't1', reference: 't1', subject: 's', status: 'OPEN', team: { name: 'PZ | Billing Bern' }, messages: [mail], draft: { ...s.draft },
        analysis: { messagesHash: hash, updatedAt: new Date(0), category: 'RECHNUNG_ANGEFRAGT', details: details(), suggestedReply },
      }),
    },
    puzzelTicketAnalysis: {
      findUnique: async () => ({ details: details() }),
      updateMany: async ({ data }: { data: { suggestedReply?: string; details: Record<string, unknown> } }) => {
        kept = { ...kept, ...Object.fromEntries(['replyKind', 'replyBasis', 'platformInvoices', 'invoiceGaps'].flatMap((k) => (k in data.details ? [[k, data.details[k]]] : []))) };
        suggestedReply = data.suggestedReply ?? suggestedReply;
        return { count: 1 };
      },
    },
  });
  Object.assign(prisma.puzzelAttachment, { updateMany: async () => ({ count: 0 }) });
  const ai = { writeReply: async () => ({ kind: 'invoice_attached', text: `Antwort ${++written}`, model: 'm' }) };
  const replies = new PuzzelReplyService(prisma as never, ai as never, { get: async () => ({ name: 'Test Hotel' }) } as never, s.service, onlyBern);
  const page = Object.create(PuzzleService.prototype) as PuzzleService;
  Object.assign(page, {
    drafts: s.service,
    replies,
    decisions: { confirm: async () => undefined },
    reservations: { searchTicket: async () => undefined },
    getTicket: async () => null,
    log: { warn: (text: string) => assert.fail(text) },
  });
  const confirm = () => page.decideReservation('t1', 'u1', { confirm: [] }, {} as never);
  return { ...s, page, confirm, written: () => written };
}

test('one click asks EMMA once for each stay, although the reply and the draft both look at the invoices', async () => {
  const { found, confirm, asked, draft, files, written } = clickService();
  found('0100000001', true)[0].more = [hit('0100000002'), hit('0100000003')];
  await confirm();
  assert.deepEqual(asked, ['0100000001', '0100000002', '0100000003']);
  assert.deepEqual([draft.invoiceStep, files.map((f) => f.fileName), written()], ['DONE', ['0100000001.pdf', '0100000002.pdf', '0100000003.pdf'], 0]);
});

test('Expedia sends one: the reply is written again and EMMA is still asked once', async () => {
  const { found, confirm, asked, emma, draft, files, written } = clickService();
  emma.platform = 'Expedia';
  found('0100000001', true);
  await confirm();
  assert.deepEqual([asked, written(), draft.invoiceStep, files.length], [['0100000001'], 1, 'DONE', 1]);
  assert.match(draft.invoiceNote ?? '', /direkt von Expedia/);
});

test('a new click sees the invoices as they are then, and a failed fetch is not remembered', async () => {
  const { found, confirm, page, asked, emma, draft, files } = clickService();
  found('0100000001', true);
  emma.down = true;
  await confirm();
  assert.deepEqual([draft.invoiceStep, files.length], ['FAILED', 0]);
  emma.down = false;
  await page.retryInvoice('t1').catch(() => undefined);
  assert.deepEqual([draft.invoiceStep, files.length, asked], ['DONE', 1, ['0100000001']]);

  // The invoice was changed in EMMA; another stay is added, so all are fetched again.
  found('0100000001', true)[0].more = [hit('0100000002')];
  await confirm();
  assert.deepEqual(asked, ['0100000001', '0100000001', '0100000002']);
});

test('readOnce: a stay that is asked for again at the same time is fetched once, a failure is passed on and tried again', async () => {
  let fetched = 0;
  let down = true;
  const reader = readOnce({
    name: 'EMMA',
    isConnected: async () => true,
    invoicesOf: async () => {
      fetched++;
      if (down) throw new Error('EMMA antwortet nicht.');
      return { invoices: [], platform: 'Expedia' };
    },
  });
  const one = { reservationId: '0100000001', label: '' };
  await assert.rejects(reader.invoicesOf(one), /antwortet nicht/);
  down = false;
  const both = await Promise.all([reader.invoicesOf(one), reader.invoicesOf(one)]);
  assert.deepEqual([both[0], fetched], [both[1], 2]);
  await reader.invoicesOf({ ...one, reservationId: '0100000002' });
  assert.equal(fetched, 3);
});

test('one click: the invoice is fetched and attached; without the click nothing happens', async () => {
  const { service, draft, files, asked, found } = draftService();
  found('0100000001', false);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length, asked], ['TODO', 0, []]);
  found('0100000001', true);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.map((f) => [f.fileName, f.source]), asked], ['DONE', [['0100000001.pdf', 'INVOICE']], ['0100000001']]);
  await service.reservationsDecided('t1');
  assert.equal(files.length, 1, 'a second click changes nothing');
});

test('another reservation is confirmed: the invoice of the first one goes, files of a person stay', async () => {
  const { service, draft, files, found } = draftService();
  found('0100000001', true);
  await service.reservationsDecided('t1');
  found('0100000002', true);
  await service.reservationsDecided('t1');
  assert.deepEqual(files.map((f) => f.fileName), ['0100000002.pdf']);

  // Taken back: no invoice at all.
  found('0100000002', false);
  await service.reservationsDecided('t1');
  assert.deepEqual([files, draft.invoiceStep, draft.reservations === null || typeof draft.reservations === 'object'], [[], 'TODO', true]);

  files.push({ source: 'UPLOAD', fileName: 'von-hand.pdf', mimeType: 'application/pdf' });
  found('0100000001', true);
  await service.reservationsDecided('t1');
  assert.deepEqual(files.map((f) => f.fileName), ['von-hand.pdf'], 'a person has attached it already');
});

test('one more reservation is confirmed later: its invoice comes too, but a file changed by hand is not thrown away', async () => {
  const { service, draft, files, found } = draftService();
  found('0100000001', true);
  await service.reservationsDecided('t1');
  found('0100000001', true)[0].more = [hit('0100000002')];
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.map((f) => f.fileName)], ['DONE', ['0100000001.pdf', '0100000002.pdf']]);

  // One is taken back: its invoice goes.
  found('0100000001', true)[0].more = [];
  await service.reservationsDecided('t1');
  assert.deepEqual(files.map((f) => f.fileName), ['0100000001.pdf']);

  // Changed in the invoice editor, then another one is added.
  files[0].uploadedByUserId = 'u1';
  found('0100000001', true)[0].more = [hit('0100000003')];
  await service.reservationsDecided('t1');
  assert.deepEqual(files.map((f) => f.fileName), ['0100000001.pdf']);
  assert.equal(draft.invoiceNote, 'Noch nicht angehängt: die Rechnung zu Reservierung 0100000003. Bitte im Rechnungs-Editor anhängen.');
});

test('a PDF of a person beside the invoices does not stand in for them when another reservation comes or goes', async () => {
  const { service, draft, files, found } = draftService();
  found('0100000001', true)[0].more = [hit('0100000002')];
  await service.reservationsDecided('t1');
  files.push({ source: 'UPLOAD', fileName: 'parkbeleg.pdf', mimeType: 'application/pdf', uploadedByUserId: 'u1' });
  found('0100000001', true)[0].more = [];
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.map((f) => f.fileName).sort()], ['DONE', ['0100000001.pdf', 'parkbeleg.pdf']]);
  found('0100000001', true)[0].more = [hit('0100000003')];
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.map((f) => f.fileName).sort()], ['DONE', ['0100000001.pdf', '0100000003.pdf', 'parkbeleg.pdf']]);
});

test('a reservation of two requests: its invoice is made again when one of them no longer has it, or has it too', async () => {
  const { service, draft, files, asked, found } = draftService(true, request({}, 'resend_only'), request({}, 'resend_only'));
  const of = (...ids: (string | null)[]) => {
    const [one] = found('0100000001', true);
    found('0100000001', true).splice(0, 1, ...ids.map((id, requestIndex): StoredSearchResult => ({ ...one, requestIndex, ...(id ? { match: hit(id) } : { status: 'choose', match: null, confirmed: false }) })));
    return service.reservationsDecided('t1');
  };
  const now = () => [draft.invoiceStep, files.map((f) => f.fileName), asked.splice(0)];
  await of('0100000001', '0100000001');
  assert.deepEqual(now(), ['DONE', ['0100000001.pdf'], ['0100000001']], 'fetched once for both');
  await of('0100000001', '0100000001');
  assert.deepEqual(now(), ['DONE', ['0100000001.pdf'], []]);
  // "Wrong reservation" at the first one: what it wanted must not stay on the invoice, and a person has to choose there.
  await of(null, '0100000001');
  assert.deepEqual(now(), ['TODO', [], []]);
  await of('0100000002', '0100000001');
  assert.deepEqual(now(), ['DONE', ['0100000002.pdf', '0100000001.pdf'], ['0100000002', '0100000001']]);
  // The first one has both now: what it wants belongs on both.
  const both = found('0100000001', true)[0];
  const share = () => found('0100000002', true).splice(0, 1, { ...both, match: hit('0100000002'), more: [hit('0100000001')] }, { ...both, requestIndex: 1 });
  files[1].uploadedByUserId = 'u1';
  share();
  await service.reservationsDecided('t1');
  assert.deepEqual(now(), ['DONE', ['0100000002.pdf', '0100000001.pdf'], []], 'a person has changed a file');
  assert.equal(draft.invoiceNote, 'Die Rechnung zu Reservierung 0100000001 gilt jetzt für eine weitere Anfrage. Bitte prüfen, ob der Empfänger stimmt.');
  files[1].uploadedByUserId = null;
  await service.reservationsDecided('t1');
  assert.deepEqual(now()[2], ['0100000002', '0100000001']);
});

test('"Erneut versuchen" after a failure still says that the recipient could not be written', async () => {
  // The made-up PDF has no recipient that could be changed: a person has to look.
  const wanted: GuestRequest = { ...request({}, 'correct_and_reissue'), changes: [{ field: 'company_name', value: 'Muster AG', note: null }] };
  const { service, draft, files, found, emma } = draftService(true, wanted);
  found('0100000001', true);
  emma.down = true;
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['FAILED', 0]);
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['FAILED', 0]);

  emma.down = false;
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['TODO', 0], 'nobody has seen the question yet');
  assert.match(draft.invoiceNote ?? '', /konnte nicht von selbst geändert werden: .* Bitte im Rechnungs-Editor eintragen\.$/);
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['DONE', 1], 'now a person has seen it and wants the invoice as it is');
  assert.match(draft.invoiceNote ?? '', /nicht geändert/);
});

test('the invoices cannot be saved: the step fails with a note instead of running for ever', async () => {
  const { service, draft, files, found, prisma } = draftService();
  found('0100000001', true);
  const save = prisma.$transaction;
  let limit: unknown;
  prisma.$transaction = (async (_work: unknown, opts: { timeout: number }) => {
    limit = opts?.timeout;
    throw new Error('Transaction already closed');
  }) as never;
  // The first try to say so fails too, as the database has just gone.
  const updateMany = prisma.puzzelReplyDraft.updateMany;
  let refused = 0;
  prisma.puzzelReplyDraft.updateMany = async (args) => (args.data.invoiceStep === 'FAILED' && !refused++ ? Promise.reject(new Error('offline')) : updateMany(args));
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, draft.invoiceNote, files.length, limit, refused], ['FAILED', 'Die Rechnung konnte nicht gespeichert werden. Bitte erneut versuchen.', 0, 30_000, 2]);
  prisma.$transaction = save;
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['DONE', 1]);
});

test('"Erneut versuchen" also starts a step that got stuck, but not one that is just running', async () => {
  const { service, draft, files, found } = draftService();
  found('0100000001', true);
  Object.assign(draft, { invoiceStep: 'RUNNING', updatedAt: new Date(Date.now() - 60_000) });
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['RUNNING', 0]);
  draft.updatedAt = new Date(Date.now() - 6 * 60_000);
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['DONE', 1]);
});

/** EMMA answers each question for an invoice only when the test says so. */
function slowEmma() {
  const waiting: { reservationId: string; answer: () => void }[] = [];
  const bridge: PuzzelInvoiceBridge = {
    name: 'EMMA',
    isConnected: async () => true,
    invoicesOf: ({ reservationId }) =>
      new Promise((done) => waiting.push({ reservationId, answer: () => done({ invoices: [{ fileName: `${reservationId}.pdf`, pdf: PDF }], platform: null }) })),
  };
  const asked = async (n: number) => {
    for (let i = 0; i < 50 && waiting.length < n; i++) await new Promise((done) => setImmediate(done));
    return waiting[n - 1];
  };
  return { bridge, waiting, asked };
}

test('two people start a stuck step again: the second one does not take it from the first', async () => {
  const { service, draft, files, found, prisma } = draftService();
  const { bridge, waiting, asked } = slowEmma();
  found('0100000001', true);
  Object.assign(draft, { invoiceStep: 'RUNNING', updatedAt: new Date(Date.now() - 6 * 60_000) });
  // Both have seen the stuck step. The second click is written only when the first one is already fetching.
  const updateMany = prisma.puzzelReplyDraft.updateMany;
  let clicks = 0;
  prisma.puzzelReplyDraft.updateMany = async (args) => {
    if (args.data.invoiceStep === 'TODO' && ++clicks === 2) await asked(1);
    return updateMany(args);
  };
  const both = Promise.all([service.retryInvoice('t1', bridge), service.retryInvoice('t1', bridge)]);
  await asked(2);
  const questions = waiting.length;
  waiting.forEach((w) => w.answer());
  await both;
  assert.deepEqual([clicks, questions, draft.invoiceStep, files.length], [2, 1, 'DONE', 1]);
});

test('somebody decides again while the invoice is being fetched: the invoice of the wrong stay does not stay on the reply', async () => {
  for (const right of ['0100000002', null]) {
    const { service, draft, files, found } = draftService();
    const emma = slowEmma();
    found('0100000001', true);
    const first = service.reservationsDecided('t1', emma.bridge);
    await emma.asked(1);
    // Corrected, or taken back.
    found(right ?? '0100000001', !!right);
    await service.reservationsDecided('t1', emma.bridge);
    emma.waiting[0].answer();
    if (right) (await emma.asked(2))?.answer();
    await first;
    assert.deepEqual([files.map((f) => f.fileName), draft.invoiceStep], right ? [[`${right}.pdf`], 'DONE'] : [[], 'TODO']);
  }
});

test('"EMMA is not connected" goes from the draft once EMMA is back, and EMMA is asked only for that note', async () => {
  const { service, draft, found, emma } = draftService(false);
  found('0100000001', true);
  await service.reservationsDecided('t1');
  const note = async () => (await service.view('t1', null))?.invoiceNote;
  assert.match((await note()) ?? '', /EMMA ist nicht verbunden/);
  emma.connected = true;
  assert.equal(await note(), null, 'the page fetches the invoice by itself now');
  assert.match(draft.invoiceNote ?? '', /EMMA ist nicht verbunden/, 'nothing is written by looking');

  let asked = 0;
  service.invoicesComeAlone = async () => (asked++, true);
  draft.invoiceNote = 'Bitte zuerst die Reservierung bestätigen, dann wird die Rechnung aus EMMA geholt.';
  assert.equal(await note(), draft.invoiceNote);
  Object.assign(draft, { invoiceNote: null });
  await note();
  assert.equal(asked, 0);
});

test('after our reply the guest writes again: the ticket no longer shows as answered', async () => {
  const mail = (puzzelEmailId: number, direction: string, time: string) => ({ puzzelEmailId, direction, sentAt: new Date(`2027-01-05T${time}:00.000Z`) });
  const answered = [mail(1, 'INBOUND', '08:00'), mail(2, 'OUTBOUND', '09:00')];
  const statesWith = async (messages: object[], status = 'SUCCEEDED') => {
    const row = {
      id: 'd1', ticketId: 't1', status: 'OPEN', kind: 'answer_only', text: 'x', aiText: 'x', messagesHash: 'h', invoiceStep: 'NOT_NEEDED', invoiceNote: null, attachments: [],
      sentAction: { id: 'a1', status, requestedByUserId: 'u1', finishedAt: new Date('2027-01-05T09:00:00.000Z'), error: null, result: { emailId: '2' } },
      ticket: { messages, analysis: { messagesHash: 'h', details: {} } },
    };
    const prisma = { puzzelReplyDraft: { findUnique: async () => row, findMany: async () => [row] }, user: { findMany: async () => [{ id: 'u1', name: 'Nina Probe' }] } };
    const service = new PuzzelDraftService(prisma as never, {} as never);
    const view = await service.view('t1', 'h');
    assert.equal((await service.statesFor(['t1'])).get('t1'), view?.state, 'list and page agree');
    return [view?.state, view?.editable, view?.sent?.byName];
  };
  assert.deepEqual(await statesWith(answered), ['sent', false, 'Nina Probe']);
  assert.deepEqual(await statesWith([...answered, mail(3, 'INBOUND', '10:00')]), ['superseded', false, 'Nina Probe']);
  assert.deepEqual(await statesWith([...answered, mail(3, 'INBOUND', '10:00')], 'UNKNOWN'), ['send_unclear', false, 'Nina Probe']);
});

test('the draft says which status fits after sending', async () => {
  const { service, draft, files, found, read, prisma } = draftService();
  Object.assign(draft, { kind: 'invoice_attached' });
  found('0100000001', true);
  await service.reservationsDecided('t1');
  assert.equal((await service.view('t1', 'h'))?.suggestedStatus, 'PENDING', 'no analysis of these mails');
  Object.assign(prisma.puzzelReplyDraft, {
    findUnique: async () => ({ ...read(), attachments: files.map((f, id) => ({ id, mimeType: f.mimeType })), ticket: { messages: [], analysis: { messagesHash: 'h', ...read().ticket.analysis } } }),
  });
  assert.equal((await service.view('t1', 'h'))?.suggestedStatus, 'RESOLVED');
});

test('an invoice is still missing: the ticket is not proposed as resolved', async () => {
  const { service, draft, files, found, read, prisma } = draftService();
  Object.assign(draft, { kind: 'invoice_attached' });
  found('0100000001', true);
  await service.reservationsDecided('t1');
  // Changed in the invoice editor, then another stay is added: its invoice is not fetched.
  files[0].uploadedByUserId = 'u1';
  found('0100000001', true)[0].more = [hit('0100000002')];
  await service.reservationsDecided('t1');
  assert.match(draft.invoiceNote ?? '', /^Noch nicht angehängt/);
  Object.assign(prisma.puzzelReplyDraft, {
    findUnique: async () => ({ ...read(), attachments: files.map((f, id) => ({ id, mimeType: f.mimeType })), ticket: { messages: [], analysis: { messagesHash: 'h', ...read().ticket.analysis } } }),
  });
  assert.equal((await service.view('t1', 'h'))?.suggestedStatus, 'PENDING');
});

test('a wish only EMMA can fulfil: the invoice is attached at once, and staff see the wish', async () => {
  const wanted: GuestRequest = { ...request({}, 'correct_and_reissue'), changes: [{ field: 'amount', value: '100', note: null }] };
  const { service, draft, files, found, emma } = draftService(false, wanted);
  found('0100000001', true);
  await service.reservationsDecided('t1');
  emma.connected = true;
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, draft.invoiceNote, files.length], ['DONE', 'Nicht geändert, das geht nur in EMMA: Betrag (100).', 1]);
});

test('a draft from when the invoice waited for such a wish: the page fetches it by itself, without the old note', async () => {
  const { service, draft, files, found, prisma } = draftService(true, { ...request({}, 'correct_and_reissue'), changes: [{ field: 'other', value: 'als PDF', note: null }] });
  found('0100000001', true);
  Object.assign(prisma.puzzelReplyDraft, { findUnique: async () => ({ ...draft, attachments: files.map((_, id) => ({ id })), ticket: { analysis: { details: { schemaVersion: 3, requests: [], reservationSearch: null } } } }) });
  const noteOf = async (invoiceNote: string) => {
    Object.assign(draft, { invoiceStep: 'TODO', invoiceNote });
    return (await service.view('t1', null))?.invoiceNote;
  };
  assert.equal(await noteOf('Bitte zuerst in EMMA ändern (Sonstiges) und danach die Rechnung holen.'), null);
  assert.equal(await noteOf('AIS0TEST01: Bitte im Rechnungs-Editor prüfen: Die Adresse ist unvollständig.'), null);
  const real = 'Der Empfänger konnte nicht von selbst geändert werden: x. Bitte im Rechnungs-Editor eintragen.';
  assert.equal(await noteOf(real), real);
});

test('Expedia sends the only invoice, but the text was changed by hand: nothing is attached and the person is told', async () => {
  const { service, draft, files, found, emma } = draftService();
  Object.assign(emma, { platform: 'Expedia', ours: false });
  found('0100000001', true);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['TODO', 0]);
  assert.match(draft.invoiceNote ?? '', /direkt von Expedia\. Bitte prüfen, ob der Text dazu passt\.$/);
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['TODO', 0], 'a second click does not attach it either');

  // The reply said "Expedia sends it", then another reservation turned out to be the right one.
  Object.assign(draft, { invoiceStep: 'NOT_NEEDED', invoiceNote: 'Nicht angehängt: …' });
  Object.assign(emma, { platform: null, ours: true });
  found('0100000002', true);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.map((f) => f.fileName)], ['DONE', ['0100000002.pdf']]);
});

test('the reply that says "Expedia sends it" becomes a draft without an invoice, and the page says why', async () => {
  const created: Record<string, unknown>[] = [];
  const draftOf = async (replyKind: string, platformInvoices: unknown[], invoiceGaps: unknown[] = []) => {
    const results = [{ ...searched({}).results[0], status: 'found', match: hit('0100000001'), confirmed: true }];
    const details = { schemaVersion: 3, requests: [request({})], reservationSearch: { searchedAt: 'now', source: 'x', results }, replyKind, platformInvoices, invoiceGaps };
    const prisma = {
      puzzelTicket: { findUnique: async () => ({ status: 'OPEN', analysis: { messagesHash: 'h', details, suggestedReply: 'Guten Tag' }, messages: [{ direction: 'INBOUND' }], draft: null }) },
      puzzelReplyDraft: { create: async ({ data }: { data: Record<string, unknown> }) => (created.push(data), { id: 'd1' }), findUnique: async () => null },
    };
    await new PuzzelDraftService(prisma as never, {} as never).syncFromAnalysis('t1');
    return [created.at(-1)!.invoiceStep, created.at(-1)!.invoiceNote];
  };
  const expedia = { reservationId: '0100000001', platform: 'Expedia', ours: false };
  const [step, note] = await draftOf('answer_only', [expedia]);
  assert.equal(step, 'NOT_NEEDED');
  assert.match(String(note), /^Nicht angehängt: .* direkt von Expedia\.$/);
  assert.deepEqual(await draftOf('answer_only', []), ['NOT_NEEDED', null]);
  const [later, why] = await draftOf('answer_only', [], [{ reservationId: '0100000001', none: true, ask: [] }]);
  assert.equal(later, 'NOT_NEEDED');
  assert.match(String(why), /^In EMMA gibt es noch keine Rechnung zu dieser Reservierung\./);
  assert.deepEqual(await draftOf('invoice_attached', [{ ...expedia, ours: true }]), ['TODO', null]);
});

test('"Erneut versuchen": the reply is checked first; what a new draft found is shown before a second try', async () => {
  const run = async (update: () => Promise<boolean>, draft: object | null = { id: 'd1' }) => {
    const calls: string[] = [];
    const drafts = { view: async () => (calls.push('view'), draft), retryInvoice: async () => void calls.push('retry'), invoiceReader: () => null };
    const service = Object.create(PuzzleService.prototype) as PuzzleService;
    Object.assign(service, { drafts, replies: { update: () => (calls.push('reply'), update()) }, log: { warn: () => void calls.push('warn') } });
    await service.retryInvoice('t1');
    return calls;
  };
  assert.deepEqual(await run(async () => false), ['reply', 'retry']);
  assert.deepEqual(await run(async () => true), ['reply', 'view']);
  assert.deepEqual(await run(async () => true, null), ['reply', 'view', 'retry'], 'no draft: the second try says so');
  assert.deepEqual(await run(async () => Promise.reject(new Error('KI nicht erreichbar'))), ['reply', 'warn', 'retry']);
});

test('invoiceFacts: looks only at confirmed stays of invoice requests, and says when it does not know', async () => {
  const { service, found, emma } = draftService();
  Object.assign(emma, { platform: 'Expedia', ours: true });
  const look = (confirmed: boolean, action: GuestRequest['action'] = 'resend_only') =>
    service.invoiceFacts({ requests: [request({}, action)], reservationSearch: { searchedAt: 'now', source: 'x', mailDay: null, results: found('0100000001', confirmed) } }, service.invoiceReader('t1'));
  const nothing = { platformInvoices: [], invoiceGaps: [] };
  assert.deepEqual(await look(true), { platformInvoices: [{ reservationId: '0100000001', platform: 'Expedia', ours: true }], invoiceGaps: [] });
  assert.deepEqual(await look(false), nothing);
  assert.deepEqual(await look(true, 'complaint'), nothing);
  emma.platform = null;
  assert.deepEqual(await look(true), nothing);
  emma.ours = false;
  assert.deepEqual(await look(true), { platformInvoices: [], invoiceGaps: [{ reservationId: '0100000001', none: true, ask: [] }] }, 'EMMA has no invoice yet');
  emma.ours = true;
  emma.down = true;
  assert.equal(await look(true), null);
  Object.assign(emma, { down: false, connected: false });
  assert.equal(await look(true), null);
});

test('without EMMA the click only says that the PDF is attached by hand', async () => {
  const { service, draft, files, asked, found } = draftService(false);
  found('0100000001', true);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length, asked.length], ['TODO', 0, 0]);
  assert.match(draft.invoiceNote ?? '', /nicht verbunden/);
});

test('an invoice attached from the editor while the step runs is not joined by a second one of the same name', async () => {
  const { service, draft, files, found, emma } = draftService();
  found('0100000001', true);
  Object.defineProperty(emma, 'ours', {
    get: () => {
      if (!files.length) files.push({ fileName: '0100000001.pdf', source: 'INVOICE', uploadedByUserId: 'u1' } as File);
      return true;
    },
  });
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.map((f) => f.uploadedByUserId)], ['DONE', ['u1']]);
  assert.deepEqual((draft.reservations as { invoices: unknown[] }[]).map((r) => r.invoices), [[]], 'nor described as the one from the step');
});

test('attached from the editor while the step runs, and the step gives up: the file counts, and goes with its reservation', async () => {
  const wish = { ...request({}, 'correct_and_reissue'), changes: [{ field: 'company_name' as const, value: 'Muster AG', note: null }] };
  const { service, draft, files, found, emma } = draftService(true, wish);
  found('0100000001', true)[0].more = [hit('0100000002')];
  Object.defineProperty(emma, 'ours', {
    get: () => {
      // What PuzzelInvoiceEditorService.attach does.
      if (!files.length) files.push({ fileName: '0100000001.pdf', source: 'INVOICE', uploadedByUserId: 'u1' } as File);
      draft.reservations = [{ reservationId: '0100000001', label: 'x' }];
      return true;
    },
  });
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['DONE', 1]);
  assert.equal(draft.invoiceNote, 'Noch nicht angehängt: die Rechnung zu Reservierung 0100000002. Bitte im Rechnungs-Editor anhängen.');
  const kept = draft.reservations as { reservationId: string; open?: true; invoices: { fileName: string }[] }[];
  assert.deepEqual(kept.map((r) => [r.reservationId, !!r.open, r.invoices.length]), [['0100000001', false, 0], ['0100000002', true, 1]], 'the page does not say who is on the one in EMMA');
  found('0100000001', false);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length], ['TODO', 0]);
});

test('EMMA fails for one of two: what is still to be attached stays known', async () => {
  const { service, draft, files, found, emma } = draftService();
  found('0100000001', true)[0].more = [hit('0100000002')];
  emma.down = true;
  await service.reservationsDecided('t1');
  const open = () => (draft.reservations as { reservationId: string; open?: true }[]).filter((r) => r.open).map((r) => r.reservationId);
  assert.deepEqual([draft.invoiceStep, open(), files.length], ['FAILED', ['0100000001', '0100000002'], 0], 'also the one that was not asked for any more');
  draft.reservations = withEdited(draft.reservations as never, '0100000002.pdf', ['Beispiel AG'], '0100000002');
  assert.deepEqual(open(), ['0100000001']);
  emma.down = false;
  await service.retryInvoice('t1');
  assert.deepEqual([draft.invoiceStep, open(), files.length], ['DONE', [], 2]);
});

test('replies of closed tickets are put aside, but not while somebody still works on them', async () => {
  const now = Date.now();
  const status = (to: string, hoursAgo: number) => ({ payload: { status: to }, finishedAt: new Date(now - hoursAgo * 3_600_000) });
  const row = { id: 'd1', ticketId: 't1', status: 'OPEN', invoiceStep: 'NOT_NEEDED', messagesHash: 'h', sentAction: null, attachments: [], ticket: { status: 'RESOLVED', messages: [], analysis: { messagesHash: 'h' }, actions: [] as object[] } };
  let over: string[] = [];
  let reopened = false;
  const prisma = {
    puzzelTicket: {
      findUnique: async () => ({ status: 'RESOLVED', analysis: { messagesHash: 'h', details: {}, suggestedReply: null }, messages: [], draft: null }),
      findMany: async () => (reopened ? [{ id: 't1' }] : []),
    },
    puzzelReplyDraft: { updateMany: async ({ where }: { where: { id: { in: string[] } } }) => ((over = where.id.in), { count: 1 }), findMany: async () => [row] },
  };
  const service = new PuzzelDraftService(prisma as never, {} as never);
  const aside = async (...actions: object[]) => {
    over = [];
    row.ticket.actions = actions;
    await service.supersedeInactive();
    return over.length > 0;
  };
  assert.equal(await aside(), true, 'closed in Puzzel');
  assert.equal(await aside(status('PENDING', 1)), true, 'set to waiting here, then closed in Puzzel');
  assert.equal(await aside(status('RESOLVED', 1)), false, 'closed here by hand: setting it back brings the reply back');
  assert.equal(await aside(status('RESOLVED', 25)), true, 'for a day');

  await service.syncFromAnalysis('t1', { force: true }, {} as never);
  assert.equal(await aside(), false, 'asked for although the ticket is closed');
  reopened = true;
  await aside();
  reopened = false;
  assert.equal(await aside(), true, 'open in between, and closed again');

  const listed = async () => (await service.statesFor(['t1'])).get('t1');
  assert.equal(await listed(), 'superseded', 'nothing waits in the list');
  row.ticket.status = 'OPEN';
  assert.equal(await listed(), 'ready');
});

test('the page learns who an attached invoice is made out to; who was on it before only with the right to see reservations', async () => {
  const on = { fileName: 'Rechnung 1.pdf', recipient: ['CHE-000.000.000', 'Beispiel AG', 'Weg 1'], before: ['ERIKA MUSTER'], hint: null };
  const file = (fileName: string, source: string) => ({ id: fileName, fileName, source, mimeType: 'application/pdf', size: 1 });
  const row = {
    id: 'd1', ticketId: 't1', status: 'OPEN', kind: 'invoice_attached', text: 'x', aiText: 'x', messagesHash: 'h', invoiceStep: 'DONE', invoiceNote: null,
    attachments: [file('Rechnung 1.pdf', 'INVOICE'), file('Rechnung 2.pdf', 'INVOICE'), file('Rechnung 1.pdf', 'UPLOAD')],
    reservations: [{ requestIndex: 0, reservationId: 'R1', label: 'x', invoices: [on] }],
    sentAction: null,
    ticket: { messages: [], analysis: { messagesHash: 'h', details: {} } },
  };
  const service = new PuzzelDraftService({ puzzelReplyDraft: { findUnique: async () => row }, user: { findMany: async () => [] } } as never, {} as never);
  const of = async () => (await service.view('t1', 'h'))?.attachments.map((a) => ('invoice' in a ? a.invoice : null));
  assert.deepEqual(await of(), [{ name: 'Beispiel AG', recipient: on.recipient, before: on.before, hint: null }, null, null], 'an upload of the same name is something else');
  const hidden = withoutReservations((await service.view('t1', 'h'))!);
  assert.equal(hidden.reservations, null);
  assert.equal(JSON.stringify(hidden).includes('ERIKA'), false);
  assert.deepEqual('invoice' in hidden.attachments[0] && hidden.attachments[0].invoice, { name: 'Beispiel AG', recipient: on.recipient, before: [], hint: null }, 'changed, but not what stood there');
  row.reservations = null as never;
  assert.deepEqual(await of(), [null, null, null], 'a reply from before');
});
