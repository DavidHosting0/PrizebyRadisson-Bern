import { createHash } from 'node:crypto';

const USER_AGENT = 'Mozilla/5.0 (compatible; HotelEventRadar/1.0)';

export async function fetchText(
  url: string,
  accept = 'text/html,application/xhtml+xml,*/*',
  headers: Record<string, string> = {},
): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: accept,
      'Accept-Language': 'de-CH,de;q=0.9,fr;q=0.8,en;q=0.7',
      ...headers,
    },
    signal: AbortSignal.timeout(25_000),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

export async function fetchJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const text = await fetchText(url, 'application/json', headers);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Keine gültige JSON-Antwort von ${url}`);
  }
}

export function stableId(...parts: Array<string | number | null | undefined>): string {
  return createHash('sha256')
    .update(parts.map((p) => String(p ?? '')).join('|'))
    .digest('hex')
    .slice(0, 32);
}
