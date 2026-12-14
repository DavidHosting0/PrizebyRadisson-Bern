import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DATA_KEY_IDS } from '@housekeeping/shared';
import {
  DataKeyInputError,
  dataKeysMeta,
  keyHint,
  mergeDataKeys,
  parseStoredDataKeys,
  withTestResult,
} from './data-keys.logic';

const fakeEncrypt = (plain: string) => `enc(${plain})`;
const now = new Date('2026-12-13T08:00:00.000Z');

test('mergeDataKeys trims pasted keys, encrypts them and keeps a hint', () => {
  const next = mergeDataKeys({}, { values: { otdGtfsRt: '  abcdefgh12345678\n' } }, fakeEncrypt, now);
  assert.deepEqual(next.otdGtfsRt, {
    enc: 'enc(abcdefgh12345678)',
    hint: '5678',
    updatedAt: now.toISOString(),
  });
});

test('mergeDataKeys keeps the stored key when the field is left empty', () => {
  const prev = mergeDataKeys({}, { values: { otdOjp: 'abcdefgh12345678' } }, fakeEncrypt, now);
  const next = mergeDataKeys(prev, { values: { otdOjp: '   ' } }, fakeEncrypt, now);
  assert.equal(next.otdOjp?.enc, 'enc(abcdefgh12345678)');
});

test('mergeDataKeys clears keys and drops the old test result on a new value', () => {
  let stored = mergeDataKeys(
    {},
    { values: { otdGtfsRt: 'abcdefgh12345678', otdSiriSx: 'zzzzzzzz99999999' } },
    fakeEncrypt,
    now,
  );
  stored = withTestResult(stored, ['otdGtfsRt'], { ok: true, at: now.toISOString(), message: 'ok' });
  assert.equal(stored.otdGtfsRt?.lastTest?.ok, true);

  const next = mergeDataKeys(
    stored,
    { values: { otdGtfsRt: 'newnewnew0000000' }, clear: ['otdSiriSx'] },
    fakeEncrypt,
    now,
  );
  assert.equal(next.otdGtfsRt?.lastTest, undefined);
  assert.equal(next.otdSiriSx, undefined);
});

test('mergeDataKeys rejects unknown ids', () => {
  assert.throws(
    () => mergeDataKeys({}, { values: { nope: 'x' } as never }, fakeEncrypt, now),
    DataKeyInputError,
  );
  assert.throws(() => mergeDataKeys({}, { clear: ['nope'] as never }, fakeEncrypt, now), DataKeyInputError);
});

test('keyHint only shows the end of long keys', () => {
  assert.equal(keyHint('short'), null);
  assert.equal(keyHint('abcdefghijkl'), 'ijkl');
});

test('parseStoredDataKeys drops broken entries and dataKeysMeta never contains values', () => {
  const stored = parseStoredDataKeys({
    otdGtfsRt: { enc: 'cipher', hint: '1234', updatedAt: now.toISOString() },
    otdOjp: { hint: 'no cipher' },
    unknown: { enc: 'cipher' },
  });
  assert.deepEqual(Object.keys(stored), ['otdGtfsRt']);

  const meta = dataKeysMeta(stored);
  assert.equal(meta.keys.length, DATA_KEY_IDS.length, 'one entry per known key');
  const gtfs = meta.keys.find((k) => k.id === 'otdGtfsRt');
  assert.deepEqual(gtfs, {
    id: 'otdGtfsRt',
    isSet: true,
    hint: '1234',
    updatedAt: now.toISOString(),
    lastTest: null,
  });
  assert.ok(!JSON.stringify(meta).includes('cipher'));
});
