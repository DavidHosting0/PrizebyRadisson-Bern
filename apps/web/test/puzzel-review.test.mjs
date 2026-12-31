/**
 * lib/puzzel-review.ts: what the check page prepares by itself, what stops a
 * reply from going out, and when Enter counts.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: "export * from './puzzel-review'; export { senderDoubts, severalCanFit } from './puzzel';",
    resolveDir: fileURLToPath(new URL('../lib', import.meta.url)),
  },
  bundle: true,
  format: 'esm',
  write: false,
});
const { forwardState, invoiceRunning, lastForward, meansNextStep, nextAutoStep, nextTicketId, noDraftReason, rowHref, rowPosition, sendCheck, senderDoubts, severalCanFit, statusByHand, tickKey } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const PDF = { id: 'f1', fileName: 'Rechnung.pdf', mimeType: 'application/pdf', size: 1 };
const found = (requestIndex, id, extra = {}) => ({ requestIndex, status: 'found', match: { reservationId: id, label: id }, candidates: [], steps: [], sender: { fits: true, reason: 'email' }, ...extra });
const choose = (requestIndex) => ({ requestIndex, status: 'choose', match: null, candidates: [], steps: [] });
const ticket = ({ results, requests = results?.length ?? 1, draft = {}, rights = {}, ...rest } = {}) => ({
  status: 'OPEN',
  analysisDue: false,
  messagesStale: false,
  permissions: { enabled: true, canAct: true, signatureName: 'Anna' },
  analysis: { updatedAt: 'T1', details: { requests: Array(requests).fill({}), reservationSearch: results ? { results } : null } },
  draft: draft && { id: 'd1', state: 'needs_invoice', editable: true, invoiceStep: 'TODO', invoiceNote: null, attachments: [], ...draft },
  reservationSearch: { available: true, canDecide: true, fetchesInvoices: true, ...rights },
  ...rest,
});

test('search, then take the sure reservation, then fetch the invoice', () => {
  assert.equal(nextAutoStep(ticket()).kind, 'search');
  assert.deepEqual(nextAutoStep(ticket({ results: [found(0, '70000001')] })).reservations, [{ requestIndex: 0, reservationId: '70000001' }]);
  assert.equal(nextAutoStep(ticket({ results: [found(0, '70000001', { confirmed: true })] })).kind, 'invoice');
  assert.equal(nextAutoStep(ticket({ results: [found(0, '70000001', { confirmed: true })], draft: { attachments: [PDF] } })), null);
});

test('a person decides when the search is not sure or the sender does not fit', () => {
  assert.equal(nextAutoStep(ticket({ results: [choose(0)] })), null);
  assert.equal(nextAutoStep(ticket({ results: [found(0, '70000001', { sender: { fits: false, reason: 'last_name' } })] })), null);
  // Nothing in common with the guest: somebody writes for them, and nothing waits for it.
  assert.equal(nextAutoStep(ticket({ results: [found(0, '70000001', { sender: { fits: true, reason: 'stranger' } })] })).kind, 'confirm');
  // The sure one is taken, the other one waits; no invoice is fetched before both are decided.
  assert.deepEqual(nextAutoStep(ticket({ results: [found(0, '70000001'), choose(1)] })).reservations.length, 1);
  assert.equal(nextAutoStep(ticket({ results: [found(0, '70000001', { confirmed: true }), choose(1)] })), null);
});

test('nothing runs by itself without the right, on a closed or answered ticket, or while the AI is due', () => {
  const results = [found(0, '70000001')];
  assert.equal(nextAutoStep(ticket({ results, rights: { canDecide: false } })), null);
  assert.equal(nextAutoStep(ticket({ results, rights: { available: false } })), null);
  assert.equal(nextAutoStep(ticket({ results, status: 'RESOLVED' })), null);
  assert.equal(nextAutoStep(ticket({ results, draft: { editable: false, state: 'sent' } })), null);
  assert.equal(nextAutoStep(ticket({ results, analysisDue: true })), null);
  assert.equal(nextAutoStep({ ...ticket({ results }), analysis: null }), null);
});

test('an invoice step that asks the person something is not run again by itself', () => {
  const results = [found(0, '70000001', { confirmed: true })];
  assert.equal(nextAutoStep(ticket({ results, draft: { invoiceNote: 'Bitte prüfen' } })), null);
  assert.equal(nextAutoStep(ticket({ results, draft: { invoiceStep: 'FAILED' } })), null);
  assert.equal(nextAutoStep(ticket({ results, draft: { invoiceStep: 'NOT_NEEDED' } })), null);
  assert.equal(nextAutoStep(ticket({ results, rights: { fetchesInvoices: false } })), null);
});

const check = (over = {}, t = ticket({ results: [found(0, '70000001', { confirmed: true })] })) =>
  sendCheck({ ticket: t, draft: { state: 'ready', invoiceStep: 'DONE' }, text: 'Guten Tag', attachments: [PDF], recipients: ['gast@example.com'], preparing: false, busy: false, ...over });

test('a finished reply has nothing in its way', () => {
  assert.deepEqual(check(), { stops: [], ticks: [] });
});

test('what stops a reply', () => {
  assert.deepEqual(check({ preparing: true, text: '' }).stops, ['preparing']);
  assert.deepEqual(check({ text: '  ' }).stops, ['no_text']);
  assert.deepEqual(check({ recipients: [] }).stops, ['no_recipient']);
  assert.deepEqual(check({ busy: true }).stops, ['busy']);
  assert.deepEqual(check({}, { ...ticket(), messagesStale: true }).stops, ['newer_emails']);
  assert.deepEqual(check({}, { ...ticket(), status: 'CLOSED' }).stops, ['closed']);
  assert.deepEqual(check({}, { ...ticket(), permissions: { enabled: false, canAct: false } }).stops, ['switched_off']);
  assert.deepEqual(check({}, { ...ticket(), permissions: { enabled: true, canAct: false } }).stops, ['not_allowed']);
  assert.deepEqual(check({}, { ...ticket(), status: 'RESOLVED' }).stops, []);
});

test('what a person has to tick first', () => {
  const doubt = ticket({ results: [found(0, '70000001', { confirmed: true, sender: { fits: false, reason: 'last_name' } })] });
  assert.deepEqual(check({}, doubt).ticks, ['sender']);
  assert.deepEqual(check({}, ticket({ results: [found(0, '70000001', { confirmed: true, sender: { fits: true, reason: 'stranger' } })] })).ticks, []);
  assert.deepEqual(check({ attachments: [], draft: { state: 'ready', invoiceStep: 'NOT_NEEDED' } }, doubt).ticks, []);
  assert.deepEqual(check({ attachments: [], draft: { state: 'needs_invoice', invoiceStep: 'TODO' } }).ticks, ['no_invoice']);
  // A picture is not the invoice.
  assert.deepEqual(check({ attachments: [{ ...PDF, mimeType: 'image/png' }], draft: { state: 'needs_invoice', invoiceStep: 'TODO' } }).ticks, ['no_invoice']);
  assert.deepEqual(check({ draft: { state: 'outdated', invoiceStep: 'DONE' } }).ticks, ['outdated']);
  assert.deepEqual(check({ draft: null, attachments: [] }).ticks, []);
  // The guest wrote again while somebody was typing.
  assert.deepEqual(check({ draft: null, attachments: [], newerMail: true }).ticks, ['outdated']);
  assert.deepEqual(check({ draft: null, attachments: [], forwarded: true }).ticks, ['forwarded']);
});

test('a tick for the recipient counts only for these files and this address', () => {
  const at = (attachments, recipients) => tickKey('sender', { attachments, recipients });
  assert.notEqual(at([PDF], ['a@example.com']), at([PDF, { ...PDF, id: 'f2' }], ['a@example.com']));
  assert.notEqual(at([PDF], ['a@example.com']), at([PDF], ['b@example.com']));
});

test('Enter means the next step, but not where Enter has its own job', () => {
  const on = (tagName, extra = {}) => meansNextStep({ key: 'Enter', target: { tagName, ...extra } });
  assert.equal(on('BODY'), true);
  assert.equal(on('DIV'), true);
  assert.equal(on('INPUT', { type: 'checkbox' }), true);
  for (const tag of ['TEXTAREA', 'BUTTON', 'A', 'SELECT', 'SUMMARY']) assert.equal(on(tag), false, tag);
  assert.equal(on('INPUT', { type: 'text' }), false);
  assert.equal(on('DIV', { isContentEditable: true }), false);
});

test('a held key, a shifted Enter and other keys do nothing; Ctrl+Enter works in the text', () => {
  const target = { tagName: 'BODY' };
  assert.equal(meansNextStep({ key: 'Enter', repeat: true, target }), false);
  assert.equal(meansNextStep({ key: 'Enter', shiftKey: true, target }), false);
  assert.equal(meansNextStep({ key: 'Enter', isComposing: true, target }), false);
  assert.equal(meansNextStep({ key: ' ', target }), false);
  assert.equal(meansNextStep({ key: 'Enter', ctrlKey: true, target: { tagName: 'TEXTAREA' } }), true);
  assert.equal(meansNextStep({ key: 'Enter', ctrlKey: true, repeat: true, target: { tagName: 'TEXTAREA' } }), false);
});

test('the next ticket is the one below in the list', () => {
  const raw = JSON.stringify(['a', 'b', 'c']);
  assert.equal(nextTicketId(raw, 'a'), 'b');
  assert.equal(nextTicketId(raw, 'c'), null);
  assert.equal(nextTicketId(raw, 'x'), null);
  assert.equal(nextTicketId(null, 'a'), null);
  assert.equal(nextTicketId('not json', 'a'), null);
  assert.deepEqual(rowPosition(raw, 'a'), { at: 1, total: 3, nextId: 'b' });
  assert.deepEqual(rowPosition(raw, 'c'), { at: 3, total: 3, nextId: null });
  assert.equal(rowPosition(raw, 'x'), null);
  assert.equal(rowHref('a b'), '/r/puzzle/a%20b/antwort?reihe=1');
  assert.equal(nextTicketId('{broken', 'a'), null);
});

test('several stays of one request: a stay added later fetches the invoices again', () => {
  const stay = (id) => ({ reservationId: id, label: id });
  const key = (more) => nextAutoStep(ticket({ results: [found(0, '70000001', { confirmed: true, more })] })).key;
  assert.equal(key(undefined), key([]));
  assert.notEqual(key([stay('70000002')]), key([]));
  assert.notEqual(key([stay('70000002')]), key([stay('70000002'), stay('70000003')]));
});

test('ticking several is offered for all stays of a guest and for the rooms of one booking', () => {
  const stay = (id, ...references) => ({ reservationId: id, label: id, stay: { guestName: 'Keller', arrivalDate: null, departureDate: null, roomNumber: null, companies: [], references } });
  assert.equal(severalCanFit({ allStays: true }, [stay('1')]), true);
  assert.equal(severalCanFit({ allStays: true }, []), false);
  assert.equal(severalCanFit({}, [stay('1', 'B-1'), stay('2', 'B-1', 'X')]), true);
  // Two guests with the same name: only one is right.
  assert.equal(severalCanFit({}, [stay('1', 'B-1'), stay('2', 'B-2')]), false);
  assert.equal(severalCanFit({}, [stay('1'), stay('2')]), false);
  assert.equal(severalCanFit({}, [stay('1', 'B-1')]), false);
  assert.equal(severalCanFit(undefined, [{ reservationId: '1', label: '1' }, { reservationId: '2', label: '2' }]), false);
});

test('forwardState: offered only when suggested, allowed and up to date', () => {
  const forward = { to: 'hello@example.com', suggested: true };
  const calm = { waiting: false, busy: false };
  assert.equal(forwardState(ticket({ forward }), null, calm), 'offer');
  assert.equal(forwardState(ticket(), null, calm), 'none', 'an older API');
  assert.equal(forwardState(ticket({ forward: null }), null, calm), 'none');
  assert.equal(forwardState(ticket({ forward: { ...forward, suggested: false } }), null, calm), 'none');
  assert.equal(forwardState(ticket({ forward, status: 'RESOLVED' }), null, calm), 'none');
  assert.equal(forwardState(ticket({ forward, permissions: { enabled: false, canAct: true } }), null, calm), 'off');
  assert.equal(forwardState(ticket({ forward, permissions: { enabled: true, canAct: false } }), null, calm), 'off');
  assert.equal(forwardState(ticket({ forward }), null, { waiting: true, busy: false }), 'wait');
  assert.equal(forwardState(ticket({ forward }), null, { waiting: false, busy: true }), 'wait');
  assert.equal(forwardState(ticket({ forward, messagesStale: true }), null, calm), 'wait');
});

test('forwardState: follows the forward that was started here', () => {
  const calm = { waiting: false, busy: false };
  const after = (status, over = {}) => forwardState(ticket({ forward: { to: 'hello@example.com', suggested: true }, ...over }), { status }, calm);
  assert.deepEqual([after('QUEUED'), after('RUNNING')], ['sending', 'sending']);
  assert.equal(after('SUCCEEDED', { status: 'RESOLVED', forward: null }), 'sent');
  assert.equal(after('UNKNOWN'), 'unclear');
  assert.equal(after('FAILED'), 'offer', 'a clear failure can be tried again');
});

test('lastForward: a forward is recognised on every visit, until the guest writes again', () => {
  const mail = (puzzelEmailId, direction = 'INBOUND') => ({ puzzelEmailId, direction });
  const forward = (status, emailId = 700) => ({ id: 'a1', status, payload: { forward: true, emailId } });
  const of = (actions, over = {}) => lastForward({ status: 'RESOLVED', messages: [mail(690), mail(700), mail(701, 'OUTBOUND')], actions, ...over })?.status ?? null;
  assert.equal(of([forward('SUCCEEDED')]), 'SUCCEEDED');
  assert.equal(of([forward('SUCCEEDED')], { status: 'OPEN' }), null, 'opened again');
  assert.deepEqual(['QUEUED', 'RUNNING', 'UNKNOWN', 'FAILED'].map((s) => of([forward(s)], { status: 'OPEN' })), ['QUEUED', 'RUNNING', 'UNKNOWN', 'FAILED']);
  assert.equal(of([forward('SUCCEEDED', 690)]), null, 'an older mail');
  assert.equal(of([{ id: 'a2', status: 'SUCCEEDED', payload: { text: 'a reply' } }, forward('FAILED')]), null, 'something else was done since');
  assert.equal(of([]), null);
  // The guest's new mail is why it failed: the reason stays.
  assert.equal(of([forward('FAILED', 690)], { status: 'OPEN' }), 'FAILED');
  assert.equal(of([forward('FAILED', 690)]), null, 'dealt with since');
  assert.equal(of([forward('FAILED')]), 'FAILED', 'resolved in Puzzel by somebody else meanwhile: it did not go out');
});

test('an invoice step that got stuck no longer counts as running', () => {
  const at = '2026-12-31T10:00:00.000Z';
  const now = Date.parse(at);
  assert.equal(invoiceRunning({ invoiceStep: 'RUNNING', updatedAt: at }, now + 60_000), true);
  assert.equal(invoiceRunning({ invoiceStep: 'RUNNING', updatedAt: at }, now + 6 * 60_000), false);
  assert.equal(invoiceRunning({ invoiceStep: 'DONE', updatedAt: at }, now), false);
  assert.equal(invoiceRunning(null, now), false);
});

test('why there is no prepared reply: the hotel wrote last, or the mail got none', () => {
  const mail = (puzzelEmailId, direction) => ({ puzzelEmailId, direction });
  assert.equal(noDraftReason([mail(2, 'OUTBOUND'), mail(1, 'INBOUND')]), 'answered');
  assert.equal(noDraftReason([mail(1, 'OUTBOUND'), mail(2, 'INBOUND')]), 'none');
  assert.equal(noDraftReason([]), 'none');
  const at = (m, seconds) => ({ ...m, sentAt: new Date(1e12 + seconds * 1000).toISOString() });
  assert.equal(noDraftReason([at(mail(1, 'INBOUND'), 0), at(mail(2, 'OUTBOUND'), 20)]), 'none', 'only the mailbox by itself');
  assert.equal(noDraftReason([at(mail(1, 'INBOUND'), 0), at(mail(2, 'OUTBOUND'), 20), at(mail(3, 'OUTBOUND'), 900)]), 'answered');
});

test('why the sender does not fit: said once only when it holds for every reservation', () => {
  const of = (...senders) => senderDoubts({ reservationSearch: { results: [...senders.map((sender, i) => found(i, `${i}`, { sender })), choose(9)] } });
  const [fits, stranger, namesake, hidden] = [{ fits: true, reason: 'email' }, { fits: true, reason: 'stranger' }, { fits: false, reason: 'last_name' }, { fits: false }];
  assert.deepEqual(of(namesake, namesake), { reasons: ['last_name'], all: true });
  assert.deepEqual(of(fits, namesake), { reasons: ['last_name'], all: false }, 'the page has to say which one');
  assert.deepEqual(of(namesake, hidden), { reasons: ['last_name', 'hidden'], all: true });
  assert.deepEqual([of(fits).reasons, of(stranger).reasons, senderDoubts(null).reasons], [[], [], []]);
});

test('a status changed by hand: resolved without a reply leads to the next ticket', () => {
  const change = (status, to = 'RESOLVED') => ({ id: 'a1', type: 'STATUS', status, payload: { status: to } });
  const of = (status, ...actions) => statusByHand({ status, actions });
  assert.equal(of('RESOLVED', change('SUCCEEDED')), 'settled');
  assert.equal(of('PENDING', change('SUCCEEDED', 'PENDING')), null, 'still to be answered');
  assert.equal(of('OPEN', change('SUCCEEDED')), null, 'opened again since');
  assert.deepEqual([of('OPEN', change('QUEUED')), of('OPEN', change('RUNNING'))], ['running', 'running']);
  assert.deepEqual([of('OPEN', change('FAILED')), of('OPEN', change('UNKNOWN'))], ['failed', 'failed']);
  assert.equal(of('RESOLVED', change('UNKNOWN')), null, 'it arrived after all');
  assert.equal(of('RESOLVED', { id: 'a2', type: 'REPLY', status: 'SUCCEEDED', payload: {} }, change('SUCCEEDED')), null, 'a reply came after it');
  assert.equal(of('RESOLVED', { id: 'a3', type: 'ASSIGN', status: 'SUCCEEDED', payload: {} }, change('SUCCEEDED')), 'settled', 'taking it over changes nothing');
  assert.equal(of('RESOLVED'), null);
});
