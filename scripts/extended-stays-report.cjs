/**
 * Compares the departure dates the arrival check stored with the ones in an EMMA export:
 * which guests stay longer than their reservation said when they arrived?
 *
 * The reservation sync writes EMMA's current departure date over ReservationSnapshot.departureDate.
 * The date from the arrival day is still in two places:
 *   1. the EMMA record the arrival check read (detailEnc, folioEnc), with the time it was read.
 *      Loading the reservation from EMMA again later replaces it.
 *   2. the BernTicket of the stay (validTo), used when 1 was replaced or is missing.
 *
 * The export comes in on stdin, without names: a departure date, then the reservation numbers
 * that leave on it, then the next date and so on. --sum is the checksum of that list (see
 * checksum() below), so that a list damaged while copying is noticed.
 *
 * READ-ONLY: the database connection is opened with default_transaction_read_only, nothing is
 * sent anywhere and no file is written. The output has reservation and room numbers, no names.
 *
 * Run on the server, in the app folder (needs its node_modules and apps/api/.env):
 *   node scripts/extended-stays-report.cjs [--sum 1a2b3c4d] < list.txt
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createDecipheriv, createHash } = require('node:crypto');
const { createRequire } = require('node:module');

const DAY_MS = 86_400_000;
/** The arrival check reads the folio once more right after it has finished a reservation. */
const AFTER_CHECK_MS = 15 * 60_000;
const swissDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' });

const ymd = (date) => date.toISOString().slice(0, 10);
const nights = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const german = (iso) => iso.split('-').reverse().join('.');
const ticketNumber = (raw) => String(raw ?? '').trim().replace(/^0+(?=\d)/, '');

/** EMMA's "/Date(ms)/" or an ISO date as the hotel's calendar day, like parseEmmaDateOnly in the API. */
function emmaDay(value) {
  if (typeof value !== 'string' || !value) return null;
  const ms = /\/Date\((-?\d+)/.exec(value);
  const date = new Date(ms ? Number(ms[1]) : value);
  return Number.isNaN(date.getTime()) ? null : swissDay.format(date);
}

function parseList(text) {
  const list = new Map();
  let departure = null;
  for (const token of text.split(/\s+/).filter(Boolean)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(token)) departure = token;
    else if (/^\d{10}$/.test(token) && departure && !list.has(token)) list.set(token, departure);
    else throw new Error(`Liste nicht lesbar bei «${token}»`);
  }
  if (!list.size) throw new Error('Die Liste ist leer');
  return list;
}

function checksum(list) {
  const lines = [...list].map(([id, departure]) => `${id} ${departure}`).sort();
  return createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 8);
}

// Same as SecretCipherService.
function decrypter(secret) {
  const key = createHash('sha256').update(secret).digest();
  return (payload) => {
    if (!payload) return null;
    try {
      const buf = Buffer.from(payload, 'base64');
      const d = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8'));
    } catch {
      return null;
    }
  };
}

/** Departure date in a stored EMMA record, and when it was read. */
function emmaReading(bundle) {
  const departure = emmaDay(bundle?.reservation?.DepartureDate);
  return departure && bundle.fetchedAt ? { departure, readAt: new Date(bundle.fetchedAt), source: 'Anreise-Check' } : null;
}

/** The departure date as it was on the arrival day; `late` when only a newer reading is left. */
function original({ arrival, readings, ticket, checkedAt }) {
  const sorted = readings.filter(Boolean).sort((a, b) => a.readAt - b.readAt);
  const onTime = sorted.find(
    (r) => swissDay.format(r.readAt) <= arrival || (checkedAt && r.readAt.getTime() <= checkedAt.getTime() + AFTER_CHECK_MS),
  );
  if (onTime) return onTime;
  if (ticket) return { departure: ymd(ticket.validTo), readAt: ticket.createdAt, source: 'BernTicket' };
  return sorted[0] ? { ...sorted[0], source: 'später gelesen', late: true } : null;
}

/** Plain text work on purpose: parsing the URL could change special characters in the password. */
function readOnlyUrl(raw) {
  const [base, query = ''] = raw.trim().split(/\?(.*)/s);
  const keep = query.split('&').filter((p) => p && !/^(?:connection_limit|options)=/.test(p));
  return `${base}?${[...keep, 'connection_limit=1', 'options=-c%20default_transaction_read_only%3Don'].join('&')}`;
}

async function main() {
  const [flag, expected] = process.argv.slice(2);
  if (flag && (flag !== '--sum' || !expected)) throw new Error(`Unbekannte Angabe: ${flag}`);
  const apiDir = path.join(process.cwd(), 'apps', 'api');
  const envFile = path.join(apiDir, '.env');
  if (!fs.existsSync(path.join(apiDir, 'package.json'))) {
    throw new Error('Bitte im Ordner der App starten: cd /var/www/PrizeByRadissonBern');
  }
  const list = parseList(fs.readFileSync(0, 'utf8'));
  if (expected && checksum(list) !== expected) throw new Error('Die Liste ist nicht vollständig angekommen. Bitte den ganzen Block noch einmal kopieren.');

  const requireFromApi = createRequire(path.join(apiDir, 'package.json'));
  const fileEnv = fs.existsSync(envFile) ? requireFromApi('dotenv').parse(fs.readFileSync(envFile, 'utf8')) : {};
  const env = { ...fileEnv, ...process.env };
  const secret = env.FAVUR_ENCRYPTION_KEY ?? env.JWT_ACCESS_SECRET;
  if (!env.DATABASE_URL || !secret) throw new Error(`DATABASE_URL oder Schlüssel fehlt in ${envFile}`);

  const { PrismaClient } = requireFromApi('@prisma/client');
  const prisma = new PrismaClient({ datasourceUrl: readOnlyUrl(env.DATABASE_URL) });
  const open = decrypter(secret);
  const ids = [...list.keys()];
  const longer = [];
  const shorter = [];
  const unclear = [];
  const missing = new Set(ids);
  const same = { 'Anreise-Check': 0, BernTicket: 0 };

  try {
    const checks = await prisma.arrivalCheckRunItem.groupBy({
      by: ['reservationId'],
      where: { reservationId: { in: ids }, finishedAt: { not: null } },
      _max: { finishedAt: true },
    });
    const checkedAt = new Map(checks.map((c) => [c.reservationId, c._max.finishedAt]));

    // The first ticket of a stay, also a cancelled one: a new ticket for the longer stay cancels the old one.
    const tickets = new Map();
    const ticketRows = await prisma.bernTicket.findMany({
      where: { bookingNumber: { in: ids.flatMap((id) => [id, ticketNumber(id)]) }, validFrom: { not: null }, validTo: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { bookingNumber: true, validFrom: true, validTo: true, createdAt: true },
    });
    for (const t of ticketRows) tickets.set(`${ticketNumber(t.bookingNumber)}|${ymd(t.validFrom)}`, t);

    for (let i = 0; i < ids.length; i += 20) {
      // Small steps: detailEnc and folioEnc can be several MB per reservation.
      const rows = await prisma.reservationSnapshot.findMany({
        where: { reservationId: { in: ids.slice(i, i + 20) } },
        select: { reservationId: true, roomId: true, arrivalDate: true, detailEnc: true, folioEnc: true },
      });
      for (const row of rows) {
        const arrival = ymd(row.arrivalDate);
        const now = list.get(row.reservationId);
        const before = original({
          arrival,
          readings: [emmaReading(open(row.detailEnc)), emmaReading(open(row.folioEnc))],
          ticket: tickets.get(`${ticketNumber(row.reservationId)}|${arrival}`),
          checkedAt: checkedAt.get(row.reservationId),
        });
        if (!before) continue;
        missing.delete(row.reservationId);
        const entry = { id: row.reservationId, room: row.roomId ?? '–', arrival, before, now, more: nights(before.departure, now) };
        if (entry.more > 0) longer.push(entry);
        else if (entry.more < 0) shorter.push(entry);
        else if (before.late) unclear.push(entry.id);
        else same[before.source] += 1;
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  const table = (title, entries) => {
    console.log(`\n${title}: ${entries.length}`);
    if (!entries.length) return;
    console.log('Reservierung  Zimmer  Anreise     Abreise bei Anreise  Abreise in EMMA  Nächte  Quelle');
    entries.sort((a, b) => a.arrival.localeCompare(b.arrival) || a.room.localeCompare(b.room));
    for (const e of entries) {
      const more = `${e.more > 0 ? '+' : ''}${e.more}`;
      console.log(
        `${e.id.padEnd(12)}  ${e.room.padEnd(6)}  ${german(e.arrival)}  ${german(e.before.departure).padEnd(19)}  ${german(e.now).padEnd(15)}  ${more.padEnd(6)}  ${e.before.source}`,
      );
    }
  };
  table('VERLÄNGERT', longer);
  table('VERKÜRZT', shorter);
  console.log(`\nUnverändert: ${same['Anreise-Check'] + same.BernTicket} (${same['Anreise-Check']} laut Anreise-Check, ${same.BernTicket} laut BernTicket)`);
  console.log(`Nicht prüfbar, Stand vom Anreisetag wurde später ersetzt: ${unclear.length}${unclear.length ? ` (${unclear.join(', ')})` : ''}`);
  console.log(`Nicht prüfbar, nichts gespeichert: ${missing.size}${missing.size ? ` (${[...missing].join(', ')})` : ''}`);
  console.log(`Fertig: ${list.size} Reservierungen aus der Liste verglichen.`);
}

main().catch((err) => {
  console.error(`Abgebrochen: ${err.message}`);
  process.exitCode = 1;
});
