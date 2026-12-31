import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { request as playwrightRequest, type APIRequestContext } from 'playwright';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import { withPlaywrightMutex } from '../review-analyzer/review-utils';
import { SettingsService } from '../settings/settings.service';
import { PuzzelHttpWriter } from './puzzel-http-writer';
import { puzzelBrowserLogin, PUZZEL_USER_AGENT, type PuzzelCookie } from './puzzel-login';
import { loginPausedUntil, readPuzzelConfig, safeErrorText } from './puzzel-sync-logic';

const SESSION_ID = 'default';

export class PuzzelLoginPausedError extends Error {
  constructor(readonly until: Date) {
    super(
      `Automatische Puzzel-Logins pausieren bis ${until.toLocaleString('de-CH', { timeZone: readPuzzelConfig().timeZone, dateStyle: 'short', timeStyle: 'short' })} Uhr nach mehreren Fehlversuchen. ` +
        'Zugangsdaten prüfen und unter Admin → Puzzel die Verbindung testen.',
    );
  }
}

export class PuzzelCredentialsMissingError extends Error {
  constructor() {
    super('Keine Puzzel-Zugangsdaten hinterlegt (Admin → Puzzel).');
  }
}

export type PuzzelSessionState = {
  hasSession: boolean;
  savedAt: Date | null;
  lastLoginAt: Date | null;
  failedLogins: number;
  lastLoginError: string | null;
  loginPausedUntil: Date | null;
};

/**
 * Owns the Puzzel login and the HTTP session. Cookies are kept encrypted in
 * PuzzelSession, so a restart does not need a new login. All Puzzel work runs
 * through `run`, one job at a time, because the list query changes the
 * account's stored search and must not interleave.
 */
@Injectable()
export class PuzzelSessionService implements OnModuleDestroy {
  private readonly log = new Logger(PuzzelSessionService.name);
  private readonly config = readPuzzelConfig();
  private queue: Promise<unknown> = Promise.resolve();
  private requestContext: APIRequestContext | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly cipher: SecretCipherService,
  ) {}

  async onModuleDestroy() {
    await this.disposeRequest();
  }

  /** Run `fn` with a client on the current session. Jobs run one after another. */
  run<T>(fn: (client: PuzzelHttpWriter) => Promise<T>): Promise<T> {
    const job = this.queue.then(async () => {
      const reader = new PuzzelHttpWriter({
        request: await this.ensureRequest(),
        baseUrl: this.config.baseUrl,
        ticketsPath: this.config.ticketsPath,
        relogin: () => this.login({ manual: false }),
        progress: (m) => this.log.log(`[Puzzel] ${m}`),
        minIntervalMs: 250,
      });
      try {
        return await fn(reader);
      } finally {
        await this.persistCookies(reader.currentRequest);
      }
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  /**
   * Log in now. `manual` is an admin's "test connection": it ignores the
   * pause after failed logins, since a person decided to try again.
   */
  async login(opts: { manual: boolean }): Promise<APIRequestContext> {
    const state = await this.getRow();
    const now = new Date();
    if (!opts.manual && state.loginBlockedUntil && state.loginBlockedUntil > now) {
      throw new PuzzelLoginPausedError(state.loginBlockedUntil);
    }
    const creds = await this.settings.getPuzzelLoginSecrets();
    if (!creds?.email || !creds.password) throw new PuzzelCredentialsMissingError();

    this.log.log(`[Puzzel] Anmeldung (${opts.manual ? 'manuell' : 'automatisch'})`);
    try {
      const cookies = await withPlaywrightMutex(() =>
        puzzelBrowserLogin({
          baseUrl: this.config.baseUrl,
          ticketsPath: this.config.ticketsPath,
          email: creds.email!,
          password: creds.password!,
          totpSecret: creds.totpSecret || undefined,
          headless: this.config.headless,
          progress: (m) => this.log.log(`[Puzzel] ${m}`),
        }),
      );
      await this.prisma.puzzelSession.update({
        where: { id: SESSION_ID },
        data: {
          cookiesEnc: this.cipher.encrypt(JSON.stringify(cookies)),
          savedAt: now,
          lastLoginAt: now,
          failedLogins: 0,
          lastLoginError: null,
          loginBlockedUntil: null,
        },
      });
      await this.disposeRequest();
      this.requestContext = await this.newRequestContext(cookies);
      return this.requestContext;
    } catch (e) {
      const failedLogins = state.failedLogins + 1;
      const until = loginPausedUntil(failedLogins, now);
      await this.prisma.puzzelSession.update({
        where: { id: SESSION_ID },
        data: { failedLogins, lastLoginError: safeErrorText(e), loginBlockedUntil: until },
      });
      this.log.warn(
        `[Puzzel] Anmeldung fehlgeschlagen (${failedLogins}. Mal in Folge)${until ? `, Pause bis ${until.toISOString()}` : ''}: ${safeErrorText(e)}`,
      );
      throw e;
    }
  }

  /** "Test connection": log in with the stored credentials, bypassing the pause. */
  testConnection(): Promise<PuzzelSessionState> {
    const job = this.queue.then(async () => {
      await this.login({ manual: true });
      return this.getState();
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  async getState(): Promise<PuzzelSessionState> {
    const row = await this.getRow();
    return {
      hasSession: Boolean(row.cookiesEnc),
      savedAt: row.savedAt,
      lastLoginAt: row.lastLoginAt,
      failedLogins: row.failedLogins,
      lastLoginError: row.lastLoginError,
      loginPausedUntil: row.loginBlockedUntil && row.loginBlockedUntil > new Date() ? row.loginBlockedUntil : null,
    };
  }

  private async getRow() {
    return this.prisma.puzzelSession.upsert({
      where: { id: SESSION_ID },
      create: { id: SESSION_ID },
      update: {},
    });
  }

  private async ensureRequest(): Promise<APIRequestContext> {
    if (this.requestContext) return this.requestContext;
    const row = await this.getRow();
    const cookies = this.readCookies(row.cookiesEnc);
    if (cookies?.length) {
      this.requestContext = await this.newRequestContext(cookies);
      return this.requestContext;
    }
    return this.login({ manual: false });
  }

  private readCookies(enc: string | null): PuzzelCookie[] | null {
    const plain = this.cipher.decryptSafe(enc);
    if (!plain) return null;
    try {
      const parsed = JSON.parse(plain) as unknown;
      return Array.isArray(parsed) ? (parsed as PuzzelCookie[]) : null;
    } catch {
      return null;
    }
  }

  private newRequestContext(cookies: PuzzelCookie[]): Promise<APIRequestContext> {
    return playwrightRequest.newContext({
      userAgent: PUZZEL_USER_AGENT,
      storageState: { cookies, origins: [] },
    });
  }

  /** Puzzel may renew cookies on any response; keep the newest ones. */
  private async persistCookies(context: APIRequestContext) {
    try {
      if (context !== this.requestContext) return;
      const state = await context.storageState();
      if (!state.cookies.length) return;
      await this.prisma.puzzelSession.update({
        where: { id: SESSION_ID },
        data: { cookiesEnc: this.cipher.encrypt(JSON.stringify(state.cookies)), savedAt: new Date() },
      });
    } catch (e) {
      this.log.warn(`[Puzzel] Sitzung konnte nicht gespeichert werden: ${safeErrorText(e)}`);
    }
  }

  private async disposeRequest() {
    const ctx = this.requestContext;
    this.requestContext = null;
    await ctx?.dispose().catch(() => undefined);
  }
}
