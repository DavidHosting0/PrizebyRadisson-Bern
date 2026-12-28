import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { parse, TYPE } = require('@formatjs/icu-messageformat-parser');

const LOCALES = ['de', 'en', 'es', 'pl', 'pt', 'tr', 'uk'];

/** Every text of a locale, by its dotted key. */
function texts(locale) {
  const all = new Map();
  const walk = (node, path) => {
    for (const [key, value] of Object.entries(node)) {
      const here = path ? `${path}.${key}` : key;
      if (typeof value === 'string') all.set(here, value);
      else walk(value, here);
    }
  };
  walk(JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8')), '');
  return all;
}

/** Placeholders and tags of a text, e.g. `{count}` and `<link>`. */
function parts(message) {
  const found = new Set();
  const walk = (elements) => {
    for (const el of elements) {
      if (el.type === TYPE.literal || el.type === TYPE.pound) continue;
      found.add(el.type === TYPE.tag ? `<${el.value}>` : `{${el.value}}`);
      if (el.type === TYPE.tag) walk(el.children);
      if (el.type === TYPE.plural || el.type === TYPE.select) {
        for (const option of Object.values(el.options)) walk(option.value);
      }
    }
  };
  walk(parse(message));
  return [...found].sort();
}

const german = texts('de');

for (const locale of LOCALES.slice(1)) {
  const other = texts(locale);

  test(`${locale}: same keys as German`, () => {
    assert.deepEqual([...other.keys()].sort(), [...german.keys()].sort());
  });

  test(`${locale}: same placeholders as German`, () => {
    const wrong = [...german]
      .filter(([key]) => other.has(key))
      .filter(([key, text]) => parts(text).join() !== parts(other.get(key)).join())
      .map(([key]) => key);
    assert.deepEqual(wrong, []);
  });
}
