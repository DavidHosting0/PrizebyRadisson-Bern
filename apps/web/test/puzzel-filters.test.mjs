/**
 * lib/puzzel-filters.ts: the filters of the Puzzel ticket list.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../lib/puzzel-filters.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
});
const { filterOptions, filterRows, filterTotal, filtersFrom, sortFrom, sortRows, workStateOf } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const row = (id, category, topics, urgency, reservationStatus) => ({ id, analysis: { category, details: { topics, urgency }, reservationStatus } });
const ROWS = [
  row('a', 'RECHNUNG_ANGEFRAGT', ['invoice'], 'normal', 'found'),
  row('b', 'RECHNUNG_ANGEFRAGT', ['invoice', 'complaint'], 'high', 'not_found'),
  row('c', 'SONSTIGES', ['complaint', 'refund'], 'high', 'choose'),
  { id: 'd', analysis: null },
  // An API older than the page
  { id: 'e', analysis: { category: 'SPAM', details: null } },
];
const ids = (rows) => rows.map((r) => r.id).join('');

test('filters combine; a ticket can have several topics', () => {
  assert.equal(ids(filterRows(ROWS, {})), 'abcde');
  assert.equal(ids(filterRows(ROWS, { topic: 'complaint' })), 'bc');
  assert.equal(ids(filterRows(ROWS, { topic: 'complaint', reservation: 'not_found' })), 'b');
  assert.equal(ids(filterRows(ROWS, { category: 'none' })), 'd');
  assert.equal(ids(filterRows(ROWS, { urgency: 'low' })), '');
});

test('each count is what a click on the entry shows', () => {
  const filters = { topic: 'complaint' };
  for (const key of ['category', 'urgency', 'reservation', 'topic']) {
    for (const { value, count } of filterOptions(ROWS, filters, key)) {
      assert.equal(filterRows(ROWS, { ...filters, [key]: value }).length, count, `${key}=${value}`);
    }
  }
  assert.equal(filterTotal(ROWS, filters, 'topic'), 5);
  assert.equal(filterTotal(ROWS, filters, 'urgency'), 2);
});

test('entries that no ticket has are left out, but not the chosen one', () => {
  assert.deepEqual(filterOptions(ROWS, {}, 'urgency').map((o) => o.value), ['high', 'normal']);
  assert.deepEqual(filterOptions(ROWS, { urgency: 'low' }, 'urgency').map((o) => o.value), ['high', 'normal', 'low']);
  // Combined filters set a count to 0 instead of hiding the entry.
  assert.deepEqual(filterOptions(ROWS, { urgency: 'normal' }, 'reservation'), [
    { value: 'found', count: 1 },
    { value: 'choose', count: 0 },
    { value: 'not_found', count: 0 },
  ]);
});

test('filtersFrom: only known values from the address', () => {
  const params = new URLSearchParams('topic=refund&urgency=huge&category=none&view=closed');
  assert.deepEqual(filtersFrom(params), { category: 'none', topic: 'refund' });
});

test('whose turn it is', () => {
  const work = (draftState, reservationStatus) => workStateOf({ draftState, analysis: { reservationStatus } });
  assert.equal(work('ready', 'not_found'), 'answer');
  // The invoice comes by itself once someone answers.
  assert.equal(work('needs_invoice', 'found'), 'answer');
  assert.equal(work('needs_invoice', 'choose'), 'decide');
  assert.equal(work('needs_invoice', null), 'decide');
  assert.equal(work('invoice_failed', 'found'), 'decide');
  assert.equal(work('send_failed', 'found'), 'decide');
  assert.equal(work('sent', 'found'), 'sent');
  assert.equal(work('discarded', 'found'), 'open');
  assert.equal(workStateOf({ analysis: null }), 'open');
  // Not about an invoice: to be forwarded, also when a reply was prepared before.
  const forward = (draftState) => workStateOf({ draftState, analysis: { reservationStatus: null, forward: true } });
  assert.deepEqual([null, 'ready', 'needs_invoice', 'superseded', 'sent', 'send_unclear'].map(forward), ['forward', 'forward', 'forward', 'forward', 'sent', 'decide']);
});

test('order: oldest first, or by the time the reply is due', () => {
  const rows = [
    { id: 'a', lastActivityAt: '2026-12-26T10:00:00Z', respondBy: null },
    { id: 'b', lastActivityAt: '2026-12-25T10:00:00Z', respondBy: '2026-12-27T10:00:00Z' },
    { id: 'c', lastActivityAt: '2026-12-24T10:00:00Z', respondBy: '2026-12-26T12:00:00Z' },
    { id: 'd', lastActivityAt: null, respondBy: null },
  ];
  assert.equal(ids(sortRows(rows, 'newest')), 'abcd');
  assert.equal(ids(sortRows(rows, 'oldest')), 'cbad');
  assert.equal(ids(sortRows(rows, 'deadline')), 'cbad');
  assert.equal(ids(rows), 'abcd');
  assert.equal(sortFrom('deadline'), 'deadline');
  assert.equal(sortFrom('nonsense'), 'newest');
});
