/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-actions-logic.test.ts
 * (from apps/api).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PermissionCode, UserRole } from '@prisma/client';
import {
  ActionInputError,
  appStatusFromName,
  canChangeTicket,
  emailsNewerThan,
  mayAct,
  parseDedupeKey,
  parseReplyPayload,
  parseStatusPayload,
  statusChangedMeanwhile,
  writeSurelyNotDone,
} from './puzzel-actions-logic';
import { PuzzelHttpError, PuzzelSessionExpiredError } from './puzzel-http-client';

test('parseDedupeKey accepts uuid-like keys only', () => {
  assert.equal(parseDedupeKey('3f2b9c1e-7a4d-4b0e-9a7e-0c1d2e3f4a5b'), '3f2b9c1e-7a4d-4b0e-9a7e-0c1d2e3f4a5b');
  assert.throws(() => parseDedupeKey('short'), ActionInputError);
  assert.throws(() => parseDedupeKey('has space in it'), ActionInputError);
  assert.throws(() => parseDedupeKey(undefined), ActionInputError);
});

test('parseStatusPayload needs a settable status and the status the user saw', () => {
  assert.deepEqual(parseStatusPayload({ status: 'RESOLVED', seenStatus: 'OPEN' }), { status: 'RESOLVED', seenStatus: 'OPEN' });
  assert.throws(() => parseStatusPayload({ status: 'CLOSED', seenStatus: 'OPEN' }), ActionInputError);
  assert.throws(() => parseStatusPayload({ status: 'PENDING' }), ActionInputError);
});

test('parseReplyPayload normalizes text and addresses', () => {
  const p = parseReplyPayload({
    text: '  Hallo\r\nWelt  ',
    to: ['Guest@Example.org', 'guest@example.org'],
    cc: [],
    newStatus: 'PENDING',
    seenStatus: 'OPEN',
    seenEmailId: 880101,
  });
  assert.equal(p.text, 'Hallo\nWelt');
  assert.deepEqual(p.to, ['guest@example.org']);
  assert.deepEqual(p.cc, []);
  assert.equal(p.newStatus, 'PENDING');
  assert.equal(p.seenEmailId, 880101);
});

test('parseReplyPayload refuses empty text, missing or bad recipients, bad status', () => {
  const base = { text: 'x', to: ['a@example.org'], newStatus: 'RESOLVED', seenStatus: 'OPEN' };
  assert.throws(() => parseReplyPayload({ ...base, text: '   ' }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, to: [] }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, to: ['not-an-address'] }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, to: 'a@example.org' }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, cc: ['x@y'] }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, newStatus: 'CLOSED' }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, seenEmailId: -1 }), ActionInputError);
  assert.throws(() => parseReplyPayload({ ...base, text: 'x'.repeat(20_001) }), ActionInputError);
  assert.equal(parseReplyPayload(base).seenEmailId, null);
  assert.equal(parseReplyPayload(base).draftId, undefined);
  assert.equal(parseReplyPayload({ ...base, draftId: "cmxdraft00000000000000001" }).draftId, "cmxdraft00000000000000001");
  assert.throws(() => parseReplyPayload({ ...base, draftId: "../x" }), ActionInputError);
});

test('mayAct: only when switched on, then admins and holders of the handle permission', () => {
  const on = { actionsEnabled: true };
  const handler = { role: UserRole.RECEPTION, effectivePermissions: [PermissionCode.PUZZEL_ACCESS, PermissionCode.PUZZEL_TICKETS_WRITE] };
  const reader = { role: UserRole.RECEPTION, effectivePermissions: [PermissionCode.PUZZEL_ACCESS, PermissionCode.PUZZEL_TICKETS_READ] };
  assert.ok(mayAct(on, handler));
  assert.ok(mayAct(on, { role: UserRole.ADMIN }));
  assert.ok(!mayAct(on, reader));
  assert.ok(!mayAct({ actionsEnabled: false }, { role: UserRole.ADMIN }));
  assert.ok(!mayAct({ actionsEnabled: false }, handler));
});

test('canChangeTicket: closed, error and unknown tickets stay untouched', () => {
  assert.ok(canChangeTicket('OPEN'));
  assert.ok(canChangeTicket('RESOLVED'));
  assert.ok(!canChangeTicket('CLOSED'));
  assert.ok(!canChangeTicket('ERROR'));
  assert.ok(!canChangeTicket('UNKNOWN'));
});

test('statusChangedMeanwhile compares the form with what the user saw', () => {
  assert.ok(!statusChangedMeanwhile('open', 'OPEN'));
  assert.ok(!statusChangedMeanwhile('on_hold', 'ON_HOLD'));
  assert.ok(statusChangedMeanwhile('resolved', 'OPEN'));
  assert.ok(statusChangedMeanwhile('open', 'CLOSED'), 'a status the user could not have acted on counts as changed');
});

test('appStatusFromName maps the form names back', () => {
  assert.equal(appStatusFromName('on_hold'), 'ON_HOLD');
  assert.equal(appStatusFromName('resolved'), 'RESOLVED');
  assert.equal(appStatusFromName('closed'), null);
});

test('emailsNewerThan finds emails the user did not see', () => {
  const emails = [{ emailId: '100' }, { emailId: '105' }, { emailId: '107' }];
  assert.deepEqual(emailsNewerThan(emails, 105).map((e) => e.emailId), ['107']);
  assert.deepEqual(emailsNewerThan(emails, 107), []);
  assert.equal(emailsNewerThan(emails, null).length, 3);
});

test('writeSurelyNotDone: expired session and 4xx yes; 5xx, timeouts and others no', () => {
  assert.ok(writeSurelyNotDone(new PuzzelSessionExpiredError('302')));
  assert.ok(writeSurelyNotDone(new PuzzelHttpError('x', 422)));
  assert.ok(writeSurelyNotDone(new PuzzelHttpError('x', 404)));
  assert.ok(!writeSurelyNotDone(new PuzzelHttpError('x', 500)));
  assert.ok(!writeSurelyNotDone(new PuzzelHttpError('x', 502)));
  assert.ok(!writeSurelyNotDone(new Error('Timeout 60000ms exceeded')));
});
