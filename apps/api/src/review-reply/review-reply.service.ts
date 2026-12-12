import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import OpenAI from 'openai';
import { SettingsService } from '../settings/settings.service';
import {
  REVIEW_REPLY_SCHEMA,
  buildSystemPrompt,
  buildUserPrompt,
  coerceReplyOutput,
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
  private readonly log = new Logger(ReviewReplyService.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly replySettings: ReviewReplySettingsService,
  ) {}

  async isConfigured(): Promise<boolean> {
    return Boolean(await this.settings.getAiConfigSecrets());
  }

  async draft(review: string): Promise<ReviewReplyDraft & { model: string }> {
    const config = await this.settings.getAiConfigSecrets();
    if (!config?.openaiApiKey) {
      throw new ServiceUnavailableException('Es ist kein OpenAI-Key hinterlegt. Ein Admin trägt ihn unter Admin → AI ein.');
    }
    const model = config.openaiModel || 'gpt-4o-mini';
    const texts = await this.replySettings.texts();
    const client = new OpenAI({ apiKey: config.openaiApiKey });

    let content: string | null | undefined;
    try {
      const completion = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: buildSystemPrompt(texts) },
          { role: 'user', content: buildUserPrompt(review) },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: REVIEW_REPLY_SCHEMA as unknown as OpenAI.ResponseFormatJSONSchema['json_schema'],
        },
        // Some variety, so «Neuer Vorschlag» gives a different wording.
        temperature: 0.7,
        max_completion_tokens: 1500,
      });
      const choice = completion.choices?.[0];
      content = choice?.message?.content;
      if (choice?.finish_reason && choice.finish_reason !== 'stop') {
        this.log.warn(`[Booking-Antwort] Antwort endete mit "${choice.finish_reason}"`);
      }
    } catch (err) {
      this.log.warn(`[Booking-Antwort] OpenAI-Fehler: ${err instanceof Error ? err.message : String(err)}`);
      throw new BadGatewayException('Die KI hat gerade nicht geantwortet. Bitte nochmals versuchen.');
    }

    if (!content) throw new BadGatewayException('Die KI hat keine Antwort geliefert.');
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new BadGatewayException('Die KI-Antwort war unvollständig. Bitte nochmals versuchen.');
    }
    try {
      return { ...coerceReplyOutput(parsed), model };
    } catch (err) {
      throw new BadGatewayException(err instanceof Error ? err.message : 'Die KI hat keinen Antworttext geliefert.');
    }
  }
}
