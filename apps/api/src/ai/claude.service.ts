import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { AI_MODELS, AI_MODULES, type AiKeyTestResult, type AiModuleId } from '@housekeeping/shared';
import { SettingsService } from '../settings/settings.service';
import { answerText, buildClaudeRequest, retryAfterMs, type ClaudeCallOptions } from './claude-request';

export type AiErrorKind =
  /** The module has no key on /a/ai. */
  | 'not_configured'
  /** Key rejected (wrong, revoked, no credit). */
  | 'auth'
  /** Too many requests; retryAfterMs says how long to wait. */
  | 'rate_limited'
  /** Claude declined for policy reasons. */
  | 'refused'
  /** The answer hit maxTokens and is incomplete. */
  | 'truncated'
  /** The answer was not the JSON that was asked for. */
  | 'invalid_output'
  | 'timeout'
  | 'api';

const HTTP_STATUS: Record<AiErrorKind, number> = {
  not_configured: HttpStatus.SERVICE_UNAVAILABLE,
  auth: HttpStatus.BAD_GATEWAY,
  rate_limited: HttpStatus.TOO_MANY_REQUESTS,
  refused: HttpStatus.BAD_GATEWAY,
  truncated: HttpStatus.BAD_GATEWAY,
  invalid_output: HttpStatus.BAD_GATEWAY,
  timeout: HttpStatus.GATEWAY_TIMEOUT,
  api: HttpStatus.BAD_GATEWAY,
};

/**
 * Every failure of a Claude call. The message is German and may be shown to staff; an
 * AiError that reaches a controller becomes a matching HTTP error with that message.
 */
export class AiError extends HttpException {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message, HTTP_STATUS[kind]);
    this.name = 'AiError';
  }
}

export type ClaudeAnswer<T> = {
  data: T;
  /** Model that wrote the answer (can differ from the request after a refusal fallback). */
  model: string;
};

/** Clients are cheap but keep a connection pool; one per key is plenty. */
const MAX_CACHED_CLIENTS = 12;

/**
 * The only place that talks to Claude. Every feature passes its module id, so it uses its own
 * key (cost per key in the Anthropic Console) and the model class set on /a/ai.
 */
@Injectable()
export class ClaudeService {
  private readonly log = new Logger(ClaudeService.name);
  private readonly clients = new Map<string, Anthropic>();

  constructor(private readonly settings: SettingsService) {}

  async isConfigured(module: AiModuleId): Promise<boolean> {
    return (await this.settings.getAiModuleAccess(module)) !== null;
  }

  /** Answer as JSON matching opts.schema. */
  async json<T = unknown>(module: AiModuleId, opts: ClaudeCallOptions & { schema: Record<string, unknown> }): Promise<ClaudeAnswer<T>> {
    const { text, model } = await this.call(module, opts);
    try {
      return { data: JSON.parse(text) as T, model };
    } catch {
      throw new AiError('invalid_output', 'Die KI-Antwort war kein gültiges JSON.');
    }
  }

  /** Plain text answer. */
  async text(module: AiModuleId, opts: ClaudeCallOptions): Promise<ClaudeAnswer<string>> {
    const { text, model } = await this.call(module, opts);
    return { data: text, model };
  }

  /**
   * Checks the module's key against the Anthropic API without spending tokens (reads the
   * model's info), so the admin sees at once whether key and model work.
   */
  async testKey(module: AiModuleId): Promise<AiKeyTestResult> {
    const at = new Date().toISOString();
    const access = await this.settings.getAiModuleAccess(module);
    if (!access) return { ok: false, at, message: 'Kein Key gespeichert.' };
    const model = AI_MODELS[access.tier];
    try {
      await this.client(access.apiKey).models.retrieve(model.id, {}, { timeout: 15_000, maxRetries: 0 });
      return { ok: true, at, message: `Key funktioniert, ${model.label} ist verfügbar.` };
    } catch (e) {
      return { ok: false, at, message: this.toAiError(module, e).message };
    }
  }

  private async call(module: AiModuleId, opts: ClaudeCallOptions): Promise<{ text: string; model: string }> {
    const access = await this.settings.getAiModuleAccess(module);
    const label = AI_MODULES[module].label;
    if (!access) {
      throw new AiError('not_configured', `Kein Claude-Key für «${label}» hinterlegt (Admin → KI).`);
    }
    const request = buildClaudeRequest(access.tier, opts);
    let response: Anthropic.Beta.Messages.BetaMessage;
    try {
      response = await this.client(access.apiKey).beta.messages.create(request, {
        ...(opts.timeoutMs !== undefined ? { timeout: opts.timeoutMs } : {}),
        ...(opts.maxRetries !== undefined ? { maxRetries: opts.maxRetries } : {}),
      });
    } catch (e) {
      throw this.toAiError(module, e);
    }

    const u = response.usage;
    this.log.debug(
      `[KI ${module}] ${response.model}: ${u.input_tokens} in, ${u.output_tokens} out` +
        (u.cache_read_input_tokens ? `, ${u.cache_read_input_tokens} aus dem Cache` : ''),
    );
    if (response.stop_reason === 'refusal') {
      throw new AiError('refused', 'Die KI hat diese Anfrage abgelehnt.');
    }
    if (response.stop_reason === 'max_tokens') {
      this.log.warn(`[KI ${module}] Antwort bei ${request.max_tokens} Tokens abgeschnitten`);
      throw new AiError('truncated', 'Die KI-Antwort war zu lang und ist unvollständig.');
    }
    const text = answerText(response.content);
    if (!text) throw new AiError('invalid_output', 'Die KI hat keine Antwort geliefert.');
    return { text, model: response.model };
  }

  private client(apiKey: string): Anthropic {
    let client = this.clients.get(apiKey);
    if (!client) {
      if (this.clients.size >= MAX_CACHED_CLIENTS) this.clients.clear();
      client = new Anthropic({ apiKey });
      this.clients.set(apiKey, client);
    }
    return client;
  }

  private toAiError(module: AiModuleId, e: unknown): AiError {
    if (e instanceof AiError) return e;
    const label = AI_MODULES[module].label;
    const detail = e instanceof Error ? e.message : String(e);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      return new AiError('auth', `Der Claude-Key für «${label}» wurde abgelehnt (HTTP ${e.status}).`);
    }
    if (e instanceof Anthropic.PaymentRequiredError) {
      return new AiError('auth', `Das Claude-Konto für «${label}» hat kein Guthaben mehr.`);
    }
    if (e instanceof Anthropic.RateLimitError) {
      return new AiError('rate_limited', 'Die KI ist gerade ausgelastet (Limit erreicht).', retryAfterMs(e.headers));
    }
    if (e instanceof Anthropic.NotFoundError) {
      return new AiError('api', `Das Modell für «${label}» ist mit diesem Key nicht verfügbar.`);
    }
    if (e instanceof Anthropic.APIConnectionTimeoutError) {
      return new AiError('timeout', 'Die KI hat nicht rechtzeitig geantwortet.');
    }
    if (e instanceof Anthropic.APIError) {
      this.log.warn(`[KI ${module}] API-Fehler ${e.status ?? '-'}: ${detail}`);
      return new AiError('api', `Die KI ist gerade nicht erreichbar (${e.status ?? 'keine Verbindung'}).`);
    }
    this.log.warn(`[KI ${module}] Fehler: ${detail}`);
    return new AiError('api', 'Die KI ist gerade nicht erreichbar.');
  }
}
