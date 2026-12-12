import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BLOCK_MS,
  POLL_ANONYMOUS_MS,
  POLL_WITH_ACCOUNT_MS,
  aviationPollIntervalMs,
  blockAfterRateLimitMs,
  maxAircraftAgeMs,
  shouldPollAviation,
} from './aviation-polling';

test('anonymous polling stays under the OpenSky quota of about 400 requests a day', () => {
  const perDay = (24 * 60 * 60 * 1000) / POLL_ANONYMOUS_MS;
  assert.ok(perDay <= 300);
  assert.equal(aviationPollIntervalMs(false), POLL_ANONYMOUS_MS);
});

test('polling with an account stays under the quota of about 4,000 requests a day', () => {
  const perDay = (24 * 60 * 60 * 1000) / POLL_WITH_ACCOUNT_MS;
  assert.ok(perDay <= 3000);
  assert.equal(aviationPollIntervalMs(true), POLL_WITH_ACCOUNT_MS);
});

test('shouldPollAviation waits for the interval, with slack for early ticks', () => {
  const t0 = 1_000_000;
  assert.equal(shouldPollAviation(null, t0, POLL_ANONYMOUS_MS, null), true);
  assert.equal(shouldPollAviation(t0, t0 + 30_000, POLL_ANONYMOUS_MS, null), false);
  assert.equal(shouldPollAviation(t0, t0 + POLL_ANONYMOUS_MS - 1_000, POLL_ANONYMOUS_MS, null), true);
  assert.equal(shouldPollAviation(t0, t0 + 29_000, POLL_WITH_ACCOUNT_MS, null), true);
});

test('shouldPollAviation stays quiet while OpenSky has blocked us', () => {
  const t0 = 1_000_000;
  assert.equal(shouldPollAviation(null, t0, POLL_WITH_ACCOUNT_MS, t0 + 60_000), false);
  assert.equal(shouldPollAviation(null, t0 + 60_000, POLL_WITH_ACCOUNT_MS, t0 + 60_000), true);
});

test('blockAfterRateLimitMs reads the retry header and falls back to 15 minutes', () => {
  assert.equal(blockAfterRateLimitMs('120'), 120_000);
  assert.equal(blockAfterRateLimitMs(null), DEFAULT_BLOCK_MS);
  assert.equal(blockAfterRateLimitMs('garbage'), DEFAULT_BLOCK_MS);
});

test('maxAircraftAgeMs keeps one missed poll but hides older positions', () => {
  assert.equal(maxAircraftAgeMs(POLL_WITH_ACCOUNT_MS), 90_000);
  assert.ok(maxAircraftAgeMs(POLL_ANONYMOUS_MS) > POLL_ANONYMOUS_MS);
});
