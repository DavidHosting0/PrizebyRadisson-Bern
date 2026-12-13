import { Injectable, Logger } from '@nestjs/common';
import type {
  MonitorMapTransit,
  TransitDisruption,
  TransitDisruptionsStatus,
  TransitStop,
} from '@housekeeping/shared';
import { SettingsService } from '../../settings/settings.service';
import { OUTBOUND_USER_AGENT } from '../../data-keys/opensky-auth.service';
import { MONITOR_MAP_HOTEL } from '../hotel';
import {
  KNOWN_STOPS,
  WATCHED_STOPS,
  distanceMeters,
  parseStationboard,
  stationboardUrl,
  summarizeStop,
  type WatchedStop,
} from './stationboard';
import {
  fetchSiriSxUnplanned,
  firstRegionStop,
  isNearBern,
  parseSiriSx,
  type ParsedSituation,
} from './siri-sx';

/** transport.opendata.ch refreshes real-time data every 30 s and asks clients to cache. */
const DEPARTURES_TTL_MS = 60_000;
/** SIRI-SX unplanned allows 2 requests a minute and 3,000 a day; every 2 minutes is 720. */
const DISRUPTIONS_TTL_MS = 120_000;
/** Without a key, look again soon so a key pasted on /a/data-keys shows up quickly. */
const NO_KEY_TTL_MS = 30_000;
const MAX_LOCATION_LOOKUPS = 8;
const MAX_DISRUPTIONS = 30;

const KNOWN_NUMBERS = new Set(KNOWN_STOPS.map((s) => s.id));

type DeparturesCache = { at: number; stops: TransitStop[] };
type DisruptionsCache = {
  at: number;
  ttl: number;
  items: TransitDisruption[];
  status: TransitDisruptionsStatus;
  error: string | null;
};

/**
 * Live public transport around the hotel. Fetched when the map asks (not by a cron job),
 * so nothing is requested while no one has the map open.
 */
@Injectable()
export class TransitService {
  private readonly log = new Logger(TransitService.name);
  private departures: DeparturesCache | null = null;
  private departuresInflight: Promise<DeparturesCache> | null = null;
  private disruptions: DisruptionsCache | null = null;
  private disruptionsInflight: Promise<DisruptionsCache> | null = null;
  private readonly locations = new Map<string, { latitude: number; longitude: number } | null>();

  constructor(private readonly settings: SettingsService) {}

  async getTransit(): Promise<MonitorMapTransit> {
    const [deps, dis] = await Promise.all([this.getDepartures(), this.getDisruptions()]);
    return {
      stops: deps.stops,
      disruptions: dis.items,
      departuresFetchedAt: new Date(deps.at).toISOString(),
      disruptionsFetchedAt: dis.status === 'no-key' ? null : new Date(dis.at).toISOString(),
      disruptionsStatus: dis.status,
      disruptionsError: dis.error,
    };
  }

  // ------------------------------------------------------------ departures

  private getDepartures(): Promise<DeparturesCache> {
    if (this.departures && Date.now() - this.departures.at < DEPARTURES_TTL_MS) {
      return Promise.resolve(this.departures);
    }
    this.departuresInflight ??= this.loadDepartures().finally(() => {
      this.departuresInflight = null;
    });
    return this.departuresInflight;
  }

  private async loadDepartures(): Promise<DeparturesCache> {
    const previous = new Map((this.departures?.stops ?? []).map((s) => [s.id, s]));
    const stops = await Promise.all(WATCHED_STOPS.map((stop) => this.loadStop(stop, previous.get(stop.id))));
    this.departures = { at: Date.now(), stops };
    return this.departures;
  }

  private async loadStop(stop: WatchedStop, previous: TransitStop | undefined): Promise<TransitStop> {
    const base = {
      id: stop.id,
      name: stop.name,
      mode: stop.mode,
      latitude: stop.latitude,
      longitude: stop.longitude,
      distanceMeters: distanceMeters(
        MONITOR_MAP_HOTEL.latitude,
        MONITOR_MAP_HOTEL.longitude,
        stop.latitude,
        stop.longitude,
      ),
    };
    try {
      const res = await fetch(stationboardUrl(stop), {
        headers: { 'User-Agent': OUTBOUND_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Fahrplan antwortet mit HTTP ${res.status}`);
      const departures = parseStationboard(await res.json(), stop);
      return { ...base, departures, ...summarizeStop(departures), error: null };
    } catch (e) {
      const error = (e as Error).message;
      this.log.warn(`Stationboard ${stop.name}: ${error}`);
      // Keep the last board for one more round rather than showing an empty stop.
      if (previous && previous.departures.length > 0 && !previous.error) return { ...previous, error };
      return { ...base, departures: [], status: 'unknown', delayedCount: 0, cancelledCount: 0, maxDelayMinutes: 0, error };
    }
  }

  // ----------------------------------------------------------- disruptions

  private getDisruptions(): Promise<DisruptionsCache> {
    if (this.disruptions && Date.now() - this.disruptions.at < this.disruptions.ttl) {
      return Promise.resolve(this.disruptions);
    }
    this.disruptionsInflight ??= this.loadDisruptions().finally(() => {
      this.disruptionsInflight = null;
    });
    return this.disruptionsInflight;
  }

  private async loadDisruptions(): Promise<DisruptionsCache> {
    const key = await this.settings.getDataKey('otdSiriSx');
    if (!key) {
      this.disruptions = { at: Date.now(), ttl: NO_KEY_TTL_MS, items: [], status: 'no-key', error: null };
      return this.disruptions;
    }
    try {
      const xml = await fetchSiriSxUnplanned(key, OUTBOUND_USER_AGENT);
      const near = parseSiriSx(xml).filter((s) => isNearBern(s, KNOWN_NUMBERS));
      const items = await this.toDisruptions(near.slice(0, MAX_DISRUPTIONS));
      this.disruptions = { at: Date.now(), ttl: DISRUPTIONS_TTL_MS, items, status: 'ok', error: null };
    } catch (e) {
      const error = (e as Error).message;
      this.log.warn(`SIRI-SX: ${error}`);
      // Keep showing the last known disruptions; they rarely end within minutes.
      this.disruptions = {
        at: Date.now(),
        ttl: DISRUPTIONS_TTL_MS,
        items: this.disruptions?.items ?? [],
        status: 'error',
        error,
      };
    }
    return this.disruptions;
  }

  private async toDisruptions(situations: ParsedSituation[]): Promise<TransitDisruption[]> {
    let lookups = 0;
    const out: TransitDisruption[] = [];
    for (const s of situations) {
      let position: { latitude: number; longitude: number; label: string } | null = null;
      const watched = KNOWN_STOPS.find((w) => s.stopRefs.includes(w.id));
      if (watched) {
        position = { latitude: watched.latitude, longitude: watched.longitude, label: watched.name };
      } else {
        const name = firstRegionStop(s);
        if (name) {
          if (!this.locations.has(name) && lookups < MAX_LOCATION_LOOKUPS) {
            lookups += 1;
            this.locations.set(name, await this.lookupStop(name));
          }
          const found = this.locations.get(name);
          if (found) position = { ...found, label: name };
        }
      }
      out.push({
        id: s.id,
        title: s.title,
        description: s.description,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        severity: s.severity,
        lines: s.lines,
        stopNames: s.stopNames,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
        locationLabel: position?.label ?? s.stopNames[0] ?? null,
      });
    }
    return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'major' ? -1 : 1));
  }

  /** Position of a stop by name; null when transport.opendata.ch does not know it. */
  private async lookupStop(name: string): Promise<{ latitude: number; longitude: number } | null> {
    try {
      const url = new URL('https://transport.opendata.ch/v1/locations');
      url.searchParams.set('query', name);
      url.searchParams.set('type', 'station');
      const res = await fetch(url, {
        headers: { 'User-Agent': OUTBOUND_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return null;
      const body = (await res.json()) as {
        stations?: { name?: string; coordinate?: { x?: number | null; y?: number | null } }[];
      };
      const stations = body.stations ?? [];
      const hit = stations.find((st) => st.name === name) ?? stations[0];
      const lat = hit?.coordinate?.x;
      const lon = hit?.coordinate?.y;
      return typeof lat === 'number' && typeof lon === 'number' ? { latitude: lat, longitude: lon } : null;
    } catch {
      return null;
    }
  }
}
