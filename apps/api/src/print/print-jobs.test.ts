import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { PrintHub } from './print-hub';
import { PrintJobsService } from './print-jobs.service';
import { PrintStationsService } from './print-stations.service';
import { newPairingCode, pairingCodeHash } from './print-secrets';
import { renderTestPagePdf } from './test-page-pdf';

type Row = Record<string, unknown>;

/** Just enough of Prisma's `where` for these services. */
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, want]) => {
    const value = row[key];
    if (want instanceof Date || want === null || typeof want !== 'object') return want === undefined || value === want;
    const w = want as Row;
    if ('in' in w) return (w.in as unknown[]).includes(value);
    if ('lt' in w) return (value as Date) < (w.lt as Date);
    return matches(value as Row, w);
  });
}

function setup() {
  const printer = { id: 'p1', stationId: 's1', queue: 'HP', name: 'Rezeption', enabled: true, present: true };
  const jobs: Row[] = [];
  const change = (row: Row, data: Row) => Object.assign(row, data, { updatedAt: new Date() });
  const prisma = {
    printPrinter: { findUnique: async ({ where }: { where: Row }) => (matches(printer, where) ? printer : null) },
    printJob: {
      create: async ({ data }: { data: Row }) => {
        const row = { id: `j${jobs.length + 1}`, status: 'PREPARING', message: null, createdAt: new Date(), updatedAt: new Date(), finishedAt: null, printer, ...data };
        jobs.push(row);
        return row;
      },
      update: async ({ where, data }: { where: Row; data: Row }) => change(jobs.find((j) => matches(j, where))!, data),
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        const hit = jobs.filter((j) => matches(j, where));
        hit.forEach((j) => change(j, data));
        return { count: hit.length };
      },
      findUnique: async ({ where }: { where: Row }) => jobs.find((j) => matches(j, where)) ?? null,
      findMany: async ({ where }: { where: Row }) => jobs.filter((j) => matches(j, where)),
    },
  };
  const hub = new PrintHub();
  hub.seen('s1');
  const cards = { pdf: async () => ({ body: Buffer.from('%PDF-card') }) };
  const target = { state: 'ON', printerId: 'p1' as string | null };
  const service = new PrintJobsService(prisma as never, hub, cards as never, { automaticTarget: async () => target } as never);
  return { service, hub, jobs, printer, cards, target };
}

const here = () => new AbortController().signal;

describe('print jobs', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => (t = setup()));

  it('reach the waiting print computer at once', async () => {
    const waiting = t.service.next('s1', 5_000, here());
    const started = Date.now();
    const job = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    const got = await waiting;
    assert.ok(Date.now() - started < 500);
    assert.equal(got?.id, job.id);
    assert.equal(got?.queue, 'HP');
    assert.equal(got?.title, 'Meldeschein');
    assert.equal(Buffer.from(got!.pdf, 'base64').toString(), '%PDF-card');
    assert.equal(t.hub.document(job.id), undefined);
  });

  it('are handed out only once, also to two requests at the same time', async () => {
    await t.service.printRegistrationCard('p1', '175000001', 'u1');
    const got = await Promise.all([t.service.next('s1', 20, here()), t.service.next('s1', 20, here())]);
    assert.equal(got.filter(Boolean).length, 1);
    assert.equal(await t.service.next('s1', 20, here()), null);
  });

  it('go only to their own print computer', async () => {
    const { id } = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    assert.equal(await t.service.next('other', 20, here()), null);
    await t.service.next('s1', 20, here());
    await assert.rejects(t.service.report('other', id, 'PRINTING'), /nicht mehr gültig/);
    await t.service.report('other', id, 'FAILED', 'x');
    assert.equal(t.jobs[0].status, 'SENT');
  });

  it('stay in the queue when the print computer hangs up before', async () => {
    const gone = new AbortController();
    const waiting = t.service.next('s1', 5_000, gone.signal);
    gone.abort();
    assert.equal(await waiting, null);
    await t.service.printRegistrationCard('p1', '175000001', 'u1');
    assert.equal(t.jobs[0].status, 'QUEUED');
  });

  it('follow the printer until it is done', async () => {
    const { id } = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    await t.service.next('s1', 20, here());
    await t.service.report('s1', id, 'PRINTING');
    await t.service.report('s1', id, 'PRINTING', 'Papier leer');
    assert.equal((await t.service.get(id, { id: 'u1', role: 'RECEPTION' })).message, 'Papier leer');
    await t.service.report('s1', id, 'PRINTED');
    const done = await t.service.get(id, { id: 'u1', role: 'RECEPTION' });
    assert.equal(done.status, 'PRINTED');
    assert.equal(done.message, null);
    assert.ok(done.finishedAt);
  });

  it('given up by the server are not printed later', async () => {
    const { id } = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    await t.service.next('s1', 20, here());
    await t.service.giveUpStuckJobs(Date.now() + 20_000);
    assert.equal(t.jobs[0].status, 'SENT');
    await t.service.giveUpStuckJobs(Date.now() + 31_000);
    assert.equal(t.jobs[0].status, 'FAILED');
    await assert.rejects(t.service.report('s1', id, 'PRINTING'), /nicht mehr gültig/);
  });

  it('count as printed when the good news comes late', async () => {
    const { id } = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    await t.service.next('s1', 20, here());
    await t.service.report('s1', id, 'PRINTING');
    await t.service.giveUpStuckJobs(Date.now() + 7 * 60_000);
    assert.equal(t.jobs[0].status, 'FAILED');
    await t.service.report('s1', id, 'PRINTED');
    assert.equal(t.jobs[0].status, 'PRINTED');
  });

  it('not picked up for 5 minutes are dropped together with the document', async () => {
    const { id } = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    await t.service.giveUpStuckJobs(Date.now() + 5 * 60_000 + 1_000);
    assert.equal(t.jobs[0].status, 'FAILED');
    assert.equal(t.hub.document(id), undefined);
  });

  it('are refused at once when nothing could print them', async () => {
    t.hub.forget('s1');
    await assert.rejects(t.service.printRegistrationCard('p1', '175000001', 'u1'), /offline/);
    t.hub.seen('s1');
    t.printer.present = false;
    await assert.rejects(t.service.printRegistrationCard('p1', '175000001', 'u1'), /findet «Rezeption» nicht/);
    t.printer.enabled = false;
    await assert.rejects(t.service.printRegistrationCard('p1', '175000001', 'u1'), /gibt es nicht mehr/);
    assert.equal(t.jobs.length, 0);
  });

  it('fail with the reason when the document cannot be made', async () => {
    t.cards.pdf = async () => Promise.reject(new Error('EMMA antwortet nicht'));
    await assert.rejects(t.service.printRegistrationCard('p1', '175000001', 'u1'), /EMMA antwortet nicht/);
    assert.equal(t.jobs[0].status, 'FAILED');
    assert.equal(t.jobs[0].message, 'EMMA antwortet nicht');
  });

  it('are shown only to the person who printed, and to admins', async () => {
    const { id } = await t.service.printRegistrationCard('p1', '175000001', 'u1');
    await assert.rejects(t.service.get(id, { id: 'u2', role: 'RECEPTION' }), /gibt es nicht/);
    assert.equal((await t.service.get(id, { id: 'u2', role: 'ADMIN' })).id, id);
  });
});

describe('documents the server prints by itself', () => {
  const sheet = async () => Buffer.from('%PDF-sheet');

  it('go to the printer an admin chose', async () => {
    const t = setup();
    const job = await t.service.printAutomatically('SHIFT_HANDOVER', 'u1', sheet);
    assert.equal(job?.kind, 'SHIFT_HANDOVER');
    const got = await t.service.next('s1', 20, here());
    assert.equal(got?.title, 'Übergabeblatt');
    assert.equal(Buffer.from(got!.pdf, 'base64').toString(), '%PDF-sheet');
  });

  it('are not made at all when nobody wants them printed', async () => {
    const t = setup();
    Object.assign(t.target, { state: 'OFF', printerId: null });
    const job = await t.service.printAutomatically('SHIFT_HANDOVER', 'u1', async () => assert.fail('must not render'));
    assert.equal(job, null);
    assert.equal(t.jobs.length, 0);
  });

  it('say why nothing was printed', async () => {
    const t = setup();
    const problem = () => t.service.printAutomatically('SHIFT_HANDOVER', 'u1', sheet).then(() => null, (error) => error.problem);
    t.printer.present = false;
    assert.equal(await problem(), 'PRINTER_MISSING');
    t.hub.forget('s1');
    assert.equal(await problem(), 'PC_OFFLINE');
    Object.assign(t.target, { state: 'UNCHOSEN', printerId: null });
    assert.equal(await problem(), 'NO_PRINTER_CHOSEN');
  });

  it('use the only printer until an admin decides', async () => {
    let choice: { printerId: string | null } | null = null;
    let printers = [{ id: 'p1' }];
    const prisma = { printAutomatic: { findUnique: async () => choice }, printPrinter: { findMany: async () => printers } };
    const stations = new PrintStationsService(prisma as never, new PrintHub());
    const target = async () => {
      const { state, printerId } = await stations.automaticTarget('SHIFT_HANDOVER');
      return [state, printerId];
    };
    assert.deepEqual(await target(), ['ON', 'p1']);
    printers = [{ id: 'p1' }, { id: 'p2' }];
    assert.deepEqual(await target(), ['UNCHOSEN', null]);
    choice = { printerId: 'p2' };
    assert.deepEqual(await target(), ['ON', 'p2']);
    // The chosen printer was switched off: ask again instead of printing somewhere else.
    printers = [{ id: 'p1' }];
    assert.deepEqual(await target(), ['UNCHOSEN', null]);
    choice = { printerId: null };
    assert.deepEqual(await target(), ['OFF', null]);
    choice = null;
    printers = [];
    assert.deepEqual(await target(), ['OFF', null]);
  });
});

describe('print computer pairing and test page', () => {
  it('accepts the code however it is typed', () => {
    const code = newPairingCode();
    assert.match(code, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    assert.equal(pairingCodeHash(code), pairingCodeHash(` ${code.toLowerCase().replace('-', ' ')} `));
    assert.notEqual(pairingCodeHash(code), pairingCodeHash(newPairingCode()));
  });

  it('gives the USB stick a longer code that lasts two weeks', async () => {
    const saved: Row[] = [];
    const prisma = { printStation: { updateMany: async ({ data }: { data: Row }) => ({ count: saved.push(data) }) } };
    const stations = new PrintStationsService(prisma as never, new PrintHub());
    const typed = await stations.newCode('s1');
    const stick = await stations.newCode('s1', true);
    const days = (iso: string) => (new Date(iso).getTime() - Date.now()) / 86_400_000;
    assert.equal(typed.code.length, 9);
    assert.ok(days(typed.expiresAt) < 0.011);
    assert.match(stick.code, /^([A-HJKMNP-Z2-9]{4}-){5}[A-HJKMNP-Z2-9]{4}$/);
    assert.ok(days(stick.expiresAt) > 13.9 && days(stick.expiresAt) <= 14);
    assert.equal(saved[1].pairingCodeHash, pairingCodeHash(stick.code));
  });

  it('tells the print computer the names from the website', async () => {
    const upserts: unknown[] = [];
    const prisma = {
      $transaction: async (all: unknown[]) => all,
      printStation: { updateMany: () => null },
      printPrinter: {
        updateMany: () => null,
        upsert: (query: unknown) => upserts.push(query),
        findMany: async () => [{ queue: 'HP', name: 'Rezeption links' }],
      },
    };
    const stations = new PrintStationsService(prisma as never, new PrintHub());
    assert.deepEqual(await stations.reportPrinters('s1', [{ queue: 'HP' }], '1.1.0'), { printers: [{ queue: 'HP', name: 'Rezeption links' }] });
    assert.equal(upserts.length, 1);
  });

  it('counts as offline 40 seconds after the last sign of life', () => {
    const hub = new PrintHub();
    hub.seen('s', 0);
    assert.equal(hub.isOnline('s', 39_000), true);
    assert.equal(hub.isOnline('s', 41_000), false);
  });

  it('makes a one-page test page', async () => {
    const pdf = await renderTestPagePdf('Drucker Büro');
    assert.equal(pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length, 1);
  });
});
