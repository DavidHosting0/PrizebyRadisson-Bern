/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-attachments.test.ts
 * (from apps/api).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AttachmentError,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_REPLY,
  checkUpload,
  decodeUploadName,
  detectAttachmentType,
  parseAttachmentIds,
  safeFileName,
} from './puzzel-attachments';

const PDF = Buffer.from('%PDF-1.4\n%test\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);

test('detectAttachmentType goes by content, not by name', () => {
  assert.deepEqual(detectAttachmentType(PDF), { mime: 'application/pdf', ext: '.pdf' });
  assert.deepEqual(detectAttachmentType(PNG), { mime: 'image/png', ext: '.png' });
  assert.deepEqual(detectAttachmentType(JPG), { mime: 'image/jpeg', ext: '.jpg' });
  assert.equal(detectAttachmentType(Buffer.from('<html>')), null);
  assert.equal(detectAttachmentType(Buffer.from('PK\u0003\u0004')), null, 'zip/docx is refused');
});

test('safeFileName strips folders and odd characters and fixes the extension', () => {
  assert.equal(safeFileName('Rechnung 4711.pdf', '.pdf'), 'Rechnung 4711.pdf');
  assert.equal(safeFileName('C:\\Users\\x\\Rechnung.PDF', '.pdf'), 'Rechnung.pdf');
  assert.equal(safeFileName('../../etc/passwd', '.pdf'), 'passwd.pdf');
  assert.equal(safeFileName('bild.exe', '.pdf'), 'bild.exe.pdf');
  assert.equal(safeFileName('a"b<c>d|e?.pdf', '.pdf'), 'abcde.pdf');
  assert.equal(safeFileName('foto.jpeg', '.jpg'), 'foto.jpeg');
  assert.equal(safeFileName('', '.png'), 'Anhang.png');
  assert.equal(safeFileName('.pdf', '.pdf'), 'Anhang.pdf');
  assert.equal(safeFileName(`${'x'.repeat(300)}.pdf`, '.pdf').length, 104);
});

test('decodeUploadName repairs UTF-8 names that multer read as latin1', () => {
  const sent = 'Quittung Zürich.pdf';
  assert.equal(decodeUploadName(Buffer.from(sent, 'utf8').toString('latin1')), sent);
  assert.equal(decodeUploadName('plain.pdf'), 'plain.pdf');
});

test('checkUpload accepts PDF/JPG/PNG up to 10 MB and refuses the rest', () => {
  const ok = checkUpload({ originalname: 'Rechnung.pdf', buffer: PDF });
  assert.equal(ok.mimeType, 'application/pdf');
  assert.equal(ok.fileName, 'Rechnung.pdf');
  assert.equal(ok.size, PDF.length);
  assert.ok(ok.data instanceof Uint8Array);
  assert.throws(() => checkUpload(undefined), AttachmentError);
  assert.throws(() => checkUpload({ originalname: 'x.pdf', buffer: Buffer.alloc(0) }), AttachmentError);
  assert.throws(() => checkUpload({ originalname: 'x.pdf', buffer: Buffer.from('not a pdf') }), AttachmentError);
  const big = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1);
  PDF.copy(big);
  assert.throws(() => checkUpload({ originalname: 'big.pdf', buffer: big }), AttachmentError);
});

test('parseAttachmentIds: unique ids, not too many', () => {
  const id = (n: number) => `cmxi451jp0004hi4gx2s5sc${n}d`;
  const many = (n: number) => Array.from({ length: n }, (_, i) => id(i + 1));
  assert.deepEqual(parseAttachmentIds(undefined), []);
  assert.deepEqual(parseAttachmentIds([id(1), id(1), id(2)]), [id(1), id(2)]);
  assert.equal(parseAttachmentIds(many(MAX_ATTACHMENTS_PER_REPLY)).length, 15);
  assert.throws(() => parseAttachmentIds(many(MAX_ATTACHMENTS_PER_REPLY + 1)), /Höchstens 15 Anhänge/);
  assert.throws(() => parseAttachmentIds(['../x']), AttachmentError);
  assert.throws(() => parseAttachmentIds('x'), AttachmentError);
});
