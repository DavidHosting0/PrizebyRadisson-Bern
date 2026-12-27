/**
 * Report on the reservation remarks that PrizeBern already has stored.
 *
 * Goal: find the texts that booking agencies write automatically, so that a later
 * AI step only has to look at remarks a person really wrote.
 *
 * READ-ONLY: the database connection is opened with default_transaction_read_only,
 * nothing is sent anywhere, the only output is one text file (mode 600).
 *
 * Privacy: before anything is counted, the names known for the reservation, e-mail
 * addresses, dates, times, amounts, codes and every other number are replaced by
 * placeholders. "Häufige Bausteine" only lists texts found in at least --min
 * reservations. The examples ("z. B.") and the samples at the end can still hold a name
 * that is written only in the remark itself.
 *
 * Run on the server, in the app folder (needs its node_modules and apps/api/.env):
 *   node scripts/remarks-report.cjs [--min 5] [--days 3] [--samples 150] [--out file]
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createDecipheriv, createHash } = require('node:crypto');
const { createRequire } = require('node:module');

// ---------------------------------------------------------------------------
// Masking
// ---------------------------------------------------------------------------

const MONTH =
  '(?:jan|feb|mar|mär|apr|may|mai|jun|jul|aug|sep|sept|oct|okt|nov|dec|dez)[a-zäé]*\\.?';

const MASKS = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<EMAIL>'],
  // The host stays: it often names the agency.
  [/https?:\/\/(?:www\.)?([\w.-]+)[^\s]*/gi, '<URL $1>'],
  [/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '<CODE>'],
  [/\b\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?\b/g, '<DATUM>'],
  [/\b\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2})\b/g, '<DATUM>'],
  [new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th|\\.)?[ -]?${MONTH}[ ,-]*(?:\\d{4}|\\d{2}(?!:))?(?![\\wäöü])`, 'gi'), '<DATUM>'],
  [new RegExp(`\\b${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?\\b`, 'gi'), '<DATUM>'],
  [/\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?(?:am|pm|uhr|hrs?|h)\b)?/gi, '<ZEIT>'],
  [/(?:\b(?:CHF|EUR|USD|GBP)|[€$£])\s?\d+(?:[.,'’]\d+)*(?:\.-)?/gi, '<BETRAG>'],
  [/\b\d+(?:[.,'’]\d+)*\s?(?:(?:CHF|EUR|USD|GBP)\b|[€$£])/gi, '<BETRAG>'],
  // Letters and digits mixed, 6+ characters, 2+ digits: booking codes.
  [/\b(?=[A-Za-z]*\d)(?=\d*[A-Za-z])(?=(?:[A-Za-z]*\d){2})[A-Za-z\d]{6,}\b/g, '<CODE>'],
  [/\+?\(?\d[\d ()/-]{7,}\d/g, '<ZAHL>'],
  [/\d+(?:[.,'’]\d+)*/g, '<ZAHL>'],
];

/** Words that are never treated as a guest name, even if EMMA has them in a name field. */
const NOT_A_NAME = new Set(
  (
    'web guest guests gast gaeste gäste room rooms zimmer hotel hotels booking bookings com expedia agoda ' +
    'hotelbeds trip ctrip airbnb radisson prize bern city center group gruppe company firma travel tours ' +
    'reisen direct payment card virtual credit the and und for von van der den des del with mit not für fuer ' +
    'please bitte reservation test herr frau mrs non smoking early late arrival departure breakfast vip ' +
    'agency agent client customer adult adults child children family familie one two gmbh ltd inc'
  ).split(' '),
);

function nameTokens(names) {
  const out = new Set();
  for (const name of names) {
    if (typeof name !== 'string') continue;
    for (const token of name.split(/[^\p{L}'’]+/u)) {
      if (token.length >= 3 && !NOT_A_NAME.has(token.toLowerCase())) out.add(token);
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

function maskText(text, tokens) {
  let s = text;
  for (const [rx, to] of MASKS) s = s.replace(rx, to);
  if (tokens.length) {
    const rx = new RegExp(`(?<![\\p{L}<])(?:${tokens.map(escapeRx).join('|')})(?![\\p{L}>])`, 'giu');
    s = s.replace(rx, '<NAME>');
  }
  return s
    .replace(/<NAME>(?:[ ,.'’-]+<NAME>)+/g, '<NAME>')
    .replace(/<ZAHL>(?:[ /-]+<ZAHL>)+/g, '<ZAHL>');
}

function escapeRx(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---------------------------------------------------------------------------
// Splitting a remark into building blocks
// ---------------------------------------------------------------------------

function rawLines(text) {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:p|div|b|i|strong|em|span|li|ul)\b[^>]*>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\\r|\\n/g, '\n')
    .split(/[\r\n]+/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim());
}

/**
 * EMMA (SAP) may break long texts at a fixed width. Such breaks fall at a different word in
 * every remark and would hide the building blocks. Returns the width, or null if there is none.
 */
function findWrapWidth(remarks) {
  const lines = [];
  for (const lineList of remarks) lines.push(...lineList.slice(0, -1));
  if (lines.length < 50) return null;
  const lengths = lines.map((l) => l.length).sort((a, b) => a - b);
  const width = lengths[Math.floor((lengths.length - 1) * 0.995)];
  if (width < 40 || width > 260) return null;
  const atWall = lines.filter((l) => l.length > width - 12 && l.length <= width);
  const open = atWall.filter((l) => !/[.!?:;*]$/.test(l));
  const isWall = atWall.length >= lines.length * 0.08 && open.length >= atWall.length * 0.6;
  return isWall ? width : null;
}

function unwrap(lines, width) {
  if (!width) return lines;
  const out = [];
  let joinNext = false;
  for (const line of lines) {
    if (joinNext) out[out.length - 1] += ` ${line.trim()}`;
    else out.push(line);
    joinNext = line.length > width - 12;
  }
  return out;
}

function splitBlocks(maskedText) {
  return maskedText
    .split(/\n|\s{3,}|\t|\s[|•]\s|\*{2,}|={3,}|-{3,}|_{3,}|(?<=[.!?;])\s+(?=[\p{Lu}<("*-])/u)
    .map((s) => s.replace(/\s+/g, ' ').replace(/^[\s*•|,;.–-]+|[\s*•|,;–-]+$/g, '').trim())
    .filter((s) => /\p{L}/u.test(s.replace(/<[A-Z]+>/g, '')) || /<(?:EMAIL|URL)/.test(s));
}

// ---------------------------------------------------------------------------
// Analysis (no database access, used by the test run as well)
// ---------------------------------------------------------------------------

/**
 * @param entries {day, channel, text, names}[] — one per reservation
 */
function analyse(entries, opts) {
  const lineLists = entries.map((e) => rawLines(e.text));
  const wrapWidth = findWrapWidth(lineLists);

  const blocks = new Map(); // key -> { text, count, days:Set, channels:Map }
  const channels = new Map(); // name -> { count, days:Set }
  const remarks = entries.map((e, i) => {
    const masked = maskText(unwrap(lineLists[i], wrapWidth).join('\n'), nameTokens(e.names));
    const keys = [];
    for (const text of splitBlocks(masked)) {
      const key = text.toLowerCase();
      if (keys.includes(key)) continue;
      keys.push(key);
      const b = blocks.get(key) ?? { text, count: 0, days: new Set(), channels: new Map() };
      b.count += 1;
      b.days.add(e.day);
      b.channels.set(e.channel, (b.channels.get(e.channel) ?? 0) + 1);
      blocks.set(key, b);
    }
    const c = channels.get(e.channel) ?? { count: 0, days: new Set() };
    c.count += 1;
    c.days.add(e.day);
    channels.set(e.channel, c);
    return { masked, keys, day: e.day, channel: e.channel };
  });

  const repeats = (b) => b.count >= opts.min && b.days.size >= opts.days;
  const frequent = [...blocks.values()].filter(repeats).sort((a, b) => b.count - a.count);
  // Same text in many reservations, but only on one or two days: most likely one group.
  const sameDay = [...blocks.values()]
    .filter((b) => b.count >= opts.min && b.days.size < opts.days)
    .sort((a, b) => b.count - a.count);

  const openings = findOpenings(remarks, blocks, repeats, opts);
  const openingOf = (key) => openings.find((o) => key.startsWith(o.key));

  let onlyFrequent = 0;
  let onlyKnown = 0;
  const rest = new Map(); // key -> text, blocks without any known beginning
  for (const r of remarks) {
    const other = r.keys.filter((k) => !repeats(blocks.get(k)));
    const unknown = other.filter((k) => !openingOf(k));
    if (!other.length) onlyFrequent += 1;
    else if (!unknown.length) onlyKnown += 1;
    for (const k of unknown) rest.set(k, blocks.get(k).text);
  }

  // Whole remarks without any individual text, to show what the layout looks like.
  const layouts = [];
  const seenChannel = new Map();
  for (const r of remarks) {
    if (r.keys.length < 2 || r.keys.some((k) => !repeats(blocks.get(k)))) continue;
    const n = seenChannel.get(r.channel) ?? 0;
    if (n >= 2 || layouts.length >= 10) continue;
    if (layouts.some((l) => l.keys.join('\n') === r.keys.join('\n'))) continue;
    seenChannel.set(r.channel, n + 1);
    layouts.push(r);
  }

  return {
    total: remarks.length,
    wrapWidth,
    onlyFrequent,
    onlyKnown,
    withRest: remarks.length - onlyFrequent - onlyKnown,
    channels: [...channels.entries()]
      .map(([name, c]) => ({ name, count: c.count, shown: c.count >= opts.min && c.days.size >= opts.days }))
      .sort((a, b) => b.count - a.count),
    frequent,
    sameDay,
    openings,
    layouts,
    restCount: rest.size,
    restSample: sample([...rest.values()], opts.samples),
  };
}

/** Fixed beginnings with a changing end ("Approximate time of arrival: …"). */
function findOpenings(remarks, blocks, repeats, opts) {
  const root = { count: 0, days: new Set(), kids: new Map(), path: [] };
  for (const r of remarks) {
    for (const key of r.keys) {
      if (repeats(blocks.get(key))) continue;
      let node = root;
      for (const word of key.split(' ').slice(0, 14)) {
        let kid = node.kids.get(word);
        if (!kid) {
          kid = { count: 0, days: new Set(), kids: new Map(), path: [...node.path, word], examples: [] };
          node.kids.set(word, kid);
        }
        kid.count += 1;
        kid.days.add(r.day);
        if (kid.examples.length < 3) kid.examples.push(blocks.get(key).text);
        node = kid;
      }
    }
  }
  const out = [];
  const speaks = (node) => node.path.length >= 3 || /\p{L}:$/u.test(node.path[node.path.length - 1]);
  const walk = (node) => {
    const strong = [...node.kids.values()].filter(repeats);
    const left = node.count - strong.reduce((n, k) => n + k.count, 0);
    if (node.path.length && left >= opts.min && node.days.size >= opts.days && speaks(node)) {
      out.push({ key: node.path.join(' '), count: node.count, days: node.days.size, examples: node.examples });
    }
    strong.forEach(walk);
  };
  walk(root);
  return out.sort((a, b) => b.count - a.count);
}

/** Same sample in every run: ordered by hash instead of at random. */
function sample(list, n) {
  const rank = (s) => createHash('sha1').update(s).digest('hex');
  return list
    .map((s) => [rank(s), s])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(0, n)
    .map((x) => x[1]);
}

// ---------------------------------------------------------------------------
// Report text
// ---------------------------------------------------------------------------

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const percent = (n, of) => (of ? `${((n / of) * 100).toFixed(1)} %` : '–');

function renderSource(title, a, opts) {
  const out = [];
  const line = (s = '') => out.push(s);
  const visible = new Set(a.channels.filter((c) => c.shown).map((c) => c.name));
  const topChannels = (b) =>
    [...b.channels.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3)
      .map(([name, n]) => `${visible.has(name) ? cut(name, 28) : 'übrige'} ${n}`)
      .join(', ');

  line('='.repeat(90));
  line(`FELD: ${title}`);
  line('='.repeat(90));
  line(`Reservierungen mit Text:                       ${a.total}`);
  line(`  nur häufige Bausteine:                       ${a.onlyFrequent} (${percent(a.onlyFrequent, a.total)})`);
  line(`  dazu nur Texte mit bekanntem Anfang:         ${a.onlyKnown} (${percent(a.onlyKnown, a.total)})`);
  line(`  mit individuellem Text:                      ${a.withRest} (${percent(a.withRest, a.total)})`);
  line(`Fester Zeilenumbruch erkannt:                  ${a.wrapWidth ? `ja, bei ${a.wrapWidth} Zeichen (zusammengefügt)` : 'nein'}`);
  if (!a.total) return `${out.join('\n')}\n`;

  line();
  line('--- Buchungskanäle ---');
  for (const c of a.channels.filter((x) => x.shown).slice(0, 40)) line(`${String(c.count).padStart(6)}  ${c.name}`);
  const hidden = a.channels.filter((c) => !c.shown).reduce((n, c) => n + c.count, 0);
  if (hidden) line(`${String(hidden).padStart(6)}  übrige`);

  line();
  line(`--- Häufige Bausteine (mind. ${opts.min} Reservierungen an mind. ${opts.days} Anreisetagen): ${a.frequent.length} ---`);
  line('Anzahl / Tage / Kanäle / Text');
  for (const b of a.frequent.slice(0, 500)) {
    line(`${String(b.count).padStart(6)} /${String(b.days.size).padStart(4)} / ${topChannels(b)} / ${cut(b.text, 400)}`);
  }

  line();
  line(`--- Feste Anfänge mit wechselndem Ende: ${a.openings.length} ---`);
  for (const o of a.openings.slice(0, 200)) {
    line(`${String(o.count).padStart(6)} /${String(o.days).padStart(4)} / ${o.key} …`);
    for (const e of o.examples) line(`               z. B. ${cut(e, 160)}`);
  }

  line();
  line(`--- Gleicher Text, aber nur an 1–${opts.days - 1} Tagen (vermutlich Gruppen): ${a.sameDay.length} ---`);
  for (const b of a.sameDay.slice(0, 40)) line(`${String(b.count).padStart(6)} /${String(b.days.size).padStart(4)} / ${cut(b.text, 200)}`);

  line();
  line('--- Ganze Remarks ohne individuellen Text (zeigt den Aufbau) ---');
  for (const l of a.layouts) {
    line(`[${visible.has(l.channel) ? l.channel : 'übrige'}]`);
    for (const t of l.masked.split('\n')) line(`  | ${t}`);
  }

  line();
  line(`--- Individuelle Texte: Stichprobe ${a.restSample.length} von ${a.restCount} ---`);
  for (const s of a.restSample) line(`  - ${cut(s, 220)}`);
  return `${out.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// Reading the stored reservations
// ---------------------------------------------------------------------------

function decrypter(secret) {
  const key = createHash('sha256').update(secret).digest();
  return (payload) => {
    if (!payload || !payload.trim()) return { state: 'empty', value: null };
    try {
      const buf = Buffer.from(payload, 'base64');
      const d = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(12, 28));
      const plain = Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
      return { state: 'ok', value: JSON.parse(plain) };
    } catch {
      return { state: 'failed', value: null };
    }
  };
}

const TEXT_KEY = /text|desc|remark|comment|note|notice|message|body|subject/i;

function rowsText(rows) {
  const parts = [];
  for (const row of rows ?? []) {
    for (const [k, v] of Object.entries(row)) {
      if (TEXT_KEY.test(k) && typeof v === 'string' && v.trim()) parts.push(v.trim());
    }
  }
  return parts.join('\n');
}

/** Values of all keys that hold a person's name, up to two levels deep. */
function namesIn(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 2) return [];
  const out = [];
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') {
      if (/name|contactperson|holder/i.test(k) && !/client|hotel|company|agent|concept|room|file/i.test(k)) out.push(v);
    } else if (v && typeof v === 'object') {
      out.push(...namesIn(v, depth + 1));
    }
  }
  return out;
}

function readOptions(argv) {
  const opts = { min: 5, days: 3, samples: 150, out: path.join(os.homedir(), 'remarks-bericht.txt'), app: process.cwd() };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].replace(/^--/, '');
    if (!(name in opts) || argv[i + 1] === undefined) throw new Error(`Unbekannte Angabe: ${argv[i]}`);
    opts[name] = typeof opts[name] === 'number' ? Number.parseInt(argv[i + 1], 10) : argv[i + 1];
    if (Number.isNaN(opts[name])) throw new Error(`${argv[i]} braucht eine Zahl`);
  }
  return opts;
}

/** Plain text work on purpose: parsing the URL could change special characters in the password. */
function readOnlyUrl(raw) {
  const [base, query = ''] = raw.trim().split(/\?(.*)/s);
  const keep = query.split('&').filter((p) => p && !/^(?:connection_limit|options)=/.test(p));
  return `${base}?${[...keep, 'connection_limit=1', 'options=-c%20default_transaction_read_only%3Don'].join('&')}`;
}

/** The API reads .env with dotenv; use the same so that quotes and "#" mean the same. */
function readEnvFile(file, requireFromApi) {
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, 'utf8');
  try {
    return requireFromApi('dotenv').parse(text);
  } catch {
    return require('node:util').parseEnv(text);
  }
}

async function main() {
  const opts = readOptions(process.argv.slice(2));
  const apiDir = path.join(opts.app, 'apps', 'api');
  const envFile = path.join(apiDir, '.env');
  if (!fs.existsSync(path.join(apiDir, 'package.json'))) {
    throw new Error('Bitte im Ordner der App starten: cd /var/www/PrizeByRadissonBern');
  }
  const requireFromApi = createRequire(path.join(apiDir, 'package.json'));
  const env = { ...readEnvFile(envFile, requireFromApi), ...process.env };
  // Same order as SecretCipherService / configuration.ts.
  const secret = env.FAVUR_ENCRYPTION_KEY ?? env.JWT_ACCESS_SECRET;
  if (!env.DATABASE_URL || !secret) throw new Error(`DATABASE_URL oder Schlüssel fehlt in ${envFile}`);

  const { PrismaClient } = requireFromApi('@prisma/client');
  const prisma = new PrismaClient({ datasourceUrl: readOnlyUrl(env.DATABASE_URL) });
  const open = decrypter(secret);

  const sources = {
    'Folio → Remarks.Text (EMMA «Remarks»)': [],
    'Detail → TMS4CRemark': [],
    'Liste → Comments/Remarks': [],
    'Folio → Notices': [],
    'Folio → Messages': [],
  };
  const [folioRemarks, tmsRemark, comments, notices, messages] = Object.values(sources);
  const keyCount = new Map();
  const countKeys = (where, row) => {
    for (const [k, v] of Object.entries(row ?? {})) {
      const name = `${where}.${k}`;
      const c = keyCount.get(name) ?? { rows: 0, filled: 0 };
      c.rows += 1;
      if (v != null && String(v).trim() !== '') c.filled += 1;
      keyCount.set(name, c);
    }
  };
  const stats = { reservations: 0, withFolio: 0, withDetail: 0, unreadable: 0, from: null, to: null };
  const hotels = new Map();

  try {
    let cursor;
    for (;;) {
      // Small steps: folioEnc and detailEnc can be several MB per reservation.
      const rows = await prisma.reservationSnapshot.findMany({
        take: 10,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        orderBy: { id: 'asc' },
        select: { id: true, hotelId: true, arrivalDate: true, sensitiveEnc: true, detailEnc: true, folioEnc: true },
      });
      if (!rows.length) break;
      cursor = rows[rows.length - 1].id;

      for (const row of rows) {
        const s = open(row.sensitiveEnc);
        const d = open(row.detailEnc);
        const f = open(row.folioEnc);
        const day = row.arrivalDate.toISOString().slice(0, 10);
        stats.reservations += 1;
        if (f.state === 'ok') stats.withFolio += 1;
        if (d.state === 'ok') stats.withDetail += 1;
        if ([s, d, f].some((x) => x.state === 'failed')) stats.unreadable += 1;
        if (!stats.from || day < stats.from) stats.from = day;
        if (!stats.to || day > stats.to) stats.to = day;
        hotels.set(row.hotelId, (hotels.get(row.hotelId) ?? 0) + 1);

        const base = {
          day,
          channel: s.value?.mainClientName?.trim() || s.value?.travelAgent?.trim() || 'ohne Kanal',
          names: [
            s.value?.mainGuestName,
            s.value?.cardHolder,
            ...namesIn({ r: d.value?.reservation, g: d.value?.guests, c: d.value?.creditCards }),
            ...namesIn({ g: f.value?.mainGuest, r: f.value?.reservation }),
          ],
        };
        const add = (list, text) => {
          if (typeof text === 'string' && text.trim()) list.push({ ...base, text });
        };
        add(folioRemarks, f.value?.remarks?.Text);
        add(tmsRemark, d.value?.reservation?.TMS4CRemark);
        add(comments, s.value?.comments);
        add(notices, rowsText(f.value?.notices));
        add(messages, rowsText(f.value?.messages));
        countKeys('Remarks', f.value?.remarks);
        for (const n of f.value?.notices ?? []) countKeys('Notices', n);
        for (const m of f.value?.messages ?? []) countKeys('Messages', m);
      }
      if (stats.reservations % 500 < rows.length) console.log(`  ${stats.reservations} Reservierungen gelesen …`);
    }
  } finally {
    await prisma.$disconnect();
  }

  const head = [
    'Auswertung der gespeicherten Remarks',
    `Erstellt: ${new Date().toISOString()}`,
    `Reservierungen: ${stats.reservations} (Anreise ${stats.from ?? '–'} bis ${stats.to ?? '–'}), Hotels: ${[...hotels].map(([h, n]) => `${h} ${n}`).join(', ') || '–'}`,
    `mit Folio-Daten: ${stats.withFolio}, mit Detail-Daten: ${stats.withDetail}, nicht lesbar: ${stats.unreadable}`,
    '',
    'Felder in EMMA (gefüllt / vorhanden):',
    ...[...keyCount].sort().map(([k, c]) => `  ${k}: ${c.filled} / ${c.rows}`),
    '',
  ].join('\n');
  const body = Object.entries(sources)
    .map(([title, entries]) => renderSource(title, analyse(entries, opts), opts))
    .join('\n');

  fs.rmSync(opts.out, { force: true });
  fs.writeFileSync(opts.out, `${head}\n${body}`, { mode: 0o600 });
  console.log(`\nFertig: ${stats.reservations} Reservierungen, davon ${folioRemarks.length} mit Remark.`);
  if (stats.unreadable) console.log(`Achtung: ${stats.unreadable} Reservierungen waren nicht lesbar (Schlüssel?).`);
  console.log(`Bericht: ${opts.out}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Abgebrochen: ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { analyse, maskText, nameTokens, splitBlocks, renderSource, readOnlyUrl, findWrapWidth, unwrap, rawLines };
