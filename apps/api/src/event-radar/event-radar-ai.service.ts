import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type EventRadarEvent, type EventRadarSource } from '@prisma/client';
import type { EventRadarAiRunDto, EventRadarAiStatusDto } from '@housekeeping/shared';
import { AiError, ClaudeService } from '../ai/claude.service';
import { PrismaService } from '../prisma/prisma.service';
import { mergeDuplicates } from './dedupe';
import {
  AI_SKIPPED_CATEGORIES,
  aiFingerprint,
  aiSeriesKey,
  aiSizeFor,
  buildAiUserPrompt,
  currentAnalysis,
  EVENT_RADAR_AI_BATCH,
  EVENT_RADAR_AI_HORIZON_DAYS,
  EVENT_RADAR_AI_MAX_BATCHES,
  EVENT_RADAR_AI_SCHEMA,
  EVENT_RADAR_AI_SYSTEM,
  EVENT_RADAR_AI_VERSION,
  readAiAnswer,
  sizeWithAi,
  type AiAnswerItem,
  type AiEventInput,
  type StoredAiAnalysis,
} from './event-radar-ai';
import { RADAR_SOURCES } from './sources';
import { distanceKm, HOTEL_LOCATION, matchVenue } from './venues';

const DAY_MS = 86_400_000;
/** Pause between two requests, to stay below the rate limit of a new Anthropic account. */
const PAUSE_MS = 1_500;
/** Longest wait after "rate limited" before trying the same request once more. */
const MAX_RATE_LIMIT_WAIT_MS = 60_000;
/** Stop the run after this many failed requests in a row (the API is down or the key is broken). */
const MAX_FAILURES_IN_ROW = 3;

type Row = EventRadarEvent & { source: Pick<EventRadarSource, 'id' | 'name'> };

/** One request item: the first date of a series plus every row the answer is stored on. */
type Pending = { first: Row; rows: Row[]; sourceNames: string[] };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Claude estimates visitors and the meaning for the hotel of every upcoming event, from title,
 * place, date and description. Runs after each scan, only for new or changed events, with the
 * Event-Radar key from /a/ai. Without a key nothing happens.
 */
@Injectable()
export class EventRadarAiService {
  private readonly log = new Logger(EventRadarAiService.name);
  private running = false;
  private lastRun: EventRadarAiRunDto | null = null;
  private readonly adapters = new Map(RADAR_SOURCES.map((s) => [s.id, s]));

  constructor(
    private readonly prisma: PrismaService,
    private readonly claude: ClaudeService,
  ) {}

  isRunning() {
    return this.running;
  }

  isCuratedSource(sourceId: string) {
    return this.adapters.get(sourceId)?.curatedSize === true;
  }

  /** Starts a run in the background; false when one is already running. */
  start(trigger: EventRadarAiRunDto['trigger']): boolean {
    if (this.running) return false;
    void this.run(trigger).catch((e) => this.log.warn(`Event-Radar KI: ${(e as Error).message}`));
    return true;
  }

  async status(): Promise<EventRadarAiStatusDto> {
    const [configured, analysedCount] = await Promise.all([
      this.claude.isConfigured('eventRadar'),
      this.prisma.eventRadarEvent.count({
        where: { endsAt: { gte: new Date() }, aiAnalysis: { not: Prisma.DbNull } },
      }),
    ]);
    return {
      configured,
      running: this.running,
      analysedCount,
      horizonDays: EVENT_RADAR_AI_HORIZON_DAYS,
      lastRun: this.lastRun,
    };
  }

  async run(trigger: EventRadarAiRunDto['trigger']): Promise<EventRadarAiRunDto | null> {
    if (this.running) return null;
    this.running = true;
    try {
      if (!(await this.claude.isConfigured('eventRadar'))) {
        this.log.debug('Event-Radar KI: kein Claude-Key hinterlegt, übersprungen');
        return null;
      }
      const now = new Date();
      const run: EventRadarAiRunDto = {
        startedAt: now.toISOString(),
        finishedAt: null,
        trigger,
        analysed: 0,
        failed: 0,
        pending: 0,
        error: null,
      };
      this.lastRun = run;

      const { pending, copied } = await this.pendingItems(now);
      const rowsOf = (list: Pending[]) => list.reduce((n, item) => n + item.rows.length, 0);
      run.analysed += copied;
      // Shown while the run is going; counts down batch by batch.
      run.pending = rowsOf(pending);
      let done = 0;
      let failuresInRow = 0;
      for (let i = 0; i < pending.length && i / EVENT_RADAR_AI_BATCH < EVENT_RADAR_AI_MAX_BATCHES; i += EVENT_RADAR_AI_BATCH) {
        const batch = pending.slice(i, i + EVENT_RADAR_AI_BATCH);
        done = i + batch.length;
        run.pending = rowsOf(pending.slice(done));
        try {
          const { answers, model } = await this.ask(batch, now);
          for (const [index, item] of batch.entries()) {
            const answer = answers.get(`e${index + 1}`);
            if (!answer) {
              run.failed += item.rows.length;
              continue;
            }
            run.analysed += await this.store(item.rows, answer, model);
          }
          failuresInRow = 0;
        } catch (e) {
          const err = e instanceof AiError ? e : null;
          run.failed += rowsOf(batch);
          run.error = (e as Error).message.slice(0, 300);
          if (err && (err.kind === 'auth' || err.kind === 'not_configured')) break;
          failuresInRow += 1;
          if (failuresInRow >= MAX_FAILURES_IN_ROW) break;
        }
        await sleep(PAUSE_MS);
      }
      run.pending = rowsOf(pending.slice(done));
      run.finishedAt = new Date().toISOString();
      this.log.log(
        `Event-Radar KI (${trigger}): ${run.analysed} eingeschätzt, ${run.failed} fehlgeschlagen, ${run.pending} offen` +
          (run.error ? ` · ${run.error}` : ''),
      );
      return run;
    } finally {
      this.running = false;
    }
  }

  /**
   * Upcoming events without a current estimate, soonest first. The same event from several
   * sources is assessed once (the row shown in the radar). A new date of a series that already
   * has an estimate gets a copy without asking Claude.
   */
  private async pendingItems(now: Date): Promise<{ pending: Pending[]; copied: number }> {
    const enabled = await this.prisma.eventRadarSource.findMany({ where: { enabled: true }, select: { id: true } });
    const rows: Row[] = await this.prisma.eventRadarEvent.findMany({
      where: {
        sourceId: { in: enabled.map((s) => s.id) },
        endsAt: { gte: now },
        startsAt: { lte: new Date(now.getTime() + EVENT_RADAR_AI_HORIZON_DAYS * DAY_MS) },
        category: { notIn: AI_SKIPPED_CATEGORIES },
        status: { not: 'CANCELLED' },
      },
      include: { source: { select: { id: true, name: true } } },
      orderBy: { startsAt: 'asc' },
    });
    const priorityOf = (id: string) => this.adapters.get(id)?.priority ?? 999;
    const groups = mergeDuplicates(rows, priorityOf).sort(
      (a, b) => a.main.startsAt.getTime() - b.main.startsAt.getTime(),
    );

    const done = new Map<string, StoredAiAnalysis>();
    const open = new Map<string, Pending>();
    for (const { main, others } of groups) {
      const key = aiSeriesKey(main);
      const analysis = currentAnalysis(main);
      if (analysis) {
        if (!done.has(key)) done.set(key, analysis);
        continue;
      }
      const item = open.get(key);
      if (item) {
        item.rows.push(main);
        continue;
      }
      const sourceNames = [main, ...others].map((r) => r.source.name);
      open.set(key, { first: main, rows: [main], sourceNames: [...new Set(sourceNames)] });
    }

    let copied = 0;
    const pending: Pending[] = [];
    for (const [key, item] of open) {
      const sibling = done.get(key);
      if (sibling) {
        copied += await this.store(item.rows, sibling, sibling.model);
      } else {
        pending.push(item);
      }
    }
    return { pending, copied };
  }

  private async ask(batch: Pending[], now: Date): Promise<{ answers: Map<string, AiAnswerItem>; model: string }> {
    const inputs: AiEventInput[] = batch.map((item, index) => {
      const e = item.first;
      const venue = matchVenue(e.venue, e.title);
      const hasPoint = e.latitude != null && e.longitude != null && e.city !== 'CH';
      const last = item.rows[item.rows.length - 1];
      return {
        id: `e${index + 1}`,
        title: e.title,
        description: e.description,
        venue: e.venue,
        city: e.city,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        allDay: e.allDay,
        category: e.category,
        status: e.status,
        expectedVisitors: e.expectedVisitors,
        venueCapacity: venue?.capacity ?? null,
        distanceKm: hasPoint ? distanceKm(HOTEL_LOCATION, { latitude: e.latitude!, longitude: e.longitude! }) : null,
        sources: item.sourceNames,
        dates: item.rows.length,
        lastStartsAt: item.rows.length > 1 ? last.startsAt : null,
      };
    });
    const request = {
      system: EVENT_RADAR_AI_SYSTEM,
      user: buildAiUserPrompt(inputs, now),
      schema: EVENT_RADAR_AI_SCHEMA as unknown as Record<string, unknown>,
      maxTokens: 4000,
      effort: 'low' as const,
      thinking: false,
      cacheSystem: true,
      timeoutMs: 120_000,
    };
    let answer;
    try {
      answer = await this.claude.json<unknown>('eventRadar', request);
    } catch (e) {
      if (!(e instanceof AiError) || e.kind !== 'rate_limited') throw e;
      await sleep(Math.min(e.retryAfterMs ?? 30_000, MAX_RATE_LIMIT_WAIT_MS));
      answer = await this.claude.json<unknown>('eventRadar', request);
    }
    const ids = new Set(inputs.map((i) => i.id));
    return { answers: readAiAnswer(answer.data, ids), model: answer.model };
  }

  /** Saves the estimate on every row of a series and applies it to the size. Returns rows saved. */
  private async store(rows: Row[], answer: AiAnswerItem, model: string): Promise<number> {
    const analysedAt = new Date().toISOString();
    let saved = 0;
    for (const row of rows) {
      const analysis: StoredAiAnalysis = {
        v: EVENT_RADAR_AI_VERSION,
        fingerprint: aiFingerprint(row),
        visitorsLow: answer.visitorsLow,
        visitorsHigh: answer.visitorsHigh,
        confidence: answer.confidence,
        audience: answer.audience,
        hotelImpact: answer.hotelImpact,
        reason: answer.reason,
        model,
        analysedAt,
      };
      // Rows that need an estimate were stored by the scan without one, so their size is the rule size.
      const aiSize = aiSizeFor(analysis, {
        category: row.category,
        expectedVisitors: row.expectedVisitors,
        venueCapacity: matchVenue(row.venue, row.title)?.capacity ?? null,
      });
      const size = sizeWithAi(row.size, aiSize, this.isCuratedSource(row.sourceId));
      // updateMany: a scan running at the same time may have removed the row.
      const result = await this.prisma.eventRadarEvent.updateMany({
        where: { id: row.id },
        data: { aiAnalysis: analysis as unknown as Prisma.InputJsonValue, size },
      });
      saved += result.count;
    }
    return saved;
  }
}
