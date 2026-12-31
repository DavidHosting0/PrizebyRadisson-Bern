import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import { fetchEmmaInvoices } from './emma-invoice-fetch';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const session = { jar: new EmmaCookieJar(), baseUrl: 'https://emma.example.com', hotelId: 'DEXXXPR', sapClient: '100' };
/** EMMA hangs on this kind of request: only the caller's own time limit ends it. */
const hangsOn = (method: 'GET' | 'POST') => {
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    if (init.method !== method) return new Response('', { status: 200, headers: { 'x-csrf-token': 'made-up' } });
    return new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
  }) as typeof fetch;
};

test('fetchEmmaInvoices: EMMA hangs: both reads end with a reason staff can read', async () => {
  // The limit alone does not keep the test running.
  const alive = setInterval(() => undefined, 50);
  try {
    for (const method of ['GET', 'POST'] as const) {
      hangsOn(method);
      await assert.rejects(fetchEmmaInvoices(session, '0100000001', 20), /^Error: EMMA hat nicht rechtzeitig geantwortet\.$/, method);
    }
  } finally {
    clearInterval(alive);
  }
});

test('reads of other features keep their way: no time limit unless they ask for one', async () => {
  const signals: unknown[] = [];
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    signals.push(init.signal);
    return new Response('', { status: 200, headers: { 'x-csrf-token': 'made-up' } });
  }) as typeof fetch;
  const { jar, baseUrl, sapClient } = session;
  await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient);
  await emmaHttpPostBatch(jar, baseUrl, 'ZEYUI_RSRVS_SRV', sapClient, 'x', '', 'multipart/mixed', { label: 'x' });
  assert.deepEqual(signals, [undefined, undefined]);
});
