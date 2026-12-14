import { trafficLevel, worstTrafficLevel, type TrafficLevel } from '@housekeeping/shared';
import {
  asArray,
  attr,
  findAll,
  findFirst,
  firstText,
  isRecord,
  numberOf,
  parseXml,
  postSoap,
  xmlEscape,
  type XNode,
} from './datex';
import { directionOf, type TmcDirection } from './tmc';

/**
 * ASTRA traffic counters on the national roads (opentransportdata.swiss, DATEX II over SOAP).
 * The measurement site table says where each counter is (one record per lane and direction, ids
 * like "CH:0677.01" for station "CH:0677"); the measured data gives the last full minute: vehicles
 * per hour and average speed, for cars and lorries separately.
 */

export const COUNTERS_URL = 'https://api.opentransportdata.swiss/TDP/Soap_Datex2/Pull';
const ACTION_BASE = 'http://opentransportdata.swiss/TDP/Soap_Datex2/Pull/v1/';
export const COUNTERS_ACTION = {
  siteTable: `${ACTION_BASE}pullMeasurementSiteTable`,
  measuredData: `${ACTION_BASE}pullMeasuredData`,
  keepAlive: `${ACTION_BASE}keepAlive`,
} as const;

const SUPPLIER = 'MonitorMap';

function envelope(inner: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
    '<SOAP-ENV:Body>',
    '<d2LogicalModel modelBaseVersion="2" xmlns="http://datex2.eu/schema/2/2_0">',
    `<exchange><supplierIdentification><country>ch</country><nationalIdentifier>${SUPPLIER}</nationalIdentifier></supplierIdentification></exchange>`,
    inner,
    '</d2LogicalModel>',
    '</SOAP-ENV:Body>',
    '</SOAP-ENV:Envelope>',
  ].join('');
}

export function siteTableRequest(): string {
  return envelope('');
}

/** Measured data for the given stations only ("CH:0677" asks for all its lanes). */
export function measuredDataRequest(stations: string[], now = new Date()): string {
  const refs = stations
    .map((s) => {
      const pattern = `${s.replace(/\./g, '\\.')}\\.[0-9]*`;
      return `<siteRequestReference targetClass="MeasurementSiteRecord" id="${xmlEscape(pattern)}" version="0"/>`;
    })
    .join('');
  return envelope(
    [
      '<payloadPublication xsi:type="GenericPublication" lang="en">',
      `<publicationTime>${now.toISOString().replace(/\.\d+Z$/, '')}</publicationTime>`,
      `<publicationCreator><country>ch</country><nationalIdentifier>${SUPPLIER}</nationalIdentifier></publicationCreator>`,
      '<genericPublicationName>MeasuredDataFilter</genericPublicationName>',
      '<genericPublicationExtension><measuredDataFilter>',
      '<measurementSiteTableReference targetClass="MeasurementSiteTable" id="OTD:TrafficData" version="0"></measurementSiteTableReference>',
      refs,
      '</measuredDataFilter></genericPublicationExtension>',
      '</payloadPublication>',
    ].join(''),
  );
}

export async function fetchSiteTable(key: string): Promise<string> {
  return (await postSoap(COUNTERS_URL, COUNTERS_ACTION.siteTable, siteTableRequest(), key, 'Verkehrszähler', {}, 120_000)).text;
}

export async function fetchMeasuredData(key: string, stations: string[]): Promise<string> {
  return (await postSoap(COUNTERS_URL, COUNTERS_ACTION.measuredData, measuredDataRequest(stations), key, 'Verkehrszähler')).text;
}

// ------------------------------------------------------------------ site table

type ValueKind = { type: 'flow' | 'speed'; vehicle: 'car' | 'lorry' | 'other' };

export type CounterSite = {
  id: string;
  station: string;
  lat: number;
  lon: number;
  lanes: number;
  /** mainCarriageway, entrySlipRoad, exitSlipRoad, … */
  carriageway: string | null;
  tmcCode: number | null;
  direction: TmcDirection;
  /** What each measured value index holds ("11" → car flow). */
  values: Record<string, ValueKind>;
};

/** Indexes as the ASTRA profile uses them, for records that leave them out. */
const DEFAULT_VALUES: Record<string, ValueKind> = {
  '11': { type: 'flow', vehicle: 'car' },
  '12': { type: 'speed', vehicle: 'car' },
  '21': { type: 'flow', vehicle: 'lorry' },
  '22': { type: 'speed', vehicle: 'lorry' },
  '1': { type: 'flow', vehicle: 'other' },
  '2': { type: 'speed', vehicle: 'other' },
};

/** "01" and "1" are the same index. */
const normIndex = (i: string | null) => (i == null ? null : String(Number(i)) === 'NaN' ? i : String(Number(i)));

export function stationOf(siteId: string): string {
  return siteId.replace(/\.[^.]*$/, '');
}

function valueKinds(record: XNode): Record<string, ValueKind> {
  const out: Record<string, ValueKind> = {};
  for (const c of findAll(record, 'measurementSpecificCharacteristics')) {
    const index = normIndex(attr(c, 'index'));
    if (!index) continue;
    const type = firstText(c, 'specificMeasurementValueType');
    const vehicle = firstText(c, 'vehicleType');
    const kind: ValueKind['type'] | null = type === 'trafficFlow' ? 'flow' : type === 'trafficSpeed' ? 'speed' : null;
    if (!kind) continue;
    out[index] = { type: kind, vehicle: vehicle === 'car' ? 'car' : vehicle === 'lorry' ? 'lorry' : 'other' };
  }
  return out;
}

export function parseSiteTable(xml: string): CounterSite[] {
  const sites: CounterSite[] = [];
  for (const record of findAll(parseXml(xml), 'measurementSiteRecord')) {
    if (!isRecord(record)) continue;
    const id = attr(record, 'id');
    if (!id) continue;
    const location = findFirst(record, 'measurementSiteLocation') ?? record;
    const lat = numberOf(findFirst(location, 'latitude'));
    const lon = numberOf(findFirst(location, 'longitude'));
    if (lat == null || lon == null) continue;
    const code = numberOf(findFirst(findFirst(location, 'alertCPoint') ?? location, 'specificLocation'));
    sites.push({
      id,
      station: stationOf(id),
      lat,
      lon,
      lanes: numberOf(findFirst(record, 'measurementSiteNumberOfLanes')) ?? 1,
      carriageway: firstText(location, 'carriageway'),
      tmcCode: code,
      direction: directionOf(firstText(location, 'alertCDirectionCoded')),
      values: valueKinds(record),
    });
  }
  return sites;
}

// ------------------------------------------------------------------ measured data

export type SiteMeasurement = {
  siteId: string;
  /** Start of the measured minute, unix ms. */
  at: number;
  /** Value by index, e.g. "11" → 1200 (cars per hour). */
  values: Record<string, number>;
};

export function parseMeasuredData(xml: string): { publishedAt: string | null; measurements: SiteMeasurement[] } {
  const root = parseXml(xml);
  const publishedAt = firstText(findFirst(root, 'payloadPublication') ?? root, 'publicationTime');
  const measurements: SiteMeasurement[] = [];
  for (const site of findAll(root, 'siteMeasurements')) {
    const siteId = attr(findFirst(site, 'measurementSiteReference'), 'id');
    if (!siteId) continue;
    const time = Date.parse(firstText(site, 'measurementTimeDefault') ?? '');
    const values: Record<string, number> = {};
    // Outer measuredValue elements carry the index; the inner one holds the data.
    for (const outer of asArray(isRecord(site) ? site.measuredValue : undefined)) {
      const index = normIndex(attr(outer, 'index'));
      if (!index) continue;
      const flow = numberOf(findFirst(outer, 'vehicleFlowRate'));
      const speed = numberOf(findFirst(findFirst(outer, 'averageVehicleSpeed') ?? {}, 'speed'));
      const v = flow ?? speed;
      if (v != null && v >= 0) values[index] = v;
    }
    measurements.push({ siteId, at: Number.isFinite(time) ? time : Date.now(), values });
  }
  return { publishedAt, measurements };
}

// ------------------------------------------------------------------ one minute of one direction

export type DirectionMinute = {
  at: number;
  flow: number | null;
  carFlow: number;
  lorryFlow: number;
  speed: number | null;
  carSpeed: number | null;
  lorrySpeed: number | null;
};

/** Sum of the lanes of one direction for one minute; speeds weighted by the vehicles of each lane. */
export function combineLanes(sites: CounterSite[], byId: Map<string, SiteMeasurement>): DirectionMinute | null {
  let at = 0;
  let any = false;
  const sum = { car: 0, lorry: 0, other: 0 };
  const speed = { car: [0, 0], lorry: [0, 0], other: [0, 0] } as Record<ValueKind['vehicle'], [number, number]>;
  let hasFlow = false;
  for (const site of sites) {
    const m = byId.get(site.id);
    if (!m) continue;
    any = true;
    at = Math.max(at, m.at);
    const kinds = { ...DEFAULT_VALUES, ...site.values };
    const flows: Partial<Record<ValueKind['vehicle'], number>> = {};
    for (const [index, value] of Object.entries(m.values)) {
      const kind = kinds[index];
      if (kind?.type === 'flow') {
        flows[kind.vehicle] = (flows[kind.vehicle] ?? 0) + value;
        sum[kind.vehicle] += value;
        hasFlow = true;
      }
    }
    for (const [index, value] of Object.entries(m.values)) {
      const kind = kinds[index];
      if (kind?.type !== 'speed' || value <= 0) continue;
      // Without a flow for this vehicle type, count the speed once.
      const weight = flows[kind.vehicle] ?? 1;
      if (weight <= 0) continue;
      speed[kind.vehicle][0] += value * weight;
      speed[kind.vehicle][1] += weight;
    }
  }
  if (!any) return null;
  const avg = (v: ValueKind['vehicle']) => (speed[v][1] > 0 ? speed[v][0] / speed[v][1] : null);
  const totalW = speed.car[1] + speed.lorry[1] + speed.other[1];
  return {
    at,
    flow: hasFlow ? sum.car + sum.lorry + sum.other : null,
    carFlow: sum.car,
    lorryFlow: sum.lorry,
    speed: totalW > 0 ? (speed.car[0] + speed.lorry[0] + speed.other[0]) / totalW : null,
    carSpeed: avg('car'),
    lorrySpeed: avg('lorry'),
  };
}

/** Minutes averaged for the state shown on the map: one minute alone jumps around too much. */
export const SMOOTH_MINUTES = 5;

export type DirectionSummary = {
  speed: number | null;
  carSpeed: number | null;
  lorrySpeed: number | null;
  flow: number | null;
  lorryShare: number | null;
  level: TrafficLevel;
};

/** Average of the last few minutes (speeds weighted by the vehicles of each minute). */
export function summarizeMinutes(minutes: DirectionMinute[], now: number): DirectionSummary {
  const recent = minutes.filter((m) => now - m.at <= (SMOOTH_MINUTES + 2) * 60_000).slice(-SMOOTH_MINUTES);
  const flows = recent.filter((m) => m.flow != null);
  const flow = flows.length > 0 ? flows.reduce((s, m) => s + m.flow!, 0) / flows.length : null;
  const weighted = (pick: (m: DirectionMinute) => number | null, weightOf: (m: DirectionMinute) => number) => {
    let s = 0;
    let w = 0;
    for (const m of recent) {
      const v = pick(m);
      if (v == null) continue;
      const weight = Math.max(weightOf(m), 1);
      s += v * weight;
      w += weight;
    }
    return w > 0 ? s / w : null;
  };
  const speed = weighted((m) => m.speed, (m) => m.flow ?? 1);
  const lorries = recent.reduce((s, m) => s + m.lorryFlow, 0);
  const all = recent.reduce((s, m) => s + (m.flow ?? 0), 0);
  return {
    speed,
    carSpeed: weighted((m) => m.carSpeed, (m) => m.carFlow),
    lorrySpeed: weighted((m) => m.lorrySpeed, (m) => m.lorryFlow),
    flow,
    lorryShare: all > 0 ? lorries / all : null,
    level: recent.length === 0 ? 'unknown' : trafficLevel(speed, flow == null ? null : Math.round(flow)),
  };
}

export { worstTrafficLevel };
