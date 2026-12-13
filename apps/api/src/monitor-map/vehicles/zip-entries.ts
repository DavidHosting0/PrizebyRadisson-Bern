import { createReadStream, promises as fs } from 'node:fs';
import type { Readable } from 'node:stream';
import { createInflateRaw } from 'node:zlib';

/**
 * Minimal reader for the timetable zip: lists the files from the central directory and streams
 * one file at a time. The zip is about 130 MB and stop_times.txt alone is 1.6 GB unpacked, so
 * nothing is ever held in memory as a whole. Supports stored and deflated files and zip64 sizes.
 */

export type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
};

const EOCD = 0x06054b50;
const EOCD64 = 0x06064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

async function readAt(handle: fs.FileHandle, position: number, length: number): Promise<Buffer> {
  const buf = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buf, 0, length, position);
  return buf.subarray(0, bytesRead);
}

function findBackwards(buf: Buffer, signature: number): number {
  for (let i = buf.length - 4; i >= 0; i--) if (buf.readUInt32LE(i) === signature) return i;
  return -1;
}

export async function listZipEntries(file: string): Promise<ZipEntry[]> {
  const handle = await fs.open(file, 'r');
  try {
    const { size } = await handle.stat();
    const tailLength = Math.min(size, 0xffff + 22 + 20 + 56);
    const tail = await readAt(handle, size - tailLength, tailLength);
    const eocd = findBackwards(tail, EOCD);
    if (eocd < 0) throw new Error('Keine gültige Zip-Datei (Ende nicht gefunden).');
    let count = tail.readUInt16LE(eocd + 10);
    let cdSize = tail.readUInt32LE(eocd + 12);
    let cdOffset = tail.readUInt32LE(eocd + 16);
    if (cdOffset === 0xffffffff || count === 0xffff) {
      const z64 = findBackwards(tail.subarray(0, eocd), EOCD64);
      if (z64 < 0) throw new Error('Zip64-Verzeichnis fehlt.');
      count = Number(tail.readBigUInt64LE(z64 + 32));
      cdSize = Number(tail.readBigUInt64LE(z64 + 40));
      cdOffset = Number(tail.readBigUInt64LE(z64 + 48));
    }
    const cd = await readAt(handle, cdOffset, cdSize);
    const entries: ZipEntry[] = [];
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.length && cd.readUInt32LE(p) === CENTRAL; i++) {
      const method = cd.readUInt16LE(p + 10);
      let compressedSize = cd.readUInt32LE(p + 20);
      let uncompressedSize = cd.readUInt32LE(p + 24);
      const nameLength = cd.readUInt16LE(p + 28);
      const extraLength = cd.readUInt16LE(p + 30);
      const commentLength = cd.readUInt16LE(p + 32);
      let localHeaderOffset = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nameLength);
      // Zip64 extra field: the 0xffffffff values follow in this order.
      let q = p + 46 + nameLength;
      const extraEnd = q + extraLength;
      while (q + 4 <= extraEnd) {
        const id = cd.readUInt16LE(q);
        const len = cd.readUInt16LE(q + 2);
        if (id === 0x0001) {
          let r = q + 4;
          if (uncompressedSize === 0xffffffff) (uncompressedSize = Number(cd.readBigUInt64LE(r))), (r += 8);
          if (compressedSize === 0xffffffff) (compressedSize = Number(cd.readBigUInt64LE(r))), (r += 8);
          if (localHeaderOffset === 0xffffffff) localHeaderOffset = Number(cd.readBigUInt64LE(r));
        }
        q += 4 + len;
      }
      entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset });
      p = extraEnd + commentLength;
    }
    return entries;
  } finally {
    await handle.close();
  }
}

/** Unpacked content of one file in the zip, as a stream. */
export async function openZipEntry(file: string, entry: ZipEntry): Promise<Readable> {
  const handle = await fs.open(file, 'r');
  let header: Buffer;
  try {
    header = await readAt(handle, entry.localHeaderOffset, 30);
  } finally {
    await handle.close();
  }
  if (header.readUInt32LE(0) !== LOCAL) throw new Error(`${entry.name}: Dateikopf nicht gefunden.`);
  const start = entry.localHeaderOffset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  if (entry.compressedSize === 0) return createReadStream(file, { start, end: start - 1 });
  const raw = createReadStream(file, { start, end: start + entry.compressedSize - 1, highWaterMark: 1 << 20 });
  if (entry.method === 0) return raw;
  if (entry.method !== 8) throw new Error(`${entry.name}: Kompression ${entry.method} wird nicht unterstützt.`);
  const inflate = createInflateRaw({ chunkSize: 1 << 18 });
  raw.on('error', (e) => inflate.destroy(e));
  return raw.pipe(inflate);
}
