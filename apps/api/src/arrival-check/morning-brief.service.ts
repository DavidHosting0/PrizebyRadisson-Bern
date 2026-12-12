import { Injectable, Logger } from '@nestjs/common';
import type { MorningBrief } from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaService } from '../emma/emma.service';
import type { EmmaHouseStatus } from '../emma/emma-house-status-fetch';
import { EMMA_HOTEL_TIMEZONE } from '../emma/emma-odata-client';
import { todayIsoDate } from '../reservations/reservation-sensitive';
import { addDaysIso, buildMorningBriefSections, hotelMidnightUtc } from './morning-brief';

/** Reopening the dialog within this time reuses the last EMMA read. */
const FIGURES_CACHE_MS = 60_000;

@Injectable()
export class MorningBriefService {
  private readonly log = new Logger(MorningBriefService.name);
  private figuresCache: { dateIso: string; at: number; status: EmmaHouseStatus } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emma: EmmaService,
  ) {}

  /** Today's figures (EMMA House Status Dashboard, read-only) and roster (shift plan). */
  async getBrief(): Promise<MorningBrief> {
    const dateIso = todayIsoDate(EMMA_HOTEL_TIMEZONE);
    const [figures, sections] = await Promise.all([
      this.loadFigures(dateIso),
      this.loadSections(dateIso),
    ]);
    return { dateIso, generatedAt: new Date().toISOString(), ...figures, sections };
  }

  private async loadFigures(
    dateIso: string,
  ): Promise<Pick<MorningBrief, 'figures' | 'highlights' | 'figuresAt' | 'figuresError'>> {
    const cached = this.figuresCache;
    if (cached && cached.dateIso === dateIso && Date.now() - cached.at < FIGURES_CACHE_MS) {
      return {
        figures: cached.status.figures,
        highlights: cached.status.highlights,
        figuresAt: new Date(cached.at).toISOString(),
        figuresError: null,
      };
    }
    try {
      const status = await this.emma.fetchHouseStatusFromEmma(dateIso);
      const at = Date.now();
      this.figuresCache = { dateIso, at, status };
      return {
        figures: status.figures,
        highlights: status.highlights,
        figuresAt: new Date(at).toISOString(),
        figuresError: null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.log.warn(`[MorningBrief] EMMA dashboard read failed: ${message}`);
      return { figures: null, highlights: null, figuresAt: null, figuresError: message };
    }
  }

  private async loadSections(dateIso: string): Promise<MorningBrief['sections']> {
    const from = hotelMidnightUtc(dateIso, EMMA_HOTEL_TIMEZONE);
    const to = hotelMidnightUtc(addDaysIso(dateIso, 1), EMMA_HOTEL_TIMEZONE);
    const rows = await this.prisma.shift.findMany({
      where: { startsAt: { gte: from, lt: to }, user: { isActive: true } },
      orderBy: [{ startsAt: 'asc' }],
      select: {
        startsAt: true,
        endsAt: true,
        label: true,
        user: {
          select: {
            id: true,
            name: true,
            role: true,
            titlePrefix: true,
            roleAssignments: { select: { role: { select: { name: true } } } },
          },
        },
      },
    });
    return buildMorningBriefSections(
      rows.map((r) => ({
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        label: r.label,
        person: {
          id: r.user.id,
          name: r.user.name,
          role: r.user.role,
          titlePrefix: r.user.titlePrefix ?? null,
          roleNames: r.user.roleAssignments.map((a) => a.role.name),
        },
      })),
      EMMA_HOTEL_TIMEZONE,
    );
  }
}
