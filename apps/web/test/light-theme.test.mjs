/**
 * theme/light-theme.cjs: derives the light theme from the dark classes.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import postcss from 'postcss';

const lightTheme = createRequire(import.meta.url)('../theme/light-theme.cjs');
const { mapColor, onWhite, parse } = lightTheme;

const LIGHT = ':where(html[data-theme="light"])';
const run = async (css, from = '/app/globals.css') => {
  const { root } = await postcss([lightTheme()]).process(css, { from });
  const rules = [];
  root.walkRules((rule) => rules.push(rule));
  return rules;
};
const value = (rule, prop) => rule.nodes.filter((n) => n.prop === prop).at(-1)?.value;

test('the dark rule stays as it is, the light twin follows it', async () => {
  const [dark, light, ...more] = await run('.bg-sidebar { background-color: #1A2332 }');
  assert.equal(dark.toString(), '.bg-sidebar { background-color: #1A2332 }');
  assert.equal(light.selector, `${LIGHT} .bg-sidebar`);
  assert.match(value(light, 'background-color'), /255.255.255/);
  assert.equal(more.length, 0);
});

test('rules without colours, page-wide rules and other files get no twin', async () => {
  assert.equal((await run('.p-4 { padding: 1rem }')).length, 1);
  assert.equal((await run('html { background-color: #121a26 }')).length, 1);
  assert.equal((await run('.x { color: #fff }', '/components/nav/category-nav.css')).length, 1);
});

test('the main action turns black', async () => {
  const [, light] = await run('.bg-action { background-color: #3B6FA0 }');
  assert.match(value(light, 'background-color'), /(^|\D)0.0.0(\D|$)/);
});

test('white text turns dark, but keeps its colour on strong backgrounds', async () => {
  const [, light] = await run('.text-white { color: #fff }');
  assert.equal(value(light, '--c-text'), 'var(--on-solid) #fff');
  assert.match(value(light, 'color'), /^var\(--c-text, rgb\(27.37.51\)\)$/);
  // `initial` = off: the variable above becomes invalid and the dark fallback applies.
  const [, tile] = await run('.bg-red-600 { background-color: #dc2626 }');
  assert.match(value(tile, '--on-solid'), /--tw-empty/);
  const [, card] = await run('.bg-sidebar { background-color: #1A2332 }');
  assert.equal(value(card, '--on-solid'), 'initial');
});

test('coloured text is readable on white', () => {
  for (const hex of ['#fecaca', '#f87171', '#fde68a', '#fbbf24', '#a7f3d0', '#34d399', '#7dd3fc', '#38bdf8', '#c7d2fe', '#94a3b8']) {
    const { rgb } = mapColor('text', parse(hex));
    assert.ok(onWhite(rgb) >= 4.5, `${hex} → ${rgb}: ${onWhite(rgb).toFixed(2)}`);
  }
});
