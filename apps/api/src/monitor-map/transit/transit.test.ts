import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  KNOWN_STOPS,
  WATCHED_STOPS,
  distanceMeters,
  lineLabel,
  parseOccupancy,
  shortDestination,
  parseStationboard,
  stationboardUrl,
  summarizeStop,
  toIso,
} from './stationboard';
import { isNearBern, parseSiriSx, stopRefToNumber } from './siri-sx';

const trainStop = KNOWN_STOPS.find((s) => s.mode === 'train')!;
const tramStop = KNOWN_STOPS.find((s) => s.mode === 'tram')!;

test('departures at the hotel: only the stop at the door (Schönburg, bus 15)', () => {
  assert.deepEqual(
    WATCHED_STOPS.map((s) => [s.id, s.mode]),
    [['8587484', 'bus']],
  );
  const [stop] = WATCHED_STOPS;
  assert.ok(distanceMeters(46.953045, 7.457874, stop.latitude, stop.longitude) < 100);
});

const stop = (departure: string, extra: Record<string, unknown> = {}) => ({
  departure,
  delay: null,
  platform: '12',
  prognosis: { platform: null, departure: null, capacity2nd: null },
  ...extra,
});

// Shape as returned by transport.opendata.ch /v1/stationboard (trimmed).
const board = {
  station: { id: '8507000', name: 'Bern' },
  stationboard: [
    { category: 'S', number: '6', to: 'Schwarzenburg', operator: 'BLS-bls', cancelled: false, capacity2nd: 1,
      stop: stop('2026-12-13T08:16:00+0100', { prognosis: { platform: null, departure: null, capacity2nd: 1 } }) },
    // Twin of the S6 for a train part that does not run: not a real cancellation.
    { category: 'S', number: '6', to: 'Schwarzenburg', operator: 'BLS-bls', cancelled: true, capacity2nd: null,
      stop: stop('2026-12-13T08:16:00+0100', { platform: '12D-F' }) },
    { category: 'IC', number: '8', to: 'Zürich HB', operator: 'SBB', cancelled: false, capacity2nd: '3',
      stop: stop('2026-12-13T08:32:00+0100', {
        delay: 12,
        platform: '9',
        prognosis: { platform: '10', departure: '2026-12-13T08:44:00+0100', capacity2nd: '3' },
      }) },
    { category: 'S', number: '1', to: 'Thun', operator: 'BLS-bls', cancelled: true, capacity2nd: -1,
      stop: stop('2026-12-13T08:40:00+0100', { platform: '6' }) },
    { category: 'IR', number: '17', to: 'Olten', operator: 'SBB', cancelled: false,
      stop: stop('2026-12-13T08:45:00+0100', { delay: 4, platform: '' }) },
  ],
};

test('stationboardUrl asks for one mode and keeps cancelled journeys', () => {
  const url = new URL(stationboardUrl(tramStop));
  assert.equal(url.searchParams.get('id'), '8590021');
  assert.deepEqual(url.searchParams.getAll('transportations[]'), ['tram']);
  assert.equal(url.searchParams.get('showCancelled'), '1');
});

test('parseStationboard drops cancelled twins and keeps real cancellations', () => {
  const deps = parseStationboard(board, trainStop);
  assert.deepEqual(
    deps.map((d) => `${d.line}${d.cancelled ? ' x' : ''}`),
    ['S6', 'IC 8', 'S1 x', 'IR 17'],
  );
});

test('parseStationboard reads delay, expected time, platform change and occupancy', () => {
  const ic = parseStationboard(board, trainStop)[1];
  assert.equal(ic.delayMinutes, 12);
  assert.equal(ic.scheduledAt, '2026-12-13T07:32:00.000Z');
  assert.equal(ic.expectedAt, '2026-12-13T07:44:00.000Z');
  assert.equal(ic.platform, '10');
  assert.equal(ic.occupancy, 3);
  const ir = parseStationboard(board, trainStop)[3];
  assert.equal(ir.platform, null);
  assert.equal(ir.expectedAt, '2026-12-13T07:49:00.000Z');
});

test('summarizeStop: a cancellation or 10+ minutes makes the stop disrupted', () => {
  const deps = parseStationboard(board, trainStop);
  assert.deepEqual(summarizeStop(deps), { status: 'disrupted', delayedCount: 2, cancelledCount: 1, maxDelayMinutes: 12 });
  const onlySmall = deps.filter((d) => d.line === 'IR 17');
  assert.equal(summarizeStop(onlySmall).status, 'delays');
  assert.equal(summarizeStop(deps.filter((d) => d.line === 'S6')).status, 'ok');
  assert.equal(summarizeStop([]).status, 'unknown');
});

test('helpers: line labels, occupancy, times and distance', () => {
  assert.equal(lineLabel('S', '6', 'train'), 'S6');
  assert.equal(lineLabel('IC', '8', 'train'), 'IC 8');
  assert.equal(lineLabel('T', '9', 'tram'), '9');
  assert.equal(parseOccupancy(-1, '2'), 2);
  assert.equal(parseOccupancy(null, '-1'), null);
  assert.equal(toIso('2026-12-13T00:16:00+0100'), '2026-12-12T23:16:00.000Z');
  assert.equal(toIso(''), null);
  assert.equal(shortDestination('Bern, Saali', 'tram'), 'Saali');
  assert.equal(shortDestination('Bern Wankdorf, Bahnhof', 'bus'), 'Bern Wankdorf, Bahnhof');
  assert.equal(shortDestination('Bern, Bümpliz', 'train'), 'Bern, Bümpliz');
  const d = distanceMeters(46.9488, 7.4401, 46.948831, 7.439129);
  assert.ok(d > 60 && d < 90, `distance ${d}`);
});

const SIRI = `<?xml version="1.0" encoding="UTF-8"?>
<siri:Siri xmlns:siri="http://www.siri.org.uk/siri" version="2.0">
 <siri:ServiceDelivery>
  <siri:SituationExchangeDelivery>
   <siri:Situations>
    <siri:PtSituationElement>
     <siri:SituationNumber>ch:1:sstid:100001:1</siri:SituationNumber>
     <siri:Progress>open</siri:Progress>
     <siri:ValidityPeriod>
      <siri:StartTime>2026-12-13T07:00:00Z</siri:StartTime>
      <siri:EndTime>2026-12-13T12:00:00Z</siri:EndTime>
     </siri:ValidityPeriod>
     <siri:Priority>2</siri:Priority>
     <siri:PublishingActions>
      <siri:PublishingAction>
       <siri:PublishAtScope>
        <siri:Affects><siri:StopPlaces><siri:AffectedStopPlace>
         <siri:StopPlaceRef>ch:1:sloid:7000</siri:StopPlaceRef>
         <siri:PlaceName>Bern</siri:PlaceName>
        </siri:AffectedStopPlace></siri:StopPlaces></siri:Affects>
       </siri:PublishAtScope>
       <siri:PassengerInformationAction>
        <siri:Perspective>stopPoint</siri:Perspective>
        <siri:TextualContent><siri:SummaryContent>
         <siri:SummaryText xml:lang="DE">Gleisänderung</siri:SummaryText>
        </siri:SummaryContent></siri:TextualContent>
       </siri:PassengerInformationAction>
       <siri:PassengerInformationAction>
        <siri:Perspective>general</siri:Perspective>
        <siri:TextualContent>
         <siri:SummaryContent>
          <siri:SummaryText xml:lang="FR">Berne – Thoune: restrictions</siri:SummaryText>
          <siri:SummaryText xml:lang="DE">Bern – Thun: Einschränkungen</siri:SummaryText>
         </siri:SummaryContent>
         <siri:ReasonContent><siri:ReasonText xml:lang="DE">Grund ist eine Fahrleitungsstörung.</siri:ReasonText></siri:ReasonContent>
         <siri:DurationContent><siri:DurationText xml:lang="DE">Dauer bis etwa 12 Uhr.</siri:DurationText></siri:DurationContent>
        </siri:TextualContent>
       </siri:PassengerInformationAction>
      </siri:PublishingAction>
     </siri:PublishingActions>
    </siri:PtSituationElement>
    <siri:PtSituationElement>
     <siri:SituationNumber>closed-one</siri:SituationNumber>
     <siri:Progress>closed</siri:Progress>
     <siri:Summary xml:lang="de">Bern: vorbei</siri:Summary>
    </siri:PtSituationElement>
    <siri:PtSituationElement>
     <siri:SituationNumber>expired</siri:SituationNumber>
     <siri:ValidityPeriod><siri:StartTime>2026-12-12T07:00:00Z</siri:StartTime><siri:EndTime>2026-12-12T09:00:00Z</siri:EndTime></siri:ValidityPeriod>
     <siri:Summary xml:lang="de">Bern: gestern</siri:Summary>
    </siri:PtSituationElement>
    <siri:PtSituationElement>
     <siri:SituationNumber>zurich</siri:SituationNumber>
     <siri:Summary xml:lang="de">Zürich HB: Weichenstörung</siri:Summary>
     <siri:Affects><siri:StopPlaces><siri:AffectedStopPlace>
      <siri:StopPlaceRef>ch:1:sloid:3000</siri:StopPlaceRef><siri:PlaceName>Zürich HB</siri:PlaceName>
     </siri:AffectedStopPlace></siri:StopPlaces></siri:Affects>
    </siri:PtSituationElement>
    <siri:PtSituationElement>
     <siri:SituationNumber>koeniz</siri:SituationNumber>
     <siri:Severity>slight</siri:Severity>
     <siri:Summary xml:lang="de">Linie 10: Umleitung</siri:Summary>
     <siri:Description xml:lang="de">Wegen Bauarbeiten wird umgeleitet.</siri:Description>
     <siri:Affects>
      <siri:Networks><siri:AffectedNetwork><siri:AffectedLine><siri:PublishedLineName>10</siri:PublishedLineName></siri:AffectedLine></siri:AffectedNetwork></siri:Networks>
      <siri:StopPoints><siri:AffectedStopPoint><siri:StopPointName>Köniz, Schloss</siri:StopPointName></siri:AffectedStopPoint></siri:StopPoints>
     </siri:Affects>
    </siri:PtSituationElement>
   </siri:Situations>
  </siri:SituationExchangeDelivery>
 </siri:ServiceDelivery>
</siri:Siri>`;

const now = new Date('2026-12-13T08:00:00Z');
const watched = new Set(KNOWN_STOPS.map((s) => s.id));

test('parseSiriSx reads the general German text and skips closed or expired situations', () => {
  const list = parseSiriSx(SIRI, now);
  assert.deepEqual(list.map((s) => s.id), ['ch:1:sstid:100001:1', 'zurich', 'koeniz']);
  const bern = list[0];
  assert.equal(bern.title, 'Bern – Thun: Einschränkungen');
  assert.equal(bern.description, 'Grund ist eine Fahrleitungsstörung. Dauer bis etwa 12 Uhr.');
  assert.equal(bern.severity, 'major');
  assert.deepEqual(bern.stopRefs, ['8507000']);
  assert.equal(bern.endsAt, '2026-12-13T12:00:00.000Z');
});

test('parseSiriSx falls back to classic Summary/Description and reads lines', () => {
  const koeniz = parseSiriSx(SIRI, now)[2];
  assert.equal(koeniz.title, 'Linie 10: Umleitung');
  assert.equal(koeniz.description, 'Wegen Bauarbeiten wird umgeleitet.');
  assert.equal(koeniz.severity, 'minor');
  assert.deepEqual(koeniz.lines, ['10']);
  assert.deepEqual(koeniz.stopNames, ['Köniz, Schloss']);
});

test('isNearBern keeps Bern and its neighbours, drops the rest', () => {
  const [bern, zurich, koeniz] = parseSiriSx(SIRI, now);
  assert.equal(isNearBern(bern, watched), true);
  assert.equal(isNearBern(zurich, watched), false);
  assert.equal(isNearBern(koeniz, watched), true);
});

test('stopRefToNumber turns sloids into seven-digit stop numbers', () => {
  assert.equal(stopRefToNumber('ch:1:sloid:7000'), '8507000');
  assert.equal(stopRefToNumber('ch:1:sloid:7000:0:1'), '8507000');
  assert.equal(stopRefToNumber('8576646'), '8576646');
  assert.equal(stopRefToNumber('nonsense'), null);
});

test('parseSiriSx copes with more than 1000 escaped characters in one answer', () => {
  const noisy = SIRI.replace(
    '<siri:Summary xml:lang="de">Bern: vorbei</siri:Summary>',
    `<siri:Summary xml:lang="de">Bern: vorbei</siri:Summary><siri:Remark>${'&quot;x&quot; '.repeat(600)}</siri:Remark>`,
  );
  assert.notEqual(noisy, SIRI);
  assert.deepEqual(parseSiriSx(noisy, now).map((s) => s.id), ['ch:1:sstid:100001:1', 'zurich', 'koeniz']);
});
