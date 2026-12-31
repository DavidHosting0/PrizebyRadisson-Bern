/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-actions.test.ts
 * (from apps/api). The queue against a made-up Puzzel and a database in memory:
 * what is stored when the database, Puzzel or the API fails around a send.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PuzzelActionsService } from './puzzel-actions.service';
import { PuzzelHttpError } from './puzzel-http-client';
import type { PuzzelDraft } from './puzzel-write-parse';

type Row = Record<string, any>;
type Mail = { emailId: string; direction: 'inbound' | 'outbound' };
const ASKED: Mail = { emailId: '700', direction: 'inbound' };
const SENT: Mail = { emailId: '9001', direction: 'outbound' };
const DRAFT: PuzzelDraft = { sendUrl: '/emails/9001', attachFormUrl: null, attachUrl: null, pairs: [['to[]', 'guest@example.com']], to: ['guest@example.com'], cc: [], bcc: [] };
const DB_AWAY = new Error("Can't reach database server");

type Setup = {
  /** The status Puzzel shows. */
  status?: string;
  /** Who has the ticket in Puzzel: '5' is our account, '' is nobody. */
  user?: string;
  /** The page does not name who has it. */
  unlisted?: boolean;
  /** Instead of Puzzel assigning the ticket; with an answer of true it does that too. */
  take?: (puzzel: { status: string }) => boolean | void;
  /** How many reads of the page still show the ticket as before it was taken. */
  shownLate?: number;
  /** Puzzel offers no reply although the ticket is ours. */
  noReply?: boolean;
  /** The mails Puzzel shows, by how often the timeline was read after the send (0: before it). */
  timeline?: (readsAfterSend: number) => Mail[];
  send?: () => void;
  /** Throws for the calls to the database that fail. */
  db?: (call: string, data: Row) => void;
  loadMails?: () => void;
  /** The database stores the click, but its answer does not come back. */
  answerLost?: boolean;
};

const hits = (row: Row, where: Row): boolean =>
  Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return v.some((w: Row) => hits(row, w));
    if (!v || typeof v !== 'object') return row[k] === v;
    if ('lt' in v) return row[k] < v.lt;
    if ('path' in v) return row[k]?.[v.path[0]] === v.equals;
    if ('in' in v) return v.in.includes(row[k]);
    return 'not' in v ? row[k] !== v.not : true;
  });

function setup(o: Setup = {}) {
  const events: string[] = [];
  const sent: string[] = [];
  const ticket: Row = { id: 't1', reference: '41', status: 'OPEN', team: { syncEnabled: true } };
  const actions: Row[] = [];
  const files: Row[] = [];
  const puzzel = { status: o.status ?? 'open', user: o.user ?? '5' };
  let readsAfterSend = 0;
  let late = 0;
  const shown = () => (late > 0 ? '' : puzzel.user);

  const client = {
    loadTicketPage: async () => (late--, {
      form: { action: '/tickets/41', authenticityToken: 'x', teamId: '1', userId: o.unlisted ? '' : shown(), priority: 'normal', status: puzzel.status, statusOptions: ['open', 'pending', 'on_hold', 'resolved'], userOptions: ['', '7'], userLabels: { '5': 'Billing Bern', '7': 'Bruno Vorlage' }, ownUserId: '5', csrfToken: null },
      // As in Puzzel: only who has the ticket may answer it.
      channelIds: shown() === '5' && !o.noReply ? ['6387'] : [],
      forwardUrls: [],
      draftLinks: ['a data-url=/draft_emails/N/edit'],
    }),
    readTimelineEmails: async () => {
      const n = sent.length ? ++readsAfterSend : 0;
      events.push(n ? 'look' : 'check');
      return o.timeline ? o.timeline(n) : n ? [ASKED, SENT] : [ASKED];
    },
    openReplyDraft: async () => DRAFT,
    sendReply: async (_draft: PuzzelDraft, body: string) => {
      events.push(`send, marked: ${actions.find((a) => a.status === 'RUNNING')?.result?.sending}`);
      sent.push(body);
      o.send?.();
    },
    updateTicket: async (_ref: string, body: string) => {
      const form = new URLSearchParams(body);
      if (form.get('ticket[user_id]') !== puzzel.user) {
        events.push(`take ${form.get('ticket[user_id]')}`);
        late = (o.shownLate ?? 0) + 1;
        if (o.take && !o.take(puzzel)) return;
      }
      if (!o.take) puzzel.status = form.get('ticket[status]')!;
      puzzel.user = form.get('ticket[user_id]')!;
    },
  };

  const call = (name: string, run: (args: any) => unknown) => async (args: any) => {
    o.db?.(name, args?.data ?? {});
    return run(args);
  };
  const update = (rows: Row[]) => ({ where, data }: any) => {
    const found = rows.filter((r) => hits(r, where));
    found.forEach((r) => Object.assign(r, data));
    return { count: found.length };
  };
  /** Who holds the ticket's row; the next one waits. */
  let row: Promise<void> = Promise.resolve();
  const transaction = async (fn: any) => {
    let letGo = () => {};
    const $queryRaw = async () => {
      const before = row;
      row = new Promise((r) => (letGo = r));
      await before;
    };
    const stored = await fn({ ...prisma, $queryRaw }).finally(() => letGo());
    if (o.answerLost) throw DB_AWAY;
    return stored;
  };
  const prisma: any = {
    puzzelSettings: { findUnique: async () => ({ actionsEnabled: true }) },
    user: { findUnique: async () => ({ name: 'Anna Beispiel' }) },
    puzzelTicket: { findUnique: async () => ticket, update: call('ticket.update', ({ data }) => Object.assign(ticket, data)) },
    puzzelAttachment: { updateMany: async (args: any) => update(files)(args) },
    puzzelAction: {
      findUnique: async ({ where }: any) => actions.find((r) => hits(r, where)) ?? null,
      findFirst: call('action.findFirst', ({ where, include }) => {
        const row = actions.find((r) => hits(r, where));
        return row ? { ...row, ...(include ? { ticket } : {}) } : null;
      }),
      create: async ({ data }: any) => (actions.push({ id: `a${actions.length}`, status: 'QUEUED', error: null, createdAt: new Date(), ...data }), { ...actions.at(-1)! }),
      update: call('action.update', ({ where, data }) => update(actions)({ where, data })),
      updateMany: call('action.updateMany', (args) => update(actions)(args)),
    },
    $transaction: transaction,
  };

  // One job at a time, as PuzzelSessionService does it: a job started inside another one would wait for ever.
  let queue: Promise<unknown> = Promise.resolve();
  const session = {
    run: (fn: any) => {
      const job = queue.then(() => fn(client));
      queue = job.catch(() => undefined);
      return job;
    },
  };
  const sync = {
    loadTicketMessages: (id: string) =>
      session.run(async () => {
        events.push(`load ${id}, action ${actions.at(-1)?.status}`);
        o.loadMails?.();
      }),
  };
  const service = new PuzzelActionsService(prisma, session as any, sync as any, {} as any);
  (service as any).log = { log() {}, warn() {}, error() {} };
  (service as any).waits = { save: [1, 1, 1], sentMail: [1, 1], shown: [1, 1], queue: 5 };

  /** Until every action has its outcome and the queue stands still. */
  const settled = async () => {
    for (let i = 0; i < 500 && (actions.some((r) => ['QUEUED', 'RUNNING'].includes(r.status)) || (service as any).draining); i++) await new Promise((r) => setTimeout(r, 2));
  };
  const click = async (type: 'REPLY' | 'STATUS' | 'ASSIGN', payload: Row, by = 'u1', key = `click-000${actions.length}`) => {
    const { id } = await service.request('t1', { id: by, role: 'ADMIN' } as any, type, payload, key);
    await settled();
    return actions.find((r) => r.id === id)!;
  };
  const reply = (over: Row = {}, by?: string, key?: string) =>
    click('REPLY', { text: 'Guten Tag', to: ['guest@example.com'], cc: [], newStatus: 'PENDING', seenStatus: 'OPEN', seenEmailId: 700, attachmentIds: [], ...over }, by, key);
  return { service, reply, click, settled, events, sent, ticket, actions, files, puzzel };
}

/** Fails the first `times` calls that fit. */
const failing = (times: number, fits: (call: string, data: Row) => boolean) => (call: string, data: Row) => {
  if (fits(call, data) && times-- > 0) throw DB_AWAY;
};

test('a reply is marked before it is sent, looked for in the ticket, and mirrored here', async () => {
  const s = setup();
  const action = await s.reply();
  assert.deepEqual([action.status, action.error, action.result.emailId, action.result.sending], ['SUCCEEDED', null, '9001', undefined]);
  assert.deepEqual(s.events, ['check', 'send, marked: true', 'look', 'load t1, action SUCCEEDED']);
  assert.equal(s.ticket.status, 'PENDING');
});

test('the status is kept here also when the mails cannot be loaded, and the mails when the status cannot be stored', async () => {
  const noMails = setup({ loadMails: () => { throw new Error('Puzzel is slow'); } });
  assert.equal((await noMails.reply()).status, 'SUCCEEDED');
  assert.equal(noMails.ticket.status, 'PENDING');
  const noStatus = setup({ db: failing(1, (call) => call === 'ticket.update') });
  assert.equal((await noStatus.reply()).status, 'SUCCEEDED');
  assert.ok(noStatus.events.includes('load t1, action SUCCEEDED'));
});

test('a database error in the queue does not end the process; the action is carried out a little later, once', async () => {
  for (const call of ['action.findFirst', 'action.updateMany']) {
    let armed = 0;
    // The lookup for a busy ticket comes first and must work.
    const s = setup({ db: (name) => { if (name === call && ++armed === (call === 'action.findFirst' ? 2 : 1)) throw DB_AWAY; } });
    assert.equal((await s.reply()).status, 'SUCCEEDED', call);
    assert.equal(s.sent.length, 1);
  }
});

test('the mail is out: storing it is tried again, and it is never stored as failed', async () => {
  const short = setup({ db: failing(2, (_, data) => data.status === 'SUCCEEDED') });
  assert.equal((await short.reply()).status, 'SUCCEEDED');
  assert.deepEqual([short.sent.length, short.ticket.status], [1, 'PENDING']);

  const long = setup({ db: failing(99, (_, data) => data.status === 'SUCCEEDED') });
  const action = await long.reply();
  assert.equal(action.status, 'UNKNOWN');
  assert.match(action.error, /Bitte in Puzzel prüfen/);
  assert.equal(long.sent.length, 1);
});

test('an outcome that could not be stored does not block the ticket', async () => {
  const s = setup({ status: 'pending', db: failing(4, (_, data) => data.status === 'FAILED' && /inzwischen geändert/.test(data.error)) });
  const action = await s.reply();
  assert.equal(action.status, 'FAILED');
  assert.match(action.error, /nichts gesendet/);
  assert.equal((await s.reply({ seenStatus: 'PENDING' })).status, 'SUCCEEDED');
});

test('without the mark in the database nothing is sent', async () => {
  const s = setup({ db: failing(1, (_, data) => data.result?.sending) });
  const action = await s.reply();
  assert.equal(action.status, 'FAILED');
  assert.match(action.error, /Datenbank hat nicht geantwortet\. Nicht gesendet/);
  assert.equal(s.sent.length, 0);
});

const cutOff = (id: string, over: Row) => ({ id, ticketId: 't1', type: 'REPLY', status: 'RUNNING', error: null, createdAt: new Date(Date.now() - 60_000), result: null, ...over });

test('after a restart only a mail that may be out is unclear', async () => {
  const s = setup();
  s.actions.push(
    cutOff('sending', { result: { sending: true } }),
    cutOff('waited', { result: { sending: false } }),
    cutOff('forward', { payload: { forward: true }, result: { sending: true } }),
    cutOff('status', { type: 'STATUS' }),
    cutOff('queued', { status: 'QUEUED' }),
    cutOff('done', { status: 'SUCCEEDED', result: { emailId: '1' } }),
    // The version before this one set no mark: it may have been stopped in the middle of the send.
    cutOff('older version', {}),
  );
  s.files.push({ id: 'f1', actionId: 'waited', data: 'pdf' });
  await s.service.onModuleInit();
  const of = (id: string) => s.actions.find((a) => a.id === id)!;
  assert.deepEqual(s.actions.map((a) => a.status), ['UNKNOWN', 'FAILED', 'UNKNOWN', 'FAILED', 'FAILED', 'SUCCEEDED', 'UNKNOWN']);
  assert.match(of('sending').error, /prüfen, ob die E-Mail raus ist/);
  assert.match(of('waited').error, /es wurde nichts gesendet/);
  assert.equal(s.files[0].data, 'pdf', 'still there for another try');
  assert.equal(s.sent.length, 0);
});

test('the database is away at the start: what the restart cut off is closed a little later, and nothing runs late', async () => {
  const s = setup({ db: failing(1, (call) => call === 'action.updateMany') });
  s.actions.push(cutOff('queued', { status: 'QUEUED', payload: {} }), cutOff('status', { type: 'STATUS' }));
  await s.service.onModuleInit();
  await s.settled();
  assert.deepEqual(s.actions.map((a) => a.status), ['FAILED', 'FAILED']);
  assert.equal(s.sent.length, 0);
});

test('a click that was stored without an answer from the database is carried out, once', async () => {
  const s = setup({ answerLost: true });
  assert.equal((await s.reply()).status, 'SUCCEEDED');
  assert.deepEqual([s.actions.length, s.sent.length], [1, 1]);
});

test('two people send at the same moment: one reply goes out, the other person is told', async () => {
  const s = setup();
  const [one, two] = await Promise.allSettled([s.reply({}, 'u1', 'click-anna'), s.reply({}, 'u2', 'click-ben')]);
  assert.equal(one.status === 'fulfilled' && one.value.status, 'SUCCEEDED');
  assert.match(two.status === 'rejected' ? two.reason.message : '', /läuft schon eine Aktion/);
  assert.deepEqual([s.actions.length, s.sent.length], [1, 1]);

  const twice = setup();
  const [a, b] = await Promise.all([twice.reply({}, 'u1', 'click-same'), twice.reply({}, 'u1', 'click-same')]);
  assert.deepEqual([a.id === b.id, a.status, twice.sent.length], [true, 'SUCCEEDED', 1]);
});

test('Puzzel accepts the mail but does not show it: unclear, not sent', async () => {
  const s = setup({ timeline: () => [ASKED] });
  const action = await s.reply();
  assert.equal(action.status, 'UNKNOWN');
  assert.match(action.error, /angenommen, zeigt sie im Ticket aber nicht an.*nicht automatisch erneut gesendet/);
  assert.deepEqual([s.events.filter((e) => e === 'look').length, s.sent.length, s.ticket.status], [3, 1, 'OPEN']);

  const guest = setup({ timeline: (n) => (n ? [ASKED, { emailId: '710', direction: 'inbound' }] : [ASKED]) });
  assert.equal((await guest.reply()).status, 'UNKNOWN', 'a new mail of the guest is not ours');
});

test('the mail may show up later or with another number', async () => {
  assert.equal((await setup({ timeline: (n) => (n >= 3 ? [ASKED, SENT] : [ASKED]) }).reply()).status, 'SUCCEEDED');
  assert.equal((await setup({ timeline: (n) => (n ? [ASKED, { emailId: '705', direction: 'outbound' }] : [ASKED]) }).reply()).status, 'SUCCEEDED');
});

test('the ticket cannot be read after the send: it stays sent, and is not tried again', async () => {
  const s = setup({ timeline: (n) => { if (n) throw new Error('timeout'); return [ASKED]; } });
  assert.equal((await s.reply()).status, 'SUCCEEDED');
  assert.equal(s.events.filter((e) => e === 'look').length, 1);
});

test('no clear answer to the send: only this very mail in the ticket proves it', async () => {
  const lost = () => { throw new PuzzelHttpError('Puzzel PUT /emails/9001: HTTP 504', 504); };
  const found = await setup({ send: lost }).reply();
  assert.deepEqual([found.status, found.result.confirmedAfterError], ['SUCCEEDED', true]);
  const other = await setup({ send: lost, timeline: (n) => (n ? [ASKED, { emailId: '705', direction: 'outbound' }] : [ASKED]) }).reply();
  assert.equal(other.status, 'UNKNOWN');
  const refused = await setup({ send: () => { throw new PuzzelHttpError('nein', 403); } }).reply();
  assert.equal(refused.status, 'FAILED');
});

test('another status in Puzzel stops the action and is stored, so that the next try can go on', async () => {
  const s = setup({ status: 'pending' });
  const stopped = await s.reply();
  assert.equal(stopped.status, 'FAILED');
  assert.match(stopped.error, /inzwischen geändert/);
  assert.deepEqual([s.ticket.status, s.sent.length], ['PENDING', 0]);
  assert.equal((await s.reply({ seenStatus: s.ticket.status })).status, 'SUCCEEDED');

  const change = setup({ status: 'on_hold' });
  assert.equal((await change.click('STATUS', { status: 'RESOLVED', seenStatus: 'OPEN' })).status, 'FAILED');
  assert.equal(change.ticket.status, 'ON_HOLD');
  assert.equal((await change.click('STATUS', { status: 'RESOLVED', seenStatus: 'ON_HOLD' })).status, 'SUCCEEDED');

  const noDb = setup({ status: 'pending', db: failing(1, (call) => call === 'ticket.update') });
  assert.match((await noDb.reply()).error, /inzwischen geändert/, 'the reason stays the same');
});

test('newer mails in Puzzel stop the reply; they are loaded once that is stored', async () => {
  const newer: Setup = { timeline: () => [ASKED, { emailId: '710', direction: 'inbound' }] };
  const s = setup(newer);
  const action = await s.reply();
  assert.deepEqual([action.status, action.result], ['FAILED', { newMails: true }]);
  assert.deepEqual(s.events, ['check', 'load t1, action FAILED']);
  assert.equal(s.sent.length, 0);

  const broken = await setup({ ...newer, loadMails: () => { throw new Error('Puzzel is slow'); } }).reply();
  assert.deepEqual([broken.status, broken.error], [action.status, action.error]);
});

// Puzzel lets only the one a ticket is assigned to answer it.

test('a ticket nobody has is taken before the reply, in the name of the person who sends', async () => {
  const s = setup({ user: '' });
  const action = await s.reply({}, 'u2');
  assert.deepEqual([action.status, action.error], ['SUCCEEDED', null]);
  assert.deepEqual(s.events.slice(0, 4), ['check', 'take 5', 'check', 'send, marked: true'], 'only once it is clear that the reply may go out');
  assert.equal(s.sent.length, 1);
  assert.deepEqual([s.ticket.assignedPuzzelUserId, s.ticket.assignedName], [5, 'Billing Bern']);
  const taken = s.actions.find((a) => a.type === 'ASSIGN')!;
  assert.deepEqual([taken.status, taken.requestedByUserId, taken.result.puzzelUserId], ['SUCCEEDED', 'u2', '5']);
  assert.ok(taken.createdAt < action.createdAt, 'the reply stays the newest action of the ticket');
});

test('a ticket we have is not taken again', async () => {
  const s = setup();
  assert.equal((await s.reply()).status, 'SUCCEEDED');
  assert.deepEqual(s.events.filter((e) => e.startsWith('take')), []);
  assert.equal(s.actions.length, 1);
});

test('a ticket somebody else has stays with them, and the person is told what to do', async () => {
  for (const o of [{ user: '7' }, { user: '7', unlisted: true }]) {
    const s = setup(o);
    Object.assign(s.ticket, { assignedPuzzelUserId: 7, assignedName: 'Bruno Vorlage' });
    const action = await s.reply();
    assert.equal(action.status, 'FAILED');
    assert.match(action.error, /in Puzzel Bruno Vorlage zugewiesen\. Nicht gesendet\..*«Übernehmen»/);
    assert.deepEqual([s.sent, s.events], [[], ['check']]);
  }
  // The ticket list may know only the name.
  const named = setup({ user: '7', unlisted: true });
  Object.assign(named.ticket, { assignedPuzzelUserId: null, assignedName: 'Bruno Vorlage' });
  assert.match((await named.reply()).error, /in Puzzel Bruno Vorlage zugewiesen/);
  assert.deepEqual(named.sent, []);

  const s = setup({ user: '7' });
  assert.equal((await s.click('ASSIGN', {})).status, 'SUCCEEDED');
  assert.equal((await s.reply()).status, 'SUCCEEDED', 'after the click it goes out');
});

test('what changes in Puzzel while the mails are looked at is not overwritten', async () => {
  const s: ReturnType<typeof setup> = setup({ user: '', timeline: () => ((s.puzzel.status = 'resolved'), [ASKED]) });
  assert.match((await s.reply()).error, /inzwischen geändert \(jetzt „resolved“\)/);
  assert.deepEqual([s.puzzel, s.sent], [{ user: '', status: 'resolved' }, []]);
});

test('nothing is taken when the reply cannot go out anyway', async () => {
  assert.deepEqual((await setupReply({ user: '', status: 'resolved' })).events, ['check']);
  assert.deepEqual((await setupReply({ user: '', timeline: () => [ASKED, { emailId: '702', direction: 'inbound' }] })).events.filter((e) => e.startsWith('take')), []);
});

test('the ticket cannot be taken: a clear failure, also without an answer from Puzzel', async () => {
  for (const take of [() => undefined, () => { throw new Error('Zeitüberschreitung'); }]) {
    const s = setup({ user: '', take });
    const action = await s.reply();
    assert.equal(action.status, 'FAILED', 'no mail was opened, so nothing is unclear about it');
    assert.match(action.error, /^Das Ticket konnte in Puzzel nicht übernommen werden\. Die E-Mail ist nicht raus\. Bitte noch einmal versuchen\./);
    assert.doesNotMatch(action.error, /HTTP|Zeit/, 'the technical reason is kept apart');
    assert.ok(action.result.reason);
    assert.deepEqual([s.sent, s.actions.length, s.ticket.assignedPuzzelUserId], [[], 1, undefined]);
  }
});

test('Puzzel shows the ticket as ours a little later, or offers the reply without naming us: it still goes out at the first click', async () => {
  for (const o of [{ shownLate: 1 }, { shownLate: 2 }, { unlisted: true }]) {
    const s = setup({ user: '', ...o });
    assert.equal((await s.reply()).status, 'SUCCEEDED', JSON.stringify(o));
    assert.deepEqual([s.sent.length, s.ticket.assignedPuzzelUserId, s.events.filter((e) => e.startsWith('take')).length], [1, 5, 1]);
  }
});

test('Puzzel offers the reply: it goes out, also when the page does not name who has the ticket', async () => {
  const s = setup({ unlisted: true });
  assert.equal((await s.reply()).status, 'SUCCEEDED');
  assert.ok(!s.events.some((e) => e.startsWith('take')));
  const taken = setup({ user: '', unlisted: true });
  assert.equal((await taken.click('ASSIGN', {})).status, 'SUCCEEDED', '«Übernehmen» sees it the same way');
});

test('a guest who writes while the ticket is being taken stops the reply', async () => {
  let reads = 0;
  const s = setup({ user: '', timeline: () => (reads++ ? [ASKED, { emailId: '702', direction: 'inbound' }] : [ASKED]) });
  const action = await s.reply();
  assert.match(action.error, /neue E-Mails/);
  assert.deepEqual(s.sent, []);
});

test('an automatic mail that goes out when the ticket is taken is not mistaken for the reply', async () => {
  let reads = 0;
  const auto: Mail = { emailId: '701', direction: 'outbound' };
  const s = setup({ user: '', timeline: () => (reads++ ? [ASKED, auto] : [ASKED]) });
  const action = await s.reply();
  assert.equal(action.status, 'UNKNOWN');
  assert.match(action.error, /zeigt sie im Ticket aber nicht an/);
});

test('a status that Puzzel changes when the ticket is taken does not stop the next try', async () => {
  const s = setup({ user: '', noReply: true, take: (puzzel) => ((puzzel.status = 'pending'), true) });
  assert.equal((await s.reply()).status, 'FAILED');
  assert.equal(s.ticket.status, 'PENDING');
});

test('the reply goes out also when the note about taking the ticket cannot be stored', async () => {
  const s = setup({ user: '', db: failing(1, (call, data) => call === 'ticket.update' && 'assignedPuzzelUserId' in data) });
  assert.equal((await s.reply()).status, 'SUCCEEDED');
  assert.equal(s.sent.length, 1);
});

test('no reply offered for a ticket we have: what the page shows instead is kept', async () => {
  const s = setup({ noReply: true });
  const action = await s.reply();
  assert.equal(action.status, 'FAILED');
  assert.match(action.error, /^Kein Antwort-Kanal gefunden\. Nicht gesendet\. Bitte das Ticket in Puzzel öffnen/);
  assert.deepEqual(action.result, { holder: 'own account', offered: ['a data-url=/draft_emails/N/edit'] });
});

const setupReply = async (o: Setup) => {
  const s = setup(o);
  assert.equal((await s.reply()).status, 'FAILED');
  return s;
};
