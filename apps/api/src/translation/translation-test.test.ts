import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AiError } from '../ai/claude.service';
import { chatTranslationPrompt } from './chat-prompt';
import { TranslationService } from './translation.service';

type Call = { module: string; opts: { system: string; user: string; timeoutMs?: number; maxRetries?: number } };

function serviceWith(answer: () => unknown) {
  const calls: Call[] = [];
  const claude = {
    isConfigured: async () => true,
    json: async (module: string, opts: Call['opts']) => {
      calls.push({ module, opts });
      return { data: answer(), model: 'claude-haiku-5-5' };
    },
  };
  return { service: new TranslationService(claude as never), calls };
}

describe('chat translation test on /a/ai', () => {
  it('uses the chat prompt and settings and returns the translation with the model', async () => {
    const { service, calls } = serviceWith(() => ({ sourceLanguage: 'en', translations: [{ locale: 'de', text: 'Zimmer 214 braucht Tücher.' }] }));
    const result = await service.testChatTranslation('  Room 214 needs extra towels, thanks!  ', 'de');
    assert.deepEqual(result, {
      text: 'Zimmer 214 braucht Tücher.',
      sourceLocale: 'en',
      translated: true,
      model: 'claude-haiku-5-5',
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.module, 'chatTranslation');
    assert.equal(calls[0]!.opts.system, chatTranslationPrompt(['de']));
    assert.equal(calls[0]!.opts.user, '{"message":"Room 214 needs extra towels, thanks!"}');
    assert.equal(calls[0]!.opts.maxRetries, 0);
  });

  it('shows a text that already is in the target language as it is', async () => {
    const { service } = serviceWith(() => ({ sourceLanguage: 'de', translations: [] }));
    const result = await service.testChatTranslation('Hallo zusammen, das Zimmer ist noch nicht sauber.', 'de');
    assert.equal(result.translated, false);
    assert.equal(result.text, 'Hallo zusammen, das Zimmer ist noch nicht sauber.');
  });

  it('reports an empty answer instead of showing nothing', async () => {
    const { service } = serviceWith(() => ({ sourceLanguage: 'en', translations: [{ locale: 'pt', text: '   ' }] }));
    await assert.rejects(
      service.testChatTranslation('Room 214 needs extra towels, thanks!', 'pt'),
      (e: unknown) => e instanceof AiError && e.kind === 'invalid_output',
    );
  });

  it('passes Claude errors on so the admin sees why it failed', async () => {
    const service = new TranslationService({
      isConfigured: async () => true,
      json: async () => {
        throw new AiError('auth', 'Der Claude-Key wurde abgelehnt.');
      },
    } as never);
    await assert.rejects(
      service.testChatTranslation('Room 214 needs extra towels, thanks!', 'de'),
      (e: unknown) => e instanceof AiError && e.kind === 'auth',
    );
  });
});
