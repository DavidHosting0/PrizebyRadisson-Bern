import { dateTimeFormat } from '@housekeeping/shared';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { PuzzelSession, PuzzelTeam } from '@prisma/client';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { EmmaCookieJar, type StoredCookie } from '../emma/emma-cookie-jar';
import { emmaHttpLogin, emmaHttpProbeOData, emmaHttpPropertyLogin } from '../emma/emma-http-auth';
import { fetchEmmaInvoicePdf, fetchEmmaInvoices } from '../emma/emma-invoice-fetch';
import { emmaServerRoot, type EmmaLoginOpts } from '../emma/emma-login-types';
import { EMMA_DEFAULT_SAP_CLIENT } from '../emma/emma-odata-client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService, type EmmaLoginStored } from '../settings/settings.service';
import type { UpdateHotelEmmaDto } from './dto/update-hotel-emma.dto';
import { EmmaReader, homeHotelId, type EmmaAccess, type EmmaSession, type HotelLook } from './puzzel-emma-reader.service';
import {
  LAST_TRY_MS,
  MAX_ATTEMPTS,
  MAX_REFUSED,
  SIGN_IN_LIMIT_MS,
  afterFailure,
  hotelEmmaLoginFrom,
  hotelEmmaProblem,
  isBlocked,
  isStopped,
  maySignIn,
  mergeHotelEmma,
  operatorAnswer,
  otherHotelIds,
  wasRefused,
  withoutSecrets,
  worthAnotherTry,
  type EmmaInvoiceReads,
  type HotelEmma,
  type HotelEmmaLogin,
  type TakenEmma,
} from './puzzel-hotel-emma';
import { hotelLabel, isHomeTeam } from './puzzel-hotels';
import { readPuzzelConfig, safeErrorText } from './puzzel-sync-logic';

/**
 * The EMMA sign-ins of the hotels other than Bern, each for the Puzzel tickets
 * of its own team and nothing else.
 *
 * Kept apart from Bern's: they stand in Puzzel's own table PuzzelSession (what
 * was entered as "emma-login:<team id>", the session as "emma:<team id>", both
 * encrypted), only this service reads and writes them, and PuzzleModule
 * exports nothing. SettingsService and EmmaService, which the rest of the app
 * uses, do not know them. Of Bern's only the first steps are used (the
 * person's address, password and 2FA key); nothing of Bern's is written here.
 *
 * A sign-in counts only when EMMA then shows reservations of the hotel
 * (EmmaReader.look). EMMA also lets a person in without showing the hotel: its
 * lists are empty then, without an error, and every guest would be told that
 * the reservation cannot be found. So it is tried again a few times, and
 * looked at again from time to time.
 *
 * Which hotel a ticket belongs to is decided in one place:
 * puzzel-ticket-hotel.service.
 */

/** For the admin page, without passwords. */
export type HotelEmmaView = {
  teamId: string;
  hotel: string;
  hotelId: string | null;
  sapUser: string | null;
  hasSapPassword: boolean;
  operatorCode: string | null;
  hasOperatorPassword: boolean;
  /** Something is stored for this hotel. */
  stored: boolean;
  /** Why it cannot be used; null when it is complete. */
  problem: string | null;
  signedInAt: Date | null;
  lastError: string | null;
  /** After several refusals the server waits for a person. */
  stopped: boolean;
  pausedUntil: Date | null;
  /** The last "Anmeldung testen" since the server started; result null while it runs. */
  test: { step: string | null; result: HotelEmmaTest | null } | null;
};

export type HotelEmmaTest =
  /**
   * was: the id that had been entered, when EMMA knows the hotel by another one
   * (that is stored now). attempts: how often it took. bernSignedIn: Bern's own
   * session still works; null when it did not before.
   */
  | { ok: true; hotelId: string; was: string | null; arrivals: number; attempts: number; bernSignedIn: boolean | null }
  | { ok: false; error: string };

/** A sign-in that shows its hotel. */
type SignedIn = { jar: EmmaCookieJar; hotelId: string; look: HotelLook; attempts: number };

/** Signed in, but EMMA knows the hotel by another id than the one that was entered. Trying again does not help. */
class OtherHotelIdError extends Error {}

type Team = Pick<PuzzelTeam, 'id' | 'name'>;
type HotelLoginOpts = EmmaLoginOpts & { hotelId: string; onOperatorAnswer?: (line: string) => void };

const today = dateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });
const LOGIN = 'emma-login:';
const loginRow = (teamId: string) => `${LOGIN}${teamId}`;
const sessionRow = (teamId: string) => `emma:${teamId}`;
const NO_SESSION = { cookiesEnc: null, savedAt: null, lastLoginAt: null, failedLogins: 0, lastLoginError: null, loginBlockedUntil: null };
const CHANGED = 'Der Zugang wurde gerade geändert. Bitte noch einmal versuchen.';
/** After this time a session has to show its hotel again before it is used. */
const LOOK_AGAIN_MS = 10 * 60_000;
const NOT_SHOWN: HotelLook = { shown: false, arrivals: null, others: [] };

@Injectable()
export class PuzzelHotelEmmaService {
  private readonly log = new Logger(PuzzelHotelEmmaService.name);
  private readonly config = readPuzzelConfig();
  /** One sign-in at a time for each team; the others wait for it. */
  private readonly signingIn = new Map<string, Promise<SignedIn>>();
  /** What the running sign-in is doing, for the admin page. */
  private readonly steps = new Map<string, string>();
  private readonly tests = new Map<string, { result: HotelEmmaTest | null }>();
  /** Which session of a team has shown its hotel, and until when that counts. */
  private readonly looks = new Map<string, { savedAt: string; until: number; shown: Promise<boolean> }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    private readonly settings: SettingsService,
  ) {}

  /** The EMMA of this team's hotel, or null while it has no complete sign-in. Never Bern's. */
  async of(team: Team): Promise<HotelEmma | null> {
    if (isHomeTeam(team.name, this.config.defaultTeamName)) return null;
    const { login, problem } = await this.login(team.id);
    if (problem || !login?.hotelId) return null;
    const { hotelId } = login;
    const access: EmmaAccess = {
      hotelId,
      isOn: () => this.isOn(team.id),
      session: () => this.session(team.id, hotelId),
      signInAgain: (expired) => this.signInAgain(team.id, expired),
    };
    return { hotelId, label: hotelLabel(team.name), home: false, reader: new EmmaReader(access), invoices: this.invoicesOf(access) };
  }

  // -------------------------------------------------------------------------
  // Admin → Puzzel
  // -------------------------------------------------------------------------

  /** Every hotel other than Bern that is switched on or has a sign-in. */
  async list(): Promise<HotelEmmaView[]> {
    const [teams, logins, bern] = await Promise.all([this.prisma.puzzelTeam.findMany({ orderBy: { name: 'asc' } }), this.logins(), this.settings.getEmmaLoginSecrets()]);
    const shown = teams.filter((t) => !isHomeTeam(t.name, this.config.defaultTeamName) && (t.syncEnabled || logins.has(t.id)));
    const now = new Date();
    return Promise.all(
      shown.map(async (t): Promise<HotelEmmaView> => {
        const login = logins.get(t.id);
        const session = await this.row(t.id);
        return {
          teamId: t.id,
          hotel: hotelLabel(t.name),
          hotelId: login?.hotelId ?? null,
          sapUser: login?.sapUser ?? null,
          hasSapPassword: !!login?.sapPassword,
          operatorCode: login?.operatorCode ?? null,
          hasOperatorPassword: !!login?.operatorPassword,
          stored: !!login,
          problem: hotelEmmaProblem(login, this.taken(t.id, logins, bern)) ?? firstStepsProblem(bern),
          signedInAt: session?.cookiesEnc ? session.lastLoginAt : null,
          lastError: session?.lastLoginError ?? null,
          stopped: !!session && isStopped(session),
          pausedUntil: session && !isStopped(session) && isBlocked(session, now) ? session.loginBlockedUntil : null,
          test: this.testOf(t.id),
        };
      }),
    );
  }

  /** Store a hotel's sign-in. True when the team now stands for another hotel in EMMA than before. */
  async save(teamId: string, dto: UpdateHotelEmmaDto): Promise<boolean> {
    await this.otherTeam(teamId);
    const [logins, bern] = await Promise.all([this.logins(), this.settings.getEmmaLoginSecrets()]);
    const prev = logins.get(teamId) ?? {};
    const next = mergeHotelEmma(prev, dto);
    const problem = hotelEmmaProblem(next, this.taken(teamId, logins, bern));
    if (problem) throw new BadRequestException(problem);
    await this.prisma.$transaction([this.storeLogin(teamId, next), this.prisma.puzzelSession.deleteMany({ where: { id: sessionRow(teamId) } })]);
    this.forgetTest(teamId);
    return prev.hotelId !== next.hotelId;
  }

  private storeLogin(teamId: string, login: HotelEmmaLogin) {
    const id = loginRow(teamId);
    const data = { cookiesEnc: this.cipher.encrypt(JSON.stringify(login)), savedAt: new Date() };
    return this.prisma.puzzelSession.upsert({ where: { id }, create: { id, ...data }, update: data });
  }

  /** Forget a hotel's sign-in and its session. */
  async remove(teamId: string): Promise<void> {
    await this.otherTeam(teamId);
    await this.prisma.puzzelSession.deleteMany({ where: { id: { in: [loginRow(teamId), sessionRow(teamId)] } } });
    this.forgetTest(teamId);
  }

  /**
   * Sign in now (a person asked for it, so also during a pause) and read how
   * many arrive today: is it the right hotel? When EMMA knows the hotel by
   * another id than the one that was entered, that one is stored.
   */
  async test(teamId: string): Promise<HotelEmmaTest> {
    await this.otherTeam(teamId);
    try {
      const entered = (await this.login(teamId)).login?.hotelId;
      const before = await this.bernSignedIn();
      // One that runs by itself does not put a wrong hotel id right.
      await this.signingIn.get(teamId)?.catch(() => undefined);
      const { hotelId, look, attempts } = await this.signIn(teamId, true);
      return { ok: true, hotelId, was: entered && entered !== hotelId ? entered : null, arrivals: look.arrivals ?? 0, attempts, bernSignedIn: before ? await this.bernSignedIn() : null };
    } catch (e) {
      return { ok: false, error: safeErrorText(e) };
    }
  }

  /**
   * Start the test and wait for it only for a moment: several tries can take
   * longer than a web server waits. The page asks for the list until there is
   * a result. onOtherHotel: the team stands for another hotel than before.
   */
  async startTest(teamId: string, onOtherHotel: () => Promise<void>, waitMs = 20_000): Promise<void> {
    await this.otherTeam(teamId);
    const running = this.tests.get(teamId);
    if (running && !running.result) return;
    const test: { result: HotelEmmaTest | null } = { result: null };
    this.tests.set(teamId, test);
    const job = (async () => {
      const result = await this.test(teamId);
      if (result.ok && result.was) {
        await onOtherHotel().catch((e: unknown) => this.log.warn(`[Puzzel] Reservierungen des früheren Hotels nicht vergessen: ${safeErrorText(e)}`));
      }
      test.result = result;
    })().catch((e: unknown) => {
      test.result = { ok: false, error: safeErrorText(e) };
    });
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([job, new Promise<void>((r) => (timer = setTimeout(r, waitMs)))]);
    clearTimeout(timer);
  }

  private testOf(teamId: string): HotelEmmaView['test'] {
    const test = this.tests.get(teamId);
    return test ? { step: test.result ? null : (this.steps.get(teamId) ?? null), result: test.result } : null;
  }

  private forgetTest(teamId: string): void {
    if (this.tests.get(teamId)?.result) this.tests.delete(teamId);
    this.looks.delete(teamId);
  }

  private async otherTeam(teamId: string): Promise<Team> {
    const team = await this.prisma.puzzelTeam.findUnique({ where: { id: teamId }, select: { id: true, name: true } });
    if (!team) throw new NotFoundException('Puzzel-Team nicht gefunden');
    if (isHomeTeam(team.name, this.config.defaultTeamName)) throw new BadRequestException('Der EMMA-Zugang von Bern steht unter Admin → EMMA.');
    return team;
  }

  // -------------------------------------------------------------------------
  // What was entered
  // -------------------------------------------------------------------------

  private async logins(): Promise<Map<string, HotelEmmaLogin>> {
    const rows = await this.prisma.puzzelSession.findMany({ where: { id: { startsWith: LOGIN } } });
    return new Map(rows.map((r) => [r.id.slice(LOGIN.length), hotelEmmaLoginFrom(this.cipher.decryptSafe(r.cookiesEnc))]));
  }

  /** The hotels and users this team must not have: Bern's and those of the other teams. */
  private taken(teamId: string, logins: Map<string, HotelEmmaLogin>, bern: EmmaLoginStored | null): TakenEmma[] {
    const others = [...logins].filter(([id]) => id !== teamId).map(([, l]) => ({ hotel: 'einem anderen Hotel', hotelId: l.hotelId, sapUser: l.sapUser }));
    return [{ hotel: 'Bern', hotelId: homeHotelId(), sapUser: bern?.sapUser }, { hotel: 'Bern', hotelId: bern?.hotelId }, ...others];
  }

  private async login(teamId: string): Promise<{ login: HotelEmmaLogin | undefined; bern: EmmaLoginStored | null; problem: string | null }> {
    const [logins, bern] = await Promise.all([this.logins(), this.settings.getEmmaLoginSecrets()]);
    const login = logins.get(teamId);
    return { login, bern, problem: hotelEmmaProblem(login, this.taken(teamId, logins, bern)) ?? firstStepsProblem(bern) };
  }

  // -------------------------------------------------------------------------
  // Session
  // -------------------------------------------------------------------------

  /** Switched off together with Bern's EMMA (Admin → EMMA), and while its own sign-in is paused. */
  private async isOn(teamId: string): Promise<boolean> {
    if (process.env.EMMA_AUTO_SYNC === 'false' || !(await this.settings.isEmmaIntegrationEnabled())) return false;
    const row = await this.row(teamId);
    return !row || !isBlocked(row, new Date());
  }

  /** EMMA refused the sign-in several times: nothing goes on until an admin has tested it. */
  async waitsForAdmin(teamId: string): Promise<boolean> {
    const row = await this.row(teamId);
    return !!row && isStopped(row);
  }

  private row(teamId: string): Promise<PuzzelSession | null> {
    return this.prisma.puzzelSession.findUnique({ where: { id: sessionRow(teamId) } });
  }

  private async session(teamId: string, hotelId: string): Promise<EmmaSession> {
    let session = await this.storedSession(teamId);
    if (!session || !(await this.stillShows(teamId, hotelId, session))) {
      await (session ? this.signInAgain(teamId, session) : this.signIn(teamId, false));
      session = await this.storedSession(teamId);
    }
    // Another hotel was entered since this reader was made.
    if (!session || (await this.login(teamId)).login?.hotelId !== hotelId) throw new Error(CHANGED);
    return session;
  }

  private async storedSession(teamId: string): Promise<EmmaSession | null> {
    const [row, bern] = await Promise.all([this.row(teamId), this.settings.getEmmaLoginSecrets()]);
    const cookies = cookiesFrom(this.cipher.decryptSafe(row?.cookiesEnc));
    return cookies && row?.savedAt ? { jar: EmmaCookieJar.fromJSON(cookies), ...serverOf(bern), savedAt: row.savedAt.toISOString() } : null;
  }

  private async signInAgain(teamId: string, expired: EmmaSession): Promise<void> {
    const row = await this.row(teamId);
    // Somebody else was faster.
    if (row?.cookiesEnc && row.savedAt && row.savedAt.toISOString() > expired.savedAt) return;
    await this.signIn(teamId, false);
  }

  /** Does the stored session show its hotel? Asked once for all who wait, and not again for a while. */
  private stillShows(teamId: string, hotelId: string, session: EmmaSession): Promise<boolean> {
    const last = this.looks.get(teamId);
    if (last && last.savedAt === session.savedAt && last.until > Date.now()) return last.shown;
    const shown = this.lookAt(session, hotelId).then((look) => {
      if (!look.shown) this.log.warn(`[Puzzel] EMMA zeigt ${hotelId} nicht mehr, neue Anmeldung`);
      return look.shown;
    });
    const look = { savedAt: session.savedAt, until: Date.now() + LOOK_AGAIN_MS, shown };
    this.looks.set(teamId, look);
    const again = () => this.looks.get(teamId) === look && this.looks.delete(teamId);
    // No answer, or nothing shown: the next one looks for itself.
    shown.then((ok) => !ok && again(), again);
    return shown;
  }

  private signIn(teamId: string, byPerson: boolean): Promise<SignedIn> {
    const running = this.signingIn.get(teamId);
    if (running) return running;
    const job = this.runSignIn(teamId, byPerson).finally(() => {
      this.signingIn.delete(teamId);
      this.steps.delete(teamId);
    });
    this.signingIn.set(teamId, job);
    return job;
  }

  private async runSignIn(teamId: string, byPerson: boolean): Promise<SignedIn> {
    const [{ login, bern, problem }, row] = await Promise.all([this.login(teamId), this.row(teamId)]);
    if (problem || !login || !bern) throw new Error(problem ?? CHANGED);
    if (!(await this.settings.isEmmaIntegrationEnabled())) throw new Error('EMMA ist ausgeschaltet (Admin → EMMA).');
    const now = new Date();
    if (!byPerson && row && !maySignIn(row, now)) throw new Error('EMMA: Anmeldung abgelaufen, die nächste folgt nach einer Pause.');

    const id = sessionRow(teamId);
    const secrets = [login.sapPassword, login.operatorPassword, bern.adfsPassword, bern.totpSecret];
    const textOf = (e: unknown) => withoutSecrets(safeErrorText(e), secrets).replace(/Admin → EMMA/g, 'Admin → Puzzel');
    this.log.log(`[Puzzel] EMMA-Anmeldung für ${login.hotelId} (${byPerson ? 'von Hand' : 'automatisch'})`);
    const started = Date.now();
    let refused = 0;
    let signedIn: SignedIn | null = null;
    for (let attempt = 1; !signedIn; attempt++) {
      this.steps.set(teamId, attempt === 1 ? 'Anmeldung läuft …' : `Versuch ${attempt} von ${MAX_ATTEMPTS} …`);
      try {
        const left = SIGN_IN_LIMIT_MS - (Date.now() - started);
        signedIn = { ...(await within(left, this.attempt(teamId, login, bern, byPerson))), attempts: attempt };
      } catch (e) {
        const error = textOf(e);
        const other = e instanceof OtherHotelIdError;
        if (!other && wasRefused(error)) refused++;
        // Never more wrong passwords in a row than MAX_REFUSED: EMMA would lock the user the hotel works with.
        const mayRefuse = (row?.failedLogins ?? 0) + refused < MAX_REFUSED;
        const again = !other && attempt < MAX_ATTEMPTS && Date.now() - started < SIGN_IN_LIMIT_MS - LAST_TRY_MS && worthAnotherTry(error) && (mayRefuse || !wasRefused(error));
        this.log.warn(`[Puzzel] EMMA-Anmeldung für ${login.hotelId}, Versuch ${attempt}: ${error}`);
        if (again) {
          await this.pause(3000);
          continue;
        }
        const state = { failedLogins: other ? 0 : (row?.failedLogins ?? 0) };
        // A wrong hotel id stays wrong until a person has looked.
        const failed = { ...afterFailure(state, other ? MAX_REFUSED : refused, now), lastLoginError: error, cookiesEnc: null, savedAt: null };
        if (await this.isStill(teamId, login)) await this.prisma.puzzelSession.upsert({ where: { id }, create: { id, ...failed }, update: failed });
        throw new Error(error);
      }
    }
    if (!(await this.isStill(teamId, login))) throw new Error(CHANGED);
    if (signedIn.hotelId !== login.hotelId) {
      this.log.log(`[Puzzel] Hotel-Kennung ${login.hotelId} heißt in EMMA ${signedIn.hotelId}, übernommen`);
      await this.storeLogin(teamId, { ...login, hotelId: signedIn.hotelId });
    }
    const savedAt = new Date();
    const session = { ...NO_SESSION, cookiesEnc: this.cipher.encrypt(JSON.stringify(signedIn.jar.toJSON())), savedAt, lastLoginAt: savedAt };
    await this.prisma.puzzelSession.upsert({ where: { id }, create: { id, ...session }, update: session });
    this.looks.set(teamId, { savedAt: savedAt.toISOString(), until: Date.now() + LOOK_AGAIN_MS, shown: Promise.resolve(true) });
    return signedIn;
  }

  /** One go: all the way in, and then EMMA has to show the hotel. */
  private async attempt(teamId: string, login: HotelEmmaLogin, bern: EmmaLoginStored, byPerson: boolean): Promise<Omit<SignedIn, 'attempts'>> {
    const said: string[] = [];
    const opts: HotelLoginOpts = {
      adfsEmail: bern.adfsEmail!,
      adfsPassword: bern.adfsPassword!,
      totpSecret: bern.totpSecret!,
      baseUrl: bern.baseUrl,
      sapClient: bern.sapClient,
      sapUser: login.sapUser!,
      sapPassword: login.sapPassword!,
      operatorCode: login.operatorCode,
      operatorPassword: login.operatorPassword,
      hotelId: login.hotelId!,
      onOperatorAnswer: (line) => said.push(line),
    };
    const hasOperator = !!(opts.operatorCode && opts.operatorPassword);
    const jar = await this.openSession(opts);
    const server = { jar, ...serverOf(bern), savedAt: '' };
    const shows = async (hotelId: string): Promise<HotelLook> => {
      try {
        return await this.lookAt(server, hotelId, true);
      } catch (e) {
        // An error instead of an empty list says the same: EMMA does not show this hotel.
        if (!/antwortet mit HTTP/.test(safeErrorText(e))) throw e;
        said.push(safeErrorText(e));
        return NOT_SHOWN;
      }
    };

    const { hotelId } = opts;
    let look = await shows(hotelId);
    if (!look.shown && hasOperator) {
      // Choose the hotel once more in the same session, before starting all over.
      this.steps.set(teamId, 'Angemeldet, EMMA zeigt das Hotel aber noch nicht. Hotel wird noch einmal gewählt …');
      await this.chooseHotel(jar, opts);
      look = await shows(hotelId);
    }
    if (look.shown) return { jar, hotelId, look };

    const taken = this.taken(teamId, await this.logins(), bern);
    // Only to find out why: an error here tells nothing.
    const listed = [...new Set([...look.others, ...(await this.hotelsListed(server).catch(() => []))])].filter((h) => h !== hotelId);
    for (const other of otherHotelIds(login, listed, taken)) {
      if (!(await shows(other)).shown) continue;
      if (!byPerson) {
        throw new OtherHotelIdError(`EMMA zeigt unter ${hotelId} keine Reservierungen, aber unter ${other}. Bitte unter Admin → Puzzel auf «Anmeldung testen» klicken, dann wird ${other} übernommen.`);
      }
      if (hasOperator) await this.chooseHotel(jar, { ...opts, hotelId: other });
      const right = await shows(other);
      if (right.shown) return { jar, hotelId: other, look: right };
    }
    const instead = listed.length ? ` Stattdessen kommen welche von ${listed.join(', ')}.` : '';
    const operator = hasOperator ? '' : ' Es fehlt auch der Operator-Code mit Passwort, den EMMA nach der Anmeldung verlangt.';
    const answer = said.length ? ` EMMA dazu: ${[...new Set(said)].join('; ')}` : '';
    throw new Error(`Angemeldet, aber EMMA zeigt für ${hotelId} keine Reservierungen. Stimmt die Hotel-Kennung?${instead}${operator}${answer}`);
  }

  protected pause(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }

  /** Not changed or removed while signing in: a session belongs to what it was opened with. */
  private async isStill(teamId: string, login: HotelEmmaLogin): Promise<boolean> {
    return JSON.stringify((await this.logins()).get(teamId)) === JSON.stringify(login);
  }

  /** The way into EMMA, the same as Bern's, with a cookie jar of its own. */
  protected async openSession(opts: HotelLoginOpts): Promise<EmmaCookieJar> {
    const progress = (m: string) => this.log.debug(m);
    // The operator step is done here, to hear what EMMA says to it. A code for each go: EMMA takes none twice.
    const { jar } = await emmaHttpLogin({ ...opts, operatorCode: undefined, operatorPassword: undefined, eachCodeOnce: true, progress });
    if (opts.operatorCode && opts.operatorPassword) await this.chooseHotel(jar, opts);
    const { root, sapClient } = serverOf(opts);
    const probe = await emmaHttpProbeOData(jar, root, sapClient);
    if (!probe.ok) throw new Error(`Angemeldet, aber EMMA gibt keine Daten: ${probe.reason}`);
    return jar;
  }

  /** The last step of a sign-in: which hotel, and who works there. */
  protected async chooseHotel(jar: EmmaCookieJar, opts: HotelLoginOpts): Promise<void> {
    const { root, sapClient } = serverOf(opts);
    await emmaHttpPropertyLogin(jar, root, sapClient, opts.hotelId, opts.operatorCode!, opts.operatorPassword!, (m) => this.log.debug(m), (step, answer) => {
      const line = operatorAnswer(step, answer);
      if (line) opts.onOperatorAnswer?.(line);
    });
  }

  /** What this session shows of a hotel. Only looks, and never signs in. */
  protected lookAt(session: EmmaSession, hotelId: string, count = false): Promise<HotelLook> {
    return onlyWith(session, hotelId).look(today.format(new Date()), count);
  }

  /** Which hotel EMMA shows this session when none is asked for. */
  protected hotelsListed(session: EmmaSession): Promise<string[]> {
    return onlyWith(session, '').hotelsListed(today.format(new Date()));
  }

  /** Signing in here must not sign Bern out: same person, same first steps. Only looks. */
  protected async bernSignedIn(): Promise<boolean> {
    const [stored, bern] = await Promise.all([this.settings.getEmmaHttpSession(), this.settings.getEmmaLoginSecrets()]);
    if (!stored?.cookies?.length) return false;
    const { root, sapClient } = serverOf(bern);
    return (await emmaHttpProbeOData(EmmaCookieJar.fromJSON(stored.cookies), root, sapClient)).ok;
  }

  // -------------------------------------------------------------------------
  // Invoices
  // -------------------------------------------------------------------------

  /** Like EmmaService reads them for Bern: look whether the session still works, then ask. */
  private invoicesOf(access: EmmaAccess): EmmaInvoiceReads {
    const session = async () => {
      let s = await access.session();
      if (!(await emmaHttpProbeOData(s.jar, s.root, s.sapClient)).ok) {
        await access.signInAgain(s);
        s = await access.session();
      }
      return { jar: s.jar, baseUrl: s.root, hotelId: access.hotelId, sapClient: s.sapClient };
    };
    return {
      isReady: () => access.isOn(),
      fetchReservationInvoices: async (reservationId) => fetchEmmaInvoices(await session(), reservationId.trim()),
      fetchInvoicePdfs: async (invoiceNumbers) => {
        const s = await session();
        const pdfs: Buffer[] = [];
        for (const n of invoiceNumbers) pdfs.push(await fetchEmmaInvoicePdf(s, n));
        return pdfs;
      },
    };
  }
}

/** A reader for this one session: when it has run out, that is the answer. */
const onlyWith = (session: EmmaSession, hotelId: string): EmmaReader =>
  new EmmaReader({ hotelId, isOn: async () => true, session: async () => session, signInAgain: async () => Promise.reject(new Error('EMMA: Anmeldung abgelaufen.')) });

/** Not longer than this; what is still running then is left alone. */
async function within<T>(ms: number, job: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('EMMA hat nicht rechtzeitig geantwortet (timeout).')), Math.max(ms, 0));
  });
  try {
    return await Promise.race([job, limit]);
  } finally {
    clearTimeout(timer);
  }
}

const firstStepsProblem = (bern: EmmaLoginStored | null): string | null =>
  bern?.adfsEmail && bern.adfsPassword && bern.totpSecret ? null : 'Unter Admin → EMMA fehlen die ersten Schritte der Anmeldung (E-Mail, Passwort, 2FA-Schlüssel). Sie gelten für alle Hotels.';

const serverOf = (login: { baseUrl?: string; sapClient?: string } | null): { root: string; sapClient: string } => ({
  root: emmaServerRoot({ baseUrl: login?.baseUrl }),
  sapClient: login?.sapClient?.trim() || process.env.EMMA_SAP_CLIENT?.trim() || EMMA_DEFAULT_SAP_CLIENT,
});

function cookiesFrom(plain: string | null): StoredCookie[] | null {
  try {
    const cookies: unknown = plain && JSON.parse(plain);
    return Array.isArray(cookies) && cookies.length ? (cookies as StoredCookie[]) : null;
  } catch {
    return null;
  }
}
