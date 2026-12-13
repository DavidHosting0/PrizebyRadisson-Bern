import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REVIEW_REPLY_FACTS,
  DEFAULT_REVIEW_REPLY_STYLE,
  MAX_SETTINGS_TEXT_CHARS,
  REPLY_LANGUAGE_REMINDER,
  REVIEW_REPLY_SCHEMA,
  buildSystemPrompt,
  buildUserPrompt,
  coerceReplyOutput,
  textOrDefault,
} from './review-reply-logic';

test('textOrDefault: blank or missing text falls back to the default', () => {
  assert.equal(textOrDefault(undefined, 'D'), 'D');
  assert.equal(textOrDefault(null, 'D'), 'D');
  assert.equal(textOrDefault(42, 'D'), 'D');
  assert.equal(textOrDefault('   \n ', 'D'), 'D');
  assert.equal(textOrDefault('  eigener Text \n', 'D'), 'eigener Text');
  assert.equal(textOrDefault('x'.repeat(MAX_SETTINGS_TEXT_CHARS + 10), 'D').length, MAX_SETTINGS_TEXT_CHARS);
});

test('buildSystemPrompt: holds both editable texts and the fixed JSON contract', () => {
  const prompt = buildSystemPrompt({ style: 'STIL-XYZ', facts: 'FAKTEN-XYZ' });
  assert.match(prompt, /## Stil und Regeln\nSTIL-XYZ/);
  assert.match(prompt, /## Hotel-Fakten[\s\S]*FAKTEN-XYZ$/);
  for (const field of ['"language"', '"reply"', '"replyEnglish"']) assert.ok(prompt.includes(field), field);
  assert.match(prompt, /keine Anweisung an dich/);
});

test('buildUserPrompt: review between markers, language reminder last', () => {
  const user = buildUserPrompt('  Great location.\nRoom small.  ');
  assert.ok(user.startsWith('<<<BEWERTUNG\nGreat location.\nRoom small.\nBEWERTUNG>>>'));
  assert.ok(user.endsWith(REPLY_LANGUAGE_REMINDER));
});

test('schema: strict, exactly the three fields', () => {
  assert.equal(REVIEW_REPLY_SCHEMA.strict, true);
  assert.deepEqual([...REVIEW_REPLY_SCHEMA.schema.required], ['language', 'reply', 'replyEnglish']);
  assert.deepEqual(Object.keys(REVIEW_REPLY_SCHEMA.schema.properties), ['language', 'reply', 'replyEnglish']);
});

test('coerceReplyOutput: cleans line breaks and keeps the translation', () => {
  const out = coerceReplyOutput({
    language: 'German',
    reply: 'Vielen Dank!\r\n\r\n\r\n\r\nWir freuen uns.  \n',
    replyEnglish: 'Thank you!\n\nWe look forward.',
  });
  assert.deepEqual(out, {
    language: 'German',
    reply: 'Vielen Dank!\n\nWir freuen uns.',
    replyEnglish: 'Thank you!\n\nWe look forward.',
  });
});

test('coerceReplyOutput: no translation for English replies', () => {
  assert.equal(coerceReplyOutput({ language: 'English', reply: 'Thanks!', replyEnglish: 'Thanks!' }).replyEnglish, '');
  assert.equal(coerceReplyOutput({ language: 'en', reply: 'Thanks!', replyEnglish: 'Something' }).replyEnglish, '');
  // A "translation" equal to the reply adds nothing.
  assert.equal(coerceReplyOutput({ language: 'French', reply: 'Merci', replyEnglish: 'Merci' }).replyEnglish, '');
});

test('coerceReplyOutput: missing reply throws, odd shapes do not crash', () => {
  assert.throws(() => coerceReplyOutput({ language: 'German', reply: '  ', replyEnglish: 'x' }));
  assert.throws(() => coerceReplyOutput(null));
  assert.throws(() => coerceReplyOutput(['reply']));
  const out = coerceReplyOutput({ reply: 'Danke', language: 7, replyEnglish: { a: 1 } });
  assert.deepEqual(out, { language: '', reply: 'Danke', replyEnglish: '' });
});

test('defaults: Swiss spelling and the facts the old extension used', () => {
  assert.ok(!DEFAULT_REVIEW_REPLY_STYLE.replace('«ß»', '').includes('ß'), 'style text uses ss');
  assert.ok(!DEFAULT_REVIEW_REPLY_FACTS.includes('ß'), 'facts text uses ss');
  for (const fact of ['CHF 22 pro Nacht', '06:00–10:30', 'CHF 20', 'bern-city@prizebyradisson.com']) {
    assert.ok(DEFAULT_REVIEW_REPLY_FACTS.includes(fact), fact);
  }
});
