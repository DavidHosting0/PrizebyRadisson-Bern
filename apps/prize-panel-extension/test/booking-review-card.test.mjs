/**
 * Reads the review cards in fixtures/booking-review-cards.html with
 * src/content/booking-review-card.ts in a real browser (Playwright Chromium,
 * from the root node_modules). Skips when no Chromium is installed.
 *
 *   npm test -w @housekeeping/prize-panel-extension
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

async function bundleCardReader() {
  const out = await build({
    entryPoints: [here('../src/content/booking-review-card.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'cardReader',
    target: 'es2022',
    write: false,
  });
  return out.outputFiles[0].text;
}

async function launchChromium() {
  try {
    const { chromium } = await import('playwright');
    return await chromium.launch();
  } catch (err) {
    return String(err?.message ?? err).split('\n')[0];
  }
}

test('Booking review cards: overall score from the badge, categories apart', async (t) => {
  const browser = await launchChromium();
  if (typeof browser === 'string') {
    t.skip(`no Playwright Chromium: ${browser}`);
    return;
  }
  try {
    const page = await browser.newPage();
    await page.setContent(await readFile(here('./fixtures/booking-review-cards.html'), 'utf8'));
    await page.addScriptTag({ content: await bundleCardReader() });
    const read = (id) =>
      page.evaluate((cardId) => {
        const r = globalThis.cardReader;
        const card = document.getElementById(cardId);
        const score = r.readScoreFromCard(card);
        return {
          score,
          shown: score === null ? null : r.formatScore(score),
          categories: r.readCategoryScoresFromCard(card),
          review: r.readReviewFromCard(card),
        };
      }, id);

    // The card from the bug report: 9.0, not the 10 of the category bars.
    const anais = await read('anais');
    assert.equal(anais.score, 9);
    assert.equal(anais.shown, '9.0');
    assert.deepEqual(anais.categories, [
      { name: 'Staff', score: 10 },
      { name: 'Cleanliness', score: 10 },
      { name: 'Location', score: 5 },
      { name: 'Facilities', score: 10 },
      { name: 'Comfort', score: 10 },
      { name: 'Value for money', score: 10 },
    ]);
    assert.equal(
      anais.review,
      '[−] The only bad thing was that it was a little out of control, but everything else was great.',
    );

    // Each card reads its own badge; "6,0" keeps its decimal comma meaning.
    const second = await read('second');
    assert.equal(second.score, 6);
    assert.equal(second.shown, '6.0');
    assert.deepEqual(second.categories, [
      { name: 'Staff', score: 7 },
      { name: 'Comfort', score: 4 },
    ]);
    assert.equal(second.review, '[+] Friendly staff at the reception.');

    // No badge: no score, the category 10 is not taken instead.
    const noBadge = await read('no-badge');
    assert.equal(noBadge.score, null);
    assert.deepEqual(noBadge.categories, [{ name: 'Staff', score: 10 }]);

    const parsed = await page.evaluate(() =>
      ['9.0', '9,0', ' 9.0 ', '7.5', '9 / 10', '1010', 'Dec 13, 2026', 'Staff', '0'].map((s) =>
        globalThis.cardReader.parseScoreText(s),
      ),
    );
    assert.deepEqual(parsed, [9, 9, 9, 7.5, 9, 10, null, null, null]);
  } finally {
    await browser.close();
  }
});
