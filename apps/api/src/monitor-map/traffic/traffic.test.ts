import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trafficLevel } from '@housekeeping/shared';
import { classifyWay } from '../vehicles/osm-network';
import { tmcChain, tmcPoint, towardsName } from './tmc';
import {
  combineLanes,
  measuredDataRequest,
  parseMeasuredData,
  parseSiteTable,
  summarizeMinutes,
  type DirectionMinute,
  type SiteMeasurement,
} from './traffic-counters';
import { chainPath, counterStretch, distanceToPath } from './traffic-geometry';
import { kindOfRecord, parseSituations } from './traffic-situations';
import { situationItem } from './traffic.service';
import { parseXml, findFirst } from './datex';

// TMC codes on the A1 north of Bern (table 9, version 7.6).
const NEUFELD = 10250;
const WANKDORF = 10032;
const GRAUHOLZ = 11207;

test('TMC: codes along the A1 in both directions, with direction names', () => {
  const wankdorf = tmcPoint(WANKDORF)!;
  assert.equal(wankdorf.road, 'A1');
  assert.equal(wankdorf.name, 'Verzweigung Wankdorf');
  assert.equal(towardsName(wankdorf, 'positive'), 'Zürich');
  assert.equal(towardsName(wankdorf, 'negative'), 'Bern');
  assert.equal(towardsName(wankdorf, 'both'), null);

  assert.deepEqual(tmcChain(NEUFELD, GRAUHOLZ, 'positive'), { codes: [NEUFELD, WANKDORF, GRAUHOLZ], direction: 'positive' });
  assert.deepEqual(tmcChain(GRAUHOLZ, NEUFELD, 'negative'), { codes: [GRAUHOLZ, WANKDORF, NEUFELD], direction: 'negative' });
  // "both": whichever way connects them.
  assert.deepEqual(tmcChain(GRAUHOLZ, NEUFELD, 'both')?.codes, [GRAUHOLZ, WANKDORF, NEUFELD]);
  assert.equal(tmcChain(NEUFELD, 999_999, 'positive'), null, 'unknown code');
});

test('Network: motorways also form their own network', () => {
  assert.deepEqual(classifyWay({ highway: 'motorway' })?.kinds, ['road', 'motorway']);
  assert.deepEqual(classifyWay({ highway: 'motorway_link' })?.kinds, ['road', 'motorway']);
  assert.deepEqual(classifyWay({ highway: 'primary' })?.kinds, ['road']);
});

const SITE_TABLE = `<?xml version="1.0" encoding="UTF-8"?>
<d2LogicalModel modelBaseVersion="2" xmlns="http://datex2.eu/schema/2/2_0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <payloadPublication xsi:type="MeasurementSiteTablePublication" lang="en">
    <measurementSiteTable id="CH:TrafficData" version="1">
      <measurementSiteRecord id="CH:0123.01" version="1">
        <measurementSiteNumberOfLanes>1</measurementSiteNumberOfLanes>
        <measurementSpecificCharacteristics index="11"><measurementSpecificCharacteristics>
          <specificMeasurementValueType>trafficFlow</specificMeasurementValueType>
          <specificVehicleCharacteristics><vehicleType>car</vehicleType></specificVehicleCharacteristics>
        </measurementSpecificCharacteristics></measurementSpecificCharacteristics>
        <measurementSpecificCharacteristics index="12"><measurementSpecificCharacteristics>
          <specificMeasurementValueType>trafficSpeed</specificMeasurementValueType>
          <specificVehicleCharacteristics><vehicleType>car</vehicleType></specificVehicleCharacteristics>
        </measurementSpecificCharacteristics></measurementSpecificCharacteristics>
        <measurementSiteLocation xsi:type="Point">
          <supplementaryPositionalDescription><affectedCarriagewayAndLanes>
            <carriageway>mainCarriageway</carriageway><lane>lane1</lane>
          </affectedCarriagewayAndLanes></supplementaryPositionalDescription>
          <pointByCoordinates><pointCoordinates><latitude>46.981</latitude><longitude>7.4725</longitude></pointCoordinates></pointByCoordinates>
          <pointExtension><alertCRelevantNode><alertCPoint>
            <alertCLocationCountryCode>CH</alertCLocationCountryCode>
            <alertCLocationTableNumber>9</alertCLocationTableNumber>
            <alertCDirection><alertCDirectionCoded>positive</alertCDirectionCoded></alertCDirection>
            <alertCMethod2PrimaryPointLocation><alertCLocation><specificLocation>10032</specificLocation></alertCLocation></alertCMethod2PrimaryPointLocation>
          </alertCPoint></alertCRelevantNode></pointExtension>
        </measurementSiteLocation>
      </measurementSiteRecord>
      <measurementSiteRecord id="CH:0123.05" version="1">
        <measurementSiteLocation xsi:type="Point">
          <supplementaryPositionalDescription><affectedCarriagewayAndLanes><carriageway>exitSlipRoad</carriageway></affectedCarriagewayAndLanes></supplementaryPositionalDescription>
          <pointByCoordinates><pointCoordinates><latitude>46.982</latitude><longitude>7.473</longitude></pointCoordinates></pointByCoordinates>
        </measurementSiteLocation>
      </measurementSiteRecord>
    </measurementSiteTable>
  </payloadPublication>
</d2LogicalModel>`;

test('Counters: the site table gives position, lanes, TMC code and what each index measures', () => {
  const sites = parseSiteTable(SITE_TABLE);
  assert.equal(sites.length, 2);
  const [main, slip] = sites;
  assert.equal(main.id, 'CH:0123.01');
  assert.equal(main.station, 'CH:0123');
  assert.equal(main.carriageway, 'mainCarriageway');
  assert.equal(main.tmcCode, WANKDORF);
  assert.equal(main.direction, 'positive');
  assert.deepEqual(main.values['11'], { type: 'flow', vehicle: 'car' });
  assert.deepEqual(main.values['12'], { type: 'speed', vehicle: 'car' });
  assert.equal(slip.carriageway, 'exitSlipRoad');
  assert.equal(slip.tmcCode, null);
  assert.equal(slip.direction, 'unknown');
});

const MEASURED = `<?xml version="1.0" encoding="UTF-8"?>
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:dx223="http://datex2.eu/schema/2/2_0">
  <SOAP-ENV:Body>
    <dx223:d2LogicalModel xsi:type="dx223:D2LogicalModel" modelBaseVersion="2">
      <dx223:payloadPublication xsi:type="dx223:MeasuredDataPublication" lang="en">
        <dx223:publicationTime xsi:type="dx223:DateTime">2026-12-14T07:31:20Z</dx223:publicationTime>
        <dx223:siteMeasurements xsi:type="dx223:SiteMeasurements">
          <dx223:measurementSiteReference targetClass="MeasurementSiteRecord" id="CH:0123.01" version="1"/>
          <dx223:measurementTimeDefault xsi:type="dx223:DateTime">2026-12-14T07:30:00.000000Z</dx223:measurementTimeDefault>
          <dx223:measuredValue index="11"><dx223:measuredValue><dx223:basicData xsi:type="dx223:TrafficFlow">
            <dx223:vehicleFlow><dx223:vehicleFlowRate xsi:type="dx223:VehiclesPerHour">1200</dx223:vehicleFlowRate></dx223:vehicleFlow>
          </dx223:basicData></dx223:measuredValue></dx223:measuredValue>
          <dx223:measuredValue index="12"><dx223:measuredValue><dx223:basicData xsi:type="dx223:TrafficSpeed">
            <dx223:averageVehicleSpeed numberOfInputValuesUsed="20"><dx223:speed>80</dx223:speed></dx223:averageVehicleSpeed>
          </dx223:basicData></dx223:measuredValue></dx223:measuredValue>
          <dx223:measuredValue index="21"><dx223:measuredValue><dx223:basicData xsi:type="dx223:TrafficFlow">
            <dx223:vehicleFlow><dx223:vehicleFlowRate>300</dx223:vehicleFlowRate></dx223:vehicleFlow>
          </dx223:basicData></dx223:measuredValue></dx223:measuredValue>
          <dx223:measuredValue index="22"><dx223:measuredValue><dx223:basicData xsi:type="dx223:TrafficSpeed">
            <dx223:averageVehicleSpeed numberOfInputValuesUsed="5"><dx223:speed>70</dx223:speed></dx223:averageVehicleSpeed>
          </dx223:basicData></dx223:measuredValue></dx223:measuredValue>
          <dx223:measuredValue index="1"><dx223:measuredValue><dx223:basicData xsi:type="dx223:TrafficFlow">
            <dx223:vehicleFlow><dx223:vehicleFlowRate>0</dx223:vehicleFlowRate></dx223:vehicleFlow>
          </dx223:basicData></dx223:measuredValue></dx223:measuredValue>
        </dx223:siteMeasurements>
      </dx223:payloadPublication>
    </dx223:d2LogicalModel>
  </SOAP-ENV:Body>
</SOAP-ENV:Envelope>`;

test('Counters: measured data per lane, whatever the namespace prefix', () => {
  const { publishedAt, measurements } = parseMeasuredData(MEASURED);
  assert.equal(publishedAt, '2026-12-14T07:31:20Z');
  assert.equal(measurements.length, 1);
  assert.equal(measurements[0].siteId, 'CH:0123.01');
  assert.equal(measurements[0].at, Date.parse('2026-12-14T07:30:00Z'));
  assert.deepEqual(measurements[0].values, { '11': 1200, '12': 80, '21': 300, '22': 70, '1': 0 });
});

test('Counters: lanes add up, speeds are weighted by the vehicles', () => {
  const sites = parseSiteTable(SITE_TABLE);
  const second = { ...sites[0], id: 'CH:0123.02', values: {} };
  const at = Date.parse('2026-12-14T07:30:00Z');
  const byId = new Map<string, SiteMeasurement>([
    ['CH:0123.01', { siteId: 'CH:0123.01', at, values: { '11': 1200, '12': 80, '21': 300, '22': 70, '1': 0 } }],
    ['CH:0123.02', { siteId: 'CH:0123.02', at, values: { '11': 600, '12': 110 } }],
  ]);
  const minute = combineLanes([sites[0], second], byId)!;
  assert.equal(minute.flow, 2100);
  assert.equal(minute.lorryFlow, 300);
  // Cars: (80·1200 + 110·600) / 1800 = 90; all: (80·1200 + 70·300 + 110·600) / 2100.
  assert.equal(Math.round(minute.carSpeed!), 90);
  assert.equal(Math.round(minute.speed!), Math.round((96_000 + 21_000 + 66_000) / 2100));
  assert.equal(combineLanes([sites[1]], byId), null, 'no data for that lane');
});

test('Counters: the state on the map is the average of the last minutes', () => {
  const now = Date.parse('2026-12-14T07:35:30Z');
  const minute = (m: number, speed: number, flow: number): DirectionMinute => ({
    at: Date.parse(`2026-12-14T07:${String(m).padStart(2, '0')}:00Z`),
    flow,
    carFlow: flow,
    lorryFlow: 0,
    speed,
    carSpeed: speed,
    lorrySpeed: null,
  });
  // An old free-flowing minute is left out; the last five decide.
  const sum = summarizeMinutes([minute(10, 120, 1000), minute(30, 40, 1500), minute(31, 30, 1500), minute(32, 25, 1500), minute(33, 20, 1500), minute(34, 25, 1500)], now);
  assert.equal(Math.round(sum.speed!), 28);
  assert.equal(sum.flow, 1500);
  assert.equal(sum.level, 'jam');
  assert.equal(summarizeMinutes([], now).level, 'unknown');
  assert.equal(trafficLevel(100, 0), 'none', 'nobody on the road at night');
  assert.equal(trafficLevel(60, 900), 'busy');
  assert.equal(trafficLevel(45, 900), 'slow');
});

test('Counters: the request asks for all lanes of each station', () => {
  const body = measuredDataRequest(['CH:0123', 'CH:0677'], new Date('2026-12-14T07:31:00Z'));
  assert.match(body, /id="CH:0123\\\.\[0-9\]\*"/);
  assert.match(body, /id="CH:0677\\\.\[0-9\]\*"/);
  assert.match(body, /<genericPublicationName>MeasuredDataFilter<\/genericPublicationName>/);
  assert.match(body, /<publicationTime>2026-12-14T07:31:00<\/publicationTime>/);
});

const SITUATIONS = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
<soap:Body>
<d2LogicalModel xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:dx223="http://datex2.eu/schema/2/2_0" modelBaseVersion="2" xmlns="http://datex2.eu/schema/2/2_0">
<payloadPublication xsi:type="SituationPublication" lang="de">
  <situation id="situation.1" version="2">
    <situationRecord xsi:type="dx223:AbnormalTraffic" id="situation.1.1.1" version="2">
      <situationRecordCreationTime>2026-12-14T06:50:00Z</situationRecordCreationTime>
      <situationRecordVersionTime>2026-12-14T07:20:00Z</situationRecordVersionTime>
      <validity><validityStatus>definedByValidityTimeSpec</validityStatus>
        <validityTimeSpecification><overallStartTime>2026-12-14T06:50:00Z</overallStartTime></validityTimeSpecification></validity>
      <impact><delays><delayTimeValue>900</delayTimeValue></delays></impact>
      <generalPublicComment><comment><values>
        <value lang="fr-CH">A1 Berne → Zurich, bouchon</value>
        <value lang="de-CH">A1 Bern → Zürich zwischen Bern-Neufeld und Grauholz Stau, 3 km</value>
      </values></comment><commentType>description</commentType></generalPublicComment>
      <groupOfLocations xsi:type="dx223:Linear">
        <alertCLinear xsi:type="dx223:AlertCMethod4Linear">
          <alertCLocationCountryCode>4</alertCLocationCountryCode>
          <alertCLocationTableNumber>9</alertCLocationTableNumber>
          <alertCLocationTableVersion>7.3</alertCLocationTableVersion>
          <alertCDirection><alertCDirectionCoded>positive</alertCDirectionCoded></alertCDirection>
          <alertCMethod4PrimaryPointLocation><alertCLocation><specificLocation>11207</specificLocation></alertCLocation><offsetDistance><offsetDistance>0</offsetDistance></offsetDistance></alertCMethod4PrimaryPointLocation>
          <alertCMethod4SecondaryPointLocation><alertCLocation><specificLocation>10250</specificLocation></alertCLocation><offsetDistance><offsetDistance>0</offsetDistance></offsetDistance></alertCMethod4SecondaryPointLocation>
        </alertCLinear>
      </groupOfLocations>
      <abnormalTrafficType>stationaryTraffic</abnormalTrafficType>
      <queueLength>3000</queueLength>
    </situationRecord>
  </situation>
  <situation id="situation.2" version="1">
    <situationRecord xsi:type="dx223:Accident" id="situation.2.1.1" version="1">
      <validity><validityTimeSpecification><overallStartTime>2026-12-14T07:10:00Z</overallStartTime></validityTimeSpecification></validity>
      <generalPublicComment><comment><values><value lang="de-CH">A6 Unfall bei Muri</value></values></comment></generalPublicComment>
      <groupOfLocations xsi:type="dx223:Point"><alertCPoint xsi:type="dx223:AlertCMethod2Point">
        <alertCDirection><alertCDirectionCoded>both</alertCDirectionCoded></alertCDirection>
        <alertCMethod2PrimaryPointLocation><alertCLocation><specificLocation>10822</specificLocation></alertCLocation></alertCMethod2PrimaryPointLocation>
      </alertCPoint></groupOfLocations>
    </situationRecord>
    <situationRecord xsi:type="dx223:RoadOrCarriagewayOrLaneManagement" id="situation.2.2.1" version="1">
      <roadOrCarriagewayOrLaneManagementType>laneClosures</roadOrCarriagewayOrLaneManagementType>
    </situationRecord>
  </situation>
  <situation id="situation.3" version="3">
    <situationRecord xsi:type="dx223:Accident" id="situation.3.1.1" version="3">
      <generalPublicComment><comment><values><value lang="de-CH">Aufgehoben</value></values></comment></generalPublicComment>
      <groupOfLocations xsi:type="dx223:Point"><alertCPoint><alertCMethod2PrimaryPointLocation><alertCLocation><specificLocation>10822</specificLocation></alertCLocation></alertCMethod2PrimaryPointLocation></alertCPoint></groupOfLocations>
    </situationRecord>
  </situation>
  <situation id="situation.4" version="1">
    <situationRecord xsi:type="dx223:MaintenanceWorks" id="situation.4.1.1" version="1">
      <validity><validityTimeSpecification><overallStartTime>2026-12-01T20:00:00Z</overallStartTime><overallEndTime>2026-12-10T05:00:00Z</overallEndTime></validityTimeSpecification></validity>
      <groupOfLocations xsi:type="dx223:Point"><alertCPoint><alertCMethod2PrimaryPointLocation><alertCLocation><specificLocation>10822</specificLocation></alertCLocation></alertCMethod2PrimaryPointLocation></alertCPoint></groupOfLocations>
    </situationRecord>
  </situation>
  <situation id="situation.5" version="1">
    <situationRecord xsi:type="dx223:Accident" id="situation.5.1.1" version="1">
      <groupOfLocations xsi:type="dx223:Point"><alertCPoint><alertCMethod2PrimaryPointLocation><alertCLocation><specificLocation>1</specificLocation></alertCLocation></alertCMethod2PrimaryPointLocation></alertCPoint></groupOfLocations>
    </situationRecord>
  </situation>
</payloadPublication>
</d2LogicalModel>
</soap:Body>
</soap:Envelope>`;

test('Messages: kind, text, times, delay and TMC places', () => {
  const parsed = parseSituations(SITUATIONS);
  assert.equal(parsed.length, 5);
  const [jam, accident, cancelled, works] = parsed;
  assert.equal(jam.id, 'situation.1');
  assert.equal(jam.kind, 'congestion');
  assert.equal(jam.severity, 'medium');
  assert.match(jam.text!, /^A1 Bern → Zürich/, 'German text first');
  assert.equal(jam.startsAt, '2026-12-14T06:50:00.000Z');
  assert.equal(jam.endsAt, null);
  assert.equal(jam.updatedAt, '2026-12-14T07:20:00.000Z');
  assert.equal(jam.delayMinutes, 15);
  assert.equal(jam.lengthMeters, 3000);
  assert.equal(jam.primary, GRAUHOLZ);
  assert.equal(jam.secondary, NEUFELD);
  assert.equal(jam.direction, 'positive');
  assert.equal(jam.tableVersion, '7.3');

  assert.equal(accident.kind, 'accident', 'the accident names a message that also closes a lane');
  assert.equal(accident.severity, 'high');
  assert.equal(accident.secondary, null);
  assert.equal(accident.direction, 'both');
  assert.equal(cancelled.cancelled, true);
  assert.equal(works.kind, 'roadworks');
  assert.equal(works.endsAt, '2026-12-10T05:00:00.000Z');
});

test('Messages: record kinds', () => {
  const record = (type: string, inner = '') =>
    findFirst(parseXml(`<r xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><situationRecord xsi:type="dx223:${type}">${inner}</situationRecord></r>`), 'situationRecord');
  assert.equal(kindOfRecord(record('AbnormalTraffic', '<abnormalTrafficType>queuingTraffic</abnormalTrafficType>')), 'congestion');
  assert.equal(kindOfRecord(record('RoadOrCarriagewayOrLaneManagement', '<roadOrCarriagewayOrLaneManagementType>roadClosed</roadOrCarriagewayOrLaneManagementType>')), 'closure');
  assert.equal(kindOfRecord(record('ConstructionWorks')), 'roadworks');
  assert.equal(kindOfRecord(record('VehicleObstruction')), 'obstruction');
  assert.equal(kindOfRecord(record('PoorEnvironmentConditions')), 'weather');
  assert.equal(kindOfRecord(record('SpeedManagement')), 'other');
});

test('Messages: only current ones near Bern, drawn along the road', () => {
  const now = Date.parse('2026-12-14T07:30:00Z');
  const items = parseSituations(SITUATIONS)
    .map((p) => situationItem(p, null, now))
    .filter((i) => i != null);
  // Cancelled, finished and the one elsewhere in Switzerland are gone.
  assert.deepEqual(items.map((i) => i.id), ['situation.1', 'situation.2']);
  const [jam, accident] = items;
  assert.equal(jam.road, 'A1');
  assert.equal(jam.from, 'Bern-Neufeld');
  assert.equal(jam.to, 'Grauholz');
  assert.equal(jam.towards, 'Zürich');
  assert.equal(jam.bothDirections, false);
  assert.equal(jam.upcoming, false);
  // Without computed stretches: straight lines through the three codes.
  assert.equal(jam.path.length, 3);
  assert.deepEqual(jam.path[1], [tmcPoint(WANKDORF)!.lon, tmcPoint(WANKDORF)!.lat]);
  assert.deepEqual([jam.longitude, jam.latitude], [tmcPoint(GRAUHOLZ)!.lon, tmcPoint(GRAUHOLZ)!.lat], 'sign at the head');
  assert.equal(accident.bothDirections, true);
  assert.equal(accident.towards, null);
  assert.equal(accident.path.length, 1);
});

test('Messages: roadworks show up a day before they start', () => {
  const now = Date.parse('2026-12-14T07:30:00Z');
  const [works] = parseSituations(SITUATIONS.replace('2026-12-01T20:00:00Z', '2026-12-14T20:00:00Z').replace('2026-12-10T05:00:00Z', '2026-12-15T05:00:00Z')).filter((p) => p.kind === 'roadworks');
  const item = situationItem(works, null, now)!;
  assert.equal(item.upcoming, true);
  assert.equal(situationItem({ ...works, startsAt: '2026-12-16T20:00:00.000Z' }, null, now), null, 'not yet');
});

test('Geometry: stored stretches are joined, a counter gets the stretch it measures', () => {
  const wankdorf = tmcPoint(WANKDORF)!;
  const grauholz = tmcPoint(GRAUHOLZ)!;
  const neufeld = tmcPoint(NEUFELD)!;
  const mid: [number, number] = [(wankdorf.lon + grauholz.lon) / 2 + 0.001, (wankdorf.lat + grauholz.lat) / 2];
  const encode = (pts: Array<[number, number]>) => {
    const out: number[] = [];
    let px = 0;
    let py = 0;
    for (const [x, y] of pts) {
      const ix = Math.round(x * 1e5);
      const iy = Math.round(y * 1e5);
      out.push(ix - px, iy - py);
      px = ix;
      py = iy;
    }
    return out;
  };
  const segments = { [`${WANKDORF}>${GRAUHOLZ}`]: encode([[wankdorf.lon, wankdorf.lat], mid, [grauholz.lon, grauholz.lat]]) };
  const path = chainPath(segments, [NEUFELD, WANKDORF, GRAUHOLZ]);
  assert.equal(path.length, 4, 'straight Neufeld–Wankdorf, then the stored stretch without repeating Wankdorf');
  assert.deepEqual(path[0], [neufeld.lon, neufeld.lat]);

  // A counter between Wankdorf and Grauholz, driving north (positive).
  const stretch = counterStretch(segments, WANKDORF, 'positive', mid[1], mid[0]);
  assert.equal(stretch?.length, 3);
  assert.ok(distanceToPath(mid[1], mid[0], stretch!) < 1);
  assert.equal(counterStretch(segments, WANKDORF, 'positive', 47.5, 8), null, 'far from the road');
});

test('parseXml copes with more than 1000 escaped characters (all of Switzerland in one answer)', () => {
  const xml = `<root><comment>${'Ausfahrt &quot;Bern&quot; &lt;A6&gt; '.repeat(400)}</comment></root>`;
  const text = findFirst(parseXml(xml), 'comment');
  assert.equal(typeof text, 'string');
  assert.ok((text as string).startsWith('Ausfahrt "Bern" <A6> Ausfahrt'));
});
