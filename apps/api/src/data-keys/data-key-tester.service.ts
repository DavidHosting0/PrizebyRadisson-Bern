import { Injectable } from '@nestjs/common';
import type {
  DataKeyId,
  DataKeyTestResult,
  DataKeyTestTarget,
  DataKeysMeta,
} from '@housekeeping/shared';
import { SettingsService } from '../settings/settings.service';
import {
  OUTBOUND_USER_AGENT,
  OpenSkyAuthService,
  requestOpenSkyToken,
} from './opensky-auth.service';
import { WATCHED_STOPS } from '../monitor-map/transit/stationboard';
import { fetchSiriSxUnplanned, isNearBern, parseSiriSx } from '../monitor-map/transit/siri-sx';

const GTFS_RT_URL = 'https://api.opentransportdata.swiss/la/gtfs-rt';

/** Live checks for the admin page. Each one costs a single request against the provider's quota. */
@Injectable()
export class DataKeyTesterService {
  constructor(
    private readonly settings: SettingsService,
    private readonly openSky: OpenSkyAuthService,
  ) {}

  async test(target: DataKeyTestTarget): Promise<{ result: DataKeyTestResult; meta: DataKeysMeta }> {
    const { ids, result } =
      target === 'opensky'
        ? await this.testOpenSky()
        : target === 'otdSiriSx'
          ? await this.testSiriSx()
          : await this.testGtfsRt();
    const meta = await this.settings.recordDataKeyTest(ids, result);
    return { result, meta };
  }

  private async testOpenSky(): Promise<{ ids: DataKeyId[]; result: DataKeyTestResult }> {
    const ids: DataKeyId[] = ['openskyClientId', 'openskyClientSecret'];
    const creds = await this.openSky.getCredentials();
    if (!creds) {
      return { ids, result: this.fail('Client-ID und Client-Secret müssen beide gespeichert sein.') };
    }
    try {
      await requestOpenSkyToken(creds);
      // The map picks up a fresh token with the next request.
      this.openSky.invalidate();
      return { ids, result: this.pass('Anmeldung bei OpenSky klappt. Flugdaten kommen jetzt alle 30 Sekunden.') };
    } catch (e) {
      return { ids, result: this.fail((e as Error).message) };
    }
  }

  private async testGtfsRt(): Promise<{ ids: DataKeyId[]; result: DataKeyTestResult }> {
    const ids: DataKeyId[] = ['otdGtfsRt'];
    const key = await this.settings.getDataKey('otdGtfsRt');
    if (!key) return { ids, result: this.fail('Kein Schlüssel gespeichert.') };
    try {
      const res = await fetch(GTFS_RT_URL, {
        headers: { Authorization: `Bearer ${key}`, 'User-Agent': OUTBOUND_USER_AGENT },
        redirect: 'follow',
        signal: AbortSignal.timeout(20_000),
      });
      // Only the status matters; the feed itself is several megabytes.
      await res.body?.cancel().catch(() => undefined);
      if (res.ok) return { ids, result: this.pass('Schlüssel funktioniert, GTFS-RT antwortet.') };
      if (res.status === 401 || res.status === 403) {
        return {
          ids,
          result: this.fail(
            `Schlüssel abgelehnt (HTTP ${res.status}). Ist er im API-Manager für GTFS-RT freigeschaltet?`,
          ),
        };
      }
      if (res.status === 429) {
        return { ids, result: this.fail('Minutenlimit erreicht. In einer Minute nochmals prüfen.') };
      }
      return { ids, result: this.fail(`Unerwartete Antwort von opentransportdata.swiss (HTTP ${res.status}).`) };
    } catch (e) {
      return { ids, result: this.fail(`Keine Verbindung: ${(e as Error).message}`) };
    }
  }

  /** Checks the key and that the parser understands the live feed. */
  private async testSiriSx(): Promise<{ ids: DataKeyId[]; result: DataKeyTestResult }> {
    const ids: DataKeyId[] = ['otdSiriSx'];
    const key = await this.settings.getDataKey('otdSiriSx');
    if (!key) return { ids, result: this.fail('Kein Schlüssel gespeichert.') };
    try {
      const xml = await fetchSiriSxUnplanned(key, OUTBOUND_USER_AGENT);
      const situations = parseSiriSx(xml);
      const watched = new Set(WATCHED_STOPS.map((s) => s.id));
      const near = situations.filter((s) => isNearBern(s, watched)).length;
      if (situations.length === 0 && !/PtSituationElement/.test(xml)) {
        return { ids, result: this.pass('Schlüssel funktioniert. Im Moment meldet SIRI-SX keine Störungen.') };
      }
      if (situations.length === 0) {
        return {
          ids,
          result: this.fail(
            'Schlüssel funktioniert, aber keine Meldung liess sich lesen. Falls das so bleibt, bitte melden.',
          ),
        };
      }
      return {
        ids,
        result: this.pass(
          `Schlüssel funktioniert: ${situations.length} aktuelle Störungen in der Schweiz, ${near} davon im Raum Bern.`,
        ),
      };
    } catch (e) {
      return { ids, result: this.fail((e as Error).message) };
    }
  }

  private pass(message: string): DataKeyTestResult {
    return { ok: true, at: new Date().toISOString(), message };
  }

  private fail(message: string): DataKeyTestResult {
    return { ok: false, at: new Date().toISOString(), message };
  }
}
