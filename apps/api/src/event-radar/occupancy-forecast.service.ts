import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma, type OccupancyForecastSnapshot } from '@prisma/client';
import type {
  OccupancyDayHistoryResponse,
  OccupancyOverviewResponse,
  OccupancyRefreshResponse,
  OccupancyRunDto,
  OccupancyStatusDto,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaService } from '../emma/emma.service';
import { parseDateKey, zurichDateKey } from './event-radar-time';
import {
  addDaysKey,
  dateKeyOfDbDate,
  dbDateOfKey,
  historyPoints,
  occupancyChanges,
  subtractMonthsKey,
  toOccupancyDayDto,
} from './occupancy-forecast.logic';

const HOUR_MS = 3_600_000;
/** Staff may start a read by hand; attempts closer together than this are not sent to EMMA. */
export const OCCUPANCY_REFRESH_COOLDOWN_MS = 2 * 60_000;
/** Longest range one overview request may ask for. */
const MAX_RANGE_DAYS = 400;
/** Readings are kept until this many months after the night they are for. */
export const OCCUPANCY_RETENTION_MONTHS = 3;

/** Nights read ahead on every run, today included (env OCCUPANCY_FORECAST_DAYS, 7–120, default 60). */
export function occupancyHorizonDays(): number {
  const n = parseInt(process.env.OCCUPANCY_FORECAST_DAYS ?? '', 10);
  return Number.isFinite(n) ? Math.min(120, Math.max(7, n)) : 60;
}

export function occupancyForecastEnabled(): boolean {
  return process.env.OCCUPANCY_FORECAST_ENABLED !== 'false';
}

/**
 * Reads the EMMA occupancy forecast every hour and keeps each reading, so the booking pace per
 * night (when, and how many rooms) can be looked up later.
 */
@Injectable()
export class OccupancyForecastService {
  private readonly log = new Logger(OccupancyForecastService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emma: EmmaService,
  ) {}

  isRunning() {
    return this.running;
  }

  async lastSuccessAt(): Promise<Date | null> {
    const run = await this.prisma.occupancyForecastRun.findFirst({
      where: { status: 'ok' },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    return run?.startedAt ?? null;
  }

  /** One read of today .. today + horizon. Never throws; a failure is stored on the run. */
  async capture(trigger: 'cron' | 'boot' | 'manual'): Promise<{ started: boolean }> {
    if (this.running) return { started: false };
    this.running = true;
    const fromKey = zurichDateKey(new Date());
    const toKey = addDaysKey(fromKey, occupancyHorizonDays() - 1);
    let runId: string | null = null;
    try {
      const run = await this.prisma.occupancyForecastRun.create({
        data: { status: 'running', trigger, fromDate: dbDateOfKey(fromKey), toDate: dbDateOfKey(toKey) },
      });
      runId = run.id;
      const { hotelId, days } = await this.emma.fetchOccupancyForecastFromEmma({ fromIso: fromKey, toIso: toKey });
      if (days.length === 0) throw new Error('EMMA lieferte keine Belegungsdaten.');
      const capturedAt = new Date();
      const { count } = await this.prisma.occupancyForecastSnapshot.createMany({
        data: days.map((d) => ({
          hotelId,
          stayDate: dbDateOfKey(d.date),
          capturedAt,
          confirmed: d.confirmed,
          tentative: d.tentative,
          available: d.available,
          blocked: d.blocked,
          arrivals: d.arrivals,
          departures: d.departures,
          individualConfirmed: d.individualConfirmed,
          individualProvisional: d.individualProvisional,
          groupConfirmed: d.groupConfirmed,
          groupProvisional: d.groupProvisional,
          occupancyPercent: d.occupancyPercent,
          guests: d.guests,
          guestsIn: d.guestsIn,
          guestsOut: d.guestsOut,
          adults: d.adults,
          children: d.children,
          infants: d.infants,
        })),
        skipDuplicates: true,
      });
      await this.prisma.occupancyForecastRun.update({
        where: { id: run.id },
        data: { status: 'ok', finishedAt: new Date(), rowCount: count },
      });
      this.log.log(`Occupancy forecast read (${trigger}): ${count} nights ${fromKey}..${toKey}`);
    } catch (e) {
      const message = (e as Error).message ?? String(e);
      if (runId) {
        await this.prisma.occupancyForecastRun
          .update({
            where: { id: runId },
            data: { status: 'failed', finishedAt: new Date(), error: message.slice(0, 2000) },
          })
          .catch(() => undefined);
      }
      this.log.warn(`Occupancy forecast read failed (${trigger}): ${message.slice(0, 300)}`);
    } finally {
      this.running = false;
    }
    return { started: true };
  }

  /**
   * Read started by staff on the forecast page. Runs in the background; not started again while one
   * runs or within the cooldown, failed attempts included, so a broken EMMA login is not hammered.
   */
  async refresh(): Promise<OccupancyRefreshResponse> {
    if (this.running) return { started: false, running: true };
    if (!occupancyForecastEnabled()) return { started: false, running: false };
    const last = await this.prisma.occupancyForecastRun.findFirst({
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });
    if (last && Date.now() - last.startedAt.getTime() < OCCUPANCY_REFRESH_COOLDOWN_MS) {
      return { started: false, running: false };
    }
    void this.capture('manual');
    return { started: true, running: true };
  }

  /** Deletes readings of nights older than 3 months and run rows older than that. */
  async purge(): Promise<void> {
    const cutoffKey = subtractMonthsKey(zurichDateKey(new Date()), OCCUPANCY_RETENTION_MONTHS);
    const snapshots = await this.prisma.occupancyForecastSnapshot.deleteMany({
      where: { stayDate: { lt: dbDateOfKey(cutoffKey) } },
    });
    const runs = await this.prisma.occupancyForecastRun.deleteMany({
      where: { startedAt: { lt: dbDateOfKey(cutoffKey) } },
    });
    if (snapshots.count || runs.count) {
      this.log.log(`Occupancy purge: ${snapshots.count} readings, ${runs.count} runs before ${cutoffKey}`);
    }
  }

  async status(): Promise<OccupancyStatusDto> {
    const [last, lastSuccessAt] = await Promise.all([
      this.prisma.occupancyForecastRun.findFirst({ orderBy: { startedAt: 'desc' } }),
      this.lastSuccessAt(),
    ]);
    let lastRun: OccupancyRunDto | null = null;
    if (last) {
      // A run left on "running" after a restart never finished.
      const stale = last.status === 'running' && !this.running;
      lastRun = {
        startedAt: last.startedAt.toISOString(),
        finishedAt: last.finishedAt?.toISOString() ?? null,
        status: stale ? 'failed' : (last.status as OccupancyRunDto['status']),
        rowCount: last.rowCount,
        error: stale ? 'Abgebrochen (Server-Neustart).' : last.error,
      };
    }
    return {
      horizonDays: occupancyHorizonDays(),
      lastRun,
      lastSuccessAt: lastSuccessAt?.toISOString() ?? null,
      running: this.running,
    };
  }

  /** Newest reading per night in fromKey..toKey; only readings taken at or before `before`. */
  private latestPerNight(fromKey: string, toKey: string, before?: Date) {
    // capturedAt is stored as UTC without zone; the ISO string cast keeps that independent of the
    // session time zone.
    const beforeSql = before ? Prisma.sql`AND "capturedAt" <= ${before.toISOString()}::timestamp` : Prisma.empty;
    return this.prisma.$queryRaw<OccupancyForecastSnapshot[]>`
      SELECT DISTINCT ON ("stayDate") *
      FROM "OccupancyForecastSnapshot"
      WHERE "stayDate" BETWEEN ${fromKey}::date AND ${toKey}::date ${beforeSql}
      ORDER BY "stayDate", "capturedAt" DESC`;
  }

  async overview(fromKey: string, toKey: string): Promise<OccupancyOverviewResponse> {
    const from = parseDateKey(fromKey);
    const to = parseDateKey(toKey);
    if (!from || !to || toKey < fromKey) throw new BadRequestException('from/to ungültig (YYYY-MM-DD)');
    if (toKey > addDaysKey(fromKey, MAX_RANGE_DAYS)) {
      throw new BadRequestException(`Höchstens ${MAX_RANGE_DAYS} Tage pro Abfrage`);
    }
    const now = Date.now();
    const todayKey = zurichDateKey(new Date(now));
    const [latest, base24h, base7d, status] = await Promise.all([
      this.latestPerNight(fromKey, toKey),
      this.latestPerNight(fromKey, toKey, new Date(now - 24 * HOUR_MS)),
      this.latestPerNight(fromKey, toKey, new Date(now - 7 * 24 * HOUR_MS)),
      this.status(),
    ]);
    const byKey = (rows: OccupancyForecastSnapshot[]) => new Map(rows.map((r) => [dateKeyOfDbDate(r.stayDate), r]));
    const b24 = byKey(base24h);
    const b7 = byKey(base7d);
    const days = latest.map((row) => {
      const key = dateKeyOfDbDate(row.stayDate);
      // Pickup only means something for nights that are still being sold.
      const open = key >= todayKey;
      return toOccupancyDayDto(row, open ? b24.get(key) : undefined, open ? b7.get(key) : undefined);
    });
    return { from: fromKey, to: toKey, days, status };
  }

  async dayHistory(dateKey: string): Promise<OccupancyDayHistoryResponse> {
    if (!parseDateKey(dateKey)) throw new BadRequestException('Datum ungültig (YYYY-MM-DD)');
    const overview = await this.overview(dateKey, dateKey);
    const readings = await this.prisma.occupancyForecastSnapshot.findMany({
      where: { stayDate: dbDateOfKey(dateKey) },
      orderBy: { capturedAt: 'asc' },
      select: { capturedAt: true, confirmed: true, tentative: true },
    });
    return {
      date: dateKey,
      current: overview.days[0] ?? null,
      points: historyPoints(readings),
      changes: occupancyChanges(readings),
      readings: readings.length,
    };
  }
}
