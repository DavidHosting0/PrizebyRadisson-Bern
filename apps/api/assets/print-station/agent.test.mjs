import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';

/** Stands in for CUPS and for prizebern.com; records what it is asked. */
const printers = [
  { name: 'HP_LaserJet', info: 'HP LaserJet', state: 3, reasons: ['none'] },
  { name: 'Brother', info: '', state: 3, reasons: ['media-empty-error', 'toner-low-warning'] },
];
let printed;
let cancelled;
let jobStates;
let reports;
let accept;

const attr = (tag, name, value) => {
  const v = typeof value === 'number' ? Buffer.alloc(4) : Buffer.from(value);
  if (typeof value === 'number') v.writeInt32BE(value);
  const n = Buffer.from(name);
  const size = (b) => Buffer.from([b.length >> 8, b.length & 255]);
  return Buffer.concat([Buffer.from([tag]), size(n), n, size(v), v]);
};
const reply = (...groups) => Buffer.concat([Buffer.from([2, 0, 0, 0, 0, 0, 0, 1]), Buffer.from([1]), attr(0x47, 'attributes-charset', 'utf-8'), ...groups, Buffer.from([3])]);

const cups = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const operation = body.readUInt16BE(2);
    let out;
    if (operation === 0x4002) {
      out = reply(
        ...printers.flatMap((p) => [
          Buffer.from([4]),
          attr(0x42, 'printer-name', p.name),
          attr(0x41, 'printer-info', p.info),
          attr(0x23, 'printer-state', p.state),
          ...p.reasons.map((r, i) => attr(0x44, i ? '' : 'printer-state-reasons', r)),
        ]),
      );
    } else if (operation === 0x0002) {
      printed.push({ url: req.url, request: decodeIpp(body), raw: body });
      out = reply(Buffer.from([2]), attr(0x21, 'job-id', 41 + printed.length), attr(0x23, 'job-state', 5));
    } else if (operation === 0x0009) {
      out = reply(Buffer.from([2]), attr(0x23, 'job-state', jobStates.length > 1 ? jobStates.shift() : jobStates[0]));
    } else {
      cancelled.push(decodeIpp(body).groups[0].attributes['job-id'][0]);
      out = reply();
    }
    res.writeHead(200, { 'Content-Type': 'application/ipp' }).end(out);
  });
});

const site = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    reports.push({ route: `${req.method} ${req.url}`, auth: req.headers.authorization, ...JSON.parse(body || '{}') });
    if (accept) res.writeHead(204).end();
    else res.writeHead(410, { 'Content-Type': 'application/json' }).end('{"message":"nicht mehr gültig"}');
  });
});

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
let decodeIpp, listPrinters, problemOf, handleJob, checkServer, status, testPagePdf, pairFromFile;
let folder;
let config;

before(async () => {
  process.env.CUPS_URL = await listen(cups);
  config = { server: await listen(site), key: 'k'.repeat(43) };
  folder = await mkdtemp(path.join(os.tmpdir(), 'print-station-'));
  process.env.PRINT_STATION_DIR = folder;
  ({ decodeIpp, listPrinters, problemOf, handleJob, checkServer, status, testPagePdf, pairFromFile } = await import('./agent.mjs'));
});
after(async () => {
  await rm(folder, { recursive: true, force: true });
  cups.close();
  site.close();
});
beforeEach(() => {
  printed = [];
  cancelled = [];
  jobStates = [5, 9];
  reports = [];
  accept = true;
  status.jobs = [];
});

const PDF = Buffer.from('%PDF-1.7 \x00\x03\xff test', 'latin1');
const JOB = { id: 'job1', queue: 'HP_LaserJet', title: 'Meldeschein', pdf: PDF.toString('base64') };
const FAST = { pollMs: 5 };
const jobReports = () => reports.map(({ status, message }) => (message ? `${status}: ${message}` : status));

describe('print computer', () => {
  it('lists the printers with what is wrong', async () => {
    assert.deepEqual(await listPrinters(), [
      { queue: 'HP_LaserJet', name: 'HP LaserJet' },
      { queue: 'Brother', name: 'Brother', problem: 'Papier leer' },
    ]);
    assert.equal(problemOf(['toner-low-warning']), null);
    assert.equal(problemOf(['none'], 5), 'Drucker angehalten');
    assert.equal(problemOf(['paused', 'media-jam-error'], 5), 'Papierstau');
  });

  it('prints the document unchanged, A4, one copy, on the chosen printer', async () => {
    await handleJob(config, JOB, FAST);
    assert.equal(printed.length, 1);
    assert.equal(printed[0].url, '/printers/HP_LaserJet');
    const [operation, job] = printed[0].request.groups.map((g) => g.attributes);
    assert.deepEqual(operation['job-name'], ['Meldeschein']);
    assert.deepEqual(operation['document-format'], ['application/pdf']);
    assert.deepEqual(job, { copies: [1], media: ['iso_a4_210x297mm'], sides: ['one-sided'] });
    assert.deepEqual(printed[0].raw.subarray(-PDF.length), PDF);
    assert.deepEqual(jobReports(), ['PRINTING', 'PRINTED']);
    assert.equal(reports[0].route, 'POST /print/station/jobs/job1');
    assert.equal(reports[0].auth, `Station ${config.key}`);
  });

  it('prints nothing when the server no longer wants the job', async () => {
    accept = false;
    await handleJob(config, JOB, FAST);
    assert.equal(printed.length, 0);
    assert.deepEqual(jobReports(), ['PRINTING']);
  });

  it('says what the printer waits for, and cancels the job when nobody helps', async () => {
    jobStates = [5];
    await handleJob(config, { ...JOB, queue: 'Brother' }, { ...FAST, patienceMs: 150 });
    assert.deepEqual(jobReports(), ['PRINTING', 'PRINTING: Papier leer', 'FAILED: Papier leer. Der Auftrag wurde abgebrochen.']);
    assert.deepEqual(cancelled, [42]);
  });

  it('reports a job the printer gave up', async () => {
    jobStates = [5, 8];
    await handleJob(config, JOB, FAST);
    assert.deepEqual(jobReports(), ['PRINTING', 'FAILED: Der Drucker hat den Auftrag abgebrochen.']);
  });

  it('sends its key only over HTTPS', () => {
    assert.equal(checkServer('https://prizebern.com/api/v1/'), 'https://prizebern.com/api/v1');
    assert.throws(() => checkServer('http://prizebern.com/api/v1'), /https/);
    assert.throws(() => checkServer('http://localhost.example.com/api/v1'), /https/);
  });

  it('shows on its screen what it prints, and stops when somebody presses cancel', async () => {
    jobStates = [5];
    const printing = handleJob(config, JOB, FAST);
    while (!printed.length) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(status.jobs[0].state, 'PRINTING');
    status.jobs[0].cancel();
    await printing;
    assert.deepEqual(cancelled, [42]);
    assert.deepEqual(jobReports(), ['PRINTING', 'FAILED: Am Druck-PC abgebrochen.']);
    const { title, queue, state, message } = status.jobs[0];
    assert.deepEqual({ title, queue, state, message }, { title: 'Meldeschein', queue: 'HP_LaserJet', state: 'FAILED', message: 'Am Druck-PC abgebrochen.' });
    assert.ok(!JSON.stringify(status.jobs).includes('pdf'));
  });

  it('makes its own test page', () => {
    const pdf = testPagePdf('Büro (links) Łódź').toString('latin1');
    assert.match(pdf, /^%PDF-1\.4/);
    assert.ok(pdf.includes('(Drucker: Büro \\(links\\) ?ód?) Tj'));
    // Every entry of the table of contents points to its object.
    const table = pdf.slice(pdf.lastIndexOf('xref\n0 ')).match(/\d{10} 00000 n/g);
    table.forEach((entry, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, Number(entry.slice(0, 10)))));
    assert.equal(Number(/startxref\n(\d+)/.exec(pdf)[1]), pdf.lastIndexOf('xref\n0 '));
  });

  it('pairs itself with the file from the USB stick, once', async () => {
    let answer = [502, 'Bad gateway'];
    const website = http.createServer((req, res) => res.writeHead(answer[0]).end(answer[1]));
    const server = await listen(website);
    const file = path.join(folder, 'verbindung.json');
    await writeFile(file, `\uFEFF${JSON.stringify({ server, code: 'ABCD-EFGH' })}`);
    const own = {};
    // The website is away for a moment: keep the file and try again later.
    await pairFromFile(own);
    assert.equal(own.key, undefined);
    assert.ok(await readFile(file));
    // A website that does not know print computers yet: the same.
    answer = [404, '{"message":"Cannot POST /api/v1/print/station/pair"}'];
    await pairFromFile(own);
    assert.equal(own.key, undefined);
    assert.match(status.message, /noch nicht bereit/);
    assert.equal(status.connectsItself, true);
    assert.ok(await readFile(file));
    answer = [200, JSON.stringify({ key: 'neu', name: 'Rezeption' })];
    await pairFromFile(own);
    assert.deepEqual(own, { server, key: 'neu', name: 'Rezeption' });
    assert.deepEqual(JSON.parse(await readFile(path.join(folder, 'station.json'), 'utf8')), { server, key: 'neu', name: 'Rezeption' });
    await assert.rejects(readFile(file), /ENOENT/);
    assert.equal(status.name, 'Rezeption');
    // Used up or too old: say so, and do not try it again.
    await writeFile(file, JSON.stringify({ server, code: 'ABCD-EFGH' }));
    answer = [410, '{"message":"Der Code ist falsch oder abgelaufen."}'];
    await pairFromFile({});
    assert.equal(status.message, 'Der Code ist falsch oder abgelaufen.');
    assert.equal(status.connectsItself, false);
    await assert.rejects(readFile(file), /ENOENT/);
    website.closeAllConnections();
    website.close();
  });
});

describe('screen of the print computer', () => {
  let server;
  let address;
  const done = [];
  before(async () => {
    const { startScreen } = await import('./screen.mjs');
    const actions = {
      reboot: async () => done.push('reboot'),
      pair: async ({ code }) => {
        throw new Error(`Falsch: ${code}`);
      },
    };
    server = await startScreen({ port: 0, status: () => ({ connection: 'ONLINE' }), actions });
    address = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  const post = (name, headers = { 'Content-Type': 'application/json' }) => fetch(`${address}/do/${name}`, { method: 'POST', headers, body: '{"code":"x"}' });

  it('serves the page and the status', async () => {
    assert.match(await (await fetch(address)).text(), /<title>Druck-PC<\/title>/);
    assert.deepEqual(await (await fetch(`${address}/status`)).json(), { connection: 'ONLINE' });
    assert.equal(server.address().address, '127.0.0.1');
  });

  it('does what it is told and says what went wrong', async () => {
    assert.equal((await post('reboot')).status, 200);
    assert.deepEqual(done, ['reboot']);
    const wrong = await post('pair');
    assert.equal(wrong.status, 400);
    assert.deepEqual(await wrong.json(), { message: 'Falsch: x' });
    assert.equal((await post('constructor')).status, 404);
  });

  it('refuses other websites', async () => {
    assert.equal((await post('reboot', { 'Content-Type': 'text/plain' })).status, 415);
    const { port } = server.address();
    const code = await new Promise((resolve) => http.get({ port, host: '127.0.0.1', path: '/status', headers: { Host: 'evil.example' } }, (res) => resolve(res.statusCode)));
    assert.equal(code, 403);
    assert.deepEqual(done, ['reboot']);
  });
});
