import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  DEFAULT_REVIEW_REPLY_FACTS,
  DEFAULT_REVIEW_REPLY_STYLE,
  MAX_SETTINGS_TEXT_CHARS,
  textOrDefault,
  type ReviewReplyTexts,
} from './review-reply-logic';

/** Key inside HotelSettings.settings (JSON), next to the other module settings. */
const KEY = 'reviewReply';

type Stored = {
  style?: string;
  facts?: string;
  updatedAt?: string;
  updatedByName?: string;
};

export type ReviewReplySettingsView = ReviewReplyTexts & {
  styleIsDefault: boolean;
  factsIsDefault: boolean;
  defaults: ReviewReplyTexts;
  updatedAt: string | null;
  updatedByName: string | null;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

@Injectable()
export class ReviewReplySettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private async stored(): Promise<Stored> {
    const row = await this.prisma.hotelSettings.findFirst({ orderBy: { updatedAt: 'desc' } });
    return asRecord(asRecord(row?.settings)[KEY]) as Stored;
  }

  /** The texts the prompt uses: what an admin saved, else the defaults. */
  async texts(): Promise<ReviewReplyTexts> {
    const s = await this.stored();
    return {
      style: textOrDefault(s.style, DEFAULT_REVIEW_REPLY_STYLE),
      facts: textOrDefault(s.facts, DEFAULT_REVIEW_REPLY_FACTS),
    };
  }

  async view(): Promise<ReviewReplySettingsView> {
    const s = await this.stored();
    const texts = {
      style: textOrDefault(s.style, DEFAULT_REVIEW_REPLY_STYLE),
      facts: textOrDefault(s.facts, DEFAULT_REVIEW_REPLY_FACTS),
    };
    return {
      ...texts,
      styleIsDefault: texts.style === DEFAULT_REVIEW_REPLY_STYLE,
      factsIsDefault: texts.facts === DEFAULT_REVIEW_REPLY_FACTS,
      defaults: { style: DEFAULT_REVIEW_REPLY_STYLE, facts: DEFAULT_REVIEW_REPLY_FACTS },
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : null,
      updatedByName: typeof s.updatedByName === 'string' ? s.updatedByName : null,
    };
  }

  /**
   * Saves the given texts. A text equal to the default (or empty) is stored as
   * empty, so later changes to the default in code reach the hotel.
   */
  async update(partial: Partial<ReviewReplyTexts>, byName: string): Promise<ReviewReplySettingsView> {
    let row = await this.prisma.hotelSettings.findFirst({ orderBy: { updatedAt: 'desc' } });
    if (!row) {
      row = await this.prisma.hotelSettings.create({ data: { timezone: 'Europe/Zurich' } });
    }
    const settings = asRecord(row.settings);
    const prev = asRecord(settings[KEY]) as Stored;
    const keep = (value: string | undefined, before: string | undefined, fallback: string) => {
      if (value === undefined) return before ?? '';
      const trimmed = value.trim().slice(0, MAX_SETTINGS_TEXT_CHARS);
      return trimmed === fallback ? '' : trimmed;
    };
    const next: Stored = {
      style: keep(partial.style, prev.style, DEFAULT_REVIEW_REPLY_STYLE),
      facts: keep(partial.facts, prev.facts, DEFAULT_REVIEW_REPLY_FACTS),
      updatedAt: new Date().toISOString(),
      updatedByName: byName,
    };
    await this.prisma.hotelSettings.update({
      where: { id: row.id },
      data: { settings: { ...settings, [KEY]: next } as Prisma.InputJsonValue },
    });
    return this.view();
  }
}
