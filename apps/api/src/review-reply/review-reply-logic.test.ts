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
  scoreText,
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

test('buildUserPrompt: the guest score goes before the review, outside the markers', () => {
  const user = buildUserPrompt('Room small.', 6);
  assert.ok(user.startsWith('Punktzahl des Gastes auf Booking.com: 6 von 10\n\n<<<BEWERTUNG\nRoom small.\nBEWERTUNG>>>'));
  assert.ok(user.endsWith(REPLY_LANGUAGE_REMINDER));
  assert.match(buildUserPrompt('x', 7.5), /^Punktzahl des Gastes auf Booking\.com: 7\.5 von 10/);
  // Missing or impossible scores leave the prompt as before.
  for (const score of [null, undefined, 0, 11, Number.NaN]) {
    assert.ok(buildUserPrompt('Room small.', score).startsWith('<<<BEWERTUNG'), String(score));
  }
  assert.equal(scoreText(9.04), '9');
  assert.equal(scoreText(10), '10');
});

test('buildSystemPrompt: explains the score and keeps it out of the reply', () => {
  const prompt = buildSystemPrompt({ style: 'S', facts: 'F' });
  assert.match(prompt, /Punktzahl des Gastes \(1 bis 10\)/);
  assert.match(prompt, /Punktzahl selbst nicht in der Antwort nennen/);
});

test('default style: several varied examples, not one model answer', () => {
  const examples = DEFAULT_REVIEW_REPLY_STYLE.split('\nBewertung: «').length - 1;
  assert.equal(examples, 3);
  assert.match(DEFAULT_REVIEW_REPLY_STYLE, /nicht wörtlich übernehmen/);
});

test('schema: strict, exactly the three fields', () => {
  assert.equal(REVIEW_REPLY_SCHEMA.schema.additionalProperties, false);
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
