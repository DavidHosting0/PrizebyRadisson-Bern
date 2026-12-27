import assert from 'node:assert/strict';
import http from 'node:http';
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
let decodeIpp, listPrinters, problemOf, handleJob, checkServer;
let config;

before(async () => {
  process.env.CUPS_URL = await listen(cups);
  config = { server: await listen(site), key: 'k'.repeat(43) };
  ({ decodeIpp, listPrinters, problemOf, handleJob, checkServer } = await import('./agent.mjs'));
});
after(() => {
  cups.close();
  site.close();
});
beforeEach(() => {
  printed = [];
  cancelled = [];
  jobStates = [5, 9];
  reports = [];
  accept = true;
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
});
