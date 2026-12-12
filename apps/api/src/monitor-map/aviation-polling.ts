/**
 * How often the map may ask OpenSky for aircraft. One request over Bern costs one credit;
 * anonymous callers get about 400 credits a day, a free account about 4,000.
 */
export const POLL_WITH_ACCOUNT_MS = 30_000;
/** 288 requests a day, safely under the anonymous quota. */
export const POLL_ANONYMOUS_MS = 5 * 60_000;
/** Wait this long after a 429 when OpenSky does not say how long. */
export const DEFAULT_BLOCK_MS = 15 * 60_000;

export function aviationPollIntervalMs(hasAccount: boolean): number {
  return hasAccount ? POLL_WITH_ACCOUNT_MS : POLL_ANONYMOUS_MS;
}

/**
 * The scheduler ticks every 30 s; this decides whether the tick may spend a credit.
 * The 2 s slack keeps a tick that fires slightly early from skipping a whole interval.
 */
export function shouldPollAviation(
  lastAttemptAt: number | null,
  now: number,
  intervalMs: number,
  blockedUntil: number | null,
): boolean {
  if (blockedUntil !== null && now < blockedUntil) return false;
  return lastAttemptAt === null || now - lastAttemptAt >= intervalMs - 2_000;
}

/** Positions older than this are hidden: a plane moves several kilometres a minute. */
export function maxAircraftAgeMs(intervalMs: number): number {
  return intervalMs * 2 + 30_000;
}

/** Milliseconds to wait after a 429, from OpenSky's X-Rate-Limit-Retry-After-Seconds header. */
export function blockAfterRateLimitMs(retryAfterHeader: string | null): number {
  const seconds = Number(retryAfterHeader);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_BLOCK_MS;
}
