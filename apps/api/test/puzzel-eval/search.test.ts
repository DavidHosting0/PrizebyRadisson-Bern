import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coerceAiOutput } from '../../src/puzzle/puzzel-ai.service';
import { isForForwarding } from '../../src/puzzle/puzzel-forward';
import { suggestedStatus } from '../../src/puzzle/puzzel-draft-logic';
import { emptyReservation, normalizeAnalysisDetails } from '../../src/puzzle/puzzel-guest-request';
import { replyInstructions } from '../../src/puzzle/puzzel-reply';
import { searchRequests } from '../../src/puzzle/puzzel-reservation-search.service';
import { aiSummary, countVerdicts, evaluateSearch, evaluateWithAi, searchSummary, signature } from './evaluate';
import { emmaSource, liveSource } from './emma';
import { STAYS } from './hotel';
import { TEST_MAILS, type TestMail } from './mails';

/**
 * The made-up test mails against the search, without the AI: free and offline.
 * Run: node --require ts-node/register/transpile-only --test test/puzzel-eval/*.test.ts
 * (from apps/api).
 */

test('test mails: made up, unique, enough', () => {
  assert.ok(TEST_MAILS.length >= 40);
  assert.equal(new Set(TEST_MAILS.map((m) => m.id)).size, TEST_MAILS.length);
  for (const m of TEST_MAILS) {
    const addresses = [m.from.address, ...m.mails.flatMap((x) => x.body.match(/\S+@\S+/g) ?? [])];
    for (const a of addresses) assert.match(a, /@([a-z-]+\.)?example\.com$|^front\.office@radissonhotels\.com$/, `${m.id}: only example.com addresses, never a real guest`);
  }
});

test('with EMMA as it answers, only an address with another name is left, and never a wrong reservation is taken', async () => {
  const reports = await evaluateSearch(TEST_MAILS, () => liveSource());
  const summary = searchSummary(reports);
  assert.equal(countVerdicts(reports).wrong, 0, summary);
  assert.deepEqual(
    reports.filter((r) => r.verdict !== 'reached').map((r) => r.mail),
    ['address-but-other-name'],
    summary,
  );
});

test('one mail asks EMMA only a few times', async () => {
  for (const m of TEST_MAILS) {
    const asked: string[] = [];
    await evaluateSearch([m], () => liveSource(asked));
    assert.ok(asked.length <= 12, `${m.id}: ${asked.length}`);
  }
});

test('a hotel system that can be asked for everything reaches the goal of every test mail', async () => {
  const reports = await evaluateSearch(TEST_MAILS, emmaSource);
  assert.deepEqual(reports.filter((r) => r.verdict !== 'reached').map((r) => `${r.mail}: ${r.verdict}`), [], searchSummary(reports));
});

test('with the stored reservations the search reaches what it can, and never takes a wrong reservation', async () => {
  const reports = await evaluateSearch(TEST_MAILS);
  const summary = searchSummary(reports);
  assert.equal(countVerdicts(reports).wrong, 0, summary);
  assert.deepEqual(reports.filter((r) => r.verdict !== 'reached' && !r.expected.later).map((r) => r.mail), [], summary);
  // Reached without EMMA after all: take "later" out of the mail, so it stays reached.
  assert.deepEqual(reports.filter((r) => r.verdict === 'reached' && r.expected.later).map((r) => r.mail), [], summary);
});

test('all invoices of a guest: exactly the stays of the period, and those of the sender are marked', async () => {
  const [r] = await evaluateSearch(TEST_MAILS.filter((m) => m.id === 'all-invoices-of-two-months'), () => liveSource());
  const { oftenOctober1, oftenOctober2, oftenNamesake, oftenNovember } = STAYS;
  assert.deepEqual(r.result?.candidates.map((c) => [c.reservationId, c.sender?.reason]), [
    [oftenOctober1.id, 'email'],
    [oftenOctober2.id, 'email'],
    [oftenNamesake.id, 'other_email'],
    [oftenNovember.id, 'name_only'],
  ]);
});

test('all rooms of a booking number: the number in the mail counts for the sender; a guest with another name is told apart', async () => {
  const [r] = await evaluateSearch(TEST_MAILS.filter((m) => m.id === 'three-rooms-one-booking'), () => liveSource());
  const { rooms1, rooms2, rooms3 } = STAYS;
  assert.deepEqual(r.result?.candidates.map((c) => [c.reservationId, c.sender?.fits, c.sender?.reason]), [
    [rooms1.id, true, 'name'],
    [rooms2.id, true, 'name'],
    [rooms3.id, true, 'stranger'],
  ]);
});

test('somebody writes for others and names only the codes: every reservation is found, and the codes are proof enough', async () => {
  const mail = TEST_MAILS.find((m) => m.id === 'booking-codes-of-others')!;
  const { team1, team2 } = STAYS;
  const outcome = async (m: typeof mail) => (await evaluateSearch([m], () => liveSource())).map((r) => [r.result?.status, r.result?.match?.reservationId, r.result?.sender?.reason]);
  assert.deepEqual(await outcome(mail), [
    ['found', team1.id, 'code'],
    ['found', team2.id, 'code'],
  ]);
  // The codes are in the ticket, but in the hotel's mail: they do not count for the sender.
  const later = { ...mail, mails: [{ ...mail.mails[0], by: 'hotel' as const }, { sent: '2026-11-21', body: 'Hello, please send me these invoices as well.\n\nNoemi Kalbermatten' }] };
  assert.deepEqual(await outcome(later), [
    ['found', team1.id, 'stranger'],
    ['found', team2.id, 'stranger'],
  ]);
  // It stays so once the reservations are confirmed.
  const sender = { address: mail.from.address, name: mail.from.name, signedName: null, signedCompany: null, codes: ['3B64H7TX'] };
  const requests = mail.requests.map((r) => ({ action: r.action, label: '', reservation: { ...emptyReservation(), ...r.reservation }, allStays: false, changes: [], sendTo: null }));
  const decided = [team1, team2].map((s, requestIndex) => ({ reservationId: s.id, decision: 'CONFIRMED' as const, requestIndex }));
  const confirmed = await searchRequests(liveSource(), requests as never, '2026-11-20', sender, decided);
  assert.deepEqual(confirmed.map((r) => [r.confirmed, r.sender?.fits, r.sender?.reason]), [
    [true, true, 'code'],
    [true, true, 'stranger'],
  ]);
});

test('the sender is compared with every reservation that is found', async () => {
  const reports = [...(await evaluateSearch(TEST_MAILS)), ...(await evaluateSearch(TEST_MAILS, emmaSource))];
  const found = reports.filter((r) => r.result?.status === 'found');
  const label = (r: (typeof found)[number]) => `${r.mail}#${r.index + 1}`;
  assert.deepEqual(
    found.map((r) => [label(r), r.result!.sender?.reason]),
    found.map((r) => [label(r), r.expected.sender]),
  );
  const fits = (r: (typeof found)[number]) => ['hotel', 'email', 'colleague', 'company', 'name', 'code', 'stranger'].includes(r.expected.sender!);
  assert.deepEqual(found.filter((r) => r.result!.sender!.fits !== fits(r)).map(label), []);
});

/** What the AI would answer if it read a mail like a careful person. */
const perfectAnswer = (m: TestMail) =>
  coerceAiOutput({
    category: 'SONSTIGES',
    topics: [m.topic],
    requests: m.requests.map((r) => ({ action: r.action, label: '', reservation: { ...emptyReservation(), ...r.reservation }, allStays: r.allStays === true, changes: [], sendTo: '' })),
    senderName: signature(m).name ?? '',
    senderCompany: signature(m).company ?? '',
  });

test('the reply follows the search: it asks for details only where the reservation stays unknown', async () => {
  const kinds = async (ids: string[]) =>
    (await evaluateWithAi(TEST_MAILS.filter((m) => ids.includes(m.id)), async (_input, m) => perfectAnswer(m), async (_input, details) => ({
      kind: 'answer_only',
      text: replyInstructions(details),
    }))).map((r) => [r.mail, r.reply?.expected]);
  // name-only: found although the guest names no date. regular-guest: three stays fit, only the guest knows which.
  // all-invoices-of-two-months: several fit as well, but all are meant.
  assert.deepEqual(await kinds(['name-only', 'name-and-dates', 'regular-guest', 'all-invoices-of-two-months', 'parking-question', 'future-stay']), [
    ['name-and-dates', 'invoice_attached'],
    ['name-only', 'invoice_attached'],
    ['regular-guest', 'ask_for_details'],
    ['all-invoices-of-two-months', 'invoice_attached'],
    // A cancellation and a question are not about an invoice: they are forwarded, no reply is written.
    ['future-stay', undefined],
    ['parking-question', undefined],
  ]);
  // One of three codes is not in EMMA: asked for, and no invoice is promised.
  const [codes] = await evaluateWithAi(TEST_MAILS.filter((m) => m.id === 'one-invoice-for-several-codes'), async (_input, m) => perfectAnswer(m), async (_input, details) => ({ kind: 'answer_only', text: replyInstructions(details) }), () => liveSource());
  assert.equal(codes.reply?.expected, 'ask_for_details');
  assert.match(codes.reply?.text ?? '', /bekannt\n[^]*bekannt\n[^]*nicht gefunden mit 9T45P6NV/);
  // Nothing from the hotel system gets into the prompt of a reply.
  const replies = await evaluateWithAi(TEST_MAILS, async (_input, m) => perfectAnswer(m), async (_input, details) => ({ kind: 'answer_only', text: replyInstructions(details) }));
  for (const r of replies.filter((x) => x.reply)) {
    for (const x of r.search) {
      for (const hit of [x.result?.match, ...(x.result?.candidates ?? [])]) if (hit) assert.ok(!r.reply!.text!.includes(hit.label), r.mail);
    }
  }
  assert.match(aiSummary(replies), /Antwort answer_only statt invoice_attached/);
});

test('which card was charged: the invoice answers it, and sending it finishes the ticket', async () => {
  const [r] = await evaluateWithAi(TEST_MAILS.filter((m) => m.id === 'which-card-was-charged'), async (_input, m) => perfectAnswer(m), async (_input, details) => ({
    kind: 'invoice_attached',
    text: `${replyInstructions(details)}\n${suggestedStatus({ kind: 'invoice_attached', invoiceStep: 'DONE', hasInvoiceFile: true, details })}`,
  }), () => liveSource());
  assert.deepEqual([r.search[0].verdict, r.reply?.expected], ['reached', 'invoice_attached']);
  assert.match(r.reply?.text ?? '', /Reservierung: bekannt[^]*Art der Antwort: invoice_attached[^]*RESOLVED$/);
});

test('forwarded are the mails that are not about an invoice or a payment, and no others', () => {
  const forwarded = TEST_MAILS.filter((m) => {
    const category = m.topic === 'invoice' ? 'RECHNUNG_ANGEFRAGT' : m.topic === 'advertising' ? 'SPAM' : 'SONSTIGES';
    return isForForwarding(category, normalizeAnalysisDetails(perfectAnswer(m).details));
  });
  const others = TEST_MAILS.filter((m) => !['invoice', 'refund', 'advertising'].includes(m.topic));
  assert.ok(others.length >= 5);
  assert.deepEqual(forwarded.map((m) => m.id), others.map((m) => m.id));
});

test('the run with the AI: a perfect analysis brings the same result, mistakes are counted', async () => {
  const mails = TEST_MAILS.filter((m) => ['name-and-dates', 'three-in-one-mail', 'parking-question'].includes(m.id));
  const perfect = await evaluateWithAi(mails, async (_input, m) => perfectAnswer(m));
  assert.deepEqual(perfect.flatMap((r) => r.differences), []);
  assert.ok(perfect.every((r) => r.topicOk && r.requests.read === r.requests.expected && r.search.every((x) => x.verdict === 'reached')));

  const poor = await evaluateWithAi(mails, async (input, m) => {
    if (m.id === 'parking-question') throw new Error('offline');
    // In another order, and one reservation left out: entries are still compared with the right reservation.
    const all = perfectAnswer(m).details as { requests: unknown[] };
    assert.match(input.messages[0].bodyText, /\w/);
    return { details: { ...all, topics: ['tax'], requests: m.requests.length > 1 ? [all.requests[2], all.requests[0]] : all.requests } };
  });
  const three = poor.find((r) => r.mail === 'three-in-one-mail')!;
  assert.deepEqual([three.topicOk, three.requests.read, three.requests.expected], [false, 2, 3]);
  assert.deepEqual(three.search.map((x) => x.verdict).sort(), ['missed', 'reached', 'reached']);
  assert.equal(poor.find((r) => r.mail === 'parking-question')!.error, 'offline');
  assert.match(aiSummary(poor), /Analyse fehlgeschlagen: 1/);
});
