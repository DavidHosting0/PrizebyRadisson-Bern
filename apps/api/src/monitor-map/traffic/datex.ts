import { XMLParser } from 'fast-xml-parser';
import { OUTBOUND_USER_AGENT } from '../../data-keys/opensky-auth.service';

/**
 * Shared pieces for the two ASTRA services on opentransportdata.swiss (DATEX II 2.x over SOAP):
 * the request, and a parser that drops the namespace prefixes ("dx223:") so element names can be
 * looked up the same way whatever prefix a response uses.
 */

export const DATEX_NS = 'http://datex2.eu/schema/2/2_0';

/**
 * One answer holds all of Switzerland, and its texts carry far more than 1000 escaped characters
 * (&quot;, &lt;, …). fast-xml-parser counts every one of them and gives up at 1000 by default
 * ("Entity expansion limit exceeded"). That cap is there against entity bombs declared in a
 * DOCTYPE; those stay bounded by the library's limits on entity count and expanded length.
 */
const XML_ENTITY_OPTIONS = { enabled: true, maxTotalExpansions: 1_000_000 };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  textNodeName: '#text',
  processEntities: XML_ENTITY_OPTIONS,
});

export type XNode = unknown;
export type XRecord = Record<string, XNode>;

export function parseXml(xml: string): XNode {
  return parser.parse(xml);
}

export const asArray = (v: XNode): XNode[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

export function isRecord(v: XNode): v is XRecord {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Every value stored under `name`, at any depth below `node`. */
export function findAll(node: XNode, name: string, out: XNode[] = []): XNode[] {
  if (Array.isArray(node)) {
    for (const item of node) findAll(item, name, out);
  } else if (isRecord(node)) {
    for (const [key, value] of Object.entries(node)) {
      if (key === name) out.push(...asArray(value));
      if (value && typeof value === 'object') findAll(value, name, out);
    }
  }
  return out;
}

export function findFirst(node: XNode, name: string): XNode | undefined {
  return findAll(node, name)[0];
}

export function textOf(v: XNode): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number') return String(v);
  if (isRecord(v) && '#text' in v) return textOf(v['#text']);
  return null;
}

export function firstText(node: XNode, name: string): string | null {
  for (const v of findAll(node, name)) {
    const t = textOf(v);
    if (t) return t;
  }
  return null;
}

export function attr(node: XNode, name: string): string | null {
  if (!isRecord(node)) return null;
  const v = node[`@_${name}`];
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null;
}

/** xsi:type without its prefix: "dx223:Accident" → "Accident". */
export function typeOf(node: XNode): string | null {
  const t = attr(node, 'type');
  return t ? t.replace(/^.*:/, '') : null;
}

export function numberOf(v: XNode): number | null {
  const t = textOf(v);
  if (t == null) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export class DatexHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** POST a SOAP envelope; `label` names the service in error messages. */
export async function postSoap(
  url: string,
  soapAction: string,
  body: string,
  key: string,
  label: string,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 45_000,
): Promise<{ status: number; text: string }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'User-Agent': OUTBOUND_USER_AGENT,
      'Content-Type': 'text/xml; charset=utf-8',
      SOAPAction: soapAction,
      'Accept-Encoding': 'gzip, br, deflate',
      ...extraHeaders,
    },
    body,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 304) return { status: 304, text: '' };
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel().catch(() => undefined);
    throw new DatexHttpError(res.status, `${label}: Schlüssel abgelehnt (HTTP ${res.status}). Bitte auf /a/data-keys prüfen.`);
  }
  if (res.status === 429) {
    await res.body?.cancel().catch(() => undefined);
    throw new DatexHttpError(429, `${label}: Abfragelimit erreicht.`);
  }
  const text = await res.text();
  if (!res.ok) {
    const fault = /<(?:\w+:)?faultstring>([^<]{1,200})</.exec(text)?.[1];
    throw new DatexHttpError(res.status, `${label} antwortet mit HTTP ${res.status}${fault ? `: ${fault}` : ''}.`);
  }
  return { status: res.status, text };
}

export function xmlEscape(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
}
