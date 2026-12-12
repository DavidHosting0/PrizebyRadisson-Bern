/** Reads schema.org Event objects out of the JSON-LD blocks of an HTML page. */

export type JsonLdEvent = {
  type: string;
  name: string;
  startDate: string;
  endDate: string | null;
  description: string | null;
  url: string | null;
  locationName: string | null;
  locality: string | null;
  latitude: number | null;
  longitude: number | null;
  eventStatus: string | null;
  maximumAttendeeCapacity: number | null;
};

const EVENT_TYPE = /Event$/;

function asArray<T>(v: T | T[] | null | undefined): T[] {
  if (v == null) return [];
  return Array.isArray(v) ? v : [v];
}

function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number') return String(v);
  return null;
}

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

export function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function walk(node: unknown, out: JsonLdEvent[]) {
  if (Array.isArray(node)) {
    node.forEach((n) => walk(n, out));
    return;
  }
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  if (obj['@graph']) walk(obj['@graph'], out);
  if (obj.itemListElement) walk(obj.itemListElement, out);
  if (obj.item) walk(obj.item, out);
  const types = asArray(obj['@type'] as string | string[]).filter((t) => typeof t === 'string');
  const type = types.find((t) => EVENT_TYPE.test(t));
  if (!type) return;
  const name = str(obj.name);
  const startDate = str(obj.startDate);
  if (!name || !startDate) return;
  const rawLocation = asArray(obj.location as unknown)[0] ?? null;
  const location =
    rawLocation && typeof rawLocation === 'object' ? (rawLocation as Record<string, unknown>) : null;
  const address = location ? (location.address as unknown) : null;
  const geo = location?.geo && typeof location.geo === 'object' ? (location.geo as Record<string, unknown>) : null;
  out.push({
    type,
    name: stripHtml(name),
    startDate,
    endDate: str(obj.endDate),
    description: obj.description ? stripHtml(String(obj.description)) : null,
    url: str(obj.url),
    locationName: location ? str(location.name) : str(rawLocation),
    locality:
      address && typeof address === 'object'
        ? str((address as Record<string, unknown>).addressLocality)
        : str(address),
    latitude: geo ? num(geo.latitude) : null,
    longitude: geo ? num(geo.longitude) : null,
    eventStatus: str(obj.eventStatus),
    maximumAttendeeCapacity: num(obj.maximumAttendeeCapacity),
  });
}

export function extractJsonLdEvents(html: string): JsonLdEvent[] {
  const out: JsonLdEvent[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      walk(JSON.parse(m[1].trim()), out);
    } catch {
      // Broken JSON-LD blocks are common; skip them.
    }
  }
  return out;
}
