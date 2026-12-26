/**
 * fetch for Puma (api.bern.com). With BERN_TICKET_USE_CYCLETLS=1 the request
 * goes through CycleTLS (Chrome TLS fingerprint), which the former
 * bernticket.com gateway needed when Cloudflare kept answering "Just a moment…".
 *
 * CycleTLS is a dependency of the API (same version as the old gateway). If it
 * fails to start, requests fall back to plain fetch, with a warning in the log.
 */
import { Logger } from '@nestjs/common';

const log = new Logger('PumaHttp');

type CycleResponse = {
  status: number;
  headers: Record<string, unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
};

type CycleClient = {
  get(url: string, opts: Record<string, unknown>): Promise<CycleResponse>;
  post(url: string, opts: Record<string, unknown>): Promise<CycleResponse>;
  put(url: string, opts: Record<string, unknown>): Promise<CycleResponse>;
  patch(url: string, opts: Record<string, unknown>): Promise<CycleResponse>;
  delete(url: string, opts: Record<string, unknown>): Promise<CycleResponse>;
};

const ENV_JA3 = process.env.BERN_TICKET_CYCLE_JA3?.trim() || '';
const ENV_JA4R = process.env.BERN_TICKET_CYCLE_JA4R?.trim() || '';
const ENV_HTTP2 = process.env.BERN_TICKET_CYCLE_HTTP2?.trim() || '';
const FORCE_HTTP1 = process.env.BERN_TICKET_CYCLE_FORCE_HTTP1 === '1';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let cycleClient: CycleClient | null = null;
let cycleInit: Promise<CycleClient | null> | null = null;
let cycleUnavailable = false;

function headersToRecord(h: HeadersInit | undefined): Record<string, string> {
  if (!h) return {};
  if (h instanceof Headers) {
    const o: Record<string, string> = {};
    h.forEach((v, k) => {
      o[k] = v;
    });
    return o;
  }
  if (Array.isArray(h)) return Object.fromEntries(h);
  return { ...h };
}

function bodyToString(body: BodyInit | null | undefined): string | undefined {
  if (body == null) return undefined;
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (body instanceof ArrayBuffer) return Buffer.from(body).toString('utf8');
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString('utf8');
  }
  return undefined;
}

function cycleHeadersToFetch(raw: Record<string, unknown> | undefined): Headers {
  const h = new Headers();
  if (!raw) return h;
  for (const [key, val] of Object.entries(raw)) {
    if (key.toLowerCase() === 'set-cookie') {
      for (const p of Array.isArray(val) ? val : [val]) {
        const s = String(p).trim();
        if (s) h.append('set-cookie', s);
      }
    } else {
      h.set(key, Array.isArray(val) ? val.map(String).join(', ') : String(val));
    }
  }
  return h;
}

async function getCycleTls(): Promise<CycleClient | null> {
  if (cycleUnavailable) return null;
  if (cycleClient) return cycleClient;
  if (!cycleInit) {
    cycleInit = (async () => {
      try {
        // Optional package: resolved at runtime only.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mod = require('cycletls') as
          | ((o: Record<string, unknown>) => Promise<CycleClient>)
          | { default: (o: Record<string, unknown>) => Promise<CycleClient> };
        const init = typeof mod === 'function' ? mod : mod.default;
        cycleClient = await init({ timeout: 120_000 });
        log.log('CycleTLS aktiv (Chrome-TLS gegen Cloudflare).');
        return cycleClient;
      } catch (e) {
        cycleUnavailable = true;
        log.error(
          `CycleTLS nicht verfügbar – weiter mit fetch: ${(e as Error).message}`,
        );
        return null;
      }
    })();
  }
  return cycleInit;
}

async function fetchViaCycleTls(url: string, init: RequestInit): Promise<Response> {
  const client = await getCycleTls();
  if (!client) return fetch(url, init);

  const flat = headersToRecord(init.headers);
  const ua = flat['User-Agent'] ?? flat['user-agent'] ?? DEFAULT_UA;
  delete flat['User-Agent'];
  delete flat['user-agent'];
  const body = bodyToString(init.body);
  const method = (init.method ?? 'GET').toUpperCase();
  const opts: Record<string, unknown> = { userAgent: ua, headers: flat, timeout: 120_000 };
  if (ENV_JA3) opts.ja3 = ENV_JA3;
  if (ENV_JA4R) opts.ja4r = ENV_JA4R;
  if (ENV_HTTP2) opts.http2Fingerprint = ENV_HTTP2;
  if (FORCE_HTTP1) opts.forceHTTP1 = true;

  try {
    let res: CycleResponse;
    switch (method) {
      case 'GET':
        res = await client.get(url, opts);
        break;
      case 'POST':
        res = await client.post(url, { ...opts, body: body ?? '' });
        break;
      case 'PUT':
        res = await client.put(url, { ...opts, body: body ?? '' });
        break;
      case 'PATCH':
        res = await client.patch(url, { ...opts, body: body ?? '' });
        break;
      case 'DELETE':
        res = await client.delete(url, { ...opts, body: body ?? '' });
        break;
      default:
        return fetch(url, init);
    }
    const ab = await res.arrayBuffer();
    // These may not have a body: `new Response` would throw and the request be sent twice.
    const empty = res.status === 204 || res.status === 205 || res.status === 304;
    return new Response(empty ? null : ab, { status: res.status, headers: cycleHeadersToFetch(res.headers) });
  } catch (e) {
    log.warn(`CycleTLS-Request fehlgeschlagen, weiter mit fetch: ${(e as Error).message}`);
    return fetch(url, init);
  }
}

/** fetch for Puma; CycleTLS when `useCycleTls`. */
export function pumaFetch(url: string, init: RequestInit, useCycleTls: boolean): Promise<Response> {
  return useCycleTls ? fetchViaCycleTls(url, init) : fetch(url, init);
}
