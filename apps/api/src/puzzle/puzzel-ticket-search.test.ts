/**
 * Rules for finding tickets and related tickets. All names are made up.
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-ticket-search.test.ts
 * (from apps/api).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAnalysisDetails, type StoredReservationSearch } from './puzzel-guest-request';
import { likeText, listReservationStatus, nameSearchWord, numberPattern, relatedKeys, searchWords, wordVariants } from './puzzel-ticket-search';

test('searchWords: single words without the signs around them', () => {
  assert.deepEqual(searchWords('  Muster, Anna   #4711 '), ['Muster', 'Anna', '4711']);
  assert.deepEqual(searchWords('„Nordlicht" anna.muster@example.com (Rechnung)'), ['Nordlicht', 'anna.muster@example.com', 'Rechnung']);
  assert.deepEqual(searchWords('a a b'), ['a', 'b']);
  assert.deepEqual(searchWords(' , " '), []);
  assert.equal(searchWords('a b c d e f g h i j').length, 8);
});

test('wordVariants: umlauts, accents and leading zeros', () => {
  assert.deepEqual(wordVariants('Müller'), ['müller', 'mueller', 'muller']);
  assert.deepEqual(wordVariants('Mueller'), ['mueller', 'müller']);
  assert.deepEqual(wordVariants('Élodie'), ['élodie', 'elodie']);
  assert.deepEqual(wordVariants('Strauß'), ['strauß', 'strauss']);
  assert.deepEqual(wordVariants('muster'), ['muster']);
  assert.deepEqual(wordVariants('0175792544'), ['175792544']);
  // Room numbers and ticket numbers stay as typed.
  assert.deepEqual(wordVariants('0410'), ['0410']);
  assert.deepEqual(wordVariants('0000000'), ['0000000']);
});

test('likeText: placeholders of the database stand for themselves', () => {
  assert.equal(likeText('100%_a\\b'), '100\\%\\_a\\\\b');
});

test('listReservationStatus: the least finished reservation counts', () => {
  const search = (...statuses: string[]) =>
    ({ results: statuses.map((status) => ({ status })) }) as unknown as StoredReservationSearch;
  assert.equal(listReservationStatus(null), null);
  assert.equal(listReservationStatus(search()), null);
  assert.equal(listReservationStatus(search('found', 'found')), 'found');
  assert.equal(listReservationStatus(search('found', 'choose')), 'choose');
  assert.equal(listReservationStatus(search('choose', 'not_found', 'found')), 'not_found');
  assert.equal(listReservationStatus(search('skipped')), 'not_found');
});

const details = (reservations: Record<string, string>[], results: unknown[] = []) =>
  normalizeAnalysisDetails({
    schemaVersion: 3,
    requests: reservations.map((reservation) => ({ action: 'copy', label: '', reservation, changes: [], sendTo: '' })),
    reservationSearch: { searchedAt: '2026-12-20T10:00:00Z', source: 'emma_stored', mailDay: null, results },
  });

test('relatedKeys: only what really points to the same guest', () => {
  const keys = relatedKeys(
    details(
      [
        { guestName: 'Anna Muster', reservationNumber: '0175 792 544', guestEmail: 'Anna@Example.com' },
        { guestName: 'Muster', reservationNumber: '4711', invoiceNumber: 'CH-100200300', bookingReference: 'unbekannt' },
        { guestName: 'WEB GUEST' },
      ],
      [
        { requestIndex: 0, status: 'found', match: { reservationId: '0100000001', label: 'MUSTER, ANNA' } },
        { requestIndex: 1, status: 'choose', candidates: [{ reservationId: '0100000002', label: 'MUSTER, TOM' }] },
      ],
    ),
    ['anna@example.com ', 'reception@radissonhotels.com', 'noreply@booking.example.com', null, 'no address'],
  );
  assert.deepEqual(keys, {
    // A proposal is not a found reservation.
    reservationIds: ['0100000001'],
    numbers: ['175792544', 'CH100200300'],
    addresses: ['anna@example.com'],
    guestNames: ['Anna Muster'],
  });
  assert.deepEqual(relatedKeys(null, []), { reservationIds: [], numbers: [], addresses: [], guestNames: [] });
});

test('numberPattern: the number as its own word, with leading zeros', () => {
  const re = new RegExp(numberPattern(['175792544', 'AB123456']), 'i');
  for (const text of ['Nr. 0175792544.', '175792544', '(ab123456)', '0175 792 544', 'AB-123456']) assert.match(text, re);
  for (const text of ['1175792544', '1757925441', 'XAB123456']) assert.doesNotMatch(text, re);
});

test('nameSearchWord: the longest word', () => {
  assert.equal(nameSearchWord('Anna-Lena Muster'), 'Muster');
  assert.equal(nameSearchWord("Zoé O'Brien"), 'Brien');
});
