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
import { EmmaReader, hotelOfRow, type EmmaAccess, type EmmaReservationReader, type HotelLook } from './puzzel-emma-reader.service';
import { MAX_ATTEMPTS, MAX_REFUSED, SIGN_IN_PAUSE_MS, afterFailure, hotelEmmaLoginFrom, hotelEmmaProblem, isStopped, maySignIn, mergeHotelEmma, operatorAnswer, otherHotelIds, wasRefused, withoutSecrets, worthAnotherTry, type HotelEmmaLogin } from './puzzel-hotel-emma';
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
  let state = { ...fresh, ...afterFailure(fresh, 1, now) };
  assert.deepEqual([maySignIn(state, later(9 * MIN)), maySignIn(state, later(11 * MIN))], [false, true]);
  state = { ...state, ...afterFailure(state, 1, now) };
  assert.deepEqual([maySignIn(state, later(59 * MIN)), maySignIn(state, later(61 * MIN))], [false, true]);
  state = { ...state, ...afterFailure(state, 1, now) };
  assert.deepEqual([state.failedLogins, isStopped(state), maySignIn(state, later(365 * 24 * 60 * MIN))], [MAX_REFUSED, true, false]);

  // No network, or getting lost on the way, says nothing about the password: pause, but no count.
  assert.equal(afterFailure(fresh, 0, now).failedLogins, 0);
  assert.deepEqual(['The operation was aborted due to timeout', 'connect ECONNREFUSED', 'EMMA HTTP Property step failed (400): network'].map(wasRefused), [false, false, true]);
  // One that works for a moment only is not repeated all the time either.
  assert.equal(maySignIn({ ...fresh, lastLoginAt: now }, later(SIGN_IN_PAUSE_MS - 1)), false);
});

test('trying again at once: when EMMA lost its way, or said no without a reason, but not after a clear refusal', () => {
  const cases: [string, boolean, boolean][] = [
    // text, refused, worth another try
    ['Angemeldet, aber EMMA zeigt für DEXXXPR keine Reservierungen. Stimmt die Hotel-Kennung?', false, true],
    ['Angemeldet, aber EMMA gibt keine Daten: EMMA HTTP: CSRF token missing (session expired?).', false, true],
    ['EMMA HTTP-Login unvollständig nach 18 Schritten (letzte URL: https://emma.example.com/x).', false, true],
    ['EMMA HTTP-Login unvollständig nach 18 Schritten (letzte URL: https://a.example.com) (nach ADFS-Passwort: MFA/TOTP oder SAML — prüfe TOTP-Seed und Server-Uhrzeit).', true, false],
    ['fetch failed', false, true],
    ['EMMA HTTP Stage 3: SAP-Logon abgelehnt (HTTP 200, kein Redirect). ADFS/MFA war OK', true, true],
    ['EMMA HTTP Stage 3: SAP abgelehnt — Name or password is incorrect', true, false],
    ['EMMA HTTP Stage 2: 2FA-Code abgelehnt (2FA-Schlüssel und Server-Uhrzeit prüfen).', true, false],
    ['EMMA HTTP Property step failed (400): keine Reservierungen', true, false],
  ];
  assert.deepEqual(cases.map(([text]) => [text, wasRefused(text), worthAnotherTry(text)]), cases);
});

test('another id for the hotel: named by EMMA, or the shared user without its ending; never a taken one', () => {
  const taken = [{ hotel: 'Bern', hotelId: 'CHBRNPR', sapUser: 'chbrnprf2' }];
  const login = { ...ENTERED, hotelId: 'DEXXXPRF' };
  assert.deepEqual(otherHotelIds(login, [], taken), ['DEXXXPR']);
  assert.deepEqual(otherHotelIds({ ...login, sapUser: 'someone' }, [], taken), ['DEXXXPR'], 'the F from the user got into the id');
  assert.deepEqual(otherHotelIds({ ...login, hotelId: 'DEXXXPR' }, [], taken), [], 'right already');
  assert.deepEqual(otherHotelIds({ ...login, hotelId: 'DEXXXPR', sapUser: 'chbrnprf3' }, ['CHBRNPR', ' deyyyps '], taken), ['DEYYYPS'], "never Bern's");
});

test('what EMMA says to an operator step in spite of its 200', () => {
  assert.equal(operatorAnswer('CheckSharedUser', { sapMessage: null, body: '{"d":{"CheckSharedUser":{"__metadata":{"type":"x"},"Type":"E","Message":"Operator nicht bekannt"}}}' }), 'CheckSharedUser: Type: E, Message: Operator nicht bekannt');
  assert.equal(operatorAnswer('SetDefaultHotel', { sapMessage: '{"severity":"error","message":"No hotel"}', body: '' }), 'SetDefaultHotel: severity: error, message: No hotel');
  assert.equal(operatorAnswer('SetDefaultHotel', { sapMessage: null, body: '' }), null);
  assert.equal(operatorAnswer('SetDefaultHotel', { sapMessage: null, body: '{"d":{"Type":"S","Message":"Default hotel saved"}}' }), null, 'a success explains nothing');
  assert.equal(operatorAnswer('SetDefaultHotel', { sapMessage: null, body: '{"d":{"Type":"E","Message":"No hotel"}}' }), 'SetDefaultHotel: Type: E, Message: No hotel');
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
    waited = 0;
    const again = await nextOtp(BERN_LOGIN.totpSecret, 'dexxxprf1', wait, true);
    assert.notEqual(again, hamburg, 'a sign-in that starts over takes a new code');
    assert.ok(waited > 0 && waited <= 31_000);
  } finally {
    Date.now = realNow;
  }
});

// ---------------------------------------------------------------------------
// The service, with a small in-memory database
// ---------------------------------------------------------------------------

type Row = Record<string, unknown> & { id: string };

/** Everything an app part could write to is missing here: a write to Bern's settings would fail the test. */
type Setup = {
  signIn?: (o: EmmaLoginOpts) => Promise<void>;
  enabled?: boolean;
  bern?: object | null;
  /** What EMMA shows of a hotel, by the number of the sign-in and how often the hotel was chosen again. Real: the lists are read. */
  look?: 'real' | ((hotelId: string, signIn: number, chosen: string[]) => Partial<HotelLook>);
};

function setup(opts: Setup = {}) {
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
  const chosen: string[] = [];
  let looks = 0;
  class Service extends PuzzelHotelEmmaService {
    protected override async openSession(o: EmmaLoginOpts) {
      signIns.push(o);
      await opts.signIn?.(o);
      return EmmaCookieJar.fromJSON([{ name: 'SID', value: `hamburg-${signIns.length}`, domain: 'emma.example.com', path: '/' } as never]);
    }
    protected override async bernSignedIn() {
      return true;
    }
    protected override async chooseHotel(_jar: EmmaCookieJar, o: EmmaLoginOpts & { hotelId: string }) {
      chosen.push(o.hotelId);
    }
    protected override async pause() {}
    protected override async lookAt(...args: Parameters<PuzzelHotelEmmaService['lookAt']>): Promise<HotelLook> {
      looks++;
      if (opts.look === 'real') return super.lookAt(...args);
      return { shown: true, arrivals: 7, others: [], ...opts.look?.(args[1], signIns.length, chosen) };
    }
    protected override async hotelsListed(...args: Parameters<PuzzelHotelEmmaService['hotelsListed']>): Promise<string[]> {
      return opts.look === 'real' ? super.hotelsListed(...args) : [];
    }
  }
  const service = new Service(prisma as never, cipher as never, settings as never);
  const never = async () => assert.fail("Bern's EMMA must not be asked");
  const bernReader = { isAvailable: never, reservation: never, guests: never, staysOn: never, staysOfName: never, staysOfNumber: never, reservationOfInvoice: never } as unknown as EmmaReservationReader;
  const bernInvoices = { isReady: never, fetchReservationInvoices: never, fetchInvoicePdfs: never };
  const tickets = new PuzzelTicketHotelService(prisma as never, bernReader, bernInvoices as never, service);
  return { service, tickets, rows, signIns, chosen, looks: () => looks, bernReader, bernInvoices };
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

test('the test: signs in and counts the arrivals of that hotel, without a name and without cancelled ones', async () => {
  const { service } = setup({ look: 'real' });
  await service.save('ham', ENTERED);
  const mine = { HotelId: 'DEXXXPR', ReservationId: '0100000001', Status: '03', MainGuestName: 'BEISPIEL, MIA' };
  const result = await withEmma(
    () => ({ d: { results: [mine, mine, { ...mine, ReservationId: '0100000003', Status: '06' }, { HotelId: 'CHBRNPR', ReservationId: '0100000002' }] } }),
    async (calls) => {
      const r = await service.test('ham');
      assert.match(calls[0].url.searchParams.get('$filter') ?? '', /^HotelId eq 'DEXXXPR' and ArrivalDate eq /);
      return r;
    },
  );
  assert.deepEqual(result, { ok: true, hotelId: 'DEXXXPR', was: null, arrivals: 1, attempts: 1, bernSignedIn: true });
});

test('let in without seeing the hotel is no sign-in: it goes on until EMMA shows it', async () => {
  // Shown from the third sign-in on.
  const s = setup({ look: (_, n) => ({ shown: n >= 3, arrivals: n >= 3 ? 41 : 0 }) });
  await s.service.save('ham', ENTERED);
  assert.deepEqual(await s.service.test('ham'), { ok: true, hotelId: 'DEXXXPR', was: null, arrivals: 41, attempts: 3, bernSignedIn: true });
  assert.deepEqual([s.signIns.length, s.chosen], [3, ['DEXXXPR', 'DEXXXPR']], 'the hotel is chosen once more before starting over');
  const [view] = await s.service.list();
  assert.deepEqual([!!view.signedInAt, view.lastError], [true, null]);
});

test('EMMA never shows the hotel: said plainly, nothing is searched with it, and it goes on by itself after a pause', async () => {
  const s = setup({ look: () => ({ shown: false, arrivals: 0, others: ['CHBRNPR'] }) });
  await s.service.save('ham', { ...ENTERED, operatorCode: '', operatorPassword: '' });
  const result = await s.service.test('ham');
  assert.ok(!result.ok);
  assert.match(result.error, /EMMA zeigt für DEXXXPR keine Reservierungen.*welche von CHBRNPR.*Es fehlt auch der Operator-Code/);
  assert.deepEqual([s.signIns.length, s.chosen], [MAX_ATTEMPTS, []]);
  const [view] = await s.service.list();
  assert.deepEqual([view.signedInAt, view.stopped, !!view.pausedUntil], [null, false, true], 'no password was refused');
  const { reader } = (await s.tickets.ofTicket('ham-1'))!;
  assert.equal(await reader.isAvailable(new Date('2027-01-05T11:00:00Z')), false);
  await assert.rejects(reader.staysOfName('DEXXXPR', 'Beispiel, Mia*'), /nach einer Pause/, 'an error, not "no such guest"');
  s.rows.get('emma:ham')!.loginBlockedUntil = new Date(0);
  assert.equal(await reader.isAvailable(new Date('2027-01-05T11:00:00Z')), true);
  await assert.rejects(reader.staysOfName('DEXXXPR', 'Beispiel, Mia*'));
  assert.equal(s.signIns.length, 2 * MAX_ATTEMPTS);
});

test('the wrong hotel id: a person who tests gets the right one, by itself it only says so', async () => {
  const entered = { ...ENTERED, hotelId: 'DEXXXPRF' };
  const s = setup({ look: (id) => ({ shown: id === 'DEXXXPR', arrivals: id === 'DEXXXPR' ? 58 : 0 }) });
  await s.service.save('ham', entered);
  const { reader } = (await s.tickets.ofTicket('ham-1'))!;
  await assert.rejects(reader.staysOfName('DEXXXPRF', 'Beispiel, Mia*'), /unter DEXXXPRF keine Reservierungen, aber unter DEXXXPR.*Anmeldung testen/);
  let [view] = await s.service.list();
  assert.deepEqual([s.signIns.length, view.stopped, view.hotelId], [1, true, 'DEXXXPRF'], 'trying again does not help');

  let forgotten = 0;
  await s.service.startTest('ham', async () => void forgotten++);
  [view] = await s.service.list();
  assert.deepEqual(view.test, { step: null, result: { ok: true, hotelId: 'DEXXXPR', was: 'DEXXXPRF', arrivals: 58, attempts: 1, bernSignedIn: true } });
  assert.deepEqual([view.hotelId, view.stopped, view.lastError, forgotten], ['DEXXXPR', false, null, 1]);
  assert.equal(s.chosen.at(-1), 'DEXXXPR', 'and the right hotel is chosen in EMMA');
  assert.equal((await s.tickets.ofTicket('ham-1'))!.hotelId, 'DEXXXPR');
  assert.deepEqual([view.hasSapPassword, view.hasOperatorPassword], [true, true]);
});

test('a clear refusal is not repeated, one without a reason only until the brake', async () => {
  const clear = setup({ signIn: async () => Promise.reject(new Error('EMMA HTTP Stage 3: SAP abgelehnt — Name or password is incorrect')) });
  await clear.service.save('ham', ENTERED);
  assert.equal((await clear.service.test('ham')).ok, false);
  assert.equal(clear.signIns.length, 1);

  const silent = setup({ signIn: async () => Promise.reject(new Error('EMMA HTTP Stage 3: SAP-Logon abgelehnt (HTTP 200, kein Redirect).')) });
  await silent.service.save('ham', ENTERED);
  assert.equal((await silent.service.test('ham')).ok, false);
  assert.deepEqual([silent.signIns.length, (await silent.service.list())[0].stopped], [MAX_REFUSED, true]);
});

test('a session is looked at again from time to time, once for all who wait', async () => {
  let shown = true;
  const s = setup({ look: () => ({ shown }) });
  await s.service.save('ham', ENTERED);
  const { reader } = (await s.tickets.ofTicket('ham-1'))!;
  const realNow = Date.now;
  await withEmma(
    () => ({ d: { results: [{ HotelId: 'DEXXXPR', ReservationId: '0100000001' }] } }),
    async () => {
      const ask = () => reader.staysOfName('DEXXXPR', 'Beispiel, Mia*');
      await ask();
      await ask();
      assert.deepEqual([s.signIns.length, s.looks()], [1, 1]);
      try {
        Date.now = () => realNow() + 11 * MIN;
        await Promise.all([ask(), ask(), ask()]);
        assert.deepEqual([s.signIns.length, s.looks()], [1, 2]);
        // EMMA has lost the hotel: a new sign-in instead of empty lists.
        shown = false;
        Date.now = () => realNow() + 22 * MIN;
        s.rows.get('emma:ham')!.lastLoginAt = new Date(0);
        await assert.rejects(ask(), /keine Reservierungen/);
        assert.ok(s.signIns.length > 1);
      } finally {
        Date.now = realNow;
      }
    },
  );
});

test('EMMA answers an error for a hotel it does not know: the same as an empty list', async () => {
  const s = setup({ look: 'real' });
  await s.service.save('ham', { ...ENTERED, hotelId: 'DEXXXPRF' });
  const result = await withEmma(
    (url) => (/HotelId eq 'DEXXXPR'/.test(url.searchParams.get('$filter') ?? '') ? { d: { results: [{ HotelId: 'DEXXXPR', ReservationId: '0100000001' }] } } : { status: 403 }),
    () => s.service.test('ham'),
  );
  assert.ok(result.ok && result.hotelId === 'DEXXXPR' && result.was === 'DEXXXPRF');
});

test('the hotel EMMA shows by itself is tried too, when the id cannot be guessed', async () => {
  const s = setup({ look: 'real' });
  await s.service.save('ham', { ...ENTERED, hotelId: 'HAMBURG', sapUser: 'someone' });
  const row = { ReservationId: '0100000001', __metadata: { uri: "https://emma.example.com/Reservations(HotelId='DEYYYPS',ReservationId='0100000001')" } };
  await withEmma(
    (url) => {
      const asked = /HotelId eq '(\w+)'/.exec(url.searchParams.get('$filter') ?? '')?.[1];
      return { d: { results: !asked || asked === 'DEYYYPS' ? [row] : [] } };
    },
    async (calls) => {
      const result = await s.service.test('ham');
      assert.ok(result.ok && result.hotelId === 'DEYYYPS' && result.was === 'HAMBURG');
      const without = calls.filter((c) => !/HotelId eq/.test(c.url.searchParams.get('$filter') ?? ''));
      assert.deepEqual(without.map((c) => c.url.searchParams.get('$select')), ['HotelId,ReservationId'], 'nothing about a guest');
    },
  );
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
      updateMany: async ({ where }: { where: { id: string } }) => ({ count: updates.push(where.id) }),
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
