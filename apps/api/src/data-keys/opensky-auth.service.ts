import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';

/** OpenSky accepts only OAuth2 client credentials; tokens last 30 minutes. */
const TOKEN_URL =
  'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

export const OUTBOUND_USER_AGENT = 'HousekeepingMonitorMap/1.0';

const AUTH_RETRY_MS = 5 * 60_000;

export class OpenSkyAuthError extends Error {}

export type OpenSkyCredentials = { clientId: string; clientSecret: string };

export async function requestOpenSkyToken(
  creds: OpenSkyCredentials,
): Promise<{ token: string; expiresIn: number }> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': OUTBOUND_USER_AGENT,
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 400 || res.status === 401) {
    throw new OpenSkyAuthError('OpenSky lehnt Client-ID oder Client-Secret ab.');
  }
  if (!res.ok) throw new OpenSkyAuthError(`OpenSky-Anmeldung fehlgeschlagen (HTTP ${res.status}).`);
  const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== 'string' || !body.access_token) {
    throw new OpenSkyAuthError('OpenSky hat kein Token geliefert.');
  }
  return {
    token: body.access_token,
    expiresIn: typeof body.expires_in === 'number' && body.expires_in > 0 ? body.expires_in : 1800,
  };
}

@Injectable()
export class OpenSkyAuthService {
  private cached: { fingerprint: string; token: string; expiresAt: number } | null = null;
  /** A refused account is not retried for a while, so the map does not hammer OpenSky's login. */
  private failure: { fingerprint: string; until: number; message: string } | null = null;

  constructor(private readonly settings: SettingsService) {}

  async getCredentials(): Promise<OpenSkyCredentials | null> {
    const [clientId, clientSecret] = await Promise.all([
      this.settings.getDataKey('openskyClientId'),
      this.settings.getDataKey('openskyClientSecret'),
    ]);
    return clientId && clientSecret ? { clientId, clientSecret } : null;
  }

  /**
   * Bearer token for the OpenSky API, or null when no account is stored (then the
   * caller queries anonymously). Throws OpenSkyAuthError when OpenSky refuses the account.
   */
  async getAccessToken(): Promise<string | null> {
    const creds = await this.getCredentials();
    if (!creds) {
      this.cached = null;
      return null;
    }
    // A changed client id or secret must not keep using the old token.
    const fingerprint = createHash('sha256')
      .update(`${creds.clientId}\n${creds.clientSecret}`)
      .digest('hex');
    if (
      this.cached &&
      this.cached.fingerprint === fingerprint &&
      this.cached.expiresAt > Date.now() + 60_000
    ) {
      return this.cached.token;
    }
    if (this.failure && this.failure.fingerprint === fingerprint && Date.now() < this.failure.until) {
      throw new OpenSkyAuthError(this.failure.message);
    }
    try {
      const { token, expiresIn } = await requestOpenSkyToken(creds);
      this.cached = { fingerprint, token, expiresAt: Date.now() + expiresIn * 1000 };
      this.failure = null;
      return token;
    } catch (e) {
      this.cached = null;
      this.failure = { fingerprint, until: Date.now() + AUTH_RETRY_MS, message: (e as Error).message };
      throw e;
    }
  }

  /** Forget the token and any remembered refusal; the next request logs in again. */
  invalidate() {
    this.cached = null;
    this.failure = null;
  }
}
