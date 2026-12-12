import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { EventRadarEvent, EventRadarSource } from '@prisma/client';
import type {
  EventRadarEventDto,
  EventRadarEventsResponse,
  EventRadarSourceDto,
  EventRadarSourcesResponse,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { classifyEventSize } from './classify';
import { zurichDateKey, zurichDayEnd, zurichDayStart } from './event-radar-time';
import type { RadarSourceAdapter, RawRadarEvent } from './event-radar.types';
import { RADAR_SOURCES } from './sources';
import { CITY_CENTERS, distanceKm, HOTEL_LOCATION, matchVenue } from './venues';

const DAY_MS = 86_400_000;
/** Events further ahead than this are not stored. */
const HORIZON_DAYS = 550;
/** Longest range one request may ask for. */
const MAX_RANGE_DAYS = 400;

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

type EventWithSource = EventRadarEvent & { source: Pick<EventRadarSource, 'id' | 'name'> };

/**
 * Merges the same event reported by several sources: same city, same start day and the same
 * normalized title (or one title containing the other). The row of the source with the lowest
 * priority number is kept; the others only add their source.
 */
/** Equal titles, or the shorter one appears as whole words in the longer ("BEA" in "BEA 2027"). */
function sameEventTitle(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return ` ${long} `.includes(` ${short} `);
}

export function mergeDuplicates(rows: EventWithSource[], priorityOf: (sourceId: string) => number) {
  const sorted = [...rows].sort(
    (a, b) => priorityOf(a.sourceId) - priorityOf(b.sourceId) || a.startsAt.getTime() - b.startsAt.getTime(),
  );
  const groups: Array<{ main: EventWithSource; key: string; day: string; others: EventWithSource[] }> = [];
  for (const row of sorted) {
    const key = normalizeTitle(row.title);
    const day = zurichDateKey(row.startsAt);
    const match = groups.find(
      (g) =>
        g.main.city === row.city &&
        g.day === day &&
        g.main.sourceId !== row.sourceId &&
        sameEventTitle(g.key, key),
    );
    if (match) match.others.push(row);
    else groups.push({ main: row, key, day, others: [] });
  }
  return groups;
}

@Injectable()
export class EventRadarService {
  private readonly log = new Logger(EventRadarService.name);
  private scanning = false;
  private readonly adapters = new Map<string, RadarSourceAdapter>(RADAR_SOURCES.map((s) => [s.id, s]));

  constructor(private readonly prisma: PrismaService) {}

  isScanning() {
    return this.scanning;
  }

  private priorityOf = (sourceId: string) => this.adapters.get(sourceId)?.priority ?? 999;

  /** Creates a status row for every built-in source (names follow the code). */
  async ensureSources(): Promise<void> {
    for (const adapter of RADAR_SOURCES) {
      await this.prisma.eventRadarSource.upsert({
        where: { id: adapter.id },
        create: { id: adapter.id, name: adapter.name },
        update: { name: adapter.name },
      });
    }
  }

  /** Last successful scan of any source, or null when nothing has run yet. */
  async lastScanAt(): Promise<Date | null> {
    const row = await this.prisma.eventRadarSource.findFirst({
      where: { lastSuccessAt: { not: null } },
      orderBy: { lastSuccessAt: 'desc' },
      select: { lastSuccessAt: true },
    });
    return row?.lastSuccessAt ?? null;
  }

  /** Runs every enabled source (or only `onlySourceId`). Returns events stored per source. */
  async scan(onlySourceId?: string): Promise<Record<string, number | string>> {
    if (this.scanning) return { skipped: 'Scan läuft bereits' };
    if (onlySourceId && !this.adapters.has(onlySourceId)) throw new NotFoundException('Unbekannte Quelle');
    this.scanning = true;
    const result: Record<string, number | string> = {};
    try {
      await this.ensureSources();
      const enabled = await this.prisma.eventRadarSource.findMany({ where: { enabled: true }, select: { id: true } });
      const enabledIds = new Set(enabled.map((s) => s.id));
      for (const adapter of RADAR_SOURCES) {
        if (onlySourceId ? adapter.id !== onlySourceId : !enabledIds.has(adapter.id)) continue;
        try {
          result[adapter.id] = await this.scanSource(adapter);
        } catch (e) {
          const message = (e as Error).message.slice(0, 500);
          result[adapter.id] = `Fehler: ${message}`;
          this.log.warn(`Event-Radar ${adapter.id}: ${message}`);
          await this.prisma.eventRadarSource.update({
            where: { id: adapter.id },
            data: { lastRunAt: new Date(), lastError: message },
          });
        }
      }
      const summary = Object.entries(result)
        .map(([id, r]) => `${id}=${typeof r === 'number' ? r : 'Fehler'}`)
        .join(', ');
      this.log.log(`Event-Radar scan done: ${summary}`);
    } finally {
      this.scanning = false;
    }
    return result;
  }

  private async scanSource(adapter: RadarSourceAdapter): Promise<number> {
    const runStart = new Date();
    const raw = await adapter.fetch(runStart);
    const minEnd = new Date(runStart.getTime() - DAY_MS);
    const maxStart = new Date(runStart.getTime() + HORIZON_DAYS * DAY_MS);
    const seen = new Set<string>();
    let stored = 0;

    for (const ev of raw) {
      if (!ev.title?.trim() || Number.isNaN(ev.startsAt.getTime()) || Number.isNaN(ev.endsAt.getTime())) continue;
      if (ev.endsAt < minEnd || ev.startsAt > maxStart) continue;
      if (seen.has(ev.externalId)) continue;
      seen.add(ev.externalId);
      await this.upsertEvent(adapter.id, ev, runStart);
      stored += 1;
    }

    // Upcoming events the source no longer lists were removed or moved: drop them.
    await this.prisma.eventRadarEvent.deleteMany({
      where: { sourceId: adapter.id, lastSeenAt: { lt: runStart }, endsAt: { gte: runStart } },
    });
    await this.prisma.eventRadarSource.update({
      where: { id: adapter.id },
      data: { lastRunAt: new Date(), lastSuccessAt: new Date(), lastError: null, lastCount: stored },
    });
    return stored;
  }

  private async upsertEvent(sourceId: string, ev: RawRadarEvent, seenAt: Date) {
    const venue = matchVenue(ev.venue, ev.title);
    const center = CITY_CENTERS[ev.city];
    const latitude = ev.latitude ?? venue?.latitude ?? null;
    const longitude = ev.longitude ?? venue?.longitude ?? null;
    const size = classifyEventSize({
      category: ev.category,
      expectedVisitors: ev.expectedVisitors,
      sizeHint: ev.sizeHint,
      venue,
      startsAt: ev.startsAt,
      endsAt: ev.endsAt,
    });
    const data = {
      title: ev.title.trim().slice(0, 300),
      description: ev.description?.trim().slice(0, 4000) || null,
      venue: ev.venue?.trim().slice(0, 200) || venue?.name || null,
      city: ev.city,
      latitude: latitude ?? center?.latitude ?? null,
      longitude: longitude ?? center?.longitude ?? null,
      startsAt: ev.startsAt,
      endsAt: ev.endsAt,
      allDay: ev.allDay,
      category: ev.category,
      size,
      expectedVisitors: ev.expectedVisitors ?? null,
      status: ev.status ?? 'CONFIRMED',
      url: ev.url ?? null,
      lastSeenAt: seenAt,
    };
    await this.prisma.eventRadarEvent.upsert({
      where: { sourceId_externalId: { sourceId, externalId: ev.externalId } },
      create: { sourceId, externalId: ev.externalId, ...data },
      update: data,
    });
  }

  async listEvents(fromKey: string, toKey: string): Promise<EventRadarEventsResponse> {
    const from = zurichDayStart(fromKey);
    const to = zurichDayEnd(toKey);
    if (!from || !to || to < from) throw new BadRequestException('from/to müssen Daten im Format YYYY-MM-DD sein');
    if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) {
      throw new BadRequestException(`Höchstens ${MAX_RANGE_DAYS} Tage auf einmal`);
    }
    const enabled = await this.prisma.eventRadarSource.findMany({ where: { enabled: true }, select: { id: true } });
    const rows = await this.prisma.eventRadarEvent.findMany({
      where: {
        sourceId: { in: enabled.map((s) => s.id) },
        startsAt: { lte: to },
        endsAt: { gte: from },
      },
      include: { source: { select: { id: true, name: true } } },
      orderBy: { startsAt: 'asc' },
    });

    const events = mergeDuplicates(rows, this.priorityOf).map(({ main, others }) => this.toDto(main, others));
    events.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.title.localeCompare(b.title));
    const lastScan = await this.lastScanAt();
    return { from: fromKey, to: toKey, events, lastScanAt: lastScan?.toISOString() ?? null };
  }

  private toDto(main: EventWithSource, others: EventWithSource[]): EventRadarEventDto {
    const venue = matchVenue(main.venue, main.title);
    const all = [main, ...others];
    const sources = all.map((r) => ({
      id: r.source.id,
      name: r.source.name,
      url: r.url ?? this.adapters.get(r.sourceId)?.homepage ?? null,
    }));
    const firstSeen = all.reduce((min, r) => (r.firstSeenAt < min ? r.firstSeenAt : min), main.firstSeenAt);
    const hasPoint = main.latitude != null && main.longitude != null && main.city !== 'CH';
    return {
      id: main.id,
      title: main.title,
      description: main.description ?? others.find((o) => o.description)?.description ?? null,
      venue: main.venue,
      city: main.city,
      latitude: main.latitude,
      longitude: main.longitude,
      startsAt: main.startsAt.toISOString(),
      endsAt: main.endsAt.toISOString(),
      allDay: main.allDay,
      category: main.category,
      size: main.size,
      expectedVisitors: main.expectedVisitors ?? others.find((o) => o.expectedVisitors)?.expectedVisitors ?? null,
      venueCapacity: venue?.capacity ?? null,
      status: main.status,
      url: main.url ?? others.find((o) => o.url)?.url ?? null,
      distanceKm: hasPoint
        ? distanceKm(HOTEL_LOCATION, { latitude: main.latitude!, longitude: main.longitude! })
        : null,
      firstSeenAt: firstSeen.toISOString(),
      lastSeenAt: main.lastSeenAt.toISOString(),
      sources,
    };
  }

  async listSources(): Promise<EventRadarSourcesResponse> {
    await this.ensureSources();
    const now = new Date();
    const [rows, counts] = await Promise.all([
      this.prisma.eventRadarSource.findMany(),
      this.prisma.eventRadarEvent.groupBy({
        by: ['sourceId'],
        where: { endsAt: { gte: now } },
        _count: { _all: true },
      }),
    ]);
    const countBySource = new Map(counts.map((c) => [c.sourceId, c._count._all]));
    const byId = new Map(rows.map((r) => [r.id, r]));
    const sources: EventRadarSourceDto[] = RADAR_SOURCES.map((adapter) => {
      const row = byId.get(adapter.id);
      return {
        id: adapter.id,
        name: adapter.name,
        city: adapter.city,
        homepage: adapter.homepage,
        enabled: row?.enabled ?? true,
        lastRunAt: row?.lastRunAt?.toISOString() ?? null,
        lastSuccessAt: row?.lastSuccessAt?.toISOString() ?? null,
        lastError: row?.lastError ?? null,
        lastCount: row?.lastCount ?? 0,
        upcomingCount: countBySource.get(adapter.id) ?? 0,
      };
    });
    return { sources, scanning: this.scanning };
  }

  async setSourceEnabled(id: string, enabled: boolean) {
    if (!this.adapters.has(id)) throw new NotFoundException('Unbekannte Quelle');
    await this.ensureSources();
    await this.prisma.eventRadarSource.update({ where: { id }, data: { enabled } });
    return this.listSources();
  }
}
