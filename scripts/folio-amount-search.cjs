/**
 * Looks for amounts on the folios of a list of reservations, straight from EMMA.
 *
 * Reads what Folio Management reads (folios with their lines, and the invoices) with the session
 * the API is signed in with. Nothing is opened, locked or changed in EMMA. Nothing is stored in
 * PrizeBern either, so the state the arrival check has saved stays as it is: the database
 * connection is opened with default_transaction_read_only.
 *
 * The reservation numbers come in on stdin. --sum is their checksum (see checksum() below), so
 * that a list damaged while copying is noticed. Amounts: "117.78" for exactly this amount,
 * "112.44+-1" for everything up to 1 away from it. The sign does not matter: a payment of an
 * amount is found as well as the charge. The output has reservation and room numbers, no names.
 *
 * Run on the server, in the app folder (needs its node_modules, apps/api/dist and apps/api/.env):
 *   node scripts/folio-amount-search.cjs [--sum 1a2b3c4d] 117.78 112.44+-1 < list.txt
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createDecipheriv, createHash } = require('node:crypto');
const { createRequire } = require('node:module');

/** Reservations per request, and requests at the same time. Small on purpose: EMMA is in use by the hotel. */
const BATCH = 4;
const PARALLEL = 3;
const TIMEOUT_MS = 120_000;

const FIELD_NAMES = {
  Amount: 'Betrag',
  Price: 'Preis',
  PriceWithTax: 'Preis mit Steuer',
  TaxAmount: 'Steuer',
  AmountTotal: 'Folio-Total',
  AmountPaid: 'bezahlt',
  AmountDue: 'offen',
  TotalAmountFolios: 'Total aller Folios',
  TotalAmountDueFolios: 'offen auf allen Folios',
  Total: 'Total',
};

const money = (cents) => (cents / 100).toFixed(2);

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function parseSearch(text) {
  const m = /^(\d+(?:[.,]\d{1,2})?)(?:\+-(\d+(?:[.,]\d{1,2})?))?$/.exec(text);
  if (!m) throw new Error(`Betrag nicht lesbar: «${text}». Beispiele: 117.78 oder 112.44+-1`);
  const cents = (s) => Math.round(Number(s.replace(',', '.')) * 100);
  const target = cents(m[1]);
  const spread = m[2] ? cents(m[2]) : 0;
  const title = spread ? `BETRÄGE VON ${money(target - spread)} BIS ${money(target + spread)}` : `BETRAG ${money(target)}`;
  return { target, spread, title };
}

function parseList(text) {
  const ids = text.split(/\s+/).filter(Boolean);
  const bad = ids.find((id) => !/^\d{10}$/.test(id));
  if (bad) throw new Error(`Liste nicht lesbar bei «${bad}»`);
  if (!ids.length) throw new Error('Die Liste ist leer');
  return [...new Set(ids)];
}

const checksum = (ids) => createHash('sha256').update([...ids].sort().join('\n')).digest('hex').slice(0, 8);

// ---------------------------------------------------------------------------
// Finding amounts in EMMA's answer
// ---------------------------------------------------------------------------

/**
 * Amount in cents, or null. EMMA writes amounts with decimals ("380.480000");
 * whole numbers without decimals are counters, room numbers and the like.
 */
function centsOf(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 100) : null;
  if (typeof value !== 'string' || !/^\s*-?\d+[.,]\d+\s*-?\s*$/.test(value)) return null;
  // SAP may put the minus at the end.
  return Math.round(Number(value.replace(/[\s-]/g, '').replace(',', '.')) * 100) * (value.includes('-') ? -1 : 1);
}

const rowsOf = (value) => (Array.isArray(value?.results) ? value.results.filter((r) => r && typeof r === 'object') : []);
const word = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const folioNo = (v) => (word(v) ? word(v).replace(/^0+(?=\d)/, '') : '');

/** Everything on the folios that has amounts: one entry per charge, folio, invoice and for the totals. */
function amountRows({ reservation, folioSet, invoices }) {
  const out = [];
  const seen = new Set();
  const charge = (row, folio) => {
    const id = word(row.Id);
    // Number 0 is the line EMMA puts above the charges of a folio.
    if (/^0*$/.test(id)) {
      out.push({ kind: 'total', row, folio: folioNo(folio), what: word(row.Description) || 'Summenzeile' });
      return;
    }
    if (seen.has(id)) return;
    seen.add(id);
    const hidden = ['02', '03'].includes(word(row.StatusCharge)) ? ' (in EMMA ausgeblendet, ersetzt)' : '';
    out.push({ kind: 'charge', row, folio: folioNo(folio), what: `${word(row.Description) || word(row.Concept) || 'Posten'}${hidden}` });
  };
  // The header list knows best which folio a charge is on, the flat list also has the hidden ones.
  for (const header of rowsOf(folioSet?.FolioDetailsHeader)) {
    for (const line of rowsOf(header.FolioDetailsLine)) charge(line, header.Folio);
    charge(header, header.Folio);
  }
  for (const row of rowsOf(reservation?.FolioDetails)) charge(row, row.Folio);
  for (const row of rowsOf(reservation?.Folios)) out.push({ kind: 'total', row, folio: folioNo(row.Id), what: 'ganzes Folio' });
  for (const row of invoices ?? []) {
    out.push({ kind: 'invoice', row, folio: folioNo(row.FolioId), what: `Rechnung ${word(row.InvoiceNumber)} ${word(row.Status)}`.trim() });
  }
  if (reservation) {
    out.push({ kind: 'total', row: reservation, folio: '', what: 'ganze Reservierung' });
    if (reservation.Amount && typeof reservation.Amount === 'object') {
      out.push({ kind: 'total', row: reservation.Amount, folio: '', what: 'ganze Reservierung' });
    }
  }
  return out;
}

/** The fields of one entry that hold the amount, all in one hit. */
function hitIn(entry, search) {
  const fields = Object.entries(entry.row).flatMap(([name, value]) => {
    const cents = centsOf(value);
    return cents !== null && Math.abs(Math.abs(cents) - search.target) <= search.spread ? [{ name: FIELD_NAMES[name] ?? name, cents }] : [];
  });
  if (!fields.length) return null;
  const amounts = [...new Set(fields.map((f) => f.cents))].map(
    (cents) => `${money(cents)} ${word(entry.row.Currency)}`.trim() + ` (${fields.filter((f) => f.cents === cents).map((f) => f.name).join(', ')})`,
  );
  return { ...entry, amounts: amounts.join(', '), distance: Math.min(...fields.map((f) => Math.abs(Math.abs(f.cents) - search.target))) };
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

// Same as SecretCipherService.
function decrypt(secret, payload) {
  const buf = Buffer.from(payload, 'base64');
  const d = createDecipheriv('aes-256-gcm', createHash('sha256').update(secret).digest(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8'));
}

/** Plain text work on purpose: parsing the URL could change special characters in the password. */
function readOnlyUrl(raw) {
  const [base, query = ''] = raw.trim().split(/\?(.*)/s);
  const keep = query.split('&').filter((p) => p && !/^(?:connection_limit|options)=/.test(p));
  return `${base}?${[...keep, 'connection_limit=1', 'options=-c%20default_transaction_read_only%3Don'].join('&')}`;
}

/** Reads the folios of several reservations in one request. What EMMA does not answer properly is missing in `read`. */
async function readBatch(emma, session, ids) {
  const { http, odata } = emma;
  const { jar, baseUrl, hotelId, sapClient } = session;
  const parts = ids.flatMap((id) => [
    // The first two are the folios; the other two (remarks, deposit types) have no amounts of the guest.
    ...odata.reservationFolioBatchPaths(hotelId, id, sapClient).slice(0, 2),
    { path: odata.reservationInvoiceListPath(hotelId, id, sapClient) },
  ]);
  const csrf = await http.emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, odata.EMMA_ODATA_RSRVS_SRV, TIMEOUT_MS);
  const { body, contentType } = odata.buildODataBatchBody(parts, csrf);
  const raw = await http.emmaHttpPostBatch(jar, baseUrl, odata.EMMA_ODATA_RSRVS_SRV, sapClient, csrf, body, contentType, {
    label: 'folio amounts',
    timeoutMs: TIMEOUT_MS,
  });
  const answers = odata.parseODataBatchResponse(raw);
  const read = new Map();
  if (answers.length !== parts.length) return read;
  const json = (part) => {
    try {
      return part.status >= 200 && part.status < 300 ? JSON.parse(part.body).d : null;
    } catch {
      return null;
    }
  };
  ids.forEach((id, i) => {
    const [reservation, folioSet, invoices] = answers.slice(i * 3, i * 3 + 3).map(json);
    // The number in the answer counts, not its place: an amount must not land on another guest.
    if (word(reservation?.ReservationId) !== id || !folioSet || word(folioSet.ReservationId ?? id) !== id || !Array.isArray(invoices?.results)) return;
    read.set(id, { reservation, folioSet, invoices: rowsOf(invoices).filter((r) => word(r.ReservationId) === id) });
  });
  return read;
}

async function main() {
  const args = process.argv.slice(2);
  const expected = args[0] === '--sum' ? args.splice(0, 2)[1] : null;
  if (!args.length) throw new Error('Bitte mindestens einen Betrag angeben, zum Beispiel 117.78');
  const searches = args.map(parseSearch);

  const apiDir = path.join(process.cwd(), 'apps', 'api');
  const envFile = path.join(apiDir, '.env');
  if (!fs.existsSync(path.join(apiDir, 'dist', 'main.js'))) {
    throw new Error('Bitte im Ordner der App starten: cd /var/www/PrizeByRadissonBern');
  }
  const ids = parseList(fs.readFileSync(0, 'utf8'));
  if (expected && checksum(ids) !== expected) {
    throw new Error('Die Liste ist nicht vollständig angekommen. Bitte den ganzen Block noch einmal kopieren.');
  }

  const requireFromApi = createRequire(path.join(apiDir, 'package.json'));
  const fileEnv = fs.existsSync(envFile) ? requireFromApi('dotenv').parse(fs.readFileSync(envFile, 'utf8')) : {};
  const env = { ...fileEnv, ...process.env };
  const secret = env.FAVUR_ENCRYPTION_KEY ?? env.JWT_ACCESS_SECRET;
  if (!env.DATABASE_URL || !secret) throw new Error(`DATABASE_URL oder Schlüssel fehlt in ${envFile}`);

  const emma = { http: requireFromApi('./dist/emma/emma-http-auth.js'), odata: requireFromApi('./dist/emma/emma-odata-client.js') };
  const { EmmaCookieJar } = requireFromApi('./dist/emma/emma-cookie-jar.js');
  const { emmaServerRoot } = requireFromApi('./dist/emma/emma-login-types.js');
  const { PrismaClient } = requireFromApi('@prisma/client');
  const prisma = new PrismaClient({ datasourceUrl: readOnlyUrl(env.DATABASE_URL) });

  /** The session the API is signed in with. This script never signs in itself. */
  const loadSession = async () => {
    const settings = (await prisma.hotelSettings.findFirst())?.settings ?? {};
    const login = settings.emmaLogin ?? {};
    if (login.integrationEnabled === false || env.EMMA_AUTO_SYNC === 'false') throw new Error('Die Verbindung zu EMMA ist auf prizebern.com ausgeschaltet.');
    const stored = settings.emmaHttpSessionEnc ? decrypt(secret, settings.emmaHttpSessionEnc) : settings.emmaHttpSession;
    if (!stored?.cookies?.length) throw new Error('prizebern.com ist gerade nicht bei EMMA angemeldet.');
    const sapClient = login.sapClient?.trim() || env.EMMA_SAP_CLIENT?.trim() || emma.odata.EMMA_DEFAULT_SAP_CLIENT;
    const session = {
      jar: EmmaCookieJar.fromJSON(stored.cookies),
      baseUrl: emmaServerRoot({ baseUrl: login.baseUrl }),
      hotelId: login.hotelId?.trim() || env.EMMA_HOTEL_ID?.trim() || emma.odata.EMMA_DEFAULT_HOTEL_ID,
      sapClient,
    };
    const probe = await emma.http.emmaHttpProbeOData(session.jar, session.baseUrl, sapClient);
    if (!probe.ok) {
      throw new Error('Die Anmeldung bei EMMA ist gerade abgelaufen. prizebern.com meldet sich von selbst neu an. Bitte in 5 Minuten noch einmal starten.');
    }
    return session;
  };

  const hits = searches.map(() => new Map());
  const unread = [];
  const empty = [];
  let rowCount = 0;
  let done = 0;

  const take = (id, answer) => {
    const entries = amountRows(answer);
    const charges = entries.filter((e) => e.kind !== 'total').length;
    rowCount += charges;
    if (!charges) empty.push(id);
    searches.forEach((search, i) => {
      const found = entries.map((e) => hitIn(e, search)).filter(Boolean);
      if (found.length) hits[i].set(id, { reservation: answer.reservation, found });
    });
  };

  try {
    let session = await loadSession();
    console.log(`${ids.length} Reservierungen werden in EMMA gelesen …`);
    const queue = [];
    for (let i = 0; i < ids.length; i += BATCH) queue.push(ids.slice(i, i + BATCH));
    const again = [];
    const worker = async () => {
      for (let batch = queue.shift(); batch; batch = queue.shift()) {
        const read = await readBatch(emma, session, batch).catch(() => new Map());
        for (const id of batch) {
          if (read.has(id)) take(id, read.get(id));
          else again.push(id);
        }
        const before = done;
        done += batch.length;
        if (Math.floor(done / 40) > Math.floor(before / 40)) console.log(`  ${done} von ${ids.length}`);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));

    // What did not work together gets a second chance alone, with the session of now.
    if (again.length) session = await loadSession();
    for (const id of again) {
      const read = await readBatch(emma, session, [id]).catch(() => new Map());
      if (read.has(id)) take(id, read.get(id));
      else unread.push(id);
    }
  } finally {
    await prisma.$disconnect();
  }

  searches.forEach((search, i) => {
    console.log(`\n${search.title}: ${hits[i].size ? `in ${hits[i].size} Reservierungen gefunden` : 'nicht gefunden'}`);
    const nearest = (h) => Math.min(...h.found.map((f) => f.distance));
    for (const [id, h] of [...hits[i]].sort((a, b) => nearest(a[1]) - nearest(b[1]) || a[0].localeCompare(b[0]))) {
      console.log(`  ${id}  Zimmer ${folioNo(h.reservation.RoomId) || '–'}`);
      for (const f of h.found) console.log(`      ${f.folio ? `Folio ${f.folio}: ` : ''}${f.amounts}, ${f.what}`);
    }
  });
  console.log(`\nGelesen: ${ids.length - unread.length} von ${ids.length} Reservierungen mit ${rowCount} Posten und Rechnungen`);
  console.log(`Ohne Posten auf den Folios: ${empty.length}${empty.length ? ` (${empty.join(', ')})` : ''}`);
  console.log(`Nicht lesbar: ${unread.length}${unread.length ? ` (${unread.join(', ')})` : ''}`);
  console.log('Fertig: Suche abgeschlossen.');
}

main().catch((err) => {
  console.error(`Abgebrochen: ${err.message}`);
  process.exitCode = 1;
});
