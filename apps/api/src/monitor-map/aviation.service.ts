import { Injectable, Logger } from '@nestjs/common';
import type { MonitorMapAircraft, MonitorMapAircraftKind } from '@housekeeping/shared';
import { OUTBOUND_USER_AGENT, OpenSkyAuthService } from '../data-keys/opensky-auth.service';
import {
  aviationPollIntervalMs,
  blockAfterRateLimitMs,
  maxAircraftAgeMs,
  shouldPollAviation,
} from './aviation-polling';

type OpenSkyState = (
  | string
  | number
  | boolean
  | null
)[];

const BERN_BBOX = {
  lamin: 46.85,
  lomin: 7.3,
  lamax: 47.05,
  lomax: 7.65,
};

@Injectable()
export class AviationService {
  private readonly log = new Logger(AviationService.name);
  private cache: { fetchedAt: Date; aircraft: MonitorMapAircraft[] } | null = null;
  private lastAttemptAt: number | null = null;
  private blockedUntil: number | null = null;
  /** Whether the last successful request used the stored OpenSky account. */
  private usedAccount = false;
  private lastAuthError: string | null = null;
  private lastFetchError: string | null = null;

  constructor(private readonly auth: OpenSkyAuthService) {}

  /** Stale positions are dropped, so a failing feed shows no aircraft instead of old ones. */
  getCached(): { fetchedAt: Date | null; aircraft: MonitorMapAircraft[] } {
    if (!this.cache) return { fetchedAt: null, aircraft: [] };
    const age = Date.now() - this.cache.fetchedAt.getTime();
    const fresh = age <= maxAircraftAgeMs(aviationPollIntervalMs(this.usedAccount));
    return { fetchedAt: this.cache.fetchedAt, aircraft: fresh ? this.cache.aircraft : [] };
  }

  /**
   * Called every 30 s by the scheduler. With an OpenSky account every tick fetches;
   * without one only every 5 minutes, so the anonymous quota lasts the whole day.
   */
  async refresh(): Promise<MonitorMapAircraft[]> {
    let token: string | null = null;
    try {
      token = await this.auth.getAccessToken();
      this.lastAuthError = null;
    } catch (e) {
      // A refused account falls back to anonymous requests instead of losing the layer.
      const message = (e as Error).message;
      if (message !== this.lastAuthError) this.log.warn(`${message} Weiter ohne Konto.`);
      this.lastAuthError = message;
    }

    const now = Date.now();
    if (!shouldPollAviation(this.lastAttemptAt, now, aviationPollIntervalMs(!!token), this.blockedUntil)) {
      return this.getCached().aircraft;
    }
    this.lastAttemptAt = now;
    try {
      const aircraft = await this.fetchAircraft(token, now);
      this.lastFetchError = null;
      return aircraft;
    } catch (e) {
      this.lastFetchError = (e as Error).message;
      throw e;
    }
  }

  private async fetchAircraft(token: string | null, now: number): Promise<MonitorMapAircraft[]> {
    let res = await this.fetchStates(token);
    if (res.status === 401 && token) {
      // Token expired early: fetch a new one once.
      this.auth.invalidate();
      token = await this.auth.getAccessToken().catch(() => null);
      res = await this.fetchStates(token);
    }
    if (res.status === 429) {
      this.blockedUntil = now + blockAfterRateLimitMs(res.headers.get('x-rate-limit-retry-after-seconds'));
      throw new Error(`OpenSky: Tageskontingent aufgebraucht (${token ? 'mit Konto' : 'ohne Konto'})`);
    }
    if (!res.ok) {
      throw new Error(`OpenSky HTTP ${res.status}`);
    }
    this.blockedUntil = null;
    this.usedAccount = !!token;

    const body = (await res.json()) as { states: OpenSkyState[] | null };
    const aircraft = (body.states ?? [])
      .map((s) => this.mapState(s))
      .filter((a): a is MonitorMapAircraft => a !== null);

    this.cache = { fetchedAt: new Date(), aircraft };
    return aircraft;
  }

  private mapState(state: OpenSkyState): MonitorMapAircraft | null {
    const lat = state[6];
    const lon = state[5];
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;

    const callsignRaw = state[1];
    const callsign =
      typeof callsignRaw === 'string' && callsignRaw.trim().length > 0
        ? callsignRaw.trim()
        : null;
    const baroAltitude = typeof state[7] === 'number' ? state[7] : null;
    const onGround = state[8] === true;
    const velocity = typeof state[9] === 'number' ? state[9] : null;
    const trueTrack = typeof state[10] === 'number' ? state[10] : null;
    const originCountry = typeof state[2] === 'string' ? state[2] : null;

    return {
      icao24: String(state[0]),
      callsign,
      originCountry,
      latitude: lat,
      longitude: lon,
      baroAltitude,
      velocity,
      trueTrack,
      onGround,
      kind: this.classifyAircraft(callsign, baroAltitude, velocity, onGround),
    };
  }

  private classifyAircraft(
    callsign: string | null,
    baroAltitude: number | null,
    velocity: number | null,
    onGround: boolean,
  ): MonitorMapAircraftKind {
    if (onGround) return 'aircraft';
    const cs = (callsign ?? '').toUpperCase();
    if (
      cs.includes('HELI') ||
      cs.includes('REGA') ||
      cs.startsWith('HB-Z') ||
      cs.includes('POL') ||
      (baroAltitude !== null && baroAltitude < 800 && velocity !== null && velocity < 80)
    ) {
      return 'helicopter';
    }
    return 'aircraft';
  }

  private fetchStates(token: string | null): Promise<Response> {
    const url = new URL('https://opensky-network.org/api/states/all');
    url.searchParams.set('lamin', String(BERN_BBOX.lamin));
    url.searchParams.set('lomin', String(BERN_BBOX.lomin));
    url.searchParams.set('lamax', String(BERN_BBOX.lamax));
    url.searchParams.set('lomax', String(BERN_BBOX.lomax));
    const headers: Record<string, string> = { 'User-Agent': OUTBOUND_USER_AGENT };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  }

  /** Last fetch problem, else a refused OpenSky account (the map then runs without it). */
  getLastError(): string | null {
    return this.lastFetchError ?? this.lastAuthError;
  }
}
