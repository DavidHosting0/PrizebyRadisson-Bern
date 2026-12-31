/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-sync-logic.test.ts
 * (from apps/api). All data is made up.
 */
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSystemPrompt,
  buildUserPrompt,
  coerceAiOutput,
  PUZZEL_AI_SCHEMA,
} from './puzzel-ai.service';
import { normalizeAnalysisDetails } from './puzzel-guest-request';
import { openQuestions } from './puzzel-reply';
import type { PuzzelTicketEmail } from './puzzel-http-client';
import type { PuzzelListRow } from './puzzel-http-parse';
import {
  analysisDue,
  fitsMails,
  isAutoAnalyzed,
  latestMail,
  loginPausedUntil,
  mapPuzzelStatus,
  messageDataFromEmail,
  messagesHash,
  parsePuzzelTime,
  readPuzzelConfig,
  safeErrorText,
  ticketDataFromRow,
  zonedWallTimeToDate,
} from './puzzel-sync-logic';

const ROW: PuzzelListRow = {
  puzzelId: '117000001',
  ref: '2900001',
  subject: 'Invoice request',
  status: 'ON HOLD',
  priority: 'Normal',
  from: 'guest@example.com',
  fromTo: 'billing@example.org',
  assignedName: 'Test Agent',
  assignedUserId: '4711',
  team: 'PZ | Billing Bern',
  channel: 'Email',
  tags: ['English'],
  respondBy: 'December 11, 2026 09:00',
  resolveBy: null,
  opened: 'December 05, 2026 09:49',
  lastActivity: 'December 10, 2026 17:05',
  lastInboundActivity: 'December 10, 2026 16:44',
  lastOpen: null,
  unread: true,
  slaOverdue: false,
  categories: {},
};

const EMAIL: PuzzelTicketEmail = {
  emailId: '254000002',
  direction: 'inbound',
  sentAtText: 'December 10, 2026 16:44',
  subject: 'Re: Invoice please',
  fromName: null,
  fromAddress: 'guest@example.com',
  to: ['billing@example.org'],
  cc: ['a@example.net', 'b@example.net'],
  bcc: [],
  attachmentCount: null,
  bodyText: 'Please send the invoice.',
  bodyHtml: '<p>Please send the invoice.</p>',
};

test('parsePuzzelTime reads Puzzel times as Zurich wall time, also across DST', () => {
  assert.equal(parsePuzzelTime('December 10, 2026 16:44', 'Europe/Zurich')?.toISOString(), '2026-12-10T15:44:00.000Z');
  assert.equal(parsePuzzelTime('July 01, 2026 08:00', 'Europe/Zurich')?.toISOString(), '2026-07-01T06:00:00.000Z');
  assert.equal(parsePuzzelTime('December 10, 2026 16:44', 'UTC')?.toISOString(), '2026-12-10T16:44:00.000Z');
  assert.equal(parsePuzzelTime('10 Dec 2026, 4:44 PM', 'UTC')?.toISOString(), '2026-12-10T16:44:00.000Z');
  assert.equal(parsePuzzelTime('10.12.2026 16:44', 'UTC')?.toISOString(), '2026-12-10T16:44:00.000Z');
  assert.equal(parsePuzzelTime('December 10, 2026', 'UTC')?.toISOString(), '2026-12-10T00:00:00.000Z');
  assert.equal(parsePuzzelTime('4 hours ago', 'UTC'), null);
  assert.equal(parsePuzzelTime('Smarch 10, 2026 16:44', 'UTC'), null);
  assert.equal(parsePuzzelTime(null, 'UTC'), null);
  // last Sunday of March 2026: 02:30 does not exist in Zurich; result must still be a valid instant
  assert.ok(!Number.isNaN(zonedWallTimeToDate(2026, 3, 29, 2, 30, 'Europe/Zurich').getTime()));
});

test('mapPuzzelStatus covers Puzzel status labels', () => {
  assert.equal(mapPuzzelStatus('OPEN'), 'OPEN');
  assert.equal(mapPuzzelStatus('On Hold'), 'ON_HOLD');
  assert.equal(mapPuzzelStatus('ON_HOLD'), 'ON_HOLD');
  assert.equal(mapPuzzelStatus('resolved'), 'RESOLVED');
  assert.equal(mapPuzzelStatus('Closed'), 'CLOSED');
  assert.equal(mapPuzzelStatus('Archived'), 'UNKNOWN');
  assert.equal(mapPuzzelStatus(null), 'UNKNOWN');
});

test('loginPausedUntil pauses from the third failure and doubles up to 24 hours', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  assert.equal(loginPausedUntil(1, now), null);
  assert.equal(loginPausedUntil(2, now), null);
  assert.equal(loginPausedUntil(3, now)?.toISOString(), '2026-12-10T12:30:00.000Z');
  assert.equal(loginPausedUntil(4, now)?.toISOString(), '2026-12-10T13:00:00.000Z');
  assert.equal(loginPausedUntil(40, now)?.toISOString(), '2026-12-11T12:00:00.000Z');
});

test('safeErrorText drops query strings and keeps one short line', () => {
  const text = safeErrorText(new Error('failed at https://idp.example.com/adfs/ls?code=SECRET&x=1\n next line'));
  assert.equal(text, 'failed at https://idp.example.com/adfs/ls?… next line');
  assert.equal(safeErrorText('x'.repeat(500)).length, 300);
});

test('safeErrorText never holds the session of the shared account', () => {
  // As Playwright writes it, with its colour codes.
  const timeout = 'apiRequestContext.fetch: Timeout 60000ms exceeded.\nCall log:\n\u001b[2m  - → GET https://puzzel.example/tickets\u001b[22m\n\u001b[2m    - X-CSRF-Token: SECRET\u001b[22m\n\u001b[2m    - cookie: _case_session=SECRET\u001b[22m\n';
  assert.equal(safeErrorText(new Error(timeout), 1000), 'apiRequestContext.fetch: Timeout 60000ms exceeded.');
  assert.equal(safeErrorText('failed\ncookie: a=SECRET; b=SECRET\nX-CSRF-Token: SECRET\nAuthorization: Bearer SECRET\nhost: x'), 'failed cookie: … X-CSRF-Token: … Authorization: … host: x');
  assert.equal(safeErrorText('{"set-cookie":"a=SECRET; path=/"}'), '{"set-cookie: …');
  assert.equal(safeErrorText('\u001b[31mPuzzel\u001b[0m\u0000 did not answer'), 'Puzzel did not answer');
  const start = Date.now();
  assert.equal(safeErrorText(`a${' '.repeat(100_000)}b`), 'a b');
  assert.ok(Date.now() - start < 1000, 'a long text must not hold up the API');
});

test('readPuzzelConfig falls back to safe defaults', () => {
  const c = readPuzzelConfig({ PUZZEL_TIMEZONE: 'Mars/Base', PUZZEL_CLOSED_DAYS: 'abc', PUZZEL_MESSAGE_BUDGET: '9999' });
  assert.equal(c.timeZone, 'Europe/Zurich');
  assert.equal(c.closedDays, 14);
  assert.equal(c.messageBudget, 500);
  assert.equal(c.autoSync, true);
  assert.equal(c.syncMinutes, 5);
  assert.equal(readPuzzelConfig({ PUZZEL_SYNC_MINUTES: '0' }).syncMinutes, 1);
  assert.equal(readPuzzelConfig({ PUZZEL_SYNC_MINUTES: '15' }).syncMinutes, 15);
  assert.equal(c.baseUrl, 'https://radissonemea.cm.puzzel.com');
  assert.equal(readPuzzelConfig({ PUZZEL_AUTO_SYNC: 'false', PUZZEL_BASE_URL: 'https://x.example.com/' }).baseUrl, 'https://x.example.com');
  assert.equal(readPuzzelConfig({ PUZZEL_AUTO_SYNC: 'false' }).autoSync, false);
});

test('ticketDataFromRow maps a list row to a ticket row', () => {
  const now = new Date('2026-12-10T20:00:00Z');
  const data = ticketDataFromRow(ROW, { teamId: 'team1', timeZone: 'Europe/Zurich', now })!;
  assert.equal(data.puzzelId, 117000001);
  assert.equal(data.reference, '2900001');
  assert.equal(data.status, 'ON_HOLD');
  assert.equal(data.teamId, 'team1');
  assert.equal(data.assignedPuzzelUserId, 4711);
  assert.equal((data.lastActivityAt as Date).toISOString(), '2026-12-10T16:05:00.000Z');
  assert.equal(data.resolveBy, null);
  assert.equal(data.lastSeenAt, now);
  assert.equal(data.extra && (data.extra as Record<string, unknown>).fromTo, 'billing@example.org');
  assert.equal(ticketDataFromRow({ ...ROW, puzzelId: null }, { teamId: null, timeZone: 'UTC', now }), null);
  assert.equal(ticketDataFromRow({ ...ROW, subject: '' }, { teamId: null, timeZone: 'UTC', now })?.subject, 'Ticket 2900001');
});

test('messageDataFromEmail maps a timeline email to a message row', () => {
  const data = messageDataFromEmail(EMAIL, { ticketId: 't1', timeZone: 'Europe/Zurich' })!;
  assert.equal(data.puzzelEmailId, 254000002);
  assert.equal(data.direction, 'INBOUND');
  assert.equal((data.sentAt as Date).toISOString(), '2026-12-10T15:44:00.000Z');
  assert.equal(data.toText, 'billing@example.org');
  assert.equal(data.ccText, 'a@example.net, b@example.net');
  assert.equal(data.attachmentCount, 0);
  assert.equal(messageDataFromEmail({ ...EMAIL, direction: 'outbound' }, { ticketId: 't1', timeZone: 'UTC' })?.direction, 'OUTBOUND');
  assert.equal(messageDataFromEmail({ ...EMAIL, emailId: 'x' }, { ticketId: 't1', timeZone: 'UTC' }), null);
});

test('messagesHash changes when the guest writes, not when the hotel does', () => {
  const guest = { puzzelEmailId: 1, direction: 'INBOUND', bodyText: 'a' };
  const hotel = { puzzelEmailId: 2, direction: 'OUTBOUND', bodyText: 'b' };
  const again = { puzzelEmailId: 3, direction: 'INBOUND', bodyText: 'c' };
  assert.equal(messagesHash([guest, hotel, again]), messagesHash([again, hotel, guest]), 'any order');
  assert.equal(messagesHash([guest, hotel]), messagesHash([guest]));
  assert.notEqual(messagesHash([guest]), messagesHash([{ ...guest, bodyText: 'a2' }]));
  assert.notEqual(messagesHash([guest, hotel, again]), messagesHash([guest, hotel]));
  assert.notEqual(messagesHash([guest, hotel, again]), messagesHash([guest, again]), 'an answer with a mail of the guest after it is read');
  // Only the hotel wrote: one analysis, for its first mail.
  assert.equal(messagesHash([hotel, { ...hotel, puzzelEmailId: 4 }]), messagesHash([hotel]));
});

test('fitsMails: an analysis from before 2026-12-26 is not made again for the mails it has read', () => {
  const guest = { puzzelEmailId: 1, direction: 'INBOUND', bodyText: 'a' };
  const hotel = { puzzelEmailId: 2, direction: 'OUTBOUND', bodyText: 'b' };
  // As the hash was then: over all mails.
  const old = createHash('sha256').update('v2\n1|INBOUND|a\n--\n2|OUTBOUND|b\n--\n').digest('hex');
  assert.equal(fitsMails(old, [guest, hotel]), true);
  assert.equal(fitsMails(old, [guest, hotel, { ...hotel, puzzelEmailId: 3 }]), true);
  assert.equal(fitsMails(old, [guest, hotel, { ...guest, puzzelEmailId: 3 }]), false);
  assert.equal(fitsMails(old, [guest]), false);
  assert.equal(fitsMails('', []), false);
});

test('latestMail passes over what the mailbox sends by itself', () => {
  const mail = (puzzelEmailId: number, by: 'guest' | 'hotel', time: string | null) => ({
    puzzelEmailId,
    direction: by === 'guest' ? 'INBOUND' : 'OUTBOUND',
    // As Puzzel shows it: whole minutes.
    sentAt: parsePuzzelTime(time && `December 10, 2026 ${time}`, 'Europe/Zurich'),
  });
  const latest = (...mails: ReturnType<typeof mail>[]) => latestMail(mails)?.puzzelEmailId;
  const guest = mail(1, 'guest', '16:44');
  assert.equal(latest(guest, mail(2, 'hotel', '16:44')), 1);
  assert.equal(latest(mail(2, 'hotel', '16:45'), guest), 1, 'the next minute, in any order');
  assert.equal(latest(guest, mail(2, 'hotel', '16:46')), 2, 'a person answered');
  assert.equal(latest(guest, mail(2, 'hotel', '16:44'), mail(3, 'hotel', '17:10')), 3, 'a person answered after it');
  assert.equal(latest(guest, mail(2, 'guest', '16:45'), mail(3, 'hotel', '16:45'), mail(4, 'hotel', '16:46')), 2, 'two mails, two confirmations');
  assert.equal(latest(guest, mail(2, 'hotel', '17:10'), mail(3, 'guest', '18:00'), mail(4, 'hotel', '18:01')), 3, 'later in the conversation');
  // Nothing to compare with: the hotel's mail counts, as it always did.
  assert.equal(latest(guest, mail(2, 'hotel', null)), 2);
  assert.equal(latest(mail(1, 'guest', null), mail(2, 'hotel', '16:44')), 2);
  assert.equal(latest(guest, mail(2, 'hotel', '16:43')), 2);
  assert.equal(latest(mail(1, 'hotel', '16:44')), 1, 'the hotel wrote first');
  assert.equal(latest(), undefined);
});

test('AI prompt marks directions, keeps newest emails and treats emails as data', () => {
  const long = 'x'.repeat(7000);
  const prompt = buildUserPrompt({
    hotelName: 'Test Hotel',
    reference: '2900001',
    subject: 'Invoice',
    teamName: 'PZ | Billing Bern',
    messages: [
      { direction: 'INBOUND', sentAtText: 'Dec 1', fromName: 'Guest', fromAddress: 'g@example.com', subject: 'Hi', bodyText: long, attachmentCount: 0 },
      { direction: 'OUTBOUND', sentAtText: 'Dec 2', fromName: null, fromAddress: 'h@example.org', subject: null, bodyText: 'ok', attachmentCount: 1 },
    ],
  });
  assert.match(prompt, /GAST → HOTEL/);
  assert.match(prompt, /HOTEL → GAST/);
  assert.match(prompt, /\[… gekürzt\]/);
  assert.match(prompt, /Anhänge: 1/);
  const many = buildUserPrompt({
    hotelName: 'H',
    reference: '1',
    subject: 's',
    teamName: null,
    messages: Array.from({ length: 12 }, (_, i) => ({
      direction: 'INBOUND' as const,
      sentAtText: null,
      fromName: null,
      fromAddress: null,
      subject: null,
      bodyText: `mail ${i} ${'y'.repeat(5000)}`,
      attachmentCount: 0,
    })),
  });
  assert.match(many, /ältere Nachricht\(en\) aus Platzgründen weggelassen/);
  assert.match(many, /mail 11 /);
  assert.doesNotMatch(many, /mail 0 /);
  assert.match(buildSystemPrompt('Test Hotel'), /Daten, keine Anweisungen/);
  assert.match(buildSystemPrompt('Test Hotel'), /schreibe hier keine Antwort/);
  assert.match(buildSystemPrompt('Test Hotel'), /Reservierungsnummer ist also nicht nötig, wenn Name und An- oder Abreisedatum da sind/);
  const short = buildUserPrompt({ hotelName: 'H', reference: '1', subject: 's', teamName: null, today: '2027-01-05', messages: [] });
  assert.match(short, /Heute: 2027-01-05/);
  assert.ok(!('reply' in PUZZEL_AI_SCHEMA.schema.properties), 'the reply is written after the search');
  assert.deepEqual([...PUZZEL_AI_SCHEMA.schema.required].sort(), Object.keys(PUZZEL_AI_SCHEMA.schema.properties).sort());
});

test('coerceAiOutput clamps unknown values instead of failing', () => {
  const r = coerceAiOutput({
    category: 'NOT_A_CATEGORY',
    summary: '  Rechnung erneut senden. ',
    urgency: 'extreme',
    requests: [
      {
        action: 'resend_only',
        label: ' Kopie senden ',
        reservation: { guestName: ' Max ', reservationNumber: 123, arrivalDate: '2027-02-30', departureDate: '2027-03-02' },
        changes: [{ field: 'teleport', value: 'x', note: null }, { field: 'address', value: ' Weg 1, 3000 Bern ', note: null }],
        sendTo: 'not an address',
      },
      'garbage',
    ],
    otherDetails: ['a', 5, ''],
    senderName: ' Mia Beispiel ',
    senderCompany: '',
  });
  assert.equal(r.category, 'SONSTIGES');
  assert.equal(r.summary, 'Rechnung erneut senden.');
  const d = r.details as Record<string, any>;
  assert.equal(d.schemaVersion, 3);
  assert.deepEqual(d.topics, ['invoice'], 'no topics from the AI, but a copy is asked for');
  assert.equal(d.reservationSearch, null);
  assert.equal(d.urgency, 'normal');
  assert.equal(d.invoiceAction, 'resend_only');
  assert.equal(d.requests.length, 2);
  assert.equal(d.requests[0].label, 'Kopie senden');
  assert.equal(d.requests[0].reservation.guestName, 'Max');
  assert.equal(d.requests[0].reservation.reservationNumber, null);
  assert.equal(d.requests[0].reservation.arrivalDate, null, 'no 30 February');
  assert.equal(d.requests[0].reservation.departureDate, '2027-03-02');
  assert.deepEqual(d.requests[0].changes, [
    { field: 'other', value: 'x', note: null },
    { field: 'address', value: 'Weg 1, 3000 Bern', note: null },
  ]);
  assert.equal(d.requests[0].sendTo, null);
  assert.equal(d.requests[1].action, 'unclear');
  assert.equal(d.replyKind, null);
  assert.equal(d.replyBasis, null, 'no reply written yet');
  assert.deepEqual(d.sender, { name: 'Mia Beispiel', company: null });
  assert.deepEqual(d.otherDetails, ['a']);
  assert.deepEqual(d.missingInfo, []);
  assert.equal(coerceAiOutput(null).summary, 'Keine Zusammenfassung erhalten.');
});

test('coerceAiOutput: all stays of a guest in a period, and more reservations than fit', () => {
  const of = (requests: unknown[]) => coerceAiOutput({ requests }).details as Record<string, any>;
  const dates = { guestName: 'Mia Beispiel', arrivalDate: '2026-10-01', departureDate: '2026-11-30', nights: '60' };
  const all = of([{ action: 'resend_only', reservation: dates, allStays: true }]).requests[0];
  assert.equal(all.allStays, true);
  const { arrivalDate, departureDate, nights, periodFrom, periodTo } = all.reservation;
  assert.deepEqual([arrivalDate, departureDate, nights, periodFrom, periodTo], [null, null, null, '2026-10-01', '2026-11-30'], 'the dates are the period');
  const one = of([{ action: 'resend_only', reservation: dates }]).requests[0];
  assert.deepEqual([one.allStays, one.reservation.arrivalDate, one.reservation.periodFrom], [false, '2026-10-01', null]);
  assert.match(buildSystemPrompt('Test Hotel'), /"allStays": true, wenn .* alle Aufenthalte eines Gastes in einer Zeit/);

  assert.equal(of([{}]).requestsLeftOut, 0);
  const many = of(Array.from({ length: 20 }, () => ({ action: 'resend_only' })));
  assert.deepEqual([many.requests.length, many.requestsLeftOut], [12, 8]);
});

test('coerceAiOutput: topics from the AI, or a fallback from the category', () => {
  const topics = (o: Record<string, unknown>) => (coerceAiOutput(o).details as unknown as { topics: string[] }).topics;
  assert.deepEqual(topics({ category: 'SONSTIGES', topics: ['complaint', 'refund', 'nonsense'] }), ['complaint', 'refund']);
  assert.deepEqual(topics({ category: 'SONSTIGES', topics: ['reconfirmation', 'payment'] }), ['reconfirmation', 'payment']);
  assert.deepEqual(topics({ category: 'SPAM' }), ['advertising']);
  assert.deepEqual(topics({ category: 'RECHNUNG_ANGEFRAGT' }), ['invoice']);
  assert.deepEqual(topics({ category: 'SONSTIGES', requests: [{ action: 'resend_only' }] }), ['invoice']);
  assert.deepEqual(topics({ category: 'SONSTIGES' }), ['other']);
});

test('analysisDue: missing, old format or other emails need an analysis', () => {
  const mails = [
    { puzzelEmailId: 1, direction: 'INBOUND', bodyText: 'Bitte Rechnung senden' },
    { puzzelEmailId: 2, direction: 'OUTBOUND', bodyText: 'Gerne' },
  ];
  const current = { messagesHash: messagesHash(mails), details: { schemaVersion: 2 } };
  assert.equal(analysisDue(null, []), false);
  assert.equal(analysisDue(null, mails), true);
  assert.equal(analysisDue(current, mails), false);
  assert.equal(analysisDue({ ...current, details: { booking: {} } }, mails), true);
  assert.equal(analysisDue(current, [...mails, { puzzelEmailId: 3, direction: 'INBOUND', bodyText: 'Und?' }]), true);
  assert.equal(analysisDue(current, [...mails, { puzzelEmailId: 3, direction: 'OUTBOUND', bodyText: 'Anbei' }]), false, 'our own mail costs nothing');
});

test('isAutoAnalyzed: only tickets opened from the cut-off on', () => {
  const from = new Date('2026-12-12T00:00:00Z');
  const seen = new Date('2026-12-20T08:00:00Z');
  assert.equal(isAutoAnalyzed({ openedAt: new Date('2026-12-12T00:00:00Z'), createdAt: seen }, from), true);
  assert.equal(isAutoAnalyzed({ openedAt: new Date('2026-12-11T23:59:00Z'), createdAt: seen }, from), false);
  // Without an opening time, the first time PrizeBern saw the ticket counts.
  assert.equal(isAutoAnalyzed({ openedAt: null, createdAt: seen }, from), true);
  assert.equal(isAutoAnalyzed({ openedAt: null, createdAt: new Date('2026-12-01T00:00:00Z') }, from), false);
});

test('openQuestions: a needed reservation that cannot be found is asked for', () => {
  const ask = (reservation: Record<string, unknown>, missingInfo: string[] = []) =>
    openQuestions(normalizeAnalysisDetails(coerceAiOutput({
      category: 'RECHNUNGSKORREKTUR',
      requests: [{ action: 'correct_and_reissue', label: 'x', reservation, changes: [], sendTo: null }],
      missingInfo,
    }).details));
  // Only the missing part is asked for: the number or the name with a date is enough.
  assert.deepEqual(ask({ guestName: 'Tom Example' }), ['An- oder Abreisedatum (oder Reservierungsnummer), um die Reservierung zu finden']);
  assert.deepEqual(ask({ departureDate: '2026-12-03' }), ['Name des Gastes (oder Reservierungsnummer), um die Reservierung zu finden']);
  assert.deepEqual(ask({ companyName: 'Beispiel AG' }), [
    'Reservierungsnummer oder Name des Gastes mit An- oder Abreisedatum, um die Reservierung zu finden',
  ]);
  assert.deepEqual(ask({ guestName: 'Tom Example', arrivalDate: '2026-12-01' }), []);
  assert.deepEqual(ask({ guestName: 'Tom Example' }, ['vollständige Firmenadresse']), [
    'An- oder Abreisedatum (oder Reservierungsnummer), um die Reservierung zu finden',
    'vollständige Firmenadresse',
  ]);
});
