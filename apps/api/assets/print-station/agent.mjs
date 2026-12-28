#!/usr/bin/env node
/**
 * PrizeBern print computer. Asks prizebern.com for print jobs and gives them to the
 * printers of this computer (CUPS). Needs only Node 18 or newer, no packages.
 *
 *   node agent.mjs pair <https://prizebern.com/api/v1> <code>   once, stores the key
 *   node agent.mjs                                              runs for good (systemd)
 *
 * Documents stay in memory here. A job is printed at most once: after a lost connection
 * or a crash it fails, and somebody presses "print" again.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const VERSION = '1.0.0';

const DATA_DIR = process.env.PRINT_STATION_DIR || '/var/lib/prizebern-print';
const CONFIG_FILE = path.join(DATA_DIR, 'station.json');
const CUPS_URL = process.env.CUPS_URL || 'http://localhost:631';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (text) => console.log(text);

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
export async function printPdf({ queue, title, pdf }, onProblem, { patienceMs = 5 * 60_000, pollMs = 700 } = {}) {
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
  while (Date.now() < end) {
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
  throw new PrintError(problem ? `${problem}. Der Auftrag wurde abgebrochen.` : 'Der Drucker hat nicht reagiert. Der Auftrag wurde abgebrochen.');
}

/** An error text meant for the person at the front office. */
class PrintError extends Error {}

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
    await printPdf(
      { queue: job.queue, title: job.title, pdf: Buffer.from(job.pdf, 'base64') },
      (problem) => void tell(config, job.id, { status: 'PRINTING', ...(problem ? { message: problem } : {}) }, 5_000),
      options,
    );
  } catch (error) {
    log(`Job ${job.id}: ${error.message}`);
    result = { status: 'FAILED', message: error instanceof PrintError ? error.message : 'Der Druckdienst auf dem Druck-PC antwortet nicht.' };
  }
  await tell(config, job.id, result, 10 * 60_000);
  log(`Job ${job.id} on ${job.queue}: ${result.status}`);
}

/** Tells the server about the printers when something changed, and every 5 minutes anyway. */
async function reportPrintersForever(config) {
  let last = '';
  let lastAt = 0;
  for (;;) {
    try {
      const printers = await listPrinters();
      const now = JSON.stringify(printers);
      if (now !== last || Date.now() - lastAt > 5 * 60_000) {
        await ask(config.server, 'PUT', 'printers', { key: config.key, body: { version: VERSION, printers } });
        if (now !== last) log(`Printers: ${printers.map((p) => `${p.queue}${p.problem ? ` (${p.problem})` : ''}`).join(', ') || 'none'}`);
        last = now;
        lastAt = Date.now();
      }
    } catch (error) {
      log(`Printers: ${error.message}`);
    }
    await sleep(10_000);
  }
}

export async function run(config) {
  log(`Print computer ${VERSION} for ${config.server}`);
  void reportPrintersForever(config);
  let wait = 1_000;
  let connected = false;
  for (;;) {
    try {
      const { job } = await ask(config.server, 'GET', 'next', { key: config.key, timeoutMs: 40_000 });
      if (!connected) log('Connected');
      connected = true;
      wait = 1_000;
      // Not awaited: a printer without paper must not hold up the others.
      if (job) void handleJob(config, job);
    } catch (error) {
      if (connected || wait === 1_000) log(`No connection: ${error.message}`);
      connected = false;
      // 401: removed on the website. Ask rarely, in case it is only a mistake.
      await sleep(error instanceof ServerError && error.status === 401 ? 60_000 : wait);
      wait = Math.min(wait * 2, 15_000);
    }
  }
}

async function pair(address, code) {
  const server = checkServer(address);
  const { key, name } = await ask(server, 'POST', 'pair', { body: { code, version: VERSION } });
  await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  await writeFile(CONFIG_FILE, JSON.stringify({ server, key }), { mode: 0o600 });
  log(`Gekoppelt als «${name}».`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, address, code] = process.argv.slice(2);
  try {
    if (command === 'pair') {
      await pair(address, code);
    } else {
      const config = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
      await run({ ...config, server: checkServer(config.server) });
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
