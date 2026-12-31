/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-outbox.test.ts
 * (from apps/api). Which replies the list reports as on their way, sent, or not sent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outboxOf, type NewestReply } from './puzzel-outbox';

const at = (time: string) => new Date(`2026-12-31T${time}:00Z`);
const reply = (status: NewestReply['status'], extra: Partial<Omit<NewestReply, 'ticket'>> = {}, ticket: Partial<NewestReply['ticket']> = {}): NewestReply => ({
  status,
  payload: { seenStatus: 'OPEN' },
  error: null,
  createdAt: at('10:00'),
  finishedAt: at('10:01'),
  ...extra,
  ticket: { id: 't1', reference: '4100001', subject: 'Rechnung', status: 'OPEN', messages: [], ...ticket },
});

test('replies on their way and those of today are counted', () => {
  const box = outboxOf([reply('QUEUED', { finishedAt: null }), reply('RUNNING', { finishedAt: null }), reply('SUCCEEDED'), reply('SUCCEEDED', { finishedAt: new Date('2026-12-30T10:00:00Z') })], at('00:00'));
  assert.deepEqual(box, { sending: 2, sentToday: 1, problems: [] });
});

test('a reply that failed or is unclear stays listed until somebody has dealt with the ticket', () => {
  assert.deepEqual(outboxOf([reply('FAILED', { error: 'Nicht gesendet.' })], at('00:00')).problems, [
    { ticketId: 't1', reference: '4100001', subject: 'Rechnung', unclear: false, forward: false, error: 'Nicht gesendet.' },
  ]);
  assert.equal(outboxOf([reply('UNKNOWN')], at('00:00')).problems[0].unclear, true);
  const gone = (r: NewestReply) => assert.deepEqual(outboxOf([r], at('00:00')).problems, []);
  gone(reply('FAILED', {}, { status: 'RESOLVED' }));
  gone(reply('UNKNOWN', {}, { messages: [{ sentAt: at('10:00') }] }));
  // An older mail of the hotel is no answer, and a resolved ticket that was answered on purpose stays listed.
  assert.equal(outboxOf([reply('FAILED', {}, { messages: [{ sentAt: at('08:00') }] })], at('00:00')).problems.length, 1);
  assert.equal(outboxOf([reply('FAILED', { payload: { seenStatus: 'RESOLVED', forward: true } }, { status: 'RESOLVED' })], at('00:00')).problems[0].forward, true);
});
