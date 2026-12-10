/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-http-writer.test.ts
 * (from apps/api). Puzzel is replaced by a fake request context; no network.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { APIRequestContext } from 'playwright';
import { PuzzelHttpError, PuzzelSessionExpiredError } from './puzzel-http-client';
import { PuzzelHttpWriter } from './puzzel-http-writer';
import type { PuzzelDraft } from './puzzel-write-parse';

type Answer = { status: number; contentType: string; body: string };

function writerAnswering(answer: Answer) {
  const calls: { url: string; method?: string }[] = [];
  const request = {
    fetch: async (url: string, init: { method?: string }) => {
      calls.push({ url, method: init.method });
      return {
        status: () => answer.status,
        headers: () => ({ 'content-type': answer.contentType }),
        text: async () => answer.body,
      };
    },
  } as unknown as APIRequestContext;
  const writer = new PuzzelHttpWriter({
    baseUrl: 'https://puzzel.example',
    request,
    minIntervalMs: 0,
    relogin: async () => {
      throw new Error('no login in tests');
    },
  } as ConstructorParameters<typeof PuzzelHttpWriter>[0]);
  return { writer, calls };
}

const DRAFT: PuzzelDraft = { sendUrl: '/emails/9001', attachFormUrl: null, attachUrl: null, pairs: [], to: [], cc: [], bcc: [] };

test("sendReply takes Puzzel's text/javascript answer as sent (seen live)", async () => {
  const { writer, calls } = writerAnswering({ status: 200, contentType: 'text/javascript; charset=utf-8', body: '$("#x").html("<div><form></form></div>");' });
  await writer.sendReply(DRAFT, 'a=b');
  assert.deepEqual(calls.map((c) => c.method), ['PUT']);
});

test('a 2xx on a write is never read as "session expired", even with HTML in it', async () => {
  const { writer } = writerAnswering({ status: 200, contentType: 'text/html', body: '<html><form id="login"></form></html>' });
  await assert.rejects(
    () => writer.updateTicket('4100228', 'a=b'),
    (e: unknown) => e instanceof Error && !(e instanceof PuzzelSessionExpiredError),
  );
});

test('a redirect or 422 on a write still counts as session expired, 4xx as an HTTP error', async () => {
  await assert.rejects(() => writerAnswering({ status: 302, contentType: 'text/html', body: '' }).writer.sendReply(DRAFT, 'a=b'), PuzzelSessionExpiredError);
  await assert.rejects(() => writerAnswering({ status: 422, contentType: 'text/html', body: '' }).writer.sendReply(DRAFT, 'a=b'), PuzzelSessionExpiredError);
  await assert.rejects(() => writerAnswering({ status: 404, contentType: 'text/html', body: '' }).writer.sendReply(DRAFT, 'a=b'), PuzzelHttpError);
});
