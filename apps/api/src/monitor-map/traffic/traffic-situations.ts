import type { TrafficSeverity, TrafficSituationKind } from '@housekeeping/shared';
import {
  attr,
  findAll,
  findFirst,
  firstText,
  isRecord,
  numberOf,
  parseXml,
  postSoap,
  textOf,
  typeOf,
  type XNode,
} from './datex';
import { directionOf, type TmcDirection } from './tmc';

/**
 * ASTRA traffic messages (opentransportdata.swiss, "Road traffic – traffic situations", DATEX II
 * 2.2 SituationPublication). Places are TMC codes: a linear message names the head of the extent
 * (primary) and its tail (secondary). A cancelled message stays for an hour with "Aufgehoben";
 * roadworks simply run out at their end time.
 */

export const SITUATIONS_URL = 'https://api.opentransportdata.swiss/TDP/Soap_Datex2/TrafficSituations/Pull';
export const SITUATIONS_ACTION = 'http://opentransportdata.swiss/TDP/Soap_Datex2/Pull/v1/pullTrafficMessages';

/** The fixed request from the opentransportdata.swiss cookbook. */
export const SITUATIONS_REQUEST = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">',
  '<soap:Body>',
  '<d2LogicalModel xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" modelBaseVersion="2" xmlns="http://datex2.eu/schema/2/2_0">',
  '<exchange>',
  '<supplierIdentification><country>ch</country><nationalIdentifier>FEDRO</nationalIdentifier></supplierIdentification>',
  '<subscription>',
  '<operatingMode>operatingMode1</operatingMode>',
  '<subscriptionStartTime>2025-05-01T12:00:00.00+01:00</subscriptionStartTime>',
  '<subscriptionState>active</subscriptionState>',
  '<updateMethod>singleElementUpdate</updateMethod>',
  '<target><address></address><protocol>http</protocol></target>',
  '</subscription>',
  '</exchange>',
  '</d2LogicalModel>',
  '</soap:Body>',
  '</soap:Envelope>',
].join('');

export async function fetchSituations(key: string): Promise<string> {
  return (await postSoap(SITUATIONS_URL, SITUATIONS_ACTION, SITUATIONS_REQUEST, key, 'Verkehrsmeldungen', {}, 60_000)).text;
}

export type ParsedTrafficSituation = {
  id: string;
  kind: TrafficSituationKind;
  severity: TrafficSeverity;
  text: string | null;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string | null;
  delayMinutes: number | null;
  lengthMeters: number | null;
  primary: number | null;
  secondary: number | null;
  direction: TmcDirection;
  tableVersion: string | null;
  cancelled: boolean;
};

/** Order when one message has several records: the most telling kind names it. */
const KIND_ORDER: TrafficSituationKind[] = [
  'accident',
  'closure',
  'congestion',
  'obstruction',
  'hazard',
  'weather',
  'roadworks',
  'other',
];

const CONGESTION_TYPES = /^(stationaryTraffic|queuingTraffic|slowTraffic|heavyTraffic|trafficFlowingFreely)$/;
const CLOSURE_TYPES = /(roadClosed|carriagewayClosures|closedPermanentlyForTheWinter|tunnelClosed|bridgeClosed|outlineClosure)/i;

export function kindOfRecord(record: XNode): TrafficSituationKind {
  const type = typeOf(record) ?? '';
  switch (type) {
    case 'Accident':
      return 'accident';
    case 'AbnormalTraffic': {
      const t = firstText(record, 'abnormalTrafficType') ?? '';
      if (CONGESTION_TYPES.test(t)) return 'congestion';
      const ext = JSON.stringify(findAll(record, 'abnormalTrafficExtension')).toLowerCase();
      return ext.includes('danger') ? 'hazard' : 'congestion';
    }
    case 'MaintenanceWorks':
    case 'ConstructionWorks':
    case 'Roadworks':
      return 'roadworks';
    case 'RoadOrCarriagewayOrLaneManagement': {
      const t = firstText(record, 'roadOrCarriagewayOrLaneManagementType') ?? '';
      return CLOSURE_TYPES.test(t) ? 'closure' : 'obstruction';
    }
    case 'GeneralObstruction':
    case 'VehicleObstruction':
    case 'AnimalPresenceObstruction':
    case 'EnvironmentalObstruction':
    case 'InfrastructureDamageObstruction':
    case 'EquipmentOrSystemFault':
      return 'obstruction';
    case 'PoorEnvironmentConditions':
    case 'WeatherRelatedRoadConditions':
    case 'WinterDrivingManagement':
      return 'weather';
    case 'NonWeatherRelatedRoadConditions':
    case 'DisturbanceActivity':
      return 'hazard';
    default: {
      const anyText = JSON.stringify(record);
      return CLOSURE_TYPES.test(anyText) ? 'closure' : 'other';
    }
  }
}

function severityOf(value: string | null, kind: TrafficSituationKind): TrafficSeverity {
  if (value === 'highest' || value === 'high') return 'high';
  if (value === 'medium') return 'medium';
  if (value === 'low' || value === 'lowest' || value === 'none') return 'low';
  if (kind === 'accident' || kind === 'closure') return 'high';
  if (kind === 'congestion' || kind === 'obstruction' || kind === 'hazard') return 'medium';
  return 'low';
}

const LANG_ORDER = ['de', 'fr', 'it', 'en'];

/** Text of the public comment in German if there is one. */
function commentText(record: XNode): string | null {
  const values: Array<{ lang: string; text: string }> = [];
  for (const comment of findAll(record, 'generalPublicComment')) {
    for (const v of findAll(comment, 'value')) {
      const text = textOf(v);
      if (text) values.push({ lang: (attr(v, 'lang') ?? '').slice(0, 2).toLowerCase(), text });
    }
  }
  values.sort((a, b) => {
    const ia = LANG_ORDER.indexOf(a.lang);
    const ib = LANG_ORDER.indexOf(b.lang);
    return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib);
  });
  return values[0]?.text ?? null;
}

const CANCELLED = /^(aufgehoben|annulé|annule|annullato|revoked|cancelled)\b/i;

function isCancelled(record: XNode): boolean {
  for (const v of findAll(record, 'value')) {
    const t = textOf(v);
    if (t && CANCELLED.test(t.trim())) return true;
  }
  return false;
}

/** TMC code of the first element whose name ends with `suffix` ("PrimaryPointLocation"). */
function locationCode(node: XNode, suffix: string): number | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const c = locationCode(item, suffix);
      if (c != null) return c;
    }
    return null;
  }
  if (!isRecord(node)) return null;
  for (const [key, value] of Object.entries(node)) {
    if (key.endsWith(suffix)) {
      const code = numberOf(findFirst(value, 'specificLocation'));
      if (code != null) return code;
    }
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') {
      const c = locationCode(value, suffix);
      if (c != null) return c;
    }
  }
  return null;
}

function isoOrNull(v: string | null): string | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** Earliest start / latest end over the records (a message can grow over time). */
function span(values: Array<string | null>, pick: 'min' | 'max'): string | null {
  const times = values.map((v) => (v ? Date.parse(v) : NaN)).filter(Number.isFinite);
  if (times.length === 0) return null;
  return new Date(pick === 'min' ? Math.min(...times) : Math.max(...times)).toISOString();
}

export function parseSituations(xml: string): ParsedTrafficSituation[] {
  const root = parseXml(xml);
  const out: ParsedTrafficSituation[] = [];
  for (const situation of findAll(root, 'situation')) {
    if (!isRecord(situation)) continue;
    const records = findAll(situation, 'situationRecord').filter(isRecord);
    if (records.length === 0) continue;
    const id = attr(situation, 'id') ?? attr(records[0], 'id');
    if (!id) continue;
    const kinds = records.map(kindOfRecord);
    const kind = KIND_ORDER.find((k) => kinds.includes(k)) ?? 'other';
    const main = records[kinds.indexOf(kind)] ?? records[0];
    const severityValue =
      firstText(situation, 'overallSeverity') ?? records.map((r) => firstText(r, 'severity')).find(Boolean) ?? null;
    const delaySeconds = records.map((r) => numberOf(findFirst(r, 'delayTimeValue'))).find((v) => v != null) ?? null;
    const length =
      records.map((r) => numberOf(findFirst(r, 'queueLength')) ?? numberOf(findFirst(r, 'lengthAffected'))).find((v) => v != null) ??
      null;
    out.push({
      id,
      kind,
      severity: severityOf(severityValue, kind),
      text: commentText(main) ?? records.map(commentText).find(Boolean) ?? null,
      startsAt: span(records.map((r) => firstText(r, 'overallStartTime')), 'min'),
      endsAt: records.every((r) => firstText(r, 'overallEndTime'))
        ? span(records.map((r) => firstText(r, 'overallEndTime')), 'max')
        : null,
      updatedAt: isoOrNull(
        records
          .map((r) => firstText(r, 'situationRecordVersionTime') ?? firstText(r, 'situationRecordCreationTime'))
          .filter(Boolean)
          .sort()
          .at(-1) ?? null,
      ),
      delayMinutes: delaySeconds != null && delaySeconds > 0 ? Math.round(delaySeconds / 60) : null,
      lengthMeters: length != null && length > 0 ? Math.round(length) : null,
      primary: locationCode(main, 'PrimaryPointLocation') ?? records.map((r) => locationCode(r, 'PrimaryPointLocation')).find((c) => c != null) ?? null,
      secondary: locationCode(main, 'SecondaryPointLocation'),
      direction: directionOf(firstText(main, 'alertCDirectionCoded')),
      tableVersion: firstText(main, 'alertCLocationTableVersion'),
      cancelled: records.every(isCancelled),
    });
  }
  return out;
}
