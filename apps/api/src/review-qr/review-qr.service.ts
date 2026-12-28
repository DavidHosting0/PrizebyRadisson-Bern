import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, type ReviewQrCode } from '@prisma/client';
import {
  designsFor,
  type ReviewDesign,
  type ReviewPrintFormat,
  type ReviewQrCodeRow,
  type ReviewQrMaterial,
  type ReviewQrSettings,
  type ReviewQrStats,
} from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { zurichDateKey, zurichDayEnd, zurichDayStart } from '../event-radar/event-radar-time';
import { ReviewAnalyticsService } from '../review-analyzer/review-analytics.service';
import { addDays, isDateKey } from '../review-analyzer/review-timeline.logic';
import type { CreateReviewQrCodeDto, UpdateReviewQrCodeDto, UpdateReviewQrSettingsDto } from './review-qr.dto';
import { luggageNumber } from './print/luggage';
import { LUGGAGE_PER_SHEET, renderGuestCard, renderReviewPrint } from './print/review-print';
import { cleanHttpsUrl, isSlug, parseQrSettings, qrUrl, randomSlug, ScanLimiter, scansPerWeek } from './review-qr.logic';

const SETTINGS_KEY = 'reviewQr';
const DEFAULT_RANGE_DAYS = 90;
const MAX_RANGE_DAYS = 800;

/** Luggage tags in one file: ten A4 sheets, or what the print shop makes unless a number is entered. */
const LUGGAGE_OFFICE = 10 * LUGGAGE_PER_SHEET;
const LUGGAGE_SHOP = 200;
const LUGGAGE_MAX = 1000;

const FILE_NAMES: Record<ReviewQrMaterial, string> = {
  CARD_A7: 'karte-a7',
  TENT: 'aufsteller',
  POSTER: 'plakat',
  VOUCHER: 'voucher',
  LUGGAGE: 'gepaeckanhaenger',
  CUP: 'becher',
  BOTTLE: 'wasserflasche',
};

@Injectable()
export class ReviewQrService {
  private readonly logger = new Logger(ReviewQrService.name);
  private readonly limiter = new ScanLimiter();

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
    for (const key of ['publicBaseUrl', 'bookingReviewUrl'] as const) {
      const value = dto[key]?.trim();
      if (value && !cleanHttpsUrl(value)) throw new BadRequestException(`${key}: not a valid https address`);
    }
    const row =
      (await this.prisma.hotelSettings.findFirst({ orderBy: { updatedAt: 'desc' } })) ??
      (await this.prisma.hotelSettings.create({ data: { timezone: 'Europe/Zurich' } }));
    const all = (row.settings as Record<string, unknown> | null) ?? {};
    // Only what someone entered is stored, so a corrected default still reaches everything else.
    const next = { ...((all[SETTINGS_KEY] as Record<string, unknown> | undefined) ?? {}), ...dto };
    await this.prisma.hotelSettings.update({
      where: { id: row.id },
      data: { settings: { ...all, [SETTINGS_KEY]: next } as Prisma.InputJsonValue },
    });
    return parseQrSettings(next);
  }

  // ─── Codes ─────────────────────────────────────────────────────────────────

  async create(dto: CreateReviewQrCodeDto) {
    const data = {
      name: dto.name.trim(),
      placement: dto.placement,
      material: dto.material,
      design: designsFor(dto.material, dto.placement).find((d) => d === dto.design),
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
      // The guest's part of a luggage tag has a code of its own, so both parts can be compared.
      const slip = { ...data, name: `${data.name}, Abholschein`, slug: randomSlug() };
      return await this.prisma.reviewQrCode.create({
        data: { ...data, slug, ...(data.material === 'LUGGAGE' ? { slip: { create: slip } } : {}) },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('This address is already used');
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateReviewQrCodeDto) {
    const code = await this.find(id);
    // Both parts of a luggage tag are printed and used together.
    const whole = code.partOfId ?? id;
    await this.prisma.reviewQrCode.updateMany({
      where: { OR: [{ id: whole }, { partOfId: whole }] },
      data: {
        ...(dto.quantity !== undefined ? { quantity: dto.quantity } : {}),
        ...(dto.active != null ? { active: dto.active } : {}),
      },
    });
    return this.prisma.reviewQrCode.update({
      where: { id },
      data: dto.name != null ? { name: dto.name.trim() } : {},
    });
  }

  private async find(id: string) {
    const code = await this.prisma.reviewQrCode.findUnique({ where: { id } });
    if (!code) throw new NotFoundException('QR code not found');
    return code;
  }

  async print(id: string, format: ReviewPrintFormat) {
    const [found, settings] = await Promise.all([this.find(id), this.settings()]);
    const code = found.partOfId ? await this.find(found.partOfId) : found;
    const body = await renderReviewPrint(
      {
        name: code.name,
        placement: code.placement,
        material: code.material,
        design: code.design as ReviewDesign,
        url: qrUrl(settings, code.slug),
        contactEmail: settings.contactEmail,
        voucherOffer: { de: settings.voucherOfferDe, en: settings.voucherOfferEn },
        ...(code.material === 'LUGGAGE' ? { luggage: await this.luggage(code, format, settings) } : {}),
      },
      format,
    );
    const sheet = format === 'shop' ? 'druckerei' : code.material === 'POSTER' ? 'a3' : 'a4';
    return { body, filename: `${FILE_NAMES[code.material]}-${code.slug}-${sheet}.pdf` };
  }

  async guestCard(format: ReviewPrintFormat) {
    return { body: await renderGuestCard(format), filename: `gaestekarte-${format === 'shop' ? 'druckerei' : 'a4'}.pdf` };
  }

  /** Every file gets numbers of its own, so two tags in the luggage room never carry the same one. */
  private async luggage(code: ReviewQrCode, format: ReviewPrintFormat, settings: ReviewQrSettings) {
    const count = format === 'office' ? LUGGAGE_OFFICE : Math.min(code.quantity ?? LUGGAGE_SHOP, LUGGAGE_MAX);
    const slip = await this.prisma.reviewQrCode.findUniqueOrThrow({ where: { partOfId: code.id } });
    const used = await this.prisma.$transaction(
      async (tx) => {
        const { _sum } = await tx.reviewQrCode.aggregate({ _sum: { numbersUsed: true } });
        await tx.reviewQrCode.update({ where: { id: code.id }, data: { numbersUsed: { increment: count } } });
        return _sum.numbersUsed ?? 0;
      },
      { isolationLevel: 'Serializable' },
    );
    return {
      slipUrl: qrUrl(settings, slip.slug),
      numbers: Array.from({ length: count }, (_, i) => luggageNumber(used + i)),
    };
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

    const [settings, codes, scans, previousScans, last, figures] = await Promise.all([
      this.settings(),
      this.prisma.reviewQrCode.findMany({ orderBy: [{ active: 'desc' }, { createdAt: 'asc' }, { slug: 'asc' }] }),
      this.prisma.reviewQrScan.findMany({
        where: { createdAt: { gte: start, lte: end } },
        select: { codeId: true, createdAt: true },
      }),
      this.prisma.reviewQrScan.count({
        where: { createdAt: { gte: zurichDayStart(addDays(from, -days))!, lt: start } },
      }),
      this.prisma.reviewQrScan.groupBy({ by: ['codeId'], _max: { createdAt: true } }),
      this.analytics.timeline({ granularity: 'week', from, to }),
    ]);

    const perCode = new Map<string, number>();
    for (const s of scans) perCode.set(s.codeId, (perCode.get(s.codeId) ?? 0) + 1);
    const lastScan = new Map(last.map((l) => [l.codeId, l._max.createdAt]));
    const reviewWeeks = new Map(figures.buckets.map((b) => [b.start, b]));

    return {
      from,
      to,
      scans: scans.length,
      previousScans,
      codes: codes.map(
        (c): ReviewQrCodeRow => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          placement: c.placement,
          material: c.material,
          design: c.design as ReviewDesign,
          quantity: c.quantity,
          active: c.active,
          url: qrUrl(settings, c.slug),
          createdAt: c.createdAt.toISOString(),
          lastScanAt: lastScan.get(c.id)?.toISOString() ?? null,
          scans: perCode.get(c.id) ?? 0,
        }),
      ),
      weeks: scansPerWeek(
        scans.map((s) => zurichDateKey(s.createdAt)),
        from,
        to,
      ).map((w) => ({
        ...w,
        reviewCount: reviewWeeks.get(w.start)?.reviewCount ?? 0,
        departures: reviewWeeks.get(w.start)?.departures ?? null,
      })),
    };
  }

  // ─── Scans ─────────────────────────────────────────────────────────────────

  /** Where every printed code leads. */
  async target(): Promise<{ url: string }> {
    return { url: (await this.settings()).bookingReviewUrl };
  }

  /** Counts a scan and says where to send the guest. Whatever happens to the count, the guest gets on. */
  async scan(slug: string, address: string): Promise<{ url: string }> {
    const [target] = await Promise.all([
      this.target(),
      this.record(slug, address).catch((e) => this.logger.error(`Scan of "${slug}" was not counted: ${e}`)),
    ]);
    return target;
  }

  private async record(slug: string, address: string): Promise<void> {
    if (!isSlug(slug) || !this.limiter.allow(address)) return;
    const code = await this.prisma.reviewQrCode.findUnique({ where: { slug }, select: { id: true } });
    if (code) await this.prisma.reviewQrScan.create({ data: { codeId: code.id } });
  }
}
