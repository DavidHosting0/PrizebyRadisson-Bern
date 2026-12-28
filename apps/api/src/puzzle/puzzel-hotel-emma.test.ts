/**
 * The EMMA sign-in of another hotel (Hamburg): it works like Bern's, and it is
 * used for the Puzzel tickets of that hotel and nowhere else.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { EmmaCookieJar } from '../emma/emma-cookie-jar';
import { nextOtp } from '../emma/emma-http-auth';
import type { EmmaLoginOpts } from '../emma/emma-login-types';
import { PuzzelDraftService } from './puzzel-draft.service';
import { EmmaReader, hotelOfRow, type EmmaAccess, type EmmaReservationReader } from './puzzel-emma-reader.service';
import { MAX_REFUSED, SIGN_IN_PAUSE_MS, afterFailure, hotelEmmaLoginFrom, hotelEmmaProblem, isStopped, maySignIn, mergeHotelEmma, wasRefused, withoutSecrets, type HotelEmmaLogin } from './puzzel-hotel-emma';
import { PuzzelHotelEmmaController } from './puzzel-hotel-emma.controller';
import { PuzzelHotelEmmaService } from './puzzel-hotel-emma.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { PuzzelTicketHotelService } from './puzzel-ticket-hotel.service';
import { PuzzleModule } from './puzzle.module';

// All hotels in EMMA, users, passwords and names below are made up (except Bern's hotel id).

const BERN = { id: 'bern', name: 'PZ | Billing Bern', syncEnabled: true };
const HAMBURG = { id: 'ham', name: 'PZ | Billing Hamburg-City', syncEnabled: true };
const WROCLAW = { id: 'wro', name: 'PZ | Billing Wroclaw', syncEnabled: false };
const ENTERED = { hotelId: 'dexxxpr', sapUser: 'dexxxprf1', sapPassword: 'Geheim-HH-1', operatorCode: 'FD9001', operatorPassword: 'Geheim-HH-2' };
const BERN_LOGIN = {
  adfsEmail: 'person@example.com',
  adfsPassword: 'Geheim-Person',
  totpSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
  sapUser: 'chxxxprf2',
  sapPassword: 'Geheim-BE-1',
  operatorCode: 'FD1001',
  operatorPassword: 'Geheim-BE-2',
  baseUrl: 'https://emma.example.com/sap/bc/ui2/flp',
};
const SECRETS = /Geheim|JBSWY3DP/;
const MIN = 60_000;

// ---------------------------------------------------------------------------
// The rules
// ---------------------------------------------------------------------------

test('a sign-in counts only when it is complete and is not the one of another hotel', () => {
  const taken = [{ hotel: 'Bern', hotelId: 'CHBRNPR', sapUser: 'chxxxprf2' }];
  const good: HotelEmmaLogin = { ...ENTERED, hotelId: 'DEXXXPR' };
  assert.equal(hotelEmmaProblem(good, taken), null);
  assert.equal(hotelEmmaProblem({ ...good, operatorCode: undefined, operatorPassword: undefined }, taken), null, 'the operator step can be left out');
  const cases: [HotelEmmaLogin | undefined, RegExp][] = [
    [undefined, /noch kein EMMA-Zugang/],
    [{}, /Hotel-Kennung aus EMMA fehlt/],
    [{ ...good, hotelId: "X' or '1" }, /nur Buchstaben und Ziffern/],
    [{ ...good, hotelId: 'CHBRNPR' }, /Hotel-Kennung von Bern/],
    [{ ...good, sapUser: undefined }, /Shared User\) fehlt/],
    [{ ...good, sapUser: ' CHXXXPRF2 ' }, /SAP-Benutzer von Bern/],
    [{ ...good, sapPassword: undefined }, /SAP-Passwort fehlt/],
    [{ ...good, operatorPassword: undefined }, /Operator-Passwort fehlt/],
  ];
  for (const [login, why] of cases) assert.match(hotelEmmaProblem(login, taken) ?? '', why);
});

test('empty passwords keep the stored ones, but not for another user', () => {
  const stored: HotelEmmaLogin = { ...ENTERED, hotelId: 'DEXXXPR' };
  const kept = mergeHotelEmma(stored, { hotelId: 'DEXXXPR', sapUser: 'DEXXXPRF1', sapPassword: '', operatorCode: 'FD9001' });
  assert.deepEqual([kept.sapPassword, kept.operatorPassword], ['Geheim-HH-1', 'Geheim-HH-2']);
  const other = mergeHotelEmma(stored, { hotelId: 'DEXXXPR', sapUser: 'dexxxprf2', operatorCode: 'FD9002' });
  assert.deepEqual([other.sapPassword, other.operatorPassword], [undefined, undefined]);
  for (const broken of [null, '', 'kein json', '[]', '"x"', '{"hotelId":5}']) assert.deepEqual(hotelEmmaLoginFrom(broken), {}, String(broken));
});

test('the brake: a pause after each failure, and after three refusals a person has to look', () => {
  const now = new Date('2027-01-05T11:00:00Z');
  const fresh = { failedLogins: 0, loginBlockedUntil: null, lastLoginAt: null };
  assert.equal(maySignIn(fresh, now), true);
  const later = (ms: number) => new Date(now.getTime() + ms);
  let state = { ...fresh, ...afterFailure(fresh, 'SAP abgelehnt', now) };
  assert.deepEqual([maySignIn(state, later(9 * MIN)), maySignIn(state, later(11 * MIN))], [false, true]);
  state = { ...state, ...afterFailure(state, 'SAP abgelehnt', now) };
  assert.deepEqual([maySignIn(state, later(59 * MIN)), maySignIn(state, later(61 * MIN))], [false, true]);
  state = { ...state, ...afterFailure(state, 'SAP abgelehnt', now) };
  assert.deepEqual([state.failedLogins, isStopped(state), maySignIn(state, later(365 * 24 * 60 * MIN))], [MAX_REFUSED, true, false]);

  // No network says nothing about the password.
  assert.equal(afterFailure(fresh, 'fetch failed', now).failedLogins, 0);
  assert.deepEqual(['The operation was aborted due to timeout', 'connect ECONNREFUSED', 'EMMA HTTP Property step failed (400): network'].map(wasRefused), [false, false, true]);
  // One that works for a moment only is not repeated all the time either.
  assert.equal(maySignIn({ ...fresh, lastLoginAt: now }, later(SIGN_IN_PAUSE_MS - 1)), false);
});

test('an error text never repeats a password', () => {
  assert.equal(withoutSecrets('HTTP 400 ?Password=%27a%26b%2F1%27 a&b/1', ['a&b/1', undefined, '']), 'HTTP 400 ?Password=%27***%27 ***');
});

test('the 2FA code: two shared users never use the same one, one alone never waits', async () => {
  const realNow = Date.now;
  let time = Date.UTC(2027, 0, 5, 11, 0, 5);
  Date.now = () => time;
  let waited = 0;
  const wait = async (ms: number) => {
    waited += ms;
    time += ms;
  };
  try {
    const bern = await nextOtp(BERN_LOGIN.totpSecret, 'chxxxprf2', wait);
    assert.equal(await nextOtp(BERN_LOGIN.totpSecret, 'CHXXXPRF2', wait), bern, 'as before: the same user tries the same code again');
    assert.equal(waited, 0);
    const hamburg = await nextOtp(BERN_LOGIN.totpSecret, 'dexxxprf1', wait);
    assert.notEqual(hamburg, bern);
    assert.ok(waited > 0 && waited <= 30_000);
  } finally {
    Date.now = realNow;
  }
});

// ---------------------------------------------------------------------------
// The service, with a small in-memory database
// ---------------------------------------------------------------------------

type Row = Record<string, unknown> & { id: string };

/** Everything an app part could write to is missing here: a write to Bern's settings would fail the test. */
function setup(opts: { signIn?: (o: EmmaLoginOpts) => Promise<void>; enabled?: boolean; bern?: object | null } = {}) {
  const rows = new Map<string, Row>();
  const empty = { cookiesEnc: null, savedAt: null, lastLoginAt: null, failedLogins: 0, lastLoginError: null, loginBlockedUntil: null };
  const idIn = (where: { id?: string | { in?: string[]; startsWith?: string } }) => (id: string) =>
    typeof where.id === 'string' ? where.id === id : where.id?.in ? where.id.in.includes(id) : id.startsWith(where.id?.startsWith ?? '');
  const puzzelSession = {
    findUnique: async ({ where }: { where: { id: string } }) => rows.get(where.id) ?? null,
    findMany: async ({ where }: { where: { id: { startsWith: string } } }) => [...rows.values()].filter((r) => idIn(where)(r.id)),
    upsert: async ({ where, create, update }: { where: { id: string }; create: Row; update: object }) => {
      const row = rows.has(where.id) ? { ...rows.get(where.id)!, ...update } : { ...empty, ...create };
      rows.set(where.id, row as Row);
      return row;
    },
    deleteMany: async ({ where }: { where: { id: string } }) => {
      for (const id of [...rows.keys()].filter(idIn(where))) rows.delete(id);
    },
  };
  const teams = [BERN, HAMBURG, WROCLAW];
  const prisma = {
    puzzelSession,
    puzzelTeam: { findMany: async () => teams, findUnique: async ({ where }: { where: { id: string } }) => teams.find((t) => t.id === where.id) ?? null },
    puzzelTicket: { findUnique: async ({ where }: { where: { id: string } }) => ({ team: teams.find((t) => t.id === where.id.split('-')[0]) ?? null }) },
    $transaction: async (work: Promise<unknown>[]) => Promise.all(work),
  };
  const cipher = { encrypt: (s: string) => `enc:${Buffer.from(s).toString('base64')}`, decryptSafe: (s?: string | null) => (s ? Buffer.from(s.slice(4), 'base64').toString() : null) };
  const settings = {
    getEmmaLoginSecrets: async () => (opts.bern === undefined ? BERN_LOGIN : opts.bern),
    isEmmaIntegrationEnabled: async () => opts.enabled ?? true,
  };
  const signIns: EmmaLoginOpts[] = [];
  class Service extends PuzzelHotelEmmaService {
    protected override async openSession(o: EmmaLoginOpts) {
      signIns.push(o);
      await opts.signIn?.(o);
      return EmmaCookieJar.fromJSON([{ name: 'SID', value: `hamburg-${signIns.length}`, domain: 'emma.example.com', path: '/' } as never]);
    }
    protected override async bernSignedIn() {
      return true;
    }
  }
  const service = new Service(prisma as never, cipher as never, settings as never);
  const never = async () => assert.fail("Bern's EMMA must not be asked");
  const bernReader = { isAvailable: never, reservation: never, guests: never, staysOn: never, staysOfName: never, staysOfNumber: never, reservationOfInvoice: never } as unknown as EmmaReservationReader;
  const bernInvoices = { isReady: never, fetchReservationInvoices: never, fetchInvoicePdfs: never };
  const tickets = new PuzzelTicketHotelService(prisma as never, bernReader, bernInvoices as never, service);
  return { service, tickets, rows, signIns, bernReader, bernInvoices };
}

/** EMMA's answers to plain GETs, by what is asked; keeps every address and cookie. */
async function withEmma<T>(answer: (url: URL, cookie: string) => { status?: number; d?: unknown }, run: (calls: { url: URL; cookie: string }[]) => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  const calls: { url: URL; cookie: string }[] = [];
  globalThis.fetch = (async (input: URL | string, init: RequestInit) => {
    const url = new URL(String(input));
    const cookie = String((init.headers as Record<string, string>).Cookie ?? '');
    calls.push({ url, cookie });
    const { status = 200, d } = answer(url, cookie);
    return new Response(JSON.stringify({ d }), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = real;
  }
}

test('which EMMA a ticket gets: Bern has the one of the app, Hamburg its own, all others none', async () => {
  const { service, tickets, bernReader, bernInvoices } = setup();
  assert.equal(await tickets.ofTicket('ham-1'), null, 'no sign-in yet: not Bern as a stand-in');
  assert.equal(await (await tickets.bridgeOf('ham-1')).isConnected(), false);

  await service.save('ham', ENTERED);
  const [bern, hamburg] = [(await tickets.ofTicket('bern-1'))!, (await tickets.ofTicket('ham-1'))!];
  assert.deepEqual([bern.hotelId, bern.home, bern.reader === bernReader, bern.invoices === bernInvoices], ['CHBRNPR', true, true, true]);
  assert.deepEqual([hamburg.hotelId, hamburg.home, hamburg.label], ['DEXXXPR', false, 'Hamburg-City']);
  assert.ok(hamburg.reader !== bernReader && (hamburg.invoices as unknown) !== bernInvoices);
  assert.equal(await tickets.ofTicket('wro-1'), null);
  assert.equal(await tickets.ofTicket('x-1'), null, 'a ticket without a team');
  assert.equal(await service.of(BERN), null, "Bern's team can never get another sign-in");
});

test("signing in: the person's first steps from Bern, the rest is Hamburg's own", async () => {
  const { service, tickets, signIns, rows } = setup();
  await service.save('ham', ENTERED);
  const hamburg = (await tickets.ofTicket('ham-1'))!;
  await withEmma(
    () => ({ d: { HotelId: 'DEXXXPR', ReservationId: '0100000001' } }),
    async (calls) => {
      await Promise.all([hamburg.reader.reservation('DEXXXPR', '0100000001'), hamburg.reader.reservation('DEXXXPR', '0100000001')]);
      assert.equal(signIns.length, 1, 'once for all who wait');
      assert.ok(calls.every((c) => c.cookie === 'SID=hamburg-1' && decodeURIComponent(c.url.pathname).includes("HotelId='DEXXXPR'")));
    },
  );
  const { adfsEmail, adfsPassword, totpSecret, sapUser, sapPassword, operatorCode, operatorPassword, hotelId } = signIns[0];
  assert.deepEqual([adfsEmail, adfsPassword, totpSecret], [BERN_LOGIN.adfsEmail, BERN_LOGIN.adfsPassword, BERN_LOGIN.totpSecret]);
  assert.deepEqual([sapUser, sapPassword, operatorCode, operatorPassword, hotelId], ['dexxxprf1', 'Geheim-HH-1', 'FD9001', 'Geheim-HH-2', 'DEXXXPR']);
  // Puzzel's own session row ("default") is not touched, and everything secret is encrypted.
  assert.deepEqual([...rows.keys()].sort(), ['emma-login:ham', 'emma:ham']);
  assert.doesNotMatch(JSON.stringify([...rows.values()]), SECRETS);
});

test("Hamburg's session has run out: a new one for Hamburg, and not again right after", async () => {
  const { service, tickets, signIns } = setup();
  await service.save('ham', ENTERED);
  const { reader } = (await tickets.ofTicket('ham-1'))!;
  await withEmma(
    () => ({ status: 401 }),
    async () => {
      for (let i = 0; i < 4; i++) await assert.rejects(reader.reservation('DEXXXPR', '0100000001'), /Anmeldung abgelaufen/);
    },
  );
  assert.equal(signIns.length, 1);
});

test('a wrong password: three tries with pauses, then only a person starts again', async () => {
  const s = setup({ signIn: async (o) => Promise.reject(new Error(`SAP abgelehnt — Passwort ${o.sapPassword} falsch, siehe Admin → EMMA`)) });
  await s.service.save('ham', ENTERED);
  const { reader } = (await s.tickets.ofTicket('ham-1'))!;
  const noon = new Date('2027-01-05T11:00:00Z');
  for (let i = 1; i <= MAX_REFUSED; i++) {
    assert.equal(await reader.isAvailable(noon), true);
    await assert.rejects(reader.reservation('DEXXXPR', '0100000001'));
    await assert.rejects(reader.reservation('DEXXXPR', '0100000001'));
    assert.equal(s.signIns.length, i, 'not again during the pause');
    assert.equal(await reader.isAvailable(noon), false);
    s.rows.get('emma:ham')!.loginBlockedUntil = new Date(0);
  }
  assert.equal(await reader.isAvailable(noon), false);
  await assert.rejects(reader.reservation('DEXXXPR', '0100000001'));
  assert.equal(s.signIns.length, MAX_REFUSED);

  const [view] = await s.service.list();
  assert.deepEqual([view.stopped, view.lastError], [true, 'SAP abgelehnt — Passwort *** falsch, siehe Admin → Puzzel']);
  assert.deepEqual(await s.service.test('ham'), { ok: false, error: view.lastError });
  assert.equal(s.signIns.length, MAX_REFUSED + 1, 'a person may try at any time');
  await s.service.save('ham', { ...ENTERED, sapPassword: 'Geheim-HH-3' });
  assert.deepEqual([(await s.service.list())[0].stopped, await reader.isAvailable(noon)], [false, true]);
});

test('switched off together with EMMA under Admin → EMMA; and not without the first steps', async () => {
  const off = setup({ enabled: false });
  await off.service.save('ham', ENTERED);
  assert.equal(await (await off.tickets.ofTicket('ham-1'))!.reader.isAvailable(new Date('2027-01-05T11:00:00Z')), false);
  assert.equal(await (await off.tickets.bridgeOf('ham-1')).isConnected(), false);
  assert.equal((await off.service.test('ham')).ok, false);
  assert.equal(off.signIns.length, 0);

  const without = setup({ bern: null });
  await without.service.save('ham', ENTERED);
  assert.match((await without.service.list())[0].problem ?? '', /ersten Schritte/);
  assert.equal(await without.tickets.ofTicket('ham-1'), null);
});

test("the admin page: refuses Bern's data, shows no password, and says whether it is another hotel now", async () => {
  const { service, rows } = setup();
  await assert.rejects(service.save('ham', { ...ENTERED, hotelId: 'CHBRNPR' }), /von Bern/);
  await assert.rejects(service.save('ham', { ...ENTERED, sapUser: 'chxxxprf2' }), /von Bern/);
  await assert.rejects(service.save('bern', ENTERED), /Admin → EMMA/);
  assert.equal(rows.size, 0);

  assert.equal(await service.save('ham', ENTERED), true);
  assert.equal(await service.save('ham', { ...ENTERED, sapPassword: undefined }), false);
  await assert.rejects(service.save('wro', ENTERED), /einem anderen Hotel/);
  const views = await service.list();
  assert.deepEqual(views.map((v) => [v.hotel, v.hotelId, v.sapUser, v.hasSapPassword, v.hasOperatorPassword, v.problem]), [['Hamburg-City', 'DEXXXPR', 'dexxxprf1', true, true, null]]);
  assert.doesNotMatch(JSON.stringify(views), SECRETS);

  await service.remove('ham');
  assert.deepEqual([rows.size, (await service.list())[0].stored], [0, false]);
});

test('the test: signs in and counts the arrivals of that hotel, without a name', async () => {
  const { service } = setup();
  await service.save('ham', ENTERED);
  const result = await withEmma(
    () => ({ d: { results: [{ HotelId: 'DEXXXPR', ReservationId: '0100000001', MainGuestName: 'BEISPIEL, MIA' }, { HotelId: 'CHBRNPR', ReservationId: '0100000002' }] } }),
    async (calls) => {
      const r = await service.test('ham');
      assert.match(calls[0].url.searchParams.get('$filter') ?? '', /^HotelId eq 'DEXXXPR' and ArrivalDate eq /);
      return r;
    },
  );
  assert.deepEqual(result, { ok: true, hotelId: 'DEXXXPR', arrivals: 1, bernSignedIn: true });
});

// ---------------------------------------------------------------------------
// A sign-in reads only its own hotel
// ---------------------------------------------------------------------------

test('a reader refuses to ask for another hotel, and leaves out rows of one', async () => {
  const access: EmmaAccess = {
    hotelId: 'DEXXXPR',
    isOn: async () => true,
    session: async () => ({ jar: new EmmaCookieJar(), root: 'https://emma.example.com', sapClient: '100', savedAt: 'now' }),
    signInAgain: async () => undefined,
  };
  const reader = new EmmaReader(access);
  await withEmma(
    (url) => ({ d: url.pathname.endsWith('Reservations') ? { results: [{ HotelId: 'CHBRNPR', ReservationId: '1' }, { HotelId: 'DEXXXPR', ReservationId: '2' }] } : { HotelId: 'CHBRNPR', ReservationId: '0100000001' } }),
    async (calls) => {
      for (const ask of [
        () => reader.reservation('CHBRNPR', '0100000001'),
        () => reader.guests('CHBRNPR', '0100000001'),
        () => reader.staysOn('CHBRNPR', 'ArrivalDate', '2027-01-05'),
        () => reader.staysOfName('CHBRNPR', 'Beispiel, Mia*'),
        () => reader.staysOfNumber('CHBRNPR', '4417882310'),
        () => reader.reservationOfInvoice('CHBRNPR', 'AIS0TEST01'),
      ]) {
        await assert.rejects(ask, /gehört zu einem anderen Hotel/);
      }
      assert.equal(calls.length, 0, 'nothing was sent');
      assert.equal(await reader.reservation('DEXXXPR', '0100000001'), null);
      assert.equal(await reader.reservationOfInvoice('DEXXXPR', 'AIS0TEST01'), null);
      assert.deepEqual((await reader.staysOfName('DEXXXPR', 'Beispiel, Mia*')).map((r) => r.ReservationId), [undefined, '2']);
    },
  );
  const uri = (id: string) => ({ __metadata: { uri: `https://emma.example.com/Reservations(HotelId='${id}',ReservationId='1')` } });
  assert.deepEqual([hotelOfRow(uri('DEXXXPR')), hotelOfRow({ HotelId: 'CHBRNPR', ...uri('X') }), hotelOfRow({})], ['DEXXXPR', 'CHBRNPR', null]);
});

// ---------------------------------------------------------------------------
// A ticket that moves to another hotel
// ---------------------------------------------------------------------------

test('a ticket that moves to another hotel loses what was found and confirmed in the first one', async () => {
  const forgotten: string[][] = [];
  const updates: string[] = [];
  const prisma = {
    puzzelTicket: {
      findUnique: async ({ where }: { where: { reference: string } }) => ({ id: where.reference, listFingerprint: 'f', teamId: where.reference === '3' ? null : 'bern' }),
      update: async ({ where }: { where: { id: string } }) => void updates.push(where.id),
    },
  };
  const drafts = { forgetReservations: async (ids: string[]) => void (assert.ok(!updates.includes(ids[0]), 'before the ticket has the new team'), forgotten.push(ids)) };
  const sync = new PuzzelSyncService(prisma as never, {} as never, {} as never, {} as never, drafts as never, {} as never, {} as never);
  const row = (ref: string) => ({ puzzelId: ref, ref, subject: 's', status: 'OPEN', tags: [], categories: {} }) as never;
  const lists = (team: object, refs: string[]) => ({ teams: [BERN, HAMBURG], perTeam: [{ team, active: refs.map(row), closed: [] }], lookups: new Map(), warnings: [] });
  const save = (l: object) => (sync as unknown as { saveLists(l: object, now: Date): Promise<unknown> }).saveLists(l, new Date());
  await save(lists(BERN, ['1', '2']));
  assert.deepEqual([forgotten, updates], [[], ['1', '2']]);
  updates.length = 0;
  await save(lists(HAMBURG, ['1', '3']));
  assert.deepEqual([forgotten, updates], [[['1'], ['3']], ['1', '3']]);
});

test('forgetReservations: decisions and search go, then the invoices of the draft are brought in line', async () => {
  const done: string[] = [];
  const prisma = {
    puzzelTicketReservation: { deleteMany: async ({ where }: { where: object }) => void done.push(JSON.stringify(where)) },
    $executeRaw: async (sql: TemplateStringsArray, ...values: unknown[]) => void done.push(`${sql.join('?').replace(/\s+/g, ' ').trim()} ${JSON.stringify(values)}`),
    $transaction: async (work: Promise<unknown>[]) => Promise.all(work),
    puzzelReplyDraft: { findUnique: async ({ where }: { where: { ticketId: string } }) => void done.push(`draft ${where.ticketId}`) },
  };
  await new PuzzelDraftService(prisma as never, {} as never).forgetReservations(['t1', 't2']);
  assert.equal(done[0], '{"ticketId":{"in":["t1","t2"]}}');
  assert.match(done[1], /^UPDATE "PuzzelTicketAnalysis" SET "details" = "details" - 'reservationSearch' - 'platformInvoices' - 'invoiceGaps' WHERE "ticketId" = ANY \(\?\)/);
  assert.deepEqual(done.slice(2), ['draft t1', 'draft t2']);
});

// ---------------------------------------------------------------------------
// Nowhere else
// ---------------------------------------------------------------------------

const SRC = join(__dirname, '..');
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
  .map((f) => ({ file: f.split(sep).join('/'), text: readFileSync(join(SRC, f), 'utf8') }));
const filesWith = (what: RegExp) => sources.filter((s) => what.test(s.text)).map((s) => s.file).sort();

test('no other part of the app can use the sign-ins of the other hotels', () => {
  assert.ok(sources.length > 200, 'looked at the whole app');
  const outside = (what: RegExp) => filesWith(what).filter((f) => !f.startsWith('puzzle/'));
  assert.deepEqual(outside(/PuzzelHotelEmma|PuzzelTicketHotel|puzzel-hotel-emma|puzzel-ticket-hotel|emma-login:/), []);
  assert.deepEqual(outside(/puzzelSession\b/), [], "Puzzel's table is Puzzel's alone");
  assert.equal(Reflect.getMetadata('exports', PuzzleModule), undefined, 'the module hands out nothing');
});

test("within Puzzel only one place chooses between Bern's EMMA and another hotel's", () => {
  const inside = (what: RegExp) => filesWith(what).filter((f) => f.startsWith('puzzle/')).map((f) => f.slice('puzzle/'.length));
  const chooser = 'puzzel-ticket-hotel.service.ts';
  assert.deepEqual(inside(/import \{[^}]*\bEmmaService\b[^}]*\} from '\.\.\/emma\/emma\.service'/), ['puzzel-emma-reader.service.ts', chooser]);
  assert.deepEqual(inside(/import \{[^}]*\bPuzzelEmmaReaderService\b/), [chooser, 'puzzle.module.ts']);
  assert.deepEqual(inside(/import \{[^}]*\bPuzzelHotelEmmaService\b/), ['puzzel-hotel-emma.controller.ts', chooser, 'puzzle.module.ts']);
});

test('only admins reach the page for it', () => {
  assert.deepEqual(Reflect.getMetadata(ROLES_KEY, PuzzelHotelEmmaController), [UserRole.ADMIN]);
  assert.ok(relative(SRC, __dirname) === 'puzzle');
});
