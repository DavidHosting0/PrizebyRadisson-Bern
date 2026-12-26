/**
 * Rules for files attached to Puzzel replies: which types, how big, and a safe
 * file name. Pure functions, no database.
 */

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** Our own limit; how many Puzzel takes in one reply is not known. A guest can ask for all invoices of some months. */
export const MAX_ATTACHMENTS_PER_REPLY = 15;
export const MAX_ATTACHMENTS_TOTAL_BYTES = 20 * 1024 * 1024;
/** Uploads not sent within this time are deleted. */
export const ATTACHMENT_TTL_MS = 24 * 60 * 60 * 1000;

type Kind = { mime: string; ext: string; magic: number[]; also?: string[] };

/** Invoices are PDFs; photos of receipts are JPEG or PNG. The content decides, not the name. */
const KINDS: Kind[] = [
  { mime: 'application/pdf', ext: '.pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mime: 'image/jpeg', ext: '.jpg', magic: [0xff, 0xd8, 0xff], also: ['.jpeg'] },
  { mime: 'image/png', ext: '.png', magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

export class AttachmentError extends Error {}

export function detectAttachmentType(buf: Uint8Array): { mime: string; ext: string } | null {
  const kind = KINDS.find((k) => k.magic.every((b, i) => buf[i] === b));
  return kind ? { mime: kind.mime, ext: kind.ext } : null;
}

/** Multer reads multipart file names as latin1; browsers send UTF-8. */
export function decodeUploadName(raw: string): string {
  const utf8 = Buffer.from(raw, 'latin1').toString('utf8');
  return utf8.includes('�') ? raw : utf8;
}

/**
 * A file name that is safe to show and to hand to Puzzel: no folders, no
 * control or quote characters, at most 100 characters before the extension,
 * and the extension that matches the content.
 */
export function safeFileName(raw: string, ext: string): string {
  const kind = KINDS.find((k) => k.ext === ext);
  const okExts = [ext, ...(kind?.also ?? [])];
  let name = String(raw ?? '')
    .normalize('NFC')
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f\u007f"<>|*?:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const dot = name.lastIndexOf('.');
  const currentExt = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  let base = okExts.includes(currentExt) ? name.slice(0, dot) : name;
  base = base.replace(/^\.+/, '').trim().slice(0, 100).trim();
  const finalExt = okExts.includes(currentExt) ? currentExt : ext;
  return `${base || 'Anhang'}${finalExt}`;
}

/** Check one uploaded file and return what is stored. */
export function checkUpload(file: { originalname?: string; size?: number; buffer?: Buffer } | undefined) {
  if (!file?.buffer?.length) throw new AttachmentError('Keine Datei erhalten');
  if (file.buffer.length > MAX_ATTACHMENT_BYTES) throw new AttachmentError('Die Datei ist größer als 10 MB');
  const type = detectAttachmentType(file.buffer);
  if (!type) throw new AttachmentError('Nur PDF, JPG oder PNG können angehängt werden');
  return {
    fileName: safeFileName(decodeUploadName(file.originalname ?? ''), type.ext),
    mimeType: type.mime,
    size: file.buffer.length,
    // A fresh copy: Prisma wants a plain ArrayBuffer, not a Node pool slice.
    data: new Uint8Array(file.buffer),
  };
}

const ID_RE = /^[a-z0-9]{20,40}$/;

/** The `attachmentIds` of a reply request: unique ids, at most MAX_ATTACHMENTS_PER_REPLY. */
export function parseAttachmentIds(raw: unknown): string[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string' || !ID_RE.test(v))) {
    throw new AttachmentError('attachmentIds ist ungültig');
  }
  const ids = [...new Set(raw as string[])];
  if (ids.length > MAX_ATTACHMENTS_PER_REPLY) throw new AttachmentError(`Höchstens ${MAX_ATTACHMENTS_PER_REPLY} Anhänge pro Antwort`);
  return ids;
}
