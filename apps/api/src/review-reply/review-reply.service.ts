import { BadGatewayException, Injectable } from '@nestjs/common';
import { ClaudeService } from '../ai/claude.service';
import {
  REVIEW_REPLY_SCHEMA,
  buildSystemPrompt,
  buildUserPrompt,
  coerceReplyOutput,
  type ReviewCategoryScore,
  type ReviewReplyDraft,
} from './review-reply-logic';
import { ReviewReplySettingsService } from './review-reply-settings.service';

/**
 * Suggests a reply to a Booking.com review. Nothing is stored and nothing is
 * sent: the extension puts the text into Booking's reply field, a person
 * checks it there and sends it themself.
 */
@Injectable()
export class ReviewReplyService {
  constructor(
    private readonly claude: ClaudeService,
    private readonly replySettings: ReviewReplySettingsService,
  ) {}

  async isConfigured(): Promise<boolean> {
    return this.claude.isConfigured('reviewReply');
  }

  /** AiError (no key, limit, no answer) reaches the caller as an HTTP error with a German message. */
  async draft(
    review: string,
    score: number | null = null,
    categories: ReviewCategoryScore[] = [],
  ): Promise<ReviewReplyDraft & { model: string }> {
    const texts = await this.replySettings.texts();
    const { data, model } = await this.claude.json('reviewReply', {
      system: buildSystemPrompt(texts),
      user: buildUserPrompt(review, score, categories),
      schema: REVIEW_REPLY_SCHEMA.schema as unknown as Record<string, unknown>,
      maxTokens: 8000,
      effort: 'medium',
      // «Neuer Vorschlag» sends the same style and facts again within seconds.
      cacheSystem: true,
    });
    try {
      return { ...coerceReplyOutput(data), model };
    } catch (err) {
      throw new BadGatewayException(err instanceof Error ? err.message : 'Die KI hat keinen Antworttext geliefert.');
    }
  }
}
