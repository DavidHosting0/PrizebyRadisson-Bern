/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-sync-logic.test.ts
 * (from apps/api). All data is made up.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, buildUserPrompt, coerceAiOutput, PUZZEL_AI_SCHEMA } from './puzzel-ai.service';
import type { PuzzelTicketEmail } from './puzzel-http-client';
import type { PuzzelListRow } from './puzzel-http-parse';
import {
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

test('readPuzzelConfig falls back to safe defaults', () => {
  const c = readPuzzelConfig({ PUZZEL_TIMEZONE: 'Mars/Base', PUZZEL_CLOSED_DAYS: 'abc', PUZZEL_MESSAGE_BUDGET: '9999' });
  assert.equal(c.timeZone, 'Europe/Zurich');
  assert.equal(c.closedDays, 14);
  assert.equal(c.messageBudget, 500);
  assert.equal(c.autoSync, true);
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

test('messagesHash ignores order and changes with content', () => {
  const a = { puzzelEmailId: 1, direction: 'INBOUND', bodyText: 'a' };
  const b = { puzzelEmailId: 2, direction: 'OUTBOUND', bodyText: 'b' };
  assert.equal(messagesHash([a, b]), messagesHash([b, a]));
  assert.notEqual(messagesHash([a, b]), messagesHash([a, { ...b, bodyText: 'b2' }]));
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
  assert.deepEqual([...PUZZEL_AI_SCHEMA.schema.required].sort(), Object.keys(PUZZEL_AI_SCHEMA.schema.properties).sort());
});

test('coerceAiOutput clamps unknown values instead of failing', () => {
  const r = coerceAiOutput({
    category: 'NOT_A_CATEGORY',
    summary: '  Rechnung erneut senden. ',
    suggestedReply: '',
    urgency: 'extreme',
    booking: { guestName: ' Max ', reservationNumber: 123 },
    companyBilling: { intent: 'yes', requestedOnInvoice: { vatNumber: true, city: 'yes' }, extracted: { city: 'Bern' } },
    otherDetails: ['a', 5, ''],
  });
  assert.equal(r.category, 'SONSTIGES');
  assert.equal(r.summary, 'Rechnung erneut senden.');
  assert.equal(r.suggestedReply, null);
  const d = r.details as Record<string, any>;
  assert.equal(d.urgency, 'normal');
  assert.equal(d.booking.guestName, 'Max');
  assert.equal(d.booking.reservationNumber, null);
  assert.equal(d.companyBilling.intent, 'yes');
  assert.equal(d.companyBilling.requestedOnInvoice.vatNumber, true);
  assert.equal(d.companyBilling.requestedOnInvoice.city, false);
  assert.equal(d.companyBilling.extracted.city, 'Bern');
  assert.deepEqual(d.otherDetails, ['a']);
  assert.equal(coerceAiOutput(null).summary, 'Keine Zusammenfassung erhalten.');
});
