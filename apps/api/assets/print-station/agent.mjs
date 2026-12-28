#!/usr/bin/env node
/**
 * PrizeBern print computer. Asks prizebern.com for print jobs and gives them to the
 * printers of this computer (CUPS). Needs only Node 18 or newer, no packages.
 *
 *   node agent.mjs pair <https://prizebern.com/api/v1> <code>   once, stores the key
 *   node agent.mjs                                              runs for good (systemd)
 *
 * Without a key it waits for one: from the file of the USB stick (verbindung.json) or
 * from a code somebody types on the screen of this computer (screen.mjs).
 *
 * Documents stay in memory here. A job is printed at most once: after a lost connection
 * or a crash it fails, and somebody presses "print" again.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSION = '1.1.0';

const DATA_DIR = process.env.PRINT_STATION_DIR || '/var/lib/prizebern-print';
const CONFIG_FILE = path.join(DATA_DIR, 'station.json');
/** { server, code } from the USB stick; used once. */
const CONNECTION_FILE = path.join(DATA_DIR, 'verbindung.json');
/** Models control.sh found no driver for, one per line. */
const NO_DRIVER_FILE = path.join(DATA_DIR, 'ohne-treiber');
const DEFAULT_SERVER = process.env.PRINT_SERVER || 'https://prizebern.com/api/v1';
const SCREEN_PORT = Number(process.env.PRINT_SCREEN_PORT || 8640);
const CUPS_URL = process.env.CUPS_URL || 'http://localhost:631';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (text) => console.log(text);

/**
 * What the screen of this computer shows. No guest data: guests may be able to see it.
 * connection: UNPAIRED, CONNECTING, ONLINE, OFFLINE or REMOVED (deleted on the website).
 */
export const status = { version: VERSION, connection: 'CONNECTING', connectsItself: false, message: null, name: null, cupsProblem: null, printers: [], noDriver: [], jobs: [] };
const KEEP_JOBS = 8;
/** Names given on the website, by queue. */
const websiteNames = new Map();

// ─── IPP: the language CUPS speaks (RFC 8010) ────────────────────────────────

const OP = { printJob: 0x0002, cancelJob: 0x0008, getJob: 0x0009, getPrinters: 0x4002 };
const TAG = { operation: 0x01, job: 0x02, end: 0x03, integer: 0x21, name: 0x42, keyword: 0x44, uri: 0x45, charset: 0x47, language: 0x48, mime: 0x49 };
const NO_PRINTERS = 0x0406;

/** One attribute; more values of the same attribute have an empty name. */
function attribute(tag, name, values) {
  return Buffer.concat(
    [values].flat().map((value, i) => {
      const n = Buffer.from(i ? '' : name);
      let v = Buffer.from(String(value));
      if (tag === TAG.integer) (v = Buffer.alloc(4)).writeInt32BE(value);
      const out = Buffer.alloc(5 + n.length + v.length);
      out.writeUInt8(tag, 0);
      out.writeUInt16BE(n.length, 1);
      n.copy(out, 3);
      out.writeUInt16BE(v.length, 3 + n.length);
      v.copy(out, 5 + n.length);
      return out;
    }),
  );
}

export function encodeIpp(operation, attributes, jobAttributes = [], data = Buffer.alloc(0)) {
  const head = Buffer.alloc(8);
  head.writeUInt16BE(0x0200, 0);
  head.writeUInt16BE(operation, 2);
  head.writeUInt32BE(1, 4);
  return Buffer.concat([
    head,
    Buffer.from([TAG.operation]),
    attribute(TAG.charset, 'attributes-charset', 'utf-8'),
    attribute(TAG.language, 'attributes-natural-language', 'en'),
    ...attributes.map((a) => attribute(...a)),
    ...(jobAttributes.length ? [Buffer.from([TAG.job]), ...jobAttributes.map((a) => attribute(...a))] : []),
    Buffer.from([TAG.end]),
    data,
  ]);
}

/** Status and groups of attributes: { tag, attributes: { name: [values] } }. */
export function decodeIpp(buffer) {
  const groups = [];
  let at = 8;
  let values = [];
  while (at < buffer.length) {
    const tag = buffer.readUInt8(at++);
    if (tag === TAG.end) break;
    if (tag < 0x10) {
      groups.push({ tag, attributes: {} });
      continue;
    }
    const nameEnd = at + 2 + buffer.readUInt16BE(at);
    const name = buffer.toString('utf8', at + 2, nameEnd);
    const valueEnd = nameEnd + 2 + buffer.readUInt16BE(nameEnd);
    const raw = buffer.subarray(nameEnd + 2, valueEnd);
    at = valueEnd;
    if (name && groups.length) groups.at(-1).attributes[name] = values = [];
    // 0x21 integer, 0x23 enum, 0x22 boolean, 0x10–0x1f "no value", the rest is text.
    if (tag === 0x21 || tag === 0x23) values.push(raw.readInt32BE(0));
    else if (tag === 0x22) values.push(raw[0] === 1);
    else if (tag >= 0x20) values.push(raw.toString('utf8'));
  }
  return { status: buffer.readUInt16BE(2), groups };
}

function askCups(pathname, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      new URL(pathname, CUPS_URL),
      { method: 'POST', headers: { 'Content-Type': 'application/ipp', 'Content-Length': body.length }, timeout: 15_000 },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => {
          const answer = Buffer.concat(chunks);
          if (res.statusCode !== 200 || answer.length < 8) return reject(new Error(`CUPS: HTTP ${res.statusCode}`));
          resolve(decodeIpp(answer));
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('CUPS does not answer')));
    req.on('error', reject);
    req.end(body);
  });
}

async function cups(operation, pathname, attributes, jobAttributes, data) {
  const answer = await askCups(pathname, encodeIpp(operation, attributes, jobAttributes, data));
  if (answer.status >= 0x0400 && answer.status !== NO_PRINTERS) throw new Error(`CUPS: 0x${answer.status.toString(16)}`);
  return answer.groups;
}

const USER = [TAG.name, 'requesting-user-name', 'prizebern-print'];
const queuePath = (queue) => `/printers/${encodeURIComponent(queue)}`;
const queueUri = (queue) => [TAG.uri, 'printer-uri', `ipp://localhost${queuePath(queue)}`];

// ─── Printers ────────────────────────────────────────────────────────────────

/** What people can do something about, most important first. */
const PROBLEMS = [
  [/^(media-jam)/, 'Papierstau'],
  [/^(media-empty|media-needed|input-tray-missing)/, 'Papier leer'],
  [/^(cover-open|door-open|interlock-open)/, 'Klappe offen'],
  [/^(toner-empty|marker-supply-empty|developer-empty)/, 'Toner oder Tinte leer'],
  [/^(offline|shutdown|timed-out|connecting-to-device)/, 'Drucker nicht erreichbar'],
  [/^(cups-missing-filter)/, 'Druckertreiber fehlt'],
  [/^(paused|stopped|moving-to-paused)/, 'Drucker angehalten'],
];

export function problemOf(reasons = [], state) {
  for (const [pattern, text] of PROBLEMS) if (reasons.some((reason) => pattern.test(reason))) return text;
  return state === 5 ? 'Drucker angehalten' : null;
}

export async function listPrinters() {
  const groups = await cups(OP.getPrinters, '/', [
    USER,
    [TAG.keyword, 'requested-attributes', ['printer-name', 'printer-info', 'printer-make-and-model', 'printer-state', 'printer-state-reasons']],
  ]);
  return groups
    .map((group) => group.attributes)
    .filter((a) => a['printer-name'])
    .map((a) => {
      const problem = problemOf(a['printer-state-reasons'], a['printer-state']?.[0]);
      const model = a['printer-make-and-model']?.[0]?.slice(0, 127);
      return {
        queue: a['printer-name'][0],
        name: (a['printer-info']?.[0] || a['printer-name'][0]).slice(0, 60),
        ...(model ? { model } : {}),
        ...(problem ? { problem } : {}),
      };
    });
}

// ─── Printing ────────────────────────────────────────────────────────────────

const JOB_CANCELED = 7;
const JOB_ABORTED = 8;
const JOB_COMPLETED = 9;

/**
 * Prints and waits until the printer is done. `onProblem` hears what the printer waits
 * for (paper …). After `patienceMs` the job is cancelled, so that nothing comes out
 * hours later when somebody fills in paper.
 */
export async function printPdf({ queue, title, pdf }, onProblem, { patienceMs = 5 * 60_000, pollMs = 700, signal } = {}) {
  const printer = queueUri(queue);
  const groups = await cups(
    OP.printJob,
    queuePath(queue),
    [printer, USER, [TAG.name, 'job-name', title], [TAG.mime, 'document-format', 'application/pdf']],
    [
      [TAG.integer, 'copies', 1],
      [TAG.keyword, 'media', 'iso_a4_210x297mm'],
      [TAG.keyword, 'sides', 'one-sided'],
    ],
    pdf,
  );
  const jobId = groups.find((group) => group.attributes['job-id'])?.attributes['job-id'][0];
  if (!jobId) throw new Error('CUPS did not accept the job');

  const job = [printer, USER, [TAG.integer, 'job-id', jobId]];
  const end = Date.now() + patienceMs;
  let problem = null;
  while (Date.now() < end && !signal?.aborted) {
    await sleep(pollMs);
    let state;
    let now = null;
    try {
      const answer = await cups(OP.getJob, queuePath(queue), [...job, [TAG.keyword, 'requested-attributes', ['job-state']]]);
      state = answer.find((group) => group.attributes['job-state'])?.attributes['job-state'][0];
      if (state !== JOB_COMPLETED) now = (await listPrinters()).find((p) => p.queue === queue)?.problem ?? null;
    } catch (error) {
      log(`Job ${jobId}: ${error.message}`);
      continue;
    }
    if (state === JOB_COMPLETED) return;
    if (state === JOB_CANCELED || state === JOB_ABORTED) throw new PrintError(now ?? 'Der Drucker hat den Auftrag abgebrochen.');
    if (now !== problem) onProblem((problem = now));
  }
  await cups(OP.cancelJob, queuePath(queue), job).catch((error) => log(`Job ${jobId} could not be cancelled: ${error.message}`));
  if (signal?.aborted) throw new PrintError('Am Druck-PC abgebrochen.');
  throw new PrintError(problem ? `${problem}. Der Auftrag wurde abgebrochen.` : 'Der Drucker hat nicht reagiert. Der Auftrag wurde abgebrochen.');
}

/** An error text meant for the person at the front office. */
class PrintError extends Error {}

/** Prints and keeps the screen up to date. */
async function printShown({ queue, title, pdf }, onProblem = () => {}, options = {}) {
  const stop = new AbortController();
  const shown = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title, queue, state: 'PRINTING', message: null, at: new Date().toISOString() };
  Object.defineProperty(shown, 'cancel', { value: () => stop.abort() });
  status.jobs = [shown, ...status.jobs].slice(0, KEEP_JOBS);
  try {
    await printPdf(
      { queue, title, pdf },
      (problem) => {
        shown.message = problem;
        onProblem(problem);
      },
      { ...options, signal: stop.signal },
    );
    Object.assign(shown, { state: 'PRINTED', message: null });
  } catch (error) {
    if (!(error instanceof PrintError)) log(`${title}: ${error.message}`);
    const message = error instanceof PrintError ? error.message : 'Der Druckdienst auf dem Druck-PC antwortet nicht.';
    Object.assign(shown, { state: 'FAILED', message });
    throw new PrintError(message);
  }
}

/** One A4 page, made here, so the printer can be tested without internet. */
export function testPagePdf(printerName, now = new Date()) {
  const text = (value) => Buffer.from(value.replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&'), 'latin1').toString('latin1');
  const line = (size, y, value) => `BT /F1 ${size} Tf 60 ${y} Td (${text(value)}) Tj ET`;
  const page = [
    '0.5 w 0.5 G 20 20 555 802 re S 0 g',
    line(26, 740, 'Testseite'),
    line(12, 705, `Drucker: ${printerName}`),
    line(12, 685, `Gedruckt: ${now.toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'medium', timeStyle: 'medium' })}`),
    line(12, 665, 'Direkt vom Druck-PC, ohne die Website.'),
    line(10, 635, 'Der graue Rahmen muss auf allen vier Seiten ganz zu sehen sein.'),
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${page.length} >>\nstream\n${page}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(at).padStart(10, '0')} 00000 n \n`;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

// ─── Server ──────────────────────────────────────────────────────────────────

class ServerError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function ask(server, method, route, { key, body, timeoutMs = 15_000 } = {}) {
  const res = await fetch(`${server}/print/station/${route}`, {
    method,
    headers: {
      ...(key ? { Authorization: `Station ${key}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (res.ok) return text ? JSON.parse(text) : null;
  let message = `HTTP ${res.status}`;
  try {
    message = JSON.parse(text).message ?? message;
  } catch {
    // Not from our server, e.g. an nginx page: the status says enough.
  }
  throw new ServerError(res.status, message);
}

/** The key travels with every request, so only over HTTPS (except for tests on this computer). */
export function checkServer(address) {
  const url = new URL(address);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Die Adresse muss mit https:// beginnen.');
  return address.replace(/\/+$/, '');
}

/** Keeps trying: a result that does not arrive would look like a failed print. */
async function tell(config, jobId, body, forMs) {
  const end = Date.now() + forMs;
  for (let wait = 500; ; wait = Math.min(wait * 2, 10_000)) {
    try {
      await ask(config.server, 'POST', `jobs/${jobId}`, { key: config.key, body });
      return true;
    } catch (error) {
      // 410: given up in the meantime. Other 4xx will not get better either.
      if (error instanceof ServerError && error.status < 500 && error.status !== 429) return false;
      if (Date.now() + wait > end) return false;
    }
    await sleep(wait);
  }
}

export async function handleJob(config, job, options) {
  // Only with the server's OK: if it has given up by now, nothing must come out of the printer.
  if (!(await tell(config, job.id, { status: 'PRINTING' }, 15_000))) return log(`Job ${job.id}: no longer wanted`);
  let result = { status: 'PRINTED' };
  try {
    await printShown(
      { queue: job.queue, title: job.title, pdf: Buffer.from(job.pdf, 'base64') },
      (problem) => void tell(config, job.id, { status: 'PRINTING', ...(problem ? { message: problem } : {}) }, 5_000),
      options,
    );
  } catch (error) {
    log(`Job ${job.id}: ${error.message}`);
    result = { status: 'FAILED', message: error.message };
  }
  await tell(config, job.id, result, 10 * 60_000);
  log(`Job ${job.id} on ${job.queue}: ${result.status}`);
}

function showPrinters(printers) {
  status.printers = printers.map(({ queue, name, model, problem }) => ({
    queue,
    name: websiteNames.get(queue) ?? name,
    model: model ?? null,
    problem: problem ?? null,
  }));
}

/** Tells the server about the printers when something changed, and every 5 minutes anyway. */
async function reportPrintersForever(config) {
  let last = '';
  let lastAt = 0;
  for (;;) {
    let printers = [];
    try {
      printers = await listPrinters();
      status.cupsProblem = null;
    } catch (error) {
      status.cupsProblem = 'Der Druckdienst antwortet nicht.';
      log(`Printers: ${error.message}`);
    }
    showPrinters(printers);
    status.noDriver = (await readFile(NO_DRIVER_FILE, 'utf8').catch(() => '')).split('\n').filter(Boolean);
    // The key is part of it: after pairing again the server knows nothing yet.
    const { key } = config;
    const now = `${key} ${JSON.stringify(printers)}`;
    // Without a connection it also shows soon that there is one again: asking for a job takes long.
    const waiting = ['CONNECTING', 'OFFLINE'].includes(status.connection);
    if (key && !status.cupsProblem && (now !== last || waiting || Date.now() - lastAt > 5 * 60_000)) {
      try {
        const known = await ask(config.server, 'PUT', 'printers', { key, body: { version: VERSION, printers } });
        if (key === config.key) Object.assign(status, { connection: 'ONLINE', message: null });
        if (now !== last) log(`Printers: ${printers.map((p) => `${p.queue}${p.problem ? ` (${p.problem})` : ''}`).join(', ') || 'none'}`);
        last = now;
        lastAt = Date.now();
        for (const { queue, name } of known?.printers ?? []) websiteNames.set(queue, name);
        showPrinters(printers);
      } catch (error) {
        if (!waiting) log(`Printers: ${error.message}`);
      }
    }
    await sleep(10_000);
  }
}

// ─── Pairing ─────────────────────────────────────────────────────────────────

/** Exchanges the code for the key of this computer and stores it. */
async function pair(config, address, code) {
  const server = checkServer(address);
  const { key, name } = await ask(server, 'POST', 'pair', { body: { code, version: VERSION } });
  await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await writeFile(CONFIG_FILE, JSON.stringify({ server, key, name }), { mode: 0o600 });
  Object.assign(config, { server, key, name });
  Object.assign(status, { connection: 'CONNECTING', message: null, name });
  log(`Gekoppelt als «${name}».`);
}

/**
 * With the file from the USB stick. No internet yet, or a website from before the print computers:
 * keeps the file and tries again. Only 410 means that the code is used up or too old.
 */
export async function pairFromFile(config) {
  let file;
  status.connectsItself = false;
  try {
    // Windows may have put a byte order mark in front.
    file = JSON.parse((await readFile(CONNECTION_FILE, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      status.message = 'Die Verbindungsdatei vom Stick ist nicht lesbar. Bitte einen Code eingeben.';
      await rm(CONNECTION_FILE, { force: true });
    }
    return;
  }
  try {
    await pair(config, file.server ?? DEFAULT_SERVER, String(file.code ?? ''));
    await rm(CONNECTION_FILE, { force: true });
  } catch (error) {
    log(`Pairing: ${error.message}`);
    if (error instanceof ServerError && error.status === 410) {
      status.message = error.message;
      await rm(CONNECTION_FILE, { force: true });
      return;
    }
    status.connectsItself = true;
    status.message =
      error instanceof ServerError
        ? 'prizebern.com ist noch nicht bereit für diesen Druck-PC. Er verbindet sich von selbst, sobald es so weit ist.'
        : 'Noch keine Verbindung zu prizebern.com. Ist das Netzwerkkabel eingesteckt? Der Druck-PC verbindet sich dann von selbst.';
  }
}

let wakeUp = () => {};
const nap = (ms) => Promise.race([sleep(ms), new Promise((resolve) => (wakeUp = resolve))]);

// ─── The screen of this computer ─────────────────────────────────────────────

/** Things only root may do: control.sh waits for these files. */
const request = (what) => writeFile(path.join(DATA_DIR, `request-${what}`), '');

function screenActions(config) {
  return {
    async pair({ code }) {
      if (typeof code !== 'string' || !code.trim() || code.length > 40) throw new Error('Bitte den Code von der Website eingeben.');
      try {
        await pair(config, config.server ?? DEFAULT_SERVER, code);
      } catch (error) {
        throw error instanceof ServerError && [410, 429].includes(error.status) ? error : new Error('Keine Verbindung zu prizebern.com.');
      }
      await rm(CONNECTION_FILE, { force: true });
      wakeUp();
    },
    async testPage({ queue }) {
      const printer = status.printers.find((p) => p.queue === queue);
      if (!printer) throw new Error('Diesen Drucker gibt es nicht mehr.');
      // Not awaited: the list on the screen shows how it goes.
      printShown({ queue, title: 'Testseite', pdf: testPagePdf(printer.name) }).catch(() => {});
    },
    async cancel({ id }) {
      status.jobs.find((job) => job.id === id && job.state === 'PRINTING')?.cancel();
    },
    findPrinters: () => request('printers'),
    reboot: () => request('reboot'),
    powerOff: () => request('poweroff'),
  };
}

/** Printing must go on even if the screen does not work. */
async function showScreen(config) {
  try {
    const { startScreen } = await import('./screen.mjs');
    const address = () =>
      Object.values(os.networkInterfaces())
        .flat()
        .find((net) => net && !net.internal && net.family === 'IPv4')?.address ?? null;
    await startScreen({ port: SCREEN_PORT, status: () => ({ ...status, address: address() }), actions: screenActions(config) });
  } catch (error) {
    log(`Screen: ${error.message}`);
  }
}

// ─── For good ────────────────────────────────────────────────────────────────

export async function run(config) {
  log(`Print computer ${VERSION} for ${config.server ?? DEFAULT_SERVER}`);
  status.name = config.name ?? null;
  void reportPrintersForever(config);
  let wait = 1_000;
  let pairWait = 10_000;
  let connected = false;
  for (;;) {
    if (!config.key) {
      status.connection = 'UNPAIRED';
      await pairFromFile(config);
      if (!config.key) await nap(pairWait);
      pairWait = Math.min(pairWait + 10_000, 60_000);
      continue;
    }
    const { key } = config;
    try {
      const { job } = await ask(config.server, 'GET', 'next', { key, timeoutMs: 40_000 });
      if (!connected) log('Connected');
      connected = true;
      wait = 1_000;
      Object.assign(status, { connection: 'ONLINE', message: null });
      // Not awaited: a printer without paper must not hold up the others.
      if (job) void handleJob({ ...config, key }, job);
    } catch (error) {
      if (connected || wait === 1_000) log(`No connection: ${error.message}`);
      connected = false;
      // Paired again in the meantime: the answer was for the old key.
      if (key !== config.key) continue;
      // 401: removed on the website. Ask rarely, in case it is only a mistake.
      const removed = error instanceof ServerError && error.status === 401;
      status.connection = removed ? 'REMOVED' : 'OFFLINE';
      await nap(removed ? 60_000 : wait);
      wait = Math.min(wait * 2, 15_000);
    }
  }
}

async function storedConfig() {
  try {
    const config = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
    return { ...config, server: checkServer(config.server) };
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, address, code] = process.argv.slice(2);
  try {
    if (command === 'pair') {
      await pair({}, address, code);
    } else {
      const config = await storedConfig();
      await showScreen(config);
      await run(config);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
