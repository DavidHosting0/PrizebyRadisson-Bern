/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-forward.test.ts
 * (from apps/api). Mails and tickets are made up; Puzzel and the database are fakes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PuzzelActionsService } from './puzzel-actions.service';
import { FORWARD_TO, buildForwardSend, holdsMail, isForForwarding, isForwardDue, isForwardable, parseForwardRequest, wasForwarded, type ForwardPayload } from './puzzel-forward';
import { PuzzelHttpError } from './puzzel-http-client';
import { coerceRequest, type AnalysisDetails } from './puzzel-guest-request';
import { BODY_FIELD, SIGNATURE_FIELD, forwardDraftUrls, pickForwardUrl, type FormPair, type PuzzelDraft } from './puzzel-write-parse';

const MAIL = {
  fromName: 'Reconfirmation Team',
  fromAddress: 'reconfirmation@travel.example.com',
  sentAtText: '26 Dec 2026 10:15',
  subject: 'Reconfirmation abc123',
  bodyText: 'Dear Reservations Team,\n\nplease confirm in writing that the reservation below is recorded correctly.\n\nGuest Name\tMax Muster\nCheck-in\t15 Jan 2027\n\nThank you <very> much',
};
const FORWARDED_BODY = '<br><blockquote><p>Dear Reservations Team,</p><p>please <b>confirm</b> in writing that the reservation below is recorded correctly.</p><p>Guest Name Max Muster</p></blockquote>';

/** The ticket holds only this mail. */
const alone = { mail: MAIL, others: [], complete: true };

const details = (topics: AnalysisDetails['topics'], actions: string[] = []) => ({ topics, requests: actions.map((action) => coerceRequest({ action })) });

test('what is not about an invoice or a payment is for forwarding', () => {
  for (const topic of ['complaint', 'cancellation', 'booking', 'lost_and_found', 'information', 'other'] as const) {
    assert.equal(isForForwarding('SONSTIGES', details([topic])), true, topic);
    for (const money of ['invoice', 'payment', 'refund', 'tax'] as const) assert.equal(isForForwarding('SONSTIGES', details([topic, money])), false, `${topic}, ${money}`);
  }
  assert.equal(isForForwarding('SONSTIGES', details(['cancellation'], ['cancellation', 'general_question'])), true);
  assert.equal(isForForwarding('SONSTIGES', details(['cancellation'], ['cancellation', 'payment_refund'])), false, 'also a payment');
  assert.equal(isForForwarding('SONSTIGES', details(['other'], ['unclear'])), false, 'unclear: ask, do not pass on');
  assert.equal(isForForwarding('SPAM', details(['advertising'])), false);
  assert.equal(isForForwarding('SPAM', details(['other'])), false);
});

test('a travel agency that wants a reservation confirmed is for forwarding', () => {
  assert.equal(isForForwarding('SONSTIGES', details(['reconfirmation'])), true);
  assert.equal(isForForwarding('SONSTIGES', details(['reconfirmation', 'payment', 'tax'])), true, 'agencies ask for the payment status and local taxes too');
  assert.equal(isForForwarding('SPAM', details(['reconfirmation'])), true);
  for (const topic of ['invoice', 'refund'] as const) {
    assert.equal(isForForwarding('SONSTIGES', details(['reconfirmation', topic])), false, topic);
  }
  assert.equal(isForForwarding('SONSTIGES', details(['reconfirmation'], ['resend_only'])), false, 'an invoice is wanted');
  assert.equal(isForForwarding('RECHNUNG_ANGEFRAGT', details(['reconfirmation'])), false);
  assert.equal(isForForwarding('MEHRERE_RECHNUNGSANFRAGEN', details(['reconfirmation'])), false);
  assert.equal(isForForwarding('SONSTIGES', details([])), false, 'an analysis from before topics');
});

test('it is proposed until the hotel has answered or forwarded the newest mail', () => {
  const at = (minutes: number) => new Date(Date.UTC(2026, 11, 26, 10, minutes));
  const asked = { puzzelEmailId: 700, direction: 'INBOUND', sentAt: at(0) };
  const due = (messages: (typeof asked)[], actions: { status: string; payload: unknown }[] = []) => isForwardDue('SONSTIGES', details(['reconfirmation']), messages, actions);
  assert.equal(due([asked]), true);
  assert.equal(due([asked, { puzzelEmailId: 701, direction: 'OUTBOUND', sentAt: at(1) }]), true, 'only the automatic confirmation of the mailbox');
  assert.equal(due([asked, { puzzelEmailId: 701, direction: 'OUTBOUND', sentAt: at(30) }]), false, 'a person answered');
  assert.equal(due([asked, { puzzelEmailId: 701, direction: 'OUTBOUND', sentAt: at(30) }, { puzzelEmailId: 702, direction: 'INBOUND', sentAt: at(60) }]), true, 'the agency asks again');
  const forwarded = { status: 'SUCCEEDED', payload: { forward: true, emailId: 700 } };
  assert.equal(due([asked], [forwarded]), false);
  assert.equal(due([asked, { puzzelEmailId: 702, direction: 'INBOUND', sentAt: at(60) }], [forwarded]), true, 'a reminder after the forward');
  assert.deepEqual([isForwardable([], []), isForwardable([{ ...asked, direction: 'OUTBOUND' }], []), due([])], [false, false, false]);
});

test('the page cannot choose where a mail goes', () => {
  const seen = parseForwardRequest({ seenStatus: 'OPEN', seenEmailId: 7, to: ['someone@else.example'], newStatus: 'OPEN' });
  assert.deepEqual(seen, { seenStatus: 'OPEN', seenEmailId: 7 });
  assert.throws(() => parseForwardRequest({ seenStatus: 'OPEN' }), /seenEmailId/);
  assert.throws(() => parseForwardRequest({ seenEmailId: 7 }), /seenStatus/);
});

test('forwardDraftUrls takes the forward buttons, else the reply button with forward=true', () => {
  const reply = '<a data-url="/tickets/41/draft_emails/new?channel_id=6387&amp;forward=false">Reply</a>';
  const forward = '<a data-url="/tickets/41/draft_emails/new?channel_id=6387&amp;forward=true">Forward</a>';
  const other = '<a data-url="/tickets/99/draft_emails/new?channel_id=1&amp;forward=true">Other ticket</a>';
  assert.deepEqual(forwardDraftUrls(reply + forward + other, '41'), ['/tickets/41/draft_emails/new?channel_id=6387&forward=true']);
  assert.deepEqual(forwardDraftUrls(reply + other, '41'), ['/tickets/41/draft_emails/new?channel_id=6387&forward=true']);
  assert.deepEqual(forwardDraftUrls(other, '41'), []);
});

test('pickForwardUrl: the button of this mail, or the only one', () => {
  const a = '/tickets/41/draft_emails/new?channel_id=6387&email_id=700&forward=true';
  const b = '/tickets/41/draft_emails/new?channel_id=6387&email_id=701&forward=true';
  assert.equal(pickForwardUrl([a, b], 701), b);
  assert.equal(pickForwardUrl([a], 701), a);
  assert.equal(pickForwardUrl([a, b], 999), null);
  assert.equal(pickForwardUrl([], 701), null);
});

const pairsOf = (body: string) => body.split('&').map((p) => p.split('=').map(decodeURIComponent) as FormPair);
const values = (body: string, name: string) => pairsOf(body).filter(([k]) => k === name).map(([, v]) => v);
const draftWith = (body: string, extra: FormPair[] = [], over: Partial<PuzzelDraft> = {}): PuzzelDraft => ({
  sendUrl: '/emails/9001',
  attachFormUrl: null,
  attachUrl: null,
  pairs: [['ticket_id', '41'], ['channel_id', '6387'], ['new_status', 'open'], ...extra, [BODY_FIELD, body], [SIGNATURE_FIELD, '<p>Front Office Bern</p>']],
  to: [],
  cc: [],
  bcc: [],
  ...over,
});

test('the forward goes to the one address, resolves the ticket and holds the mail once', () => {
  const body = buildForwardSend(draftWith(FORWARDED_BODY, [['to[]', ''], ['cc[]', '']]), alone, { to: [FORWARD_TO] }, 'resolved', 'Anna Beispiel');
  assert.deepEqual(values(body, 'to[]'), ['hello@prizebyradisson.com']);
  assert.deepEqual([values(body, 'cc[]'), values(body, 'bcc[]')], [[], []]);
  assert.deepEqual(values(body, 'new_status'), ['resolved']);
  const [text] = values(body, BODY_FIELD);
  assert.ok(text.startsWith('<p>Hello team,</p>') && text.includes('reconfirmation@travel.example.com') && text.endsWith(FORWARDED_BODY), text);
  assert.ok(!text.includes('<hr>'), 'Puzzel already put the mail there');
  assert.match(values(body, SIGNATURE_FIELD)[0], /Anna Beispiel/);
});

test('a mail that Puzzel leaves out of the draft is added, as text and not as HTML', () => {
  assert.equal(holdsMail(FORWARDED_BODY, MAIL.bodyText), true);
  assert.equal(holdsMail('<p>Front Office Bern</p>', MAIL.bodyText), false);
  assert.equal(holdsMail('', 'ok'), false);
  // A reminder that begins like the first mail is not the first mail.
  const first = 'Dear reservations team, please reconfirm the following booking for our guest, who arrives with you next week, in writing.';
  assert.equal(holdsMail(`<p>${first}</p>`, `${first} Second reminder!`, [first]), false);
  assert.equal(holdsMail(`<p>${first} Second reminder!</p>`, `${first} Second reminder!`, [first]), true);
  const [text] = values(buildForwardSend(draftWith(''), alone, { to: [FORWARD_TO] }, 'resolved', 'Anna Beispiel'), BODY_FIELD);
  assert.match(text, /From: Reconfirmation Team &lt;reconfirmation@travel\.example\.com&gt;<br>Sent: 26 Dec 2026 10:15<br>Subject: Reconfirmation abc123/);
  assert.match(text, /please confirm in writing[\s\S]*Max Muster[\s\S]*Thank you &lt;very&gt; much/);
});

test('the whole conversation goes along: each mail once, the newest on top', () => {
  const mail = { ...MAIL, bodyText: 'That does not help me, I need it today.\n\nOn 26 Dec 2026 the hotel wrote:\n> We will look into your request\n> and come back to you.' };
  const answer = { ...MAIL, fromName: 'Front Office', fromAddress: 'billing@example.com', sentAtText: '26 Dec 2026 11:00', subject: 'Re: Reconfirmation', bodyText: 'We will look into your request and come back to you.' };
  const first = { ...MAIL, sentAtText: '26 Dec 2026 09:00', subject: 'First <one>', bodyText: 'Dear team,\n\nmy guest arrives with a dog.', attachmentCount: 2 };
  const short = { ...MAIL, sentAtText: '26 Dec 2026 08:00', subject: 'Short', bodyText: 'today' };
  const text = (o: Parameters<typeof buildForwardSend>[1], draft = '') => values(buildForwardSend(draftWith(draft), o, { to: [FORWARD_TO] }, 'resolved', 'Anna Beispiel'), BODY_FIELD)[0];
  const all = text({ mail, others: [answer, first, short], complete: true });
  const order = ['Hello team', 'The conversation is below', 'I need it today', 'First &lt;one&gt;', 'arrives with a dog', 'Subject: Short'].map((x) => all.indexOf(x));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(!order.includes(-1), all);
  assert.equal(all.split('look into your request').length, 2, 'quoted in the newest mail, so not repeated');
  assert.ok(!all.includes('billing@example.com'));
  assert.match(all, /Attachments: 2 \(only in Puzzel\)/);
  assert.doesNotMatch(all, /Older messages/);

  // A short answer is not lost because its letters and its signature stand in a newer mail too.
  const signed = '\n\nKind regards\nMax Muster\nMuster Consulting GmbH';
  const yes = { ...MAIL, sentAtText: '26 Dec 2026 10:00', subject: 'Yes', bodyText: `Yes.${signed}` };
  assert.match(text({ mail: { ...MAIL, bodyText: `I have been waiting since yesterday.${signed}` }, others: [yes], complete: true }), /Subject: Yes[^]*Yes\./);
  const other = '<p>We answer soon.</p><p>Kind regards<br>Max Muster<br>Muster Consulting GmbH</p>';
  assert.match(text({ mail: yes, others: [], complete: true }, other), /Subject: Yes/, 'the draft holds another mail');
  // What is quoted is not repeated, but its files are named.
  const files = text({ mail, others: [{ ...answer, attachmentCount: 1 }], complete: true });
  assert.match(files, /Attachments: 1 \(only in Puzzel\)<\/p><p>\(text quoted above\)/);
  assert.equal(files.split('look into your request').length, 2);

  // The newest mail quotes nothing: the answer in between is added.
  const folded = text({ mail: { ...mail, bodyText: 'That does not help me, I need it today.' }, others: [answer, first], complete: false }, '<p>That does not help me, I need it today.</p>');
  assert.equal(folded.split('I need it today').length, 2);
  assert.match(folded, /I need it today[^]*Front Office &lt;billing@example\.com&gt;[^]*We will look into your request and come back to you[^]*arrives with a dog[^]*<p>Older messages are only in Puzzel\.<\/p>$/);
});

// ---------------------------------------------------------------------------
// The action, from the click to Puzzel
// ---------------------------------------------------------------------------

type Setup = {
  draft?: PuzzelDraft;
  /** Status on the ticket page: before sending, after it, after setting it by hand. */
  statuses?: string[];
  forwardUrls?: string[];
  newerMail?: boolean;
  send?: () => void;
  onTimeline?: boolean;
  earlier?: { status: string; payload: unknown }[];
  mail?: typeof MAIL | null;
  others?: (typeof MAIL & { puzzelEmailId: number })[];
  updateTicket?: () => void;
  /** Who has the ticket in Puzzel; '' is nobody. */
  user?: string;
};

function setup(o: Setup = {}) {
  const calls: string[] = [];
  const sent: string[] = [];
  const rows: Record<string, any>[] = (o.earlier ?? []).map((a, i) => ({ id: `old${i}`, ticketId: 't1', type: 'REPLY', dedupeKey: `old-${i}`, requestedByUserId: 'u1', ...a }));
  const ticket = { id: 't1', reference: '41', status: 'OPEN', team: { syncEnabled: true } };
  const statuses = [...(o.statuses ?? ['open', 'resolved'])];
  let holder = o.user ?? '5';
  const form = (status: string) => ({
    action: '/tickets/41', authenticityToken: 'x', teamId: '1', userId: holder, priority: 'normal', status,
    statusOptions: ['open', 'pending', 'on_hold', 'resolved'], userOptions: [''], userLabels: {}, ownUserId: '5', csrfToken: null,
  });
  const client = {
    loadTicketPage: async () => {
      calls.push('page');
      return { form: form(statuses.length > 1 ? statuses.shift()! : statuses[0]), channelIds: holder === '5' ? ['6387'] : [], forwardUrls: holder === '5' ? (o.forwardUrls ?? ['/tickets/41/draft_emails/new?channel_id=6387&forward=true']) : [], draftLinks: [] };
    },
    readTimelineEmails: async () => [
      { emailId: '700', direction: 'inbound' },
      ...(o.newerMail ? [{ emailId: '702', direction: 'inbound' }] : []),
      ...(o.onTimeline !== false && sent.length ? [{ emailId: '9001', direction: 'outbound' }] : []),
    ],
    openForwardDraft: async (_ref: string, url: string) => (calls.push(`draft ${url}`), o.draft ?? draftWith(FORWARDED_BODY)),
    openReplyDraft: async () => assert.fail('a forward never opens a reply'),
    sendReply: async (_d: PuzzelDraft, body: string) => {
      calls.push('send');
      sent.push(body);
      o.send?.();
    },
    updateTicket: async (_ref: string, body: string) => {
      const [taker] = values(body, 'ticket[user_id]');
      calls.push(taker === holder ? 'status' : `take ${taker}`);
      holder = taker;
      o.updateTicket?.();
    },
  };
  const match = (row: Record<string, any>, where: Record<string, any>): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (k === 'OR') return v.some((w: Record<string, any>) => match(row, w));
      return v && typeof v === 'object' ? ('path' in v ? row[k]?.[v.path[0]] === v.equals : 'in' in v ? v.in.includes(row[k]) : 'not' in v ? row[k] !== v.not : 'lt' in v ? row[k] < v.lt : true) : row[k] === v;
    });
  const prisma = {
    puzzelSettings: { findUnique: async () => ({ actionsEnabled: true }) },
    puzzelTicket: {
      findUnique: async () => ticket,
      findUniqueOrThrow: async () => ({ messagesComplete: true, messages: [{ puzzelEmailId: 700, ...(o.mail ?? MAIL) }, ...(o.others ?? [])] }),
      update: async ({ data }: any) => Object.assign(ticket, data),
    },
    puzzelTicketMessage: { findFirst: async () => (o.mail === null ? null : { puzzelEmailId: 700, ...(o.mail ?? MAIL) }) },
    puzzelAttachment: { updateMany: async () => ({ count: 0 }) },
    user: { findUnique: async () => ({ name: 'Anna Beispiel' }) },
    puzzelAction: {
      findUnique: async ({ where }: any) => rows.find((r) => match(r, where)) ?? null,
      findFirst: async ({ where }: any) => {
        const row = rows.find((r) => match(r, where));
        return row ? { ...row, ticket } : null;
      },
      findMany: async ({ where }: any) => rows.filter((r) => match(r, where)),
      create: async ({ data }: any) => (rows.push({ id: `a${rows.length}`, status: 'QUEUED', createdAt: new Date(), ...data }), { ...rows.at(-1)! }),
      update: async ({ where, data }: any) => Object.assign(rows.find((r) => r.id === where.id)!, data),
      updateMany: async ({ where, data }: any) => {
        const hit = rows.filter((r) => match(r, where));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
    },
    $transaction: async (fn: any) => fn({ ...prisma, $queryRaw: async () => [] }),
  };
  const session = { run: async (fn: any) => fn(client) };
  const service = new PuzzelActionsService(prisma as any, session as any, { loadTicketMessages: async () => undefined } as any, {} as any);
  (service as any).log = { log() {}, warn() {}, error() {} };
  (service as any).waits = { save: [1], sentMail: [1, 1], shown: [1, 1], queue: 1 };
  const user = { id: 'u1', role: 'RECEPTION', effectivePermissions: ['PUZZEL_TICKETS_WRITE'] } as any;
  const forward = async (key = 'click-0001') => {
    const action = await service.requestForward('t1', user, { seenStatus: 'OPEN', seenEmailId: 700 }, key);
    while ((service as any).draining) await new Promise((r) => setImmediate(r));
    return rows.find((r) => r.id === action.id)!;
  };
  return { forward, calls, sent, rows, ticket, service, user };
}

test('one click: forwarded to hello@, ticket resolved in Puzzel and here', async () => {
  const s = setup();
  const action = await s.forward();
  assert.deepEqual([action.status, action.error, action.type], ['SUCCEEDED', null, 'REPLY']);
  assert.deepEqual(action.payload, { forward: true, to: [FORWARD_TO], newStatus: 'RESOLVED', seenStatus: 'OPEN', seenEmailId: 700, emailId: 700 });
  assert.equal(action.result.forwardedTo, FORWARD_TO);
  assert.deepEqual(s.calls, ['page', 'draft /tickets/41/draft_emails/new?channel_id=6387&forward=true', 'send', 'page'], 'status came with the mail: no second write');
  assert.deepEqual([values(s.sent[0], 'to[]'), values(s.sent[0], 'new_status')], [[FORWARD_TO], ['resolved']]);
  assert.equal(s.ticket.status, 'RESOLVED');
});

test('a ticket nobody has is taken before it is forwarded', async () => {
  const s = setup({ user: '', statuses: ['open', 'open', 'resolved'] });
  assert.equal((await s.forward()).status, 'SUCCEEDED');
  assert.deepEqual(s.calls, ['page', 'take 5', 'page', 'draft /tickets/41/draft_emails/new?channel_id=6387&forward=true', 'send', 'page']);
});

test('the earlier mails of the ticket go along', async () => {
  const s = setup({ others: [{ ...MAIL, puzzelEmailId: 650, sentAtText: '20 Dec 2026 08:00', bodyText: 'Good morning, is the hotel open on New Year?' }] });
  assert.equal((await s.forward()).status, 'SUCCEEDED');
  const [text] = values(s.sent[0], BODY_FIELD);
  assert.ok(text.indexOf('recorded correctly') < text.indexOf('Sent: 20 Dec 2026 08:00') && text.includes('is the hotel open on New Year?'), text);
});

test('if Puzzel sends the mail but leaves the status, it is set afterwards', async () => {
  const s = setup({ statuses: ['open', 'open', 'resolved'] });
  assert.equal((await s.forward()).status, 'SUCCEEDED');
  assert.deepEqual(s.calls.slice(2), ['send', 'page', 'status', 'page']);

  const refused = setup({ statuses: ['open'], updateTicket: () => { throw new PuzzelHttpError('nein', 403); } });
  const action = await refused.forward();
  assert.equal(action.status, 'UNKNOWN');
  assert.match(action.error, /^Weitergeleitet, aber der Status ist noch nicht gesetzt.*nicht noch einmal weiterleiten/);
});

test('nothing is sent when the draft already has another recipient', async () => {
  for (const over of [{ to: ['agency@travel.example.com'] }, { cc: ['x@travel.example.com'] }, { bcc: ['y@travel.example.com'] }]) {
    const s = setup({ draft: draftWith(FORWARDED_BODY, [], over) });
    const action = await s.forward();
    assert.equal(action.status, 'FAILED');
    assert.match(action.error, /andere Empfänger/);
    assert.deepEqual([s.sent, s.ticket.status], [[], 'OPEN']);
  }
  const own = setup({ draft: draftWith(FORWARDED_BODY, [], { to: [FORWARD_TO] }) });
  assert.equal((await own.forward()).status, 'SUCCEEDED');
});

test('nothing is opened in Puzzel when the ticket changed, has newer mails, or forwarding is not clear', async () => {
  const cases: [Setup, RegExp][] = [
    [{ statuses: ['pending'] }, /inzwischen geändert/],
    [{ newerMail: true }, /neue E-Mails/],
    [{ forwardUrls: [] }, /nicht eindeutig/],
    [{ forwardUrls: ['/tickets/41/draft_emails/new?channel_id=1&forward=true', '/tickets/41/draft_emails/new?channel_id=2&forward=true'] }, /nicht eindeutig/],
  ];
  for (const [o, error] of cases) {
    const s = setup(o);
    const action = await s.forward();
    assert.equal(action.status, 'FAILED');
    assert.match(action.error, error);
    assert.ok(!s.calls.some((c) => c === 'send' || c.startsWith('draft')), String(error));
  }
});

test('a mail with only a file is forwarded too, and says where the file is', async () => {
  const s = setup({ mail: { ...MAIL, bodyText: ' ', attachmentCount: 2 } });
  assert.equal((await s.forward()).status, 'SUCCEEDED');
  assert.match(new URLSearchParams(s.sent[0]).get(BODY_FIELD) ?? '', /Attachments: 2 \(only in Puzzel\)<\/p><p>\(no text\)/);
});

test('an unclear answer: the timeline decides, else it stays unclear', async () => {
  const lost = () => { throw new PuzzelHttpError('timeout', 504); };
  assert.equal((await setup({ send: lost }).forward()).status, 'SUCCEEDED');
  const s = setup({ send: lost, onTimeline: false });
  const action = await s.forward();
  assert.equal(action.status, 'UNKNOWN');
  await assert.rejects(() => s.forward('click-0002'), /schon weitergeleitet, oder es ist unklar/);
  assert.equal(s.sent.length, 1);
});

test('a mail is forwarded once; the same click twice is one action; a clear failure can be tried again', async () => {
  const s = setup({ statuses: ['open', 'resolved', 'open'] });
  const first = await s.forward();
  assert.equal((await s.forward()).id, first.id, 'same click');
  s.ticket.status = 'OPEN';
  await assert.rejects(() => s.forward('click-0002'), /schon weitergeleitet/);
  assert.equal(s.sent.length, 1);

  const payload = { forward: true, emailId: 700 } as ForwardPayload;
  assert.equal((await setup({ earlier: [{ status: 'FAILED', payload }] }).forward()).status, 'SUCCEEDED');
  assert.equal((await setup({ earlier: [{ status: 'SUCCEEDED', payload: { ...payload, emailId: 650 } }] }).forward()).status, 'SUCCEEDED', 'an older mail');
  assert.equal(wasForwarded([{ status: 'SUCCEEDED', payload: { text: 'a reply' } }], 700), false);
});

test('without the right to act, or without a mail, nothing is queued', async () => {
  const s = setup();
  await assert.rejects(() => s.service.requestForward('t1', { ...s.user, effectivePermissions: [] }, { seenStatus: 'OPEN', seenEmailId: 700 }, 'click-0001'), /Keine Berechtigung/);
  await assert.rejects(() => setup({ mail: null }).forward(), /noch keine E-Mail geladen/);
  assert.deepEqual([s.rows, s.calls], [[], []]);
});
