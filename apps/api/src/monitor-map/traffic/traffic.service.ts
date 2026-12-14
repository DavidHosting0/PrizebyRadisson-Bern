import { Injectable, Logger } from '@nestjs/common';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type {
  MonitorMapTraffic,
  MonitorMapTrafficCounter,
  MonitorMapTrafficSituation,
  TrafficCounterDirection,
  TrafficFeedState,
  TrafficSituationKind,
} from '@housekeeping/shared';
import { SettingsService } from '../../settings/settings.service';
import { monitorMapDataDir } from '../data-dir';
import { inBbox } from '../vehicles/gtfs-region';
import { distanceM } from '../vehicles/route-shapes';
import { runBuildWorker } from '../vehicles/run-build-worker';
import { allTmcPoints, tmcChain, tmcPoint, towardsName, type TmcPoint } from './tmc';
import { TRAFFIC_BBOX } from './traffic-area';
import {
  combineLanes,
  fetchMeasuredData,
  fetchSiteTable,
  parseMeasuredData,
  parseSiteTable,
  summarizeMinutes,
  worstTrafficLevel,
  type CounterSite,
  type DirectionMinute,
  type SiteMeasurement,
} from './traffic-counters';
import { chainPath, counterStretch, type TmcSegmentsFile } from './traffic-geometry';
import { fetchSituations, parseSituations, type ParsedTrafficSituation } from './traffic-situations';

const MINUTE = 60_000;
/** Messages change a few times an hour; the whole of Switzerland comes in one answer. */
const SITUATIONS_TTL_MS = 5 * MINUTE;
/**
 * Counters publish every minute, 20 s after the full minute. Every second minute is enough for
 * the map and halves the use of the ASTRA quota (260 000 calls, about one a minute over the
 * six months of access) on a screen that never closes the map.
 */
const COUNTERS_TTL_MS = 2 * MINUTE;
const RETRY_MS = 2 * MINUTE;
/** Without a key, look again soon so a key pasted on /a/data-keys shows up quickly. */
const NO_KEY_TTL_MS = 30_000;
/** The counters hardly ever move; their table is fetched again after a week. */
const SITES_MAX_AGE_MS = 7 * 24 * 60 * MINUTE;
const SITES_RETRY_MS = 30 * MINUTE;
const HISTORY_MS = 30 * MINUTE;
/** Planned roadworks show up this long before they start. */
const UPCOMING_MS = 24 * 60 * MINUTE;
const SEGMENTS_CHECK_MS = 6 * 60 * MINUTE;
/** Without stretches yet (streets not downloaded): look again soon instead of in six hours. */
const SEGMENTS_RETRY_MS = 10 * MINUTE;

type Feed<T> = { at: number; ttl: number; state: TrafficFeedState; data: T };

type SitesFile = { version: 1; fetchedAt: string; sites: CounterSite[] };

const KIND_ORDER: TrafficSituationKind[] = ['accident', 'closure', 'congestion', 'obstruction', 'hazard', 'weather', 'roadworks', 'other'];

/**
 * Road traffic around Bern from ASTRA: traffic messages and counters, fetched only while someone
 * has the map open. Places come as TMC codes and are turned into lines along the road.
 */
@Injectable()
export class TrafficService {
  private readonly log = new Logger(TrafficService.name);

  private situations: Feed<ParsedTrafficSituation[]> | null = null;
  private situationsInflight: Promise<Feed<ParsedTrafficSituation[]>> | null = null;

  private sites: { fetchedAt: number; list: CounterSite[] } | null = null;
  private sitesTried = false;
  private lastSitesFailedAt = 0;
  private counters: Feed<null> | null = null;
  private countersInflight: Promise<Feed<null>> | null = null;
  /** Per station and direction ("CH:0677|positive"): one entry per measured minute. */
  private readonly history = new Map<string, DirectionMinute[]>();

  private segments: Record<string, number[]> | null = null;
  private segmentsCheckedAt = 0;
  private segmentsBuilding: Promise<void> | null = null;

  constructor(private readonly settings: SettingsService) {}

  private get sitesFile() {
    return path.join(monitorMapDataDir(), 'traffic-sites.json');
  }

  private get segmentsFile() {
    return path.join(monitorMapDataDir(), 'tmc-segments.json');
  }

  async getTraffic(): Promise<MonitorMapTraffic> {
    const now = Date.now();
    void this.ensureSegments();
    const [situations, counters] = await Promise.all([this.getSituations(), this.getCounters()]);
    return {
      generatedAt: new Date(now).toISOString(),
      situations: { ...situations.state, items: this.situationItems(situations.data, now) },
      counters: { ...counters.state, items: this.counterItems(now) },
    };
  }

  // ------------------------------------------------------------ traffic messages

  private getSituations(): Promise<Feed<ParsedTrafficSituation[]>> {
    const s = this.situations;
    if (s && Date.now() - s.at < s.ttl) return Promise.resolve(s);
    this.situationsInflight ??= this.loadSituations().finally(() => {
      this.situationsInflight = null;
    });
    return this.situationsInflight;
  }

  private async loadSituations(): Promise<Feed<ParsedTrafficSituation[]>> {
    const key = await this.settings.getDataKey('otdTraffic');
    const at = Date.now();
    if (!key) {
      this.situations = { at, ttl: NO_KEY_TTL_MS, state: { status: 'no-key', error: null, fetchedAt: null }, data: [] };
      return this.situations;
    }
    try {
      const parsed = parseSituations(await fetchSituations(key));
      this.situations = {
        at,
        ttl: SITUATIONS_TTL_MS,
        state: { status: 'ok', error: null, fetchedAt: new Date(at).toISOString() },
        data: parsed,
      };
    } catch (e) {
      const message = (e as Error).message;
      if (message !== this.situations?.state.error) this.log.warn(`Verkehrsmeldungen: ${message}`);
      // Keep the last messages for a while: a failed request does not clear the road.
      const keep = this.situations?.state.status === 'ok' && at - this.situations.at < 30 * MINUTE;
      this.situations = {
        at,
        ttl: RETRY_MS,
        state: { status: 'error', error: message, fetchedAt: keep ? this.situations!.state.fetchedAt : null },
        data: keep ? this.situations!.data : [],
      };
    }
    return this.situations;
  }

  private situationItems(parsed: ParsedTrafficSituation[], now: number): MonitorMapTrafficSituation[] {
    const items: MonitorMapTrafficSituation[] = [];
    for (const p of parsed) {
      const item = situationItem(p, this.segments, now);
      if (item) items.push(item);
    }
    const sev = { high: 0, medium: 1, low: 2 };
    return items.sort(
      (a, b) =>
        Number(a.upcoming) - Number(b.upcoming) ||
        sev[a.severity] - sev[b.severity] ||
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
    );
  }

  // ------------------------------------------------------------ traffic counters

  private getCounters(): Promise<Feed<null>> {
    const c = this.counters;
    if (c && Date.now() - c.at < c.ttl) return Promise.resolve(c);
    this.countersInflight ??= this.loadCounters().finally(() => {
      this.countersInflight = null;
    });
    return this.countersInflight;
  }

  private async loadCounters(): Promise<Feed<null>> {
    const key = await this.settings.getDataKey('otdTrafficCounters');
    const at = Date.now();
    if (!key) {
      this.counters = { at, ttl: NO_KEY_TTL_MS, state: { status: 'no-key', error: null, fetchedAt: null }, data: null };
      return this.counters;
    }
    try {
      await this.ensureSites(key);
      const stations = [...new Set((this.sites?.list ?? []).map((s) => s.station))];
      if (stations.length > 0) {
        const { measurements } = parseMeasuredData(await fetchMeasuredData(key, stations));
        this.addMinutes(measurements, at);
      }
      this.counters = {
        at,
        ttl: COUNTERS_TTL_MS,
        state: { status: this.sites ? 'ok' : 'preparing', error: null, fetchedAt: new Date(at).toISOString() },
        data: null,
      };
    } catch (e) {
      const message = (e as Error).message;
      if (message !== this.counters?.state.error) this.log.warn(`Verkehrszähler: ${message}`);
      this.counters = {
        at,
        ttl: RETRY_MS,
        state: { status: 'error', error: message, fetchedAt: this.counters?.state.fetchedAt ?? null },
        data: null,
      };
    }
    return this.counters;
  }

  /** Counter positions: from disk, else (and once a week) from the measurement site table. */
  private async ensureSites(key: string): Promise<void> {
    if (!this.sites && !this.sitesTried) {
      this.sitesTried = true;
      try {
        const file = JSON.parse(await fs.readFile(this.sitesFile, 'utf8')) as SitesFile;
        if (file.version === 1) this.sites = { fetchedAt: Date.parse(file.fetchedAt), list: file.sites };
      } catch {
        // First start: fetched below.
      }
    }
    const stale = !this.sites || Date.now() - this.sites.fetchedAt > SITES_MAX_AGE_MS;
    if (!stale || Date.now() - this.lastSitesFailedAt < SITES_RETRY_MS) {
      if (!this.sites) throw new Error('Zählstellen konnten nicht geladen werden; neuer Versuch in einer halben Stunde.');
      return;
    }
    try {
      const all = parseSiteTable(await fetchSiteTable(key));
      if (all.length === 0) throw new Error('Die Zählstellen-Tabelle war leer oder unlesbar.');
      const list = all.filter((s) => inBbox(TRAFFIC_BBOX, s.lat, s.lon));
      this.sites = { fetchedAt: Date.now(), list };
      this.log.log(`Verkehrszähler: ${all.length} Zählstellen in der Schweiz, ${new Set(list.map((s) => s.station)).size} Stationen im Raum Bern.`);
      const file: SitesFile = { version: 1, fetchedAt: new Date().toISOString(), sites: list };
      await fs.mkdir(path.dirname(this.sitesFile), { recursive: true });
      await fs.writeFile(this.sitesFile, JSON.stringify(file));
    } catch (e) {
      this.lastSitesFailedAt = Date.now();
      // An older table still places the counters well enough.
      if (this.sites) this.log.warn(`Verkehrszähler: Tabelle nicht erneuert: ${(e as Error).message}`);
      else throw e;
    }
  }

  private addMinutes(measurements: SiteMeasurement[], now: number) {
    const byId = new Map(measurements.map((m) => [m.siteId, m]));
    for (const [key, sites] of this.directionGroups()) {
      const minute = combineLanes(sites, byId);
      if (!minute) continue;
      const list = this.history.get(key) ?? [];
      if (list.length === 0 || list[list.length - 1].at < minute.at) list.push(minute);
      while (list.length > 0 && now - list[0].at > HISTORY_MS) list.shift();
      this.history.set(key, list);
    }
  }

  /** Lanes of each station and direction; slip roads only where a direction has nothing else. */
  private directionGroups(): Map<string, CounterSite[]> {
    const groups = new Map<string, CounterSite[]>();
    for (const site of this.sites?.list ?? []) {
      const key = `${site.station}|${site.direction}`;
      const list = groups.get(key) ?? [];
      list.push(site);
      groups.set(key, list);
    }
    for (const [key, list] of groups) {
      const main = list.filter((s) => !s.carriageway || s.carriageway === 'mainCarriageway');
      if (main.length > 0) groups.set(key, main);
    }
    return groups;
  }

  private counterItems(now: number): MonitorMapTrafficCounter[] {
    const byStation = new Map<string, Array<{ direction: CounterSite['direction']; sites: CounterSite[] }>>();
    for (const [key, sites] of this.directionGroups()) {
      const [station, direction] = key.split('|') as [string, CounterSite['direction']];
      const list = byStation.get(station) ?? [];
      list.push({ direction, sites });
      byStation.set(station, list);
    }
    const items: MonitorMapTrafficCounter[] = [];
    for (const [station, groups] of byStation) {
      const all = groups.flatMap((g) => g.sites);
      const lat = all.reduce((s, x) => s + x.lat, 0) / all.length;
      const lon = all.reduce((s, x) => s + x.lon, 0) / all.length;
      const code = all.find((s) => tmcPoint(s.tmcCode))?.tmcCode ?? null;
      const point = tmcPoint(code) ?? nearestPoint(lat, lon);
      let measuredAt = 0;
      const directions: TrafficCounterDirection[] = groups
        .map((g) => {
          const minutes = this.history.get(`${station}|${g.direction}`) ?? [];
          const last = minutes[minutes.length - 1];
          if (last) measuredAt = Math.max(measuredAt, last.at);
          const sum = summarizeMinutes(minutes, now);
          const dLat = g.sites.reduce((s, x) => s + x.lat, 0) / g.sites.length;
          const dLon = g.sites.reduce((s, x) => s + x.lon, 0) / g.sites.length;
          const dir = g.direction === 'positive' || g.direction === 'negative' ? g.direction : null;
          const dirCode = g.sites.find((s) => tmcPoint(s.tmcCode))?.tmcCode ?? code;
          const dirPoint = tmcPoint(dirCode);
          return {
            direction: dir ?? ('unknown' as const),
            towards: dir && dirPoint ? towardsName(dirPoint, dir) : null,
            speedKmh: round(sum.speed),
            carSpeedKmh: round(sum.carSpeed),
            lorrySpeedKmh: round(sum.lorrySpeed),
            flowPerHour: round(sum.flow),
            lorryShare: sum.lorryShare == null ? null : Math.round(sum.lorryShare * 100) / 100,
            lanes: g.sites.reduce((s, x) => s + Math.max(1, x.lanes), 0),
            level: sum.level,
            history: minutes.map((m): [number, number | null, number | null] => [Math.round(m.at / 1000), round(m.speed), round(m.flow)]),
            path: dir && dirCode != null ? (counterStretch(this.segments, dirCode, dir, dLat, dLon) ?? []) : [],
          };
        })
        .sort((a, b) => a.direction.localeCompare(b.direction));
      items.push({
        id: station,
        name: point?.name ?? station,
        road: point?.road ?? null,
        latitude: lat,
        longitude: lon,
        measuredAt: measuredAt ? new Date(measuredAt).toISOString() : null,
        directions,
        level: worstTrafficLevel(directions.map((d) => d.level)),
      });
    }
    return items.sort((a, b) => (a.road ?? 'Z').localeCompare(b.road ?? 'Z') || a.name.localeCompare(b.name));
  }

  // ------------------------------------------------------------ lines along the road

  /** Loads the stretches, and has the worker compute them after each new street download. */
  private async ensureSegments(): Promise<void> {
    if (this.segmentsBuilding || Date.now() - this.segmentsCheckedAt < SEGMENTS_CHECK_MS) return;
    this.segmentsCheckedAt = Date.now();
    const load = async () => {
      try {
        const file = JSON.parse(await fs.readFile(this.segmentsFile, 'utf8')) as TmcSegmentsFile;
        if (file.version === 1) this.segments = file.segments;
      } catch {
        // Not computed yet: straight lines between the codes meanwhile.
      }
    };
    if (!this.segments) await load();
    this.segmentsBuilding = runBuildWorker(
      'Verkehr',
      {
        task: 'traffic',
        networkFile: path.join(monitorMapDataDir(), 'osm-network.json'),
        segmentsFile: this.segmentsFile,
      },
      this.log,
    )
      .then(load)
      .catch((e) => this.log.warn(`Verkehr: Abschnitte nicht berechnet: ${(e as Error).message}`))
      .finally(() => {
        this.segmentsBuilding = null;
        if (!this.segments) this.segmentsCheckedAt = Date.now() - SEGMENTS_CHECK_MS + SEGMENTS_RETRY_MS;
      });
  }
}

function round(v: number | null): number | null {
  return v == null ? null : Math.round(v);
}

function nearestPoint(lat: number, lon: number): TmcPoint | null {
  let best: { p: TmcPoint; d: number } | null = null;
  for (const p of allTmcPoints()) {
    const d = distanceM(lat, lon, p.lat, p.lon);
    if (!best || d < best.d) best = { p, d };
  }
  return best && best.d < 3000 ? best.p : null;
}

/** A message near Bern as the map shows it; null when it is over, cancelled or elsewhere. */
export function situationItem(
  p: ParsedTrafficSituation,
  segments: Record<string, number[]> | null,
  now: number,
): MonitorMapTrafficSituation | null {
  if (p.cancelled) return null;
  if (p.endsAt && Date.parse(p.endsAt) < now) return null;
  const starts = p.startsAt ? Date.parse(p.startsAt) : null;
  if (starts != null && starts - now > UPCOMING_MS) return null;
  const head = tmcPoint(p.primary);
  const tail = tmcPoint(p.secondary);
  const anchor = head ?? tail;
  if (!anchor) return null;
  let codes = [anchor.code];
  if (head && tail && head.code !== tail.code) {
    const chain = tmcChain(tail.code, head.code, p.direction);
    if (chain) codes = chain.codes;
  }
  const both = p.direction === 'both';
  return {
    id: p.id,
    kind: p.kind,
    severity: p.severity,
    road: anchor.road ?? tail?.road ?? null,
    from: tail && tail.code !== anchor.code ? tail.name : null,
    to: anchor.name,
    towards: both ? null : towardsName(anchor, p.direction),
    bothDirections: both,
    text: p.text,
    startsAt: p.startsAt,
    endsAt: p.endsAt,
    updatedAt: p.updatedAt,
    delayMinutes: p.delayMinutes,
    lengthMeters: p.lengthMeters,
    upcoming: starts != null && starts > now,
    latitude: anchor.lat,
    longitude: anchor.lon,
    path: chainPath(segments, codes),
  };
}
