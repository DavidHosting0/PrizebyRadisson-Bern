import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { emptyReservation, hideReservationDetails, type GuestRequest, type ReservationKeys, type StoredReservationSearch, type StoredSearchResult } from './puzzel-guest-request';
import {
  DecisionInputError,
  assignConfirmed,
  parseChoice,
  parseChoices,
  reservationIdFrom,
  searchQuality,
  searchedAs,
  type DecisionRow,
  type ReservationDecision,
} from './puzzel-reservation-decision';
import { PuzzelReservationDecisionService } from './puzzel-reservation-decision.service';
import { PuzzelDraftService } from './puzzel-draft.service';
import type { PuzzelInvoiceBridge } from './puzzel-invoice-bridge';
import type { ReservationCandidate, ReservationSource } from './puzzel-reservation-match';
import { searchRequests } from './puzzel-reservation-search.service';
import { MAX_LOOK_INTO, buildSearchPlan, runSearchPlan } from './puzzel-search-plan';

// All names and numbers below are made up.

const request = (reservation: Partial<ReservationKeys>, action: GuestRequest['action'] = 'resend_only'): GuestRequest => ({
  action,
  label: 'x',
  reservation: { ...emptyReservation(), ...reservation },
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

test('parseChoices: one reservation per request, only requests that exist', () => {
  assert.deepEqual(parseChoices([{ requestIndex: 0, reservationId: '100000001' }, { requestIndex: 1, reservationId: '0100000002' }], 2), [
    { requestIndex: 0, reservationId: '0100000001' },
    { requestIndex: 1, reservationId: '0100000002' },
  ]);
  assert.deepEqual(parseChoice({ reservationId: '100000001' }, 1), { requestIndex: 0, reservationId: '0100000001' });
  const one = { requestIndex: 0, reservationId: '100000001' };
  for (const bad of [undefined, 'x', [], [one, one], [{ ...one, requestIndex: 2 }], [{ ...one, requestIndex: '0' }], [{ ...one, requestIndex: -1 }], [null]]) {
    assert.throws(() => parseChoices(bad, 2), DecisionInputError, JSON.stringify(bad));
  }
  assert.throws(() => parseChoice(one, 0), DecisionInputError, 'the analysis has no request');
});

test('assignConfirmed: by number, then the same request, then where it fits', () => {
  const at = (requests: GuestRequest[], list: { c: ReservationCandidate; index: number }[]) =>
    [...assignConfirmed(requests, list.map(({ c, index }) => ({ reservationId: c.reservationId, requestIndex: index, candidate: c })))].map(([i, c]) => [i, c.reservationId]);
  // One request: always this one, also when the mail names other dates (the person has seen both).
  assert.deepEqual(at([request({ guestName: 'Nina Niemand' })], [{ c: LEO, index: 0 }]), [[0, LEO.reservationId]]);
  // A newer analysis has the requests in another order.
  const mia = request({ guestName: 'Mia Beispiel' });
  const leo = request({ guestName: 'Leo Muster' });
  assert.deepEqual(at([leo, mia], [{ c: MIA_1, index: 0 }, { c: LEO, index: 1 }]), [[1, MIA_1.reservationId], [0, LEO.reservationId]]);
  assert.deepEqual(at([mia, request({ reservationNumber: '100000003' })], [{ c: LEO, index: 0 }]), [[1, LEO.reservationId]], 'the mail names its number');
  assert.deepEqual(at([mia, leo], [{ c: MIA_1, index: 5 }]), [[0, MIA_1.reservationId]], 'the request it was made for is gone');
  assert.deepEqual(at([mia, leo], [{ c: MIA_1, index: 0 }, { c: MIA_2, index: 0 }]), [[0, MIA_1.reservationId]], 'nothing fits the second one');
  // A number that is not known here cannot be compared: it stays where it was confirmed.
  assert.deepEqual([...assignConfirmed([mia, leo], [{ reservationId: '0999999999', requestIndex: 1, candidate: null }]).keys()], [1]);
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

test('searchRequests: two requests about one stay need one confirmation, others are still searched', async () => {
  const requests = [request({ reservationNumber: '0100000003' }), request({ reservationNumber: '0100000003' }, 'complaint'), request({ reservationNumber: '0100000002' })];
  const results = await searchRequests(hotel([MIA_1, MIA_2, LEO]), requests, '2027-01-05', null, [confirmed(LEO.reservationId)]);
  assert.deepEqual(results.map((r) => [r.match?.reservationId, r.confirmed]), [
    [LEO.reservationId, true],
    [LEO.reservationId, true],
    [MIA_2.reservationId, false],
  ]);
});

test('a confirmed reservation is compared with the sender, and hidden from people without the right', async () => {
  const sender = { address: 'x@example.com', name: 'Nina Niemand', signedName: null, signedCompany: null };
  const results = await searchRequests(hotel([LEO]), [request({})], '2027-01-05', sender, [confirmed(LEO.reservationId)]);
  assert.deepEqual(results[0].sender, { fits: false, reason: 'stranger' });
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
  results: [{ requestIndex: 0, status: 'not_found', via: null, match: null, confirmed: false, candidates: [], sender: null, note: null, steps: [], ...over }],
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
    ]),
    { right: 2, suggested: 2, wrong: 3, notFound: 2 },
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
    deleteMany: async ({ where }: { where: { ticketId: string; decision?: string; reservationId: string | { in: string[] } } }) => {
      const ids = typeof where.reservationId === 'string' ? [where.reservationId] : where.reservationId.in;
      const gone = rows.filter((r) => r.ticketId === where.ticketId && ids.includes(r.reservationId) && (!where.decision || r.decision === where.decision));
      for (const g of gone) rows.splice(rows.indexOf(g), 1);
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
  return { service: new PuzzelReservationDecisionService(prisma as any), rows };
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

test('a correction after the first click replaces it and counts as a wrong hit', async () => {
  const { service, rows } = decisionService(searched({ status: 'found', match: hit('0100000001'), confirmed: true }));
  rows.push({ ticketId: 't1', reservationId: '0100000001', decision: 'CONFIRMED', requestIndex: 0, searchStatus: 'found', searchVia: 'guestMailWindow', suggested: true, decidedByUserId: 'u1', createdAt: new Date(), updatedAt: new Date() });
  await service.confirm('t1', 'u1', [{ requestIndex: 0, reservationId: '0100000002' }]);
  assert.deepEqual(rows.map((r) => [r.reservationId, r.searchStatus, r.suggested]), [['0100000002', 'found', false]]);
  const { days, ...quality } = await service.quality();
  assert.deepEqual([quality, days], [{ right: 0, suggested: 0, wrong: 1, notFound: 0 }, 90]);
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
type File = { source: string; fileName: string; mimeType: string };

/** One open draft with its files, as far as the invoice step uses it. */
function draftService(connected = true) {
  const draft = { id: 'd1', ticketId: 't1', status: 'OPEN', messagesHash: 'h', invoiceStep: 'TODO', invoiceNote: null as string | null, reservations: null as unknown, sentAction: null };
  const files: File[] = [];
  const results: StoredSearchResult[] = [];
  const asked: string[] = [];
  const read = () => ({ ...draft, attachments: files.map((_, id) => ({ id })), ticket: { analysis: { details: { schemaVersion: 3, requests: [request({})], reservationSearch: { searchedAt: 'now', source: 'x', results } } } } });
  const table = {
    findUnique: async () => read(),
    updateMany: async ({ where, data }: { where: { invoiceStep?: string | { in: string[] } }; data: Record<string, unknown> }) => {
      const s = where.invoiceStep;
      if (s && !(typeof s === 'string' ? s === draft.invoiceStep : s.in.includes(draft.invoiceStep))) return { count: 0 };
      Object.assign(draft, data);
      return { count: 1 };
    },
    update: async ({ data }: { data: Record<string, unknown> }) => void Object.assign(draft, data),
  };
  const prisma = {
    puzzelReplyDraft: table,
    puzzelAttachment: {
      create: async ({ data }: { data: File }) => void files.push(data),
      deleteMany: async ({ where }: { where: { source: string } }) => {
        for (const f of files.filter((x) => x.source === where.source)) files.splice(files.indexOf(f), 1);
      },
    },
    $transaction: async (work: ((tx: unknown) => Promise<void>) | Promise<unknown>[]) => (typeof work === 'function' ? work(prisma) : Promise.all(work)),
  };
  const bridge: PuzzelInvoiceBridge = {
    name: 'EMMA',
    isConnected: async () => connected,
    invoicesOf: async ({ reservationId }) => {
      asked.push(reservationId);
      return [{ fileName: `${reservationId}.pdf`, pdf: PDF }];
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new PuzzelDraftService(prisma as any, bridge);
  const found = (reservationId: string, isConfirmed: boolean) => results.splice(0, results.length, { ...searched({}).results[0], status: 'found', match: hit(reservationId), confirmed: isConfirmed });
  return { service, draft, files, asked, found };
}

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

test('without EMMA the click only says that the PDF is attached by hand', async () => {
  const { service, draft, files, asked, found } = draftService(false);
  found('0100000001', true);
  await service.reservationsDecided('t1');
  assert.deepEqual([draft.invoiceStep, files.length, asked.length], ['TODO', 0, 0]);
  assert.match(draft.invoiceNote ?? '', /noch nicht angebunden/);
});
