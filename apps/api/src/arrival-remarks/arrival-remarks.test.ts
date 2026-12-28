import test from 'node:test';
import assert from 'node:assert/strict';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import type { PrismaService } from '../prisma/prisma.service';
import { ShiftNotesService } from '../shift-notes/shift-notes.service';
import { buildRemarksPrompt, maskForAi, rawRemarkNote, readRemarksAnswer } from './arrival-remarks-ai';
import { buildNoteAddition, buildNoteBody, type NoteEntry } from './remark-note';

const entry = (reservationId: string, over: Partial<NoteEntry> = {}): NoteEntry => ({
  reservationId,
  guestName: 'Muster Anna',
  bookingFileId: null,
  detail: null,
  ...over,
});

test('card numbers and e-mail addresses never reach the AI; addresses come back in the answer', () => {
  const { text, restore } = maskForAi('RG an buchhaltung@example.test, Karte 4111 1111 1111 1111, Tel +41 79 123 45 67, Kopie buchhaltung@example.test');
  assert.equal(text, 'RG an [E-Mail 1], Karte [Nummer], Tel +41 79 123 45 67, Kopie [E-Mail 1]');
  assert.equal(restore('Rechnung an [E-Mail 1], nicht [E-Mail 9]'), 'Rechnung an buchhaltung@example.test, nicht [E-Mail 9]');
});

test('prompt: one line per text, no reservation number or guest name added', () => {
  const { user, restore } = buildRemarksPrompt([
    { id: 'b1', arrivalDate: '2026-12-28', guest: 'Babybett "bitte"', hotel: null },
    { id: 'b2', arrivalDate: '2026-12-28', guest: null, hotel: 'KU U+F\nRG an a@example.test' },
  ]);
  const lines = user.split('\n').slice(1).map((l) => JSON.parse(l) as unknown);
  assert.deepEqual(lines, [
    { id: 'b1', anreise: '2026-12-28', gast: 'Babybett "bitte"' },
    { id: 'b2', anreise: '2026-12-28', hotel: 'KU U+F\nRG an [E-Mail 1]' },
  ]);
  assert.deepEqual([...restore.keys()], ['b1', 'b2']);
});

test('answers: unknown ids, wrong types and empty notes are dropped', () => {
  const { restore } = buildRemarksPrompt(['b1', 'b2', 'b3', 'b4'].map((id) => ({ id, arrivalDate: '2026-12-28', guest: 'x a@example.test', hotel: null })));
  const answers = readRemarksAnswer(
    {
      items: [
        { id: 'b1', important: true, note: ' Rechnung an\n[E-Mail 1] ' },
        { id: 'b2', important: false, note: 'nur Gruss' },
        { id: 'b3', important: true, note: ' ' },
        { id: 'b4', important: 'yes', note: 'Hund' },
        { id: 'b9', important: true, note: 'Hund' },
      ],
    },
    restore,
  );
  assert.deepEqual([...answers], [
    ['b1', { important: true, note: 'Rechnung an a@example.test' }],
    ['b2', { important: false, note: '' }],
  ]);
  assert.equal(readRemarksAnswer(null, restore).size, 0);
});

test('a text without a usable answer is shown as it is, without a card number', () => {
  assert.equal(rawRemarkNote({ guest: 'Karte 4111-1111-1111-1111', hotel: 'KU\nU+F' }), 'Bemerkung (nicht ausgewertet): „Karte [Nummer] / KU U+F“');
});

test('late arrivals: one note for the day, after midnight last, rooms of a booking together', () => {
  assert.equal(
    buildNoteBody('LATE', [
      entry('1', { detail: '00:00–01:00 (nach Mitternacht)', guestName: 'Beispiel Ben' }),
      entry('2', { detail: '23:00–00:00', bookingFileId: 'F1' }),
      entry('3', { detail: '23:00–00:00', bookingFileId: 'F1' }),
    ]),
    'Späte Ankunft\n• 23:00–00:00: Muster Anna, 2 Zimmer (2, 3)\n• 00:00–01:00 (nach Mitternacht): Beispiel Ben (1)',
  );
});

test('texts read by the AI: one guest on one line, a group counted', () => {
  assert.equal(buildNoteBody('TEXT', [entry('1', { detail: 'Babybett' })]), 'Muster Anna (1): Babybett');
  assert.equal(
    buildNoteBody('TEXT', ['1', '2', '3', '4', '5'].map((id) => entry(id, { detail: 'Teilnehmerliste ist da', guestName: `Gast ${id}` }))),
    'Teilnehmerliste ist da\n5 Reservierungen: Gast 1 (1), Gast 2 (2), Gast 3 (3) und 2 weitere',
  );
  assert.equal(buildNoteAddition('TEXT', [entry('6', { guestName: null })]), 'Neu dazu: Ohne Namen (6)');
});

test('automatic entries: the whole reception may change and delete them, notes of a colleague stay closed', async () => {
  const people = { createdBy: { id: 'author', name: 'A' }, completedBy: null };
  const dates = { forDate: new Date('2026-12-28'), createdAt: new Date(), updatedAt: new Date(), completedAt: null };
  const rows = [
    { id: 'auto', sourceKey: 'CHBRNPR|2026-12-28|LATE', createdByUserId: 'author', shifts: [], body: 'a', ...people, ...dates },
    { id: 'hand', sourceKey: null, createdByUserId: 'author', shifts: [], body: 'h', ...people, ...dates },
  ];
  const deleted: string[] = [];
  const byId = (id: string) => rows.find((r) => r.id === id)!;
  const notes = new ShiftNotesService({
    shiftNote: {
      findUnique: async ({ where }: { where: { id: string } }) => byId(where.id),
      update: async ({ where, data }: { where: { id: string }; data: object }) => ({ ...byId(where.id), ...data }),
      delete: async ({ where }: { where: { id: string } }) => deleted.push(where.id),
    },
  } as unknown as PrismaService);
  const colleague = { id: 'colleague', role: 'RECEPTION' } as AuthenticatedUser;

  assert.equal((await notes.update('auto', { body: 'geklärt' }, colleague)).body, 'geklärt');
  await notes.remove('auto', colleague);
  await assert.rejects(notes.update('hand', { body: 'x' }, colleague), /Nur der Autor/);
  await assert.rejects(notes.remove('hand', colleague), /Nur der Autor/);
  assert.deepEqual(deleted, ['auto']);
});
