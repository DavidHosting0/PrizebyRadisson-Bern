import { dateTimeFormat } from '@housekeeping/shared';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { PuzzelSession, PuzzelTeam } from '@prisma/client';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { EmmaCookieJar, type StoredCookie } from '../emma/emma-cookie-jar';
import { emmaHttpLogin, emmaHttpProbeOData } from '../emma/emma-http-auth';
import { fetchEmmaInvoicePdf, fetchEmmaInvoices } from '../emma/emma-invoice-fetch';
import { emmaServerRoot, type EmmaLoginOpts } from '../emma/emma-login-types';
import { EMMA_DEFAULT_SAP_CLIENT } from '../emma/emma-odata-client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService, type EmmaLoginStored } from '../settings/settings.service';
import type { UpdateHotelEmmaDto } from './dto/update-hotel-emma.dto';
import { EmmaReader, homeHotelId, type EmmaAccess, type EmmaSession } from './puzzel-emma-reader.service';
import {
  afterFailure,
  hotelEmmaLoginFrom,
  hotelEmmaProblem,
  isBlocked,
  isStopped,
  maySignIn,
  mergeHotelEmma,
  withoutSecrets,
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
};

export type HotelEmmaTest =
  /** bernSignedIn: Bern's own session still works; null when it did not before. */
  | { ok: true; hotelId: string; arrivals: number; bernSignedIn: boolean | null }
  | { ok: false; error: string };

type Team = Pick<PuzzelTeam, 'id' | 'name'>;

const today = dateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' });
const LOGIN = 'emma-login:';
const loginRow = (teamId: string) => `${LOGIN}${teamId}`;
const sessionRow = (teamId: string) => `emma:${teamId}`;
const NO_SESSION = { cookiesEnc: null, savedAt: null, lastLoginAt: null, failedLogins: 0, lastLoginError: null, loginBlockedUntil: null };
const CHANGED = 'Der Zugang wurde gerade geändert. Bitte noch einmal versuchen.';

@Injectable()
export class PuzzelHotelEmmaService {
  private readonly log = new Logger(PuzzelHotelEmmaService.name);
  private readonly config = readPuzzelConfig();
  /** One sign-in at a time for each team; the others wait for it. */
  private readonly signingIn = new Map<string, Promise<void>>();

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
    const id = loginRow(teamId);
    const data = { cookiesEnc: this.cipher.encrypt(JSON.stringify(next)), savedAt: new Date() };
    await this.prisma.$transaction([
      this.prisma.puzzelSession.upsert({ where: { id }, create: { id, ...data }, update: data }),
      this.prisma.puzzelSession.deleteMany({ where: { id: sessionRow(teamId) } }),
    ]);
    return prev.hotelId !== next.hotelId;
  }

  /** Forget a hotel's sign-in and its session. */
  async remove(teamId: string): Promise<void> {
    await this.otherTeam(teamId);
    await this.prisma.puzzelSession.deleteMany({ where: { id: { in: [loginRow(teamId), sessionRow(teamId)] } } });
  }

  /** Sign in now (a person asked for it, so also during a pause) and read how many arrive today: is it the right hotel? */
  async test(teamId: string): Promise<HotelEmmaTest> {
    const team = await this.otherTeam(teamId);
    try {
      const before = await this.bernSignedIn();
      await this.signIn(teamId, true);
      const hotel = await this.of(team);
      if (!hotel) throw new Error(CHANGED);
      const rows = await hotel.reader.staysOn(hotel.hotelId, 'ArrivalDate', today.format(new Date()));
      const arrivals = new Set(rows.flatMap((r) => (r.ReservationId ? [String(r.ReservationId)] : []))).size;
      return { ok: true, hotelId: hotel.hotelId, arrivals, bernSignedIn: before ? await this.bernSignedIn() : null };
    } catch (e) {
      return { ok: false, error: safeErrorText(e) };
    }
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

  private row(teamId: string): Promise<PuzzelSession | null> {
    return this.prisma.puzzelSession.findUnique({ where: { id: sessionRow(teamId) } });
  }

  private async session(teamId: string, hotelId: string): Promise<EmmaSession> {
    let session = await this.storedSession(teamId);
    if (!session) {
      await this.signIn(teamId, false);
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

  private signIn(teamId: string, byPerson: boolean): Promise<void> {
    const running = this.signingIn.get(teamId);
    if (running) return running;
    const job = this.runSignIn(teamId, byPerson).finally(() => this.signingIn.delete(teamId));
    this.signingIn.set(teamId, job);
    return job;
  }

  private async runSignIn(teamId: string, byPerson: boolean): Promise<void> {
    const [{ login, bern, problem }, row] = await Promise.all([this.login(teamId), this.row(teamId)]);
    if (problem || !login || !bern) throw new Error(problem ?? CHANGED);
    if (!(await this.settings.isEmmaIntegrationEnabled())) throw new Error('EMMA ist ausgeschaltet (Admin → EMMA).');
    const now = new Date();
    if (!byPerson && row && !maySignIn(row, now)) throw new Error('EMMA: Anmeldung abgelaufen, die nächste folgt nach einer Pause.');

    const id = sessionRow(teamId);
    this.log.log(`[Puzzel] EMMA-Anmeldung für ${login.hotelId} (${byPerson ? 'von Hand' : 'automatisch'})`);
    let jar: EmmaCookieJar;
    try {
      jar = await this.openSession({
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
      });
    } catch (e) {
      const error = withoutSecrets(safeErrorText(e), [login.sapPassword, login.operatorPassword, bern.adfsPassword, bern.totpSecret]).replace(/Admin → EMMA/g, 'Admin → Puzzel');
      const failed = { ...afterFailure({ failedLogins: row?.failedLogins ?? 0 }, error, now), lastLoginError: error, cookiesEnc: null, savedAt: null };
      this.log.warn(`[Puzzel] EMMA-Anmeldung für ${login.hotelId} fehlgeschlagen (${failed.failedLogins}-mal abgelehnt): ${error}`);
      if (await this.isStill(teamId, login)) await this.prisma.puzzelSession.upsert({ where: { id }, create: { id, ...failed }, update: failed });
      throw new Error(error);
    }
    if (!(await this.isStill(teamId, login))) throw new Error(CHANGED);
    const signedIn = { ...NO_SESSION, cookiesEnc: this.cipher.encrypt(JSON.stringify(jar.toJSON())), savedAt: new Date(), lastLoginAt: new Date() };
    await this.prisma.puzzelSession.upsert({ where: { id }, create: { id, ...signedIn }, update: signedIn });
  }

  /** Not changed or removed while signing in: a session belongs to what it was opened with. */
  private async isStill(teamId: string, login: HotelEmmaLogin): Promise<boolean> {
    return JSON.stringify((await this.logins()).get(teamId)) === JSON.stringify(login);
  }

  /** The way into EMMA, the same as Bern's, with a cookie jar of its own. */
  protected async openSession(opts: EmmaLoginOpts): Promise<EmmaCookieJar> {
    const { jar } = await emmaHttpLogin({ ...opts, progress: (m) => this.log.debug(m) });
    const { root, sapClient } = serverOf(opts);
    const probe = await emmaHttpProbeOData(jar, root, sapClient);
    if (!probe.ok) throw new Error(`Angemeldet, aber EMMA gibt keine Daten: ${probe.reason}`);
    return jar;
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
