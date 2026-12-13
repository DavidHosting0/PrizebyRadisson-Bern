import type Anthropic from '@anthropic-ai/sdk';
import { AI_MODELS, type AiModelTier } from '@housekeeping/shared';

/** One Claude call as the feature code describes it; the model comes from the module's settings. */
export type ClaudeCallOptions = {
  system: string;
  user: string;
  /** JSON schema of the answer (every object with additionalProperties: false). Omit for plain text. */
  schema?: Record<string, unknown>;
  /** Upper limit of the answer; only the tokens actually written are billed. */
  maxTokens: number;
  /** low for simple, high-volume jobs; medium where wording or extraction matters. */
  effort: 'low' | 'medium' | 'high';
  /**
   * false = answer straight away without thinking (short, latency-sensitive jobs such as
   * translation). Opus cannot switch thinking off; there it only gets more token room.
   */
  thinking?: boolean;
  /** Cache the system prompt; pays off when the same prompt goes out several times within minutes. */
  cacheSystem?: boolean;
  /** Request timeout in ms (SDK default: 10 minutes). */
  timeoutMs?: number;
  /** SDK retries on 429/5xx/connection errors (SDK default: 2). */
  maxRetries?: number;
};

/** Extra room for thinking tokens when a model thinks although the caller asked it not to. */
export const FORCED_THINKING_HEADROOM = 4000;

/** Server-side fallback on a policy refusal (Sonnet/Opus only; Haiku has none). */
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

export type ClaudeRequest = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

export function buildClaudeRequest(tier: AiModelTier, opts: ClaudeCallOptions): ClaudeRequest {
  const model = AI_MODELS[tier].id;
  let maxTokens = opts.maxTokens;
  let thinking: ClaudeRequest['thinking'];
  if (opts.thinking === false) {
    if (tier === 'fast') thinking = { type: 'disabled' };
    // Sonnet 5.5 rejects "disabled"; between_tools is its thinking-off mode.
    else if (tier === 'balanced') thinking = { type: 'between_tools' };
    // Opus 5.5 always thinks.
    else maxTokens += FORCED_THINKING_HEADROOM;
  } else {
    thinking = { type: 'adaptive' };
  }

  const request: ClaudeRequest = {
    model,
    max_tokens: maxTokens,
    system: opts.cacheSystem
      ? [{ type: 'text', text: opts.system, cache_control: { type: 'ephemeral' } }]
      : opts.system,
    messages: [{ role: 'user', content: opts.user }],
    output_config: {
      effort: opts.effort,
      ...(opts.schema ? { format: { type: 'json_schema', schema: opts.schema } } : {}),
    },
  };
  if (thinking) request.thinking = thinking;
  if (tier !== 'fast') {
    request.betas = [FALLBACK_BETA];
    request.fallbacks = 'default';
  }
  return request;
}

/** Text of all text blocks of an answer (thinking and fallback blocks are skipped). */
export function answerText(content: ReadonlyArray<{ type: string }>): string {
  return content
    .filter((b): b is { type: 'text'; text: string } => b.type === 'text' && typeof (b as { text?: unknown }).text === 'string')
    .map((b) => b.text)
    .join('')
    .trim();
}

/** Wait time from a 429 answer's retry-after header, in ms. */
export function retryAfterMs(headers: Headers | undefined): number | null {
  const raw = headers?.get('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const at = Date.parse(raw);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}
