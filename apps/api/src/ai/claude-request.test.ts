import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_BETA, FORCED_THINKING_HEADROOM, answerText, buildClaudeRequest, retryAfterMs } from './claude-request';
import { PUZZEL_AI_SCHEMA } from '../puzzle/puzzel-ai.service';
import { PUZZEL_REPLY_SCHEMA } from '../puzzle/puzzel-reply';
import { REVIEW_REPLY_SCHEMA } from '../review-reply/review-reply-logic';
import { REVIEW_ANALYSIS_SCHEMA } from '../review-analyzer/review-ai.service';

const base = { system: 'sys', user: 'hi', maxTokens: 1000, effort: 'low' as const };

test('fast = Haiku 5.5: thinking off when asked, no fallback beta', () => {
  const r = buildClaudeRequest('fast', { ...base, thinking: false });
  assert.equal(r.model, 'claude-haiku-5-5');
  assert.deepEqual(r.thinking, { type: 'disabled' });
  assert.equal(r.max_tokens, 1000);
  assert.equal(r.betas, undefined);
  assert.equal(r.fallbacks, undefined);
  assert.deepEqual(r.output_config, { effort: 'low' });
});

test('balanced = Sonnet 5.5: thinking off is between_tools, refusal fallback on', () => {
  const r = buildClaudeRequest('balanced', { ...base, thinking: false });
  assert.equal(r.model, 'claude-sonnet-5-5');
  assert.deepEqual(r.thinking, { type: 'between_tools' });
  assert.deepEqual(r.betas, [FALLBACK_BETA]);
  assert.equal(r.fallbacks, 'default');
});

test('best = Opus 5.5 cannot switch thinking off: no thinking field, more token room', () => {
  const r = buildClaudeRequest('best', { ...base, thinking: false });
  assert.equal(r.model, 'claude-opus-5-5');
  assert.equal(r.thinking, undefined);
  assert.equal(r.max_tokens, 1000 + FORCED_THINKING_HEADROOM);
});

test('default is adaptive thinking; schema and cached system prompt go into the request', () => {
  const schema = { type: 'object', additionalProperties: false, properties: {}, required: [] };
  const r = buildClaudeRequest('balanced', { ...base, effort: 'medium', schema, cacheSystem: true });
  assert.deepEqual(r.thinking, { type: 'adaptive' });
  assert.deepEqual(r.output_config, { effort: 'medium', format: { type: 'json_schema', schema } });
  assert.deepEqual(r.system, [{ type: 'text', text: 'sys', cache_control: { type: 'ephemeral' } }]);
  assert.equal('temperature' in r, false);
});

test('answerText joins text blocks and skips thinking blocks', () => {
  const text = answerText([
    { type: 'thinking', thinking: '' },
    { type: 'text', text: ' {"a":' },
    { type: 'text', text: '1} ' },
  ] as never);
  assert.equal(text, '{"a":1}');
});

test('retryAfterMs reads seconds from the header', () => {
  assert.equal(retryAfterMs(new Headers({ 'retry-after': '12' })), 12_000);
  assert.equal(retryAfterMs(new Headers()), null);
  assert.equal(retryAfterMs(undefined), null);
});

/** Claude structured outputs: no union types (max 16, slow), every object closed, all fields required. */
function schemaProblems(node: unknown, path = '$'): string[] {
  if (!node || typeof node !== 'object') return [];
  const o = node as Record<string, unknown>;
  const out: string[] = [];
  if (Array.isArray(o.type) || 'anyOf' in o) out.push(`${path}: union type`);
  for (const k of ['minimum', 'maximum', 'minLength', 'maxLength', 'multipleOf']) if (k in o) out.push(`${path}: ${k}`);
  if (o.type === 'object') {
    if (o.additionalProperties !== false) out.push(`${path}: additionalProperties must be false`);
    const props = Object.keys((o.properties as object) ?? {});
    const req = (o.required as string[]) ?? [];
    for (const p of props) if (!req.includes(p)) out.push(`${path}.${p}: not required`);
    for (const [k, v] of Object.entries((o.properties as object) ?? {})) out.push(...schemaProblems(v, `${path}.${k}`));
  }
  if (o.items) out.push(...schemaProblems(o.items, `${path}[]`));
  return out;
}

test('all answer schemas fit Claude structured outputs', () => {
  assert.deepEqual(schemaProblems(PUZZEL_AI_SCHEMA.schema), []);
  assert.deepEqual(schemaProblems(PUZZEL_REPLY_SCHEMA.schema), []);
  assert.deepEqual(schemaProblems(REVIEW_REPLY_SCHEMA.schema), []);
  assert.deepEqual(schemaProblems(REVIEW_ANALYSIS_SCHEMA), []);
});
