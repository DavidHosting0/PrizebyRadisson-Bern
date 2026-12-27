import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  ReviewPrintFormat,
  ReviewQrCodeRow,
  ReviewQrCounts,
  ReviewQrPublicInfo,
  ReviewQrSettings,
  ReviewQrStats,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { zurichDateKey, zurichDayEnd, zurichDayStart } from '../event-radar/event-radar-time';
import { ReviewAnalyticsService } from '../review-analyzer/review-analytics.service';
import { addDays, isDateKey } from '../review-analyzer/review-timeline.logic';
import type {
  CreateReviewQrCodeDto,
  ReviewQrEventDto,
  UpdateReviewQrCodeDto,
  UpdateReviewQrSettingsDto,
} from './review-qr.dto';
import { renderReviewPrint } from './print/review-print';
import {
  addCount,
  cleanHttpsUrl,
  EMPTY_COUNTS,
  EventLimiter,
  eventsPerWeek,
  isSlug,
  parseQrSettings,
  qrUrl,
  randomSlug,
} from './review-qr.logic';

const SETTINGS_KEY = 'reviewQr';
const DEFAULT_RANGE_DAYS = 90;
const MAX_RANGE_DAYS = 800;

@Injectable()
export class ReviewQrService {
  private readonly limiter = new EventLimiter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: ReviewAnalyticsService,
  ) {}

  // ─── Settings ──────────────────────────────────────────────────────────────

  async settings(): Promise<ReviewQrSettings> {
    const row = await this.prisma.hotelSettings.findFirst({ orderBy: { updatedAt: 'desc' } });
    return parseQrSettings((row?.settings as Record<string, unknown> | null)?.[SETTINGS_KEY]);
  }

  async updateSettings(dto: UpdateReviewQrSettingsDto): Promise<ReviewQrSettings> {
    for (const key of ['publicBaseUrl', 'bookingReviewUrl', 'googleReviewUrl'] as const) {
      const value = dto[key]?.trim();
      if (value && !cleanHttpsUrl(value)) throw new BadRequestException(`${key}: not a valid https address`);
    }
    const row =
      (await this.prisma.hotelSettings.findFirst({ orderBy: { updatedAt: 'desc' } })) ??
      (await this.prisma.hotelSettings.create({ data: { timezone: 'Europe/Zurich' } }));
    const all = (row.settings as Record<string, unknown> | null) ?? {};
    const next = parseQrSettings({ ...parseQrSettings(all[SETTINGS_KEY]), ...dto });
    await this.prisma.hotelSettings.update({
      where: { id: row.id },
      data: { settings: { ...all, [SETTINGS_KEY]: next } as Prisma.InputJsonValue },
    });
    return next;
  }

  // ─── Codes ─────────────────────────────────────────────────────────────────

  async create(dto: CreateReviewQrCodeDto) {
    const data = {
      name: dto.name.trim(),
      placement: dto.placement,
      material: dto.material,
      quantity: dto.quantity ?? null,
    };
    if (dto.slug) return this.insert(dto.slug, data);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await this.insert(randomSlug(), data);
      } catch (e) {
        if (!(e instanceof ConflictException)) throw e;
      }
    }
    throw new ConflictException('No free address found, please try again');
  }

  private async insert(slug: string, data: Omit<Prisma.ReviewQrCodeCreateInput, 'slug'>) {
    try {
      return await this.prisma.reviewQrCode.create({ data: { ...data, slug } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('This address is already used');
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateReviewQrCodeDto) {
    await this.find(id);
    return this.prisma.reviewQrCode.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.quantity !== undefined ? { quantity: dto.quantity } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
    });
  }

  private async find(id: string) {
    const code = await this.prisma.reviewQrCode.findUnique({ where: { id } });
    if (!code) throw new NotFoundException('QR code not found');
    return code;
  }

  async print(id: string, format: ReviewPrintFormat) {
    const [code, settings] = await Promise.all([this.find(id), this.settings()]);
    const body = await renderReviewPrint(
      {
        name: code.name,
        placement: code.placement,
        material: code.material,
        url: qrUrl(settings, code.slug),
        voucherOffer: { de: settings.voucherOfferDe, en: settings.voucherOfferEn },
      },
      format,
    );
    const kind = { CARD_A7: 'karte-a7', TENT: 'aufsteller', VOUCHER: 'voucher' }[code.material];
    return { body, filename: `${kind}-${code.slug}-${format === 'shop' ? 'druckerei' : 'a4'}.pdf` };
  }

  // ─── Figures ───────────────────────────────────────────────────────────────

  async stats(fromKey?: string, toKey?: string): Promise<ReviewQrStats> {
    const today = zurichDateKey(new Date());
    const to = isDateKey(toKey) && toKey <= today ? toKey : today;
    let from = isDateKey(fromKey) && fromKey <= to ? fromKey : addDays(to, -(DEFAULT_RANGE_DAYS - 1));
    if (from < addDays(to, -MAX_RANGE_DAYS)) from = addDays(to, -MAX_RANGE_DAYS);
    const start = zurichDayStart(from)!;
    const end = zurichDayEnd(to)!;
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);

    const [settings, codes, events, previous, last, figures] = await Promise.all([
      this.settings(),
      this.prisma.reviewQrCode.findMany({ orderBy: [{ active: 'desc' }, { createdAt: 'asc' }, { slug: 'asc' }] }),
      this.prisma.reviewQrEvent.findMany({
        where: { createdAt: { gte: start, lte: end } },
        select: { codeId: true, kind: true, createdAt: true },
      }),
      this.prisma.reviewQrEvent.groupBy({
        by: ['kind'],
        where: { createdAt: { gte: zurichDayStart(addDays(from, -days))!, lt: start } },
        _count: { _all: true },
      }),
      this.prisma.reviewQrEvent.groupBy({ by: ['codeId'], where: { kind: 'SCAN' }, _max: { createdAt: true } }),
      this.analytics.timeline({ granularity: 'week', from, to }),
    ]);

    const perCode = new Map<string, ReviewQrCounts>();
    let totals = EMPTY_COUNTS;
    for (const e of events) {
      perCode.set(e.codeId, addCount(perCode.get(e.codeId) ?? EMPTY_COUNTS, e.kind));
      totals = addCount(totals, e.kind);
    }
    const lastScan = new Map(last.map((l) => [l.codeId, l._max.createdAt]));
    const reviewWeeks = new Map(figures.buckets.map((b) => [b.start, b]));

    return {
      from,
      to,
      totals,
      previousTotals: previous.reduce((sum, p) => addCount(sum, p.kind, p._count._all), EMPTY_COUNTS),
      codes: codes.map(
        (c): ReviewQrCodeRow => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          placement: c.placement,
          material: c.material,
          quantity: c.quantity,
          active: c.active,
          url: qrUrl(settings, c.slug),
          createdAt: c.createdAt.toISOString(),
          lastScanAt: lastScan.get(c.id)?.toISOString() ?? null,
          counts: perCode.get(c.id) ?? EMPTY_COUNTS,
        }),
      ),
      weeks: eventsPerWeek(
        events.map((e) => ({ kind: e.kind, day: zurichDateKey(e.createdAt) })),
        from,
        to,
      ).map((w) => ({
        ...w,
        reviewCount: reviewWeeks.get(w.start)?.reviewCount ?? 0,
        departures: reviewWeeks.get(w.start)?.departures ?? null,
      })),
    };
  }

  // ─── Guest page ────────────────────────────────────────────────────────────

  async publicInfo(slug: string): Promise<ReviewQrPublicInfo> {
    const [settings, code] = await Promise.all([
      this.settings(),
      isSlug(slug) ? this.prisma.reviewQrCode.findUnique({ where: { slug }, select: { placement: true } }) : null,
    ]);
    return {
      placement: code?.placement ?? null,
      bookingReviewUrl: settings.bookingReviewUrl,
      googleReviewUrl: settings.googleReviewUrl,
      contactEmail: settings.contactEmail,
    };
  }

  /** Counts a scan or click. Unknown codes and floods are ignored, the guest never sees an error. */
  async record(slug: string, dto: ReviewQrEventDto, address: string): Promise<void> {
    if (!isSlug(slug) || !this.limiter.allow(address)) return;
    const code = await this.prisma.reviewQrCode.findUnique({ where: { slug }, select: { id: true } });
    if (!code) return;
    await this.prisma.reviewQrEvent.create({
      data: { codeId: code.id, kind: dto.kind, language: dto.language ?? null },
    });
  }
}
