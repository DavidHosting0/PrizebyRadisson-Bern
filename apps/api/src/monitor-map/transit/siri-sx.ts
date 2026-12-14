import { XMLParser } from 'fast-xml-parser';
import type { TransitDisruptionSeverity } from '@housekeeping/shared';

/**
 * SIRI-SX (VDV 736) situations from opentransportdata.swiss. The public cookbook does not
 * show the element paths, so this parser looks for the standard element names anywhere
 * below each PtSituationElement instead of relying on one exact structure.
 */
export const SIRI_SX_UNPLANNED_URL = 'https://api.opentransportdata.swiss/la/siri-sx-unplanned';

export type ParsedSituation = {
  id: string;
  title: string;
  description: string | null;
  startsAt: string | null;
  endsAt: string | null;
  severity: TransitDisruptionSeverity;
  lines: string[];
  stopNames: string[];
  /** Seven-digit stop numbers (8507000 = Bern), from sloids or UIC refs. */
  stopRefs: string[];
};

// All Swiss disruptions in four languages come in one answer: allow more than the default
// 1000 escaped characters (&quot;, &lt;, …), see XML_ENTITY_OPTIONS in traffic/datex.ts.
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  textNodeName: '#text',
  processEntities: { enabled: true, maxTotalExpansions: 1_000_000 },
});

type Node = unknown;

const asArray = (v: Node): Node[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Every value stored under `name`, at any depth below `node`. */
function findAll(node: Node, name: string, out: Node[] = []): Node[] {
  if (Array.isArray(node)) {
    for (const item of node) findAll(item, name, out);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Record<string, Node>)) {
      if (key === name) out.push(...asArray(value));
      if (value && typeof value === 'object') findAll(value, name, out);
    }
  }
  return out;
}

function textOf(v: Node): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number') return String(v);
  if (v && typeof v === 'object' && '#text' in (v as Record<string, Node>)) {
    return textOf((v as Record<string, Node>)['#text']);
  }
  return null;
}

const LANG_ORDER = ['de', 'en', 'fr', 'it'];

/** German text if there is one, then English, French, Italian, then whatever comes first. */
function pickLang(values: Node[]): string | null {
  let best: { rank: number; text: string } | null = null;
  for (const v of values) {
    const text = textOf(v);
    if (!text) continue;
    const lang =
      v && typeof v === 'object' ? String((v as Record<string, Node>)['@_lang'] ?? '').toLowerCase() : '';
    const idx = LANG_ORDER.indexOf(lang.slice(0, 2));
    const rank = idx === -1 ? LANG_ORDER.length : idx;
    if (!best || rank < best.rank) best = { rank, text };
  }
  return best?.text ?? null;
}

const unique = (items: (string | null)[], max = 12): string[] =>
  [...new Set(items.filter((s): s is string => !!s))].slice(0, max);

/** "ch:1:sloid:7000[:0:1]" → "8507000"; seven-digit numbers pass through. */
export function stopRefToNumber(ref: string): string | null {
  const sloid = ref.match(/sloid:(\d{1,5})(?::|$)/);
  if (sloid) return `85${sloid[1].padStart(5, '0')}`;
  const plain = ref.match(/(?:^|:)(\d{7})(?::|$)/);
  return plain ? plain[1] : null;
}

function toIso(v: Node): string | null {
  const s = textOf(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The period that applies now, else one starting within a day; null when everything is over. */
function currentPeriod(el: Record<string, Node>, now: Date): { start: string | null; end: string | null } | null {
  const periods = asArray(el.ValidityPeriod).map((p) => ({
    start: toIso((p as Record<string, Node>)?.StartTime),
    end: toIso((p as Record<string, Node>)?.EndTime),
  }));
  if (periods.length === 0) return { start: null, end: null };
  const t = now.getTime();
  const active = periods.find(
    (p) => (!p.start || new Date(p.start).getTime() <= t) && (!p.end || new Date(p.end).getTime() > t),
  );
  if (active) return active;
  return (
    periods.find((p) => p.start && new Date(p.start).getTime() > t && new Date(p.start).getTime() - t < DAY_MS) ??
    null
  );
}

const DETAIL_TAGS = ['ReasonText', 'DescriptionText', 'ConsequenceText', 'RecommendationText', 'DurationText'];

export function parseSiriSx(xml: string, now: Date = new Date()): ParsedSituation[] {
  const doc = parser.parse(xml) as Node;
  const out: ParsedSituation[] = [];
  for (const raw of findAll(doc, 'PtSituationElement')) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as Record<string, Node>;
    const id = textOf(asArray(el.SituationNumber)[0]);
    if (!id) continue;
    const progress = (textOf(asArray(el.Progress)[0]) ?? '').toLowerCase();
    if (progress === 'closed') continue;
    const period = currentPeriod(el, now);
    if (!period) continue;

    // Texts: the passenger information meant for everyone, else the first one, else classic SIRI fields.
    const actions = findAll(el, 'PassengerInformationAction');
    const general =
      actions.find((a) => (textOf(findAll(a, 'Perspective')[0]) ?? '').toLowerCase() === 'general') ?? actions[0];
    const scope = general ?? el;
    const title =
      pickLang(findAll(scope, 'SummaryText')) ??
      pickLang(asArray(el.Summary)) ??
      pickLang(findAll(el, 'SummaryText'));
    const details = unique(
      DETAIL_TAGS.map((tag) => pickLang(findAll(scope, tag))).concat(
        pickLang(asArray(el.Description)),
        pickLang(asArray(el.Detail)),
      ),
      DETAIL_TAGS.length + 2,
    ).filter((d) => d !== title);
    if (!title && details.length === 0) continue;

    const severity = (textOf(findAll(el, 'Severity')[0]) ?? '').toLowerCase();
    const priority = Number(textOf(asArray(el.Priority)[0]));
    const major =
      severity === 'severe' || severity === 'verysevere' || (Number.isFinite(priority) && priority > 0 && priority <= 2);

    const nameTags = ['StopPlaceName', 'StopPointName', 'PlaceName'];
    const stopNames = unique(nameTags.flatMap((tag) => findAll(el, tag).map((v) => pickLang([v]))), 20);
    const stopRefs = unique(
      ['StopPlaceRef', 'StopPointRef'].flatMap((tag) =>
        findAll(el, tag).map((v) => {
          const t = textOf(v);
          return t ? stopRefToNumber(t) : null;
        }),
      ),
      40,
    );
    const lines = unique(findAll(el, 'PublishedLineName').map((v) => pickLang([v])), 8);

    out.push({
      id,
      title: title ?? details[0],
      description: (title ? details : details.slice(1)).join(' ') || null,
      startsAt: period.start,
      endsAt: period.end,
      severity: major ? 'major' : 'minor',
      lines,
      stopNames,
      stopRefs,
    });
  }
  // The feed can carry several versions of one situation; keep the last.
  return [...new Map(out.map((s) => [s.id, s])).values()];
}

/** Municipalities a hotel guest in Bern is likely to travel through. */
const REGION_STOP = new RegExp(
  '^(Bern|Köniz|Ostermundigen|Ittigen|Muri b\\. Bern|Muri bei Bern|Gümligen|Wabern|Liebefeld|' +
    'Zollikofen|Bremgarten b\\. Bern|Bolligen|Worb|Belp|Kehrsatz|Niederwangen|Bümpliz|Bethlehem)\\b',
  'i',
);

export function isNearBern(s: ParsedSituation, watchedStopNumbers: ReadonlySet<string>): boolean {
  if (s.stopRefs.some((r) => watchedStopNumbers.has(r))) return true;
  if (s.stopNames.some((n) => REGION_STOP.test(n))) return true;
  // "\bBern\b" does not match "Berner Oberland" or "Bernstrasse".
  return /\bBern\b/.test(`${s.title} ${s.description ?? ''}`);
}

export function firstRegionStop(s: ParsedSituation): string | null {
  return s.stopNames.find((n) => REGION_STOP.test(n)) ?? null;
}

export class SiriSxHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function fetchSiriSxUnplanned(key: string, userAgent: string): Promise<string> {
  const res = await fetch(SIRI_SX_UNPLANNED_URL, {
    headers: { Authorization: `Bearer ${key}`, 'User-Agent': userAgent, Accept: 'application/xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel().catch(() => undefined);
    throw new SiriSxHttpError(
      `Schlüssel abgelehnt (HTTP ${res.status}). Ist er im API-Manager für SIRI-SX Unplanned freigeschaltet?`,
      res.status,
    );
  }
  if (res.status === 429) {
    await res.body?.cancel().catch(() => undefined);
    throw new SiriSxHttpError('Minutenlimit von SIRI-SX erreicht.', 429);
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    throw new SiriSxHttpError(`SIRI-SX antwortet mit HTTP ${res.status}.`, res.status);
  }
  return res.text();
}
