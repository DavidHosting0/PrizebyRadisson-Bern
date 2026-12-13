import { Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import type {
  MonitorMapStationBoard,
  MonitorMapStations,
  MonitorMapVehicles,
  VehiclesRealtimeStatus,
  VehiclesTimetableStatus,
} from '@housekeeping/shared';
import { SettingsService } from '../../settings/settings.service';
import { OUTBOUND_USER_AGENT } from '../../data-keys/opensky-auth.service';
import { DISPLAY_BBOX, REGION_BBOX, type RegionTimetable } from './gtfs-region';
import { decodeTripUpdates, fetchGtfsRt, GtfsRtHttpError, type RtTrip } from './gtfs-rt';
import { downloadGtfs, findCurrentGtfs } from './gtfs-source';
import { RegionIndex, computeVehicles, zurichDateKey } from './positions';
import type { ShapesFile } from './route-shapes';
import { buildStations, stationBoard, type StationEntry } from './stations';

/** GTFS-RT allows 2 requests a minute; once a minute leaves room for the key test. */
const REALTIME_TTL_MS = 60_000;
const REALTIME_RETRY_MS = 5 * 60_000;
/** Without a key, look again soon so a key pasted on /a/data-keys shows up quickly. */
const NO_KEY_TTL_MS = 30_000;
/** Delays older than this are not used any more (the vehicles fall back to the timetable). */
const REALTIME_MAX_AGE_MS = 5 * 60_000;
/** First answer waits this long for delays, later answers never wait. */
const FIRST_REALTIME_WAIT_MS = 8_000;
/** Keep the timetable fresh while someone used the map in the last week. */
const ACTIVE_WINDOW_MS = 7 * 24 * 3_600_000;
const FAILED_BUILD_RETRY_MS = 30 * 60_000;
const PATH_HORIZON_MS = 75_000;
/** Streets and tracks change slowly: fetch them from OpenStreetMap again after a month. */
const NETWORK_MAX_AGE_MS = 30 * 24 * 3_600_000;
const FAILED_SHAPES_RETRY_MS = 6 * 3_600_000;

type Realtime = {
  at: number;
  ttl: number;
  status: VehiclesRealtimeStatus;
  error: string | null;
  trips: Map<string, RtTrip> | null;
  feedTime: number | null;
};

function dataDir(): string {
  return process.env.MONITOR_MAP_DATA_DIR || path.join(process.cwd(), 'var', 'monitor-map');
}

function dayIso(ms: number): string {
  const k = zurichDateKey(ms);
  return `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
}

/**
 * Live positions of buses, trams and trains, computed here from the official timetable and the
 * real-time delays (opentransportdata.swiss). Positions are estimates between stops.
 */
@Injectable()
export class VehiclesService implements OnModuleInit {
  private readonly log = new Logger(VehiclesService.name);
  private index: RegionIndex | null = null;
  private timetableStatus: VehiclesTimetableStatus = 'preparing';
  private timetableError: string | null = null;
  private refreshing: Promise<void> | null = null;
  private lastRefreshFailedAt = 0;
  private lastRequestedAt = 0;
  private realtime: Realtime | null = null;
  private realtimeInflight: Promise<Realtime> | null = null;
  private shapesBuilding: Promise<void> | null = null;
  private shapesNetworkAt: number | null = null;
  private lastShapesFailedAt = 0;
  /** Stations of the current timetable, rebuilt with a new timetable or on a new day (departures per day). */
  private stations: { index: RegionIndex; day: string; list: StationEntry[]; byId: Map<string, StationEntry> } | null = null;

  constructor(private readonly settings: SettingsService) {}

  private get regionFile() {
    return path.join(dataDir(), 'gtfs-region.json');
  }

  private get shapesFile() {
    return path.join(dataDir(), 'route-shapes.json');
  }

  private get networkFile() {
    return path.join(dataDir(), 'osm-network.json');
  }

  async onModuleInit() {
    // Load the stored timetable in the background, the API should not wait for 10 MB of JSON.
    void this.loadStored().catch((e) => this.log.warn(`Gespeicherter Fahrplan: ${(e as Error).message}`));
  }

  private async loadStored(): Promise<boolean> {
    let text: string;
    try {
      text = await fs.readFile(this.regionFile, 'utf8');
    } catch {
      return false;
    }
    const region = JSON.parse(text) as RegionTimetable;
    if (region.version !== 1) return false;
    const index = new RegionIndex(region);
    await this.loadShapes(index);
    this.index = index;
    this.timetableStatus = 'ok';
    this.timetableError = null;
    this.log.log(`Fahrplan ${region.source.feedVersion ?? region.source.fileName} geladen (${region.trips.length} Fahrten).`);
    this.ensureShapes();
    return true;
  }

  private async loadShapes(index: RegionIndex): Promise<void> {
    try {
      const file = JSON.parse(await fs.readFile(this.shapesFile, 'utf8')) as ShapesFile;
      if (file.version !== 1) return;
      index.setShapes(file.shapes);
      this.shapesNetworkAt = file.networkFetchedAt ? Date.parse(file.networkFetchedAt) : null;
    } catch {
      // No routes yet: vehicles move in straight lines until they are computed.
    }
  }

  /**
   * Routes on streets and tracks for every pair of stops, computed in a worker after a new
   * timetable (only the new pairs) and with fresh OpenStreetMap data once a month.
   */
  private ensureShapes(): void {
    const index = this.index;
    if (!index || this.shapesBuilding || Date.now() - this.lastShapesFailedAt < FAILED_SHAPES_RETRY_MS) return;
    const stale = this.shapesNetworkAt == null || Date.now() - this.shapesNetworkAt > NETWORK_MAX_AGE_MS;
    const missing = index.missingShapes();
    if (!stale && missing === 0) return;
    const started = Date.now();
    this.shapesBuilding = this.runWorker('Strecken', {
      task: 'shapes',
      regionFile: this.regionFile,
      shapesFile: this.shapesFile,
      networkFile: this.networkFile,
      networkMaxAgeMs: NETWORK_MAX_AGE_MS,
      userAgent: OUTBOUND_USER_AGENT,
    })
      .then(async () => {
        // The timetable may have changed meanwhile: give the routes to the current one.
        if (this.index) await this.loadShapes(this.index);
        this.log.log(`Strecken berechnet in ${Math.round((Date.now() - started) / 1000)} s.`);
      })
      .catch((e) => {
        this.lastShapesFailedAt = Date.now();
        this.log.warn(`Strecken: ${(e as Error).message}`);
      })
      .finally(() => {
        this.shapesBuilding = null;
      });
  }

  /** Cron: look for a newer timetable, but only while the map is in use. */
  async refreshTimetableIfActive(): Promise<void> {
    if (Date.now() - this.lastRequestedAt > ACTIVE_WINDOW_MS) return;
    await this.refreshTimetable();
  }

  refreshTimetable(): Promise<void> {
    this.refreshing ??= this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<void> {
    const ua = OUTBOUND_USER_AGENT;
    const dir = dataDir();
    try {
      if (!this.index) await this.loadStored().catch(() => false);
      const resource = await findCurrentGtfs(dayIso(Date.now()), ua);
      const current = this.index?.region.source;
      if (current?.resourceId === resource.resourceId && this.index?.covers(zurichDateKey(Date.now()))) {
        this.ensureShapes();
        return;
      }
      await fs.mkdir(dir, { recursive: true });
      const zipFile = path.join(dir, 'gtfs-download.zip');
      this.log.log(`Lade Fahrplan ${resource.fileName} (${resource.size ? Math.round(resource.size / 1e6) : '?'} MB) …`);
      const started = Date.now();
      try {
        await downloadGtfs(resource, zipFile, ua);
        await this.runWorker('Fahrplan', {
          task: 'region',
          zipFile,
          outFile: this.regionFile,
          resourceId: resource.resourceId,
          fileName: resource.fileName,
        });
      } finally {
        await fs.rm(zipFile, { force: true }).catch(() => undefined);
      }
      await this.loadStored();
      this.log.log(`Fahrplan aktualisiert in ${Math.round((Date.now() - started) / 1000)} s.`);
    } catch (e) {
      this.lastRefreshFailedAt = Date.now();
      const message = (e as Error).message;
      this.log.warn(`Fahrplan-Aktualisierung: ${message}`);
      if (!this.index) {
        this.timetableStatus = 'error';
        this.timetableError = message;
      }
    }
  }

  private runWorker(label: string, workerData: Record<string, unknown>): Promise<void> {
    const isTs = __filename.endsWith('.ts');
    const workerFile = path.join(__dirname, `gtfs-build-worker.${isTs ? 'ts' : 'js'}`);
    return new Promise((resolve, reject) => {
      const worker = new Worker(workerFile, {
        workerData,
        execArgv: isTs ? ['--require', 'ts-node/register/transpile-only'] : undefined,
        resourceLimits: { maxOldGenerationSizeMb: 1024 },
      });
      let settled = false;
      worker.on('message', (m: { type: string; message?: string }) => {
        if (m.type === 'log') this.log.log(`${label}: ${m.message}`);
        else if (m.type === 'done') {
          settled = true;
          resolve();
        } else if (m.type === 'error') {
          settled = true;
          reject(new Error(m.message));
        }
      });
      worker.on('error', (e) => {
        if (!settled) reject(e);
        settled = true;
      });
      worker.on('exit', (code) => {
        if (!settled) reject(new Error(`${label}: Aufbau abgebrochen (Code ${code}).`));
      });
    });
  }

  // ------------------------------------------------------------ real time

  private getRealtime(): Promise<Realtime> {
    const r = this.realtime;
    if (r && Date.now() - r.at < r.ttl) return Promise.resolve(r);
    this.realtimeInflight ??= this.loadRealtime().finally(() => {
      this.realtimeInflight = null;
    });
    return this.realtimeInflight;
  }

  private async loadRealtime(): Promise<Realtime> {
    const key = await this.settings.getDataKey('otdGtfsRt');
    const previous = this.realtime;
    if (!key) {
      return (this.realtime = { at: Date.now(), ttl: NO_KEY_TTL_MS, status: 'no-key', error: null, trips: null, feedTime: null });
    }
    try {
      const buf = await fetchGtfsRt(key, OUTBOUND_USER_AGENT);
      const feed = decodeTripUpdates(buf, this.index?.tripIds);
      const trips = new Map<string, RtTrip>();
      for (const t of feed.trips) trips.set(t.startDate ? `${t.tripId}|${t.startDate}` : t.tripId, t);
      return (this.realtime = {
        at: Date.now(),
        ttl: REALTIME_TTL_MS,
        status: 'ok',
        error: null,
        trips,
        feedTime: feed.timestamp ? feed.timestamp * 1000 : Date.now(),
      });
    } catch (e) {
      const message = (e as Error).message;
      this.log.warn(`GTFS-RT: ${message}`);
      const rejected = e instanceof GtfsRtHttpError && (e.status === 401 || e.status === 403);
      // Keep recent delays a little longer when one request fails.
      const keep = !rejected && previous?.trips && Date.now() - (previous.feedTime ?? 0) < REALTIME_MAX_AGE_MS;
      return (this.realtime = {
        at: Date.now(),
        ttl: rejected ? REALTIME_RETRY_MS : REALTIME_TTL_MS,
        status: 'error',
        error: message,
        trips: keep ? previous!.trips : null,
        feedTime: keep ? previous!.feedTime : null,
      });
    }
  }

  /** Latest delays; the first request waits a few seconds for them, later ones never wait. */
  private async currentRealtime(): Promise<{ rt: Realtime | null; fresh: Map<string, RtTrip> | null }> {
    const pending = this.getRealtime();
    let rt: Realtime | null = this.realtime;
    if (!rt) {
      rt = await Promise.race([pending, new Promise<null>((r) => setTimeout(() => r(null), FIRST_REALTIME_WAIT_MS))]);
    }
    const fresh = rt?.trips && Date.now() - (rt.feedTime ?? 0) < REALTIME_MAX_AGE_MS ? rt.trips : null;
    return { rt, fresh };
  }

  /** Someone uses the map: keep the timetable current and load it when missing or out of date. */
  private touch(now: number) {
    this.lastRequestedAt = now;
    const needsTimetable = !this.index || !this.index.covers(zurichDateKey(now));
    if (needsTimetable && !this.refreshing && now - this.lastRefreshFailedAt > FAILED_BUILD_RETRY_MS) {
      void this.refreshTimetable();
    }
  }

  // ------------------------------------------------------------ answer

  async getVehicles(): Promise<MonitorMapVehicles> {
    this.touch(Date.now());
    if (!this.index) {
      return this.answer([], null);
    }

    const { rt, fresh } = await this.currentRealtime();
    const vehicles = computeVehicles(this.index, Date.now(), fresh, {
      horizonMs: PATH_HORIZON_MS,
      displayBbox: DISPLAY_BBOX,
    });
    return this.answer(vehicles, rt);
  }

  private stationEntries(): StationEntry[] {
    const index = this.index;
    if (!index) return [];
    const day = zurichDateKey(Date.now());
    if (this.stations?.index !== index || this.stations.day !== day) {
      const list = buildStations(index, day, REGION_BBOX);
      this.stations = { index, day, list, byId: new Map(list.map((e) => [e.station.id, e])) };
    }
    return this.stations.list;
  }

  /** Every station in the Bern area (same for the whole day). */
  getStations(): MonitorMapStations {
    this.touch(Date.now());
    const region = this.index?.region;
    return {
      stations: this.stationEntries().map((e) => e.station),
      generatedAt: new Date().toISOString(),
      timetableStatus: this.index ? 'ok' : this.timetableStatus,
      timetableVersion: region ? (region.source.feedVersion ?? region.source.fileName) : null,
    };
  }

  /** Next departures at one station. */
  async getStationBoard(id: string): Promise<MonitorMapStationBoard> {
    this.touch(Date.now());
    this.stationEntries();
    const entry = this.stations?.byId.get(id);
    if (!this.index || !entry) throw new NotFoundException('Haltestelle nicht gefunden.');
    const { rt, fresh } = await this.currentRealtime();
    return {
      station: entry.station,
      departures: stationBoard(this.index, entry, Date.now(), fresh),
      generatedAt: new Date().toISOString(),
      realtimeStatus: rt?.status ?? 'ok',
      realtimeAt: rt?.feedTime ? new Date(rt.feedTime).toISOString() : null,
    };
  }

  private answer(vehicles: MonitorMapVehicles['vehicles'], rt: Realtime | null): MonitorMapVehicles {
    const region = this.index?.region;
    return {
      vehicles,
      generatedAt: new Date().toISOString(),
      timetableStatus: this.index ? 'ok' : this.timetableStatus,
      timetableVersion: region ? (region.source.feedVersion ?? region.source.fileName) : null,
      timetableError: this.index ? null : this.timetableError,
      realtimeStatus: rt?.status ?? (this.index ? 'ok' : 'no-key'),
      realtimeAt: rt?.feedTime ? new Date(rt.feedTime).toISOString() : null,
      realtimeError: rt?.error ?? null,
    };
  }
}
