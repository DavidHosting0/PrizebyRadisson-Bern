import { Injectable, Logger } from '@nestjs/common';
import type { MorningBrief } from '@housekeeping/shared';
import { PrismaService } from '../prisma/prisma.service';
import { EmmaService } from '../emma/emma.service';
import type { EmmaHouseStatus } from '../emma/emma-house-status-fetch';
import { EMMA_HOTEL_TIMEZONE } from '../emma/emma-odata-client';
import { todayIsoDate } from '../reservations/reservation-sensitive';
import { buildMorningBriefRoster } from './morning-brief';
import { plannedShifts } from './planned-shifts';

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
    const [figures, roster] = await Promise.all([
      this.loadFigures(dateIso),
      this.loadRoster(dateIso),
    ]);
    return { dateIso, generatedAt: new Date().toISOString(), ...figures, ...roster };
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

  private async loadRoster(dateIso: string): Promise<Pick<MorningBrief, 'sections' | 'openNotes'>> {
    return buildMorningBriefRoster(await plannedShifts(this.prisma, dateIso), EMMA_HOTEL_TIMEZONE);
  }
}
