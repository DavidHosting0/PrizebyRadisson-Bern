import { Injectable, Logger } from '@nestjs/common';
import {
  isSupportedLocale,
  SUPPORTED_LOCALES,
  type AiTranslateTestResult,
  type SupportedLocale,
} from '@housekeeping/shared';
import { AiError, ClaudeService } from '../ai/claude.service';
import {
  CHAT_TRANSLATION_SCHEMA,
  type ChatContext,
  chatTranslationInput,
  chatTranslationPrompt,
} from './chat-prompt';
import { type MentionForPlaceholder, shieldMentions, unshieldMentions } from './mention-placeholders';

export type TranslateOptions = {
  mentions?: MentionForPlaceholder[];
  /** Languages that are needed; without it all of the app. */
  only?: readonly SupportedLocale[];
  context?: ChatContext;
  /** Somebody waits for the answer: one attempt, no second one later. */
  once?: boolean;
};

export type ChatTranslation = {
  /** The language it is written in. Null when it is none of the app's or not known. */
  sourceLocale: SupportedLocale | null;
  /** Only languages in which the text reads differently. */
  byLocale: Map<SupportedLocale, string>;
  /** False when a language is still missing because Claude could not be reached. */
  complete: boolean;
};

/** Pauses before the next attempts. A chat message is still worth translating after some minutes. */
export const RETRY_PAUSES_MS = [2_000, 15_000, 60_000, 180_000];

/** Requests to Claude at the same time. */
const MAX_AT_ONCE = 4;

/** When Claude reports a limit without saying how long it lasts. */
const DEFAULT_LIMIT_PAUSE_MS = 20_000;

/** These fail the same way every time. */
const HOPELESS: AiError['kind'][] = ['not_configured', 'auth', 'refused'];

const MENTION = /\{\{MENTION:[^}]+\}\}/g;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

@Injectable()
export class TranslationService {
  private readonly log = new Logger(TranslationService.name);
  private running = 0;
  private readonly waiting: (() => void)[] = [];
  /** Claude's limit is reached until then. */
  private limitedUntil = 0;
  retryPausesMs = RETRY_PAUSES_MS;

  constructor(private readonly claude: ClaudeService) {}

  /**
   * One text in all languages of the app. Claude says which language it is written in; guessing
   * that from single words and letters took German with "ü" or "ö" for Turkish.
   * Never rejects. After a failure it tries again for some minutes, so do not wait for it
   * without a limit (`waitAtMost`), or ask for one attempt with `once`.
   */
  async translateChatBodyToAllLocales(
    body: string,
    { mentions = [], only = SUPPORTED_LOCALES, context, once = false }: TranslateOptions = {},
  ): Promise<ChatTranslation> {
    const text = body.trim();
    const result: ChatTranslation = { sourceLocale: null, byLocale: new Map(), complete: false };
    const shielded = shieldMentions(text, mentions);
    // Nothing to translate in a room number, a time or an emoji.
    if (!/\p{L}{2}/u.test(shielded.replace(MENTION, ''))) return { ...result, complete: true };

    const pauses = once ? [] : this.retryPausesMs;
    let missing = [...only];
    for (let attempt = 0; ; attempt += 1) {
      const limited = this.limitedUntil - Date.now();
      if (limited > 0) {
        if (once) return result;
        await pause(limited);
      }
      try {
        if (!(await this.claude.isConfigured('chatTranslation'))) return result;
        const answer = await this.oneOfFew(() => this.ask(shielded, missing, context));
        result.sourceLocale ??= answer.sourceLocale;
        for (const [locale, translated] of answer.texts) {
          const readable = unshieldMentions(translated, mentions);
          if (readable !== text) result.byLocale.set(locale, readable);
        }
        missing = missing.filter((locale) => locale !== result.sourceLocale && !answer.texts.has(locale));
        if (missing.length === 0) return { ...result, complete: true };
        this.log.warn(`Translation without ${missing.join(', ')} (attempt ${attempt + 1})`);
      } catch (e) {
        this.log.warn(`Translation failed (attempt ${attempt + 1}): ${e instanceof Error ? e.message : String(e)}`);
        if (e instanceof AiError && HOPELESS.includes(e.kind)) return result;
        if (e instanceof AiError && e.kind === 'rate_limited') {
          this.limitedUntil = Date.now() + (e.retryAfterMs ?? DEFAULT_LIMIT_PAUSE_MS);
        }
      }
      if (attempt >= pauses.length) return result;
      await pause(pauses[attempt]!);
    }
  }

  /**
   * Test on /a/ai: one text into one language, asked for in the same way as a new chat message.
   * Nothing is stored or sent to the chat. Unlike the chat, failures are thrown (AiError) so the
   * admin sees why it did not work.
   */
  async testChatTranslation(text: string, target: SupportedLocale): Promise<AiTranslateTestResult> {
    const body = text.trim();
    const { sourceLocale, texts, model } = await this.ask(body, [target]);
    if (sourceLocale === target) return { text: body, sourceLocale, translated: false, model };
    const translated = texts.get(target);
    if (!translated) throw new AiError('invalid_output', 'Die KI hat keine Übersetzung geliefert.');
    return { text: translated, sourceLocale, translated: true, model };
  }

  private async ask(text: string, targets: readonly SupportedLocale[], context?: ChatContext) {
    const size = text.length * targets.length;
    const { data, model } = await this.claude.json<{
      sourceLanguage?: string;
      translations?: { locale?: string; text?: string }[];
    }>('chatTranslation', {
      system: chatTranslationPrompt(targets),
      user: chatTranslationInput(text, context),
      schema: CHAT_TRANSLATION_SCHEMA,
      // Only written tokens are billed. Turkish and Ukrainian need up to one for every two letters.
      maxTokens: 1000 + size,
      effort: 'low',
      thinking: false,
      // A long message in six languages takes Claude half a minute and more to write.
      timeoutMs: 10_000 + size * 5,
      maxRetries: 0,
    });
    const sourceLocale = isSupportedLocale(data.sourceLanguage) ? data.sourceLanguage : null;
    const texts = new Map<SupportedLocale, string>();
    for (const { locale, text: translated } of data.translations ?? []) {
      if (!isSupportedLocale(locale) || locale === sourceLocale || !targets.includes(locale)) continue;
      if (translated?.trim()) texts.set(locale, translated.trim());
    }
    return { sourceLocale, texts, model };
  }

  private async oneOfFew<T>(work: () => Promise<T>): Promise<T> {
    if (this.running >= MAX_AT_ONCE) await new Promise<void>((resolve) => this.waiting.push(resolve));
    else this.running += 1;
    try {
      return await work();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.running -= 1;
    }
  }
}
