import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_MODULE_IDS } from '@housekeeping/shared';
import {
  AiConfigInputError,
  aiConfigMeta,
  aiModuleTier,
  mergeAiConfig,
  parseStoredAiConfig,
  withAiTestResult,
} from './ai-config.logic';
import { aiConfigText, aiKeyTestText } from '../activity-log/activity-events';

const fakeEncrypt = (plain: string) => `enc(${plain})`;
const now = new Date('2026-12-13T08:00:00.000Z');
const KEY = 'sk-ant-api03-abcdefghijklmnop1234';

test('a pasted key is cleaned, encrypted and only its last four characters are kept as hint', () => {
  const next = mergeAiConfig({ modules: {} }, { keys: { chatTranslation: `  ${KEY}\n` } }, fakeEncrypt, now);
  assert.deepEqual(next.modules.chatTranslation, {
    enc: `enc(${KEY})`,
    hint: '1234',
    updatedAt: now.toISOString(),
  });
});

test('every module keeps its own key', () => {
  let cfg = mergeAiConfig({ modules: {} }, { keys: { chatTranslation: KEY } }, fakeEncrypt, now);
  cfg = mergeAiConfig(cfg, { keys: { puzzelAnalysis: `${KEY}xyz9` } }, fakeEncrypt, now);
  assert.equal(cfg.modules.chatTranslation?.enc, `enc(${KEY})`);
  assert.equal(cfg.modules.puzzelAnalysis?.enc, `enc(${KEY}xyz9)`);
  assert.equal(cfg.modules.reviewReply, undefined);
});

test('an empty field keeps the stored key', () => {
  const prev = mergeAiConfig({ modules: {} }, { keys: { reviewReply: KEY } }, fakeEncrypt, now);
  const next = mergeAiConfig(prev, { keys: { reviewReply: '   ' } }, fakeEncrypt, now);
  assert.equal(next.modules.reviewReply?.enc, `enc(${KEY})`);
});

test('keys that are not Claude keys and unknown modules are refused', () => {
  assert.throws(() => mergeAiConfig({ modules: {} }, { keys: { chatTranslation: 'sk-proj-openai123456789' } }, fakeEncrypt), AiConfigInputError);
  assert.throws(() => mergeAiConfig({ modules: {} }, { keys: { nope: KEY } as never }, fakeEncrypt), AiConfigInputError);
  assert.throws(() => mergeAiConfig({ modules: {} }, { tiers: { chatTranslation: 'gpt' } as never }, fakeEncrypt), AiConfigInputError);
});

test('model class: default unless chosen; choosing the default stores nothing', () => {
  let cfg = mergeAiConfig({ modules: {} }, { tiers: { chatTranslation: 'balanced' } }, fakeEncrypt, now);
  assert.equal(aiModuleTier(cfg, 'chatTranslation'), 'balanced');
  assert.equal(aiModuleTier(cfg, 'puzzelAnalysis'), 'balanced');
  assert.equal(aiModuleTier(cfg, 'newsAnalysis'), 'fast');
  cfg = mergeAiConfig(cfg, { tiers: { chatTranslation: 'fast' } }, fakeEncrypt, now);
  assert.equal(cfg.modules.chatTranslation, undefined);
  cfg = mergeAiConfig(cfg, { tiers: { reviewAnalysis: 'best' } }, fakeEncrypt, now);
  cfg = mergeAiConfig(cfg, { tiers: { reviewAnalysis: null } }, fakeEncrypt, now);
  assert.equal(aiModuleTier(cfg, 'reviewAnalysis'), 'fast');
});

test('clearing a key keeps a chosen model class; a new key drops the old test result', () => {
  let cfg = mergeAiConfig({ modules: {} }, { keys: { newsAnalysis: KEY }, tiers: { newsAnalysis: 'balanced' } }, fakeEncrypt, now);
  cfg = withAiTestResult(cfg, 'newsAnalysis', { ok: true, at: now.toISOString(), message: 'ok' });
  assert.equal(cfg.modules.newsAnalysis?.lastTest?.ok, true);
  const renewed = mergeAiConfig(cfg, { keys: { newsAnalysis: `${KEY}new1` } }, fakeEncrypt, now);
  assert.equal(renewed.modules.newsAnalysis?.lastTest, undefined);
  assert.equal(renewed.modules.newsAnalysis?.tier, 'balanced');
  const cleared = mergeAiConfig(cfg, { clear: ['newsAnalysis'] }, fakeEncrypt, now);
  assert.deepEqual(cleared.modules.newsAnalysis, { tier: 'balanced' });
});

test('the former OpenAI key is not read', () => {
  const cfg = parseStoredAiConfig({ openaiApiKeyEnc: 'xxx', openaiModel: 'gpt-4o-mini' });
  assert.deepEqual(cfg, { modules: {} });
  assert.ok(aiConfigMeta(cfg).modules.every((m) => !m.isSet));
});

test('meta lists every module, never the encrypted key', () => {
  const cfg = mergeAiConfig({ modules: {} }, { keys: { puzzelAnalysis: KEY } }, fakeEncrypt, now);
  const meta = aiConfigMeta(parseStoredAiConfig(JSON.parse(JSON.stringify(cfg))));
  assert.deepEqual(meta.modules.map((m) => m.id), [...AI_MODULE_IDS]);
  const puzzel = meta.modules.find((m) => m.id === 'puzzelAnalysis')!;
  assert.equal(puzzel.isSet, true);
  assert.equal(puzzel.hint, '1234');
  assert.equal(puzzel.tier, 'balanced');
  assert.equal(puzzel.tierChosen, false);
  assert.ok(!JSON.stringify(meta).includes('enc('));
});

test('activity log sentence names modules, never the pasted key', () => {
  const text = aiConfigText({ keys: { chatTranslation: KEY, reviewReply: '' }, clear: ['newsAnalysis'], tiers: { puzzelAnalysis: 'best' } });
  assert.equal(
    text,
    'hat die KI-Einstellungen geändert (neuer Key: Team-Chat-Übersetzung; Key gelöscht: Monitor Map: Nachrichten; Modell: Puzzel-Ticket-Analyse)',
  );
  assert.ok(!text.includes('sk-ant'));
  assert.equal(aiKeyTestText({ module: 'puzzelAnalysis' }), 'hat den KI-Key für Puzzel-Ticket-Analyse geprüft');
});
