import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs } from './parsers/ics';
import { extractJsonLdEvents } from './parsers/jsonld';
import { parseFlexibleDate, zurichDateKey, zurichDayEnd, zurichDayStart, zurichLocalToDate } from './event-radar-time';
import { classifyEventSize, guessCategory } from './classify';
import { distanceKm, HOTEL_LOCATION, matchVenue } from './venues';
import { mergeDuplicates, normalizeTitle } from './event-radar.service';
import { nthWeekdayOfMonth, parseGermanDateRange } from './parsers/german-dates';
import { parseSessionPage } from './sources/parliament';
import { parseBernexpoCards } from './sources/bernexpo';
import { gotteronArenaEvents, scbHomeGames, ybHomeGames } from './sources/sports';
import { parseBernBigEvents, parseTopEvents } from './sources/city-lists';
import { fribourgCalendarLinks } from './sources/holidays';

test('Zurich wall-clock time converts with summer and winter offsets', () => {
  assert.equal(zurichLocalToDate(2026, 12, 12, 20, 0).toISOString(), '2026-12-12T19:00:00.000Z');
  assert.equal(zurichLocalToDate(2026, 7, 15, 20, 0).toISOString(), '2026-07-15T18:00:00.000Z');
  assert.equal(zurichDayStart('2026-12-24')!.toISOString(), '2026-12-23T23:00:00.000Z');
  assert.equal(zurichDayEnd('2026-12-24')!.toISOString(), '2026-12-24T22:59:59.999Z');
  assert.equal(zurichDateKey(new Date('2026-12-23T23:30:00Z')), '2026-12-24');
});

test('parseFlexibleDate reads dates, local times and zoned times', () => {
  assert.deepEqual(parseFlexibleDate('2026-12-24'), { date: new Date('2026-12-23T23:00:00.000Z'), allDay: true });
  assert.equal(parseFlexibleDate('2026-12-24T19:30')!.date.toISOString(), '2026-12-24T18:30:00.000Z');
  assert.equal(parseFlexibleDate('2026-12-24T19:30:00+01:00')!.date.toISOString(), '2026-12-24T18:30:00.000Z');
  assert.equal(parseFlexibleDate('nonsense'), null);
});

test('parseIcs handles all-day, TZID, UTC and folded lines', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:a1',
    'SUMMARY:BSC Young Boys - FC Basel',
    'DTSTART;TZID=Europe/Zurich:20261213T163000',
    'DTEND;TZID=Europe/Zurich:20261213T183000',
    'LOCATION:Stadion Wankdorf\\, Bern',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:a2',
    'SUMMARY:Weihnachts',
    ' markt',
    'DTSTART;VALUE=DATE:20261127',
    'DTEND;VALUE=DATE:20261225',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'SUMMARY:UTC event',
    'DTSTART:20261201T080000Z',
    'STATUS:CANCELLED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const events = parseIcs(ics);
  assert.equal(events.length, 3);
  assert.equal(events[0].start.toISOString(), '2026-12-13T15:30:00.000Z');
  assert.equal(events[0].location, 'Stadion Wankdorf, Bern');
  assert.equal(events[1].summary, 'Weihnachtsmarkt');
  assert.equal(events[1].allDay, true);
  assert.equal(zurichDateKey(events[1].end), '2026-12-24');
  assert.equal(events[2].start.toISOString(), '2026-12-01T08:00:00.000Z');
  assert.equal(events[2].status, 'CANCELLED');
});

test('extractJsonLdEvents finds events in graphs and lists', () => {
  const html = `<html><script type="application/ld+json">{"@context":"https://schema.org","@graph":[
    {"@type":"WebPage","name":"x"},
    {"@type":"MusicEvent","name":"Konzert &amp; Show","startDate":"2026-12-17T20:00","endDate":"2026-12-17T23:00",
     "location":{"@type":"Place","name":"Festhalle Bern","address":{"addressLocality":"Bern"},"geo":{"latitude":46.95,"longitude":7.46}},
     "eventStatus":"https://schema.org/EventScheduled"}]}</script>
    <script type="application/ld+json">{ broken json</script>
    <script type="application/ld+json">[{"@type":"ItemList","itemListElement":[{"@type":"ListItem","item":{"@type":"Event","name":"Messe","startDate":"2027-01-15"}}]}]</script>`;
  const events = extractJsonLdEvents(html);
  assert.equal(events.length, 2);
  assert.equal(events[0].name, 'Konzert & Show');
  assert.equal(events[0].locationName, 'Festhalle Bern');
  assert.equal(events[0].locality, 'Bern');
  assert.equal(events[0].latitude, 46.95);
  assert.equal(events[1].name, 'Messe');
});

test('size: visitors first, then venue capacity, then defaults', () => {
  const day = { startsAt: new Date('2026-12-13T15:00:00Z'), endsAt: new Date('2026-12-13T18:00:00Z') };
  assert.equal(classifyEventSize({ category: 'CONGRESS', expectedVisitors: 1200, venue: null, ...day }), 'M');
  assert.equal(classifyEventSize({ category: 'SPORT', venue: matchVenue('Stadion Wankdorf'), ...day }), 'XL');
  assert.equal(classifyEventSize({ category: 'SPORT', venue: matchVenue('PostFinance Arena Bern'), ...day }), 'L');
  assert.equal(classifyEventSize({ category: 'CULTURE', venue: null, ...day }), 'S');
  assert.equal(classifyEventSize({ category: 'POLITICS', venue: null, ...day }), 'XL');
  assert.equal(classifyEventSize({ category: 'HOLIDAY', expectedVisitors: 99_999, venue: null, ...day }), 'INFO');
  assert.equal(
    classifyEventSize({
      category: 'FAIR',
      venue: matchVenue('BERNEXPO'),
      startsAt: new Date('2027-04-23T08:00:00Z'),
      endsAt: new Date('2027-05-02T18:00:00Z'),
    }),
    'XL',
  );
});

test('guessCategory and venue matching', () => {
  assert.equal(guessCategory('Berner Hochzeitsmesse'), 'FAIR');
  assert.equal(guessCategory('Schweizer Ärztekongress'), 'CONGRESS');
  assert.equal(guessCategory('Zibelemärit'), 'FESTIVAL');
  assert.equal(matchVenue(null, 'Konzert im KKThun')?.city, 'THUN');
  assert.equal(matchVenue('BCF Arena')?.city, 'FRIBOURG');
  const d = distanceKm(HOTEL_LOCATION, matchVenue('Stadion Wankdorf')!);
  assert.ok(d > 0.8 && d < 1.8, `Wankdorf is about 1.2 km from the Schönburg, got ${d}`);
});

test('mergeDuplicates keeps the higher-priority source and collects the others', () => {
  const base = {
    description: null, venue: null, latitude: null, longitude: null, endsAt: new Date('2026-12-13T18:00:00Z'),
    allDay: false, category: 'SPORT', size: 'XL', expectedVisitors: null, status: 'CONFIRMED', url: null,
    aiAnalysis: null, firstSeenAt: new Date(), lastSeenAt: new Date(), externalId: 'x',
  } as const;
  const rows = [
    { ...base, id: '1', sourceId: 'bern-welcome', title: 'BSC Young Boys – FC Basel', city: 'BERN', startsAt: new Date('2026-12-13T15:30:00Z'), source: { id: 'bern-welcome', name: 'Bern Welcome' } },
    { ...base, id: '2', sourceId: 'yb', title: 'BSC Young Boys - FC Basel', city: 'BERN', startsAt: new Date('2026-12-13T15:30:00Z'), source: { id: 'yb', name: 'YB' } },
    { ...base, id: '3', sourceId: 'yb', title: 'BSC Young Boys - FC Basel', city: 'THUN', startsAt: new Date('2026-12-13T15:30:00Z'), source: { id: 'yb', name: 'YB' } },
  ];
  const groups = mergeDuplicates(rows as never, (id) => (id === 'yb' ? 1 : 5));
  assert.equal(groups.length, 2);
  const bern = groups.find((g) => g.main.city === 'BERN')!;
  assert.equal(bern.main.sourceId, 'yb');
  assert.equal(bern.others.length, 1);
  assert.equal(normalizeTitle('Zibelemärit – Bern!'), 'zibelemarit bern');
});

test('mergeDuplicates also merges short equal titles but not word fragments', () => {
  const base = {
    description: null, venue: null, latitude: null, longitude: null, endsAt: new Date('2027-05-09T21:59:59Z'),
    allDay: true, category: 'FAIR', size: 'XL', expectedVisitors: null, status: 'CONFIRMED', url: null,
    aiAnalysis: null, firstSeenAt: new Date(), lastSeenAt: new Date(), externalId: 'x',
  } as const;
  const day = new Date('2027-04-29T22:00:00Z');
  const rows = [
    { ...base, id: 'a', sourceId: 'bernexpo', title: 'BEA', city: 'BERN' as const, startsAt: day, source: { id: 'bernexpo', name: 'BERNEXPO' } },
    { ...base, id: 'b', sourceId: 'bern-big-events', title: 'BEA', city: 'BERN' as const, startsAt: day, source: { id: 'bern-big-events', name: 'Stadt Bern' } },
    { ...base, id: 'c', sourceId: 'kursaal-bern', title: 'Beatles Night', city: 'BERN' as const, startsAt: day, source: { id: 'kursaal-bern', name: 'Kursaal' } },
  ];
  const groups = mergeDuplicates(rows as never, (id) => ({ bernexpo: 2, 'bern-big-events': 5, 'kursaal-bern': 4 })[id] ?? 9);
  assert.deepEqual(groups.map((g) => [g.main.id, g.others.map((o) => o.id)]), [['a', ['b']], ['c', []]]);
});

test('German date texts become date ranges', () => {
  assert.deepEqual(parseGermanDateRange('11. – 13. Februar 2027', 2026), { start: '2027-02-11', end: '2027-02-13' });
  assert.deepEqual(parseGermanDateRange('30. April bis 9. Mai 2027', 2026), { start: '2027-04-30', end: '2027-05-09' });
  assert.deepEqual(parseGermanDateRange('Herbst: 13. September – 01. Oktober', 2027), { start: '2027-09-13', end: '2027-10-01' });
  assert.deepEqual(parseGermanDateRange('28. Dezember – 3. Januar 2027', 2026), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(parseGermanDateRange('19. März 2027', 2026), { start: '2027-03-19', end: '2027-03-19' });
  assert.deepEqual(parseGermanDateRange('30.04.2027 - 09.05.2027', 2026), { start: '2027-04-30', end: '2027-05-09' });
  assert.equal(parseGermanDateRange('August 2027', 2026), null);
  assert.equal(parseGermanDateRange('Frühling', 2026), null);
  assert.equal(nthWeekdayOfMonth(2027, 11, 1, 4), '2027-11-22');
});

test('parliament page sessions keep year, season and special sessions', () => {
  const html = `<p>Sessionsdaten 2027 (Wahljahr)</p><p>ORDENTLICHE SESSIONEN (JE 3 WOCHEN)</p>
    <p>Frühjahr&#58; 01. – 19. März</p><p>Winter&#58; 06. – 23. Dezember</p>
    <p>SONDERSESSION</p><p>19. – 23. April</p><p>FRAKTIONSAUSFLÜGE</p><p>09. Juni</p>`;
  assert.deepEqual(parseSessionPage(html), [
    { start: '2027-03-01', end: '2027-03-19', name: 'Frühjahrssession 2027', special: false },
    { start: '2027-12-06', end: '2027-12-23', name: 'Wintersession 2027', special: false },
    { start: '2027-04-19', end: '2027-04-23', name: 'Sondersession 2027', special: true },
  ]);
});

test('BERNEXPO cards give category, dates, place and visitors', () => {
  const html = `<div data-controller="agenda-card"><div class="px-4 text-label-sm bg-background/neutral/light-02 w-fit">Messe</div>
    <a class="x" data-track-text="Mehr infos" target="_blank" href="https://bea.ch/">Mehr infos</a>
    <h3 class="title">BEA</h3><p>Die grosse Publikumsmesse.</p>
    <dl><dt>Datum</dt><dd>30.04.2027 - 09.05.2027</dd><dt>Ort</dt><dd>BERNEXPO-Areal</dd>
    <dt>Erwartete Besucherzahl</dt><dd>330'000</dd></dl></div>`;
  assert.deepEqual(parseBernexpoCards(html), [
    {
      category: 'Messe',
      title: 'BEA',
      description: 'Die grosse Publikumsmesse.',
      date: '30.04.2027 - 09.05.2027',
      place: 'BERNEXPO-Areal',
      visitors: 330000,
      url: 'https://bea.ch/',
    },
  ]);
});

test('club calendars keep only home games', () => {
  const ics = (events: string[]) =>
    ['BEGIN:VCALENDAR', ...events.flatMap((e, i) => ['BEGIN:VEVENT', `UID:${i}`, e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
  const scb = scbHomeGames(
    ics([
      'DTSTART;TZID="W. Europe Standard Time":20261216T194500\r\nSUMMARY:SC Bern - HC Lugano (NL)\r\nLOCATION:PostFinance Arena',
      'DTSTART;TZID="W. Europe Standard Time":20261218T194500\r\nSUMMARY:ZSC Lions - SC Bern (NL)\r\nLOCATION:Swiss Life Arena',
    ]),
  );
  assert.deepEqual(scb.map((e) => [e.title, e.startsAt.toISOString()]), [['SC Bern - HC Lugano', '2026-12-16T18:45:00.000Z']]);
  const yb = ybHomeGames(ics(['DTSTART:20261212T170000Z\r\nSUMMARY:YB - Lausanne (SL)', 'DTSTART:20261219T170000Z\r\nSUMMARY:Basel - YB (SL)']));
  assert.deepEqual(yb.map((e) => e.title), ['BSC Young Boys – Lausanne (SL)']);
  const got = gotteronArenaEvents(
    ics([
      'DTSTART:20261218T184500Z\r\nSUMMARY:HCFG vs Davos\r\nLOCATION:BCF Arena\\, Fribourg',
      'DTSTART:20261219T184500Z\r\nSUMMARY:LADIES : HCFG vs Zug\r\nLOCATION:BCF Arena\\, Fribourg',
      'DTSTART:20261220T184500Z\r\nSUMMARY:Lugano vs HCFG\r\nLOCATION:Cornèr Arena',
    ]),
  );
  assert.deepEqual(got.map((e) => [e.title, e.category]), [['HC Fribourg-Gottéron vs Davos', 'SPORT']]);
});

test('city lists: Bern big events and Oberland top events', () => {
  const now = new Date('2026-12-12T12:00:00Z');
  const block = (title: string, body: string) =>
    `<div data-url="https://www.bern.ch/x/${title.length}"><a class="faq-title" href=""><h3><span class="t"></span> <span>${title}</span></h3></a>` +
    `<div class="faq-content" role="region"><p>${body}</p></div> </div>`;
  const bern = parseBernBigEvents(
    block('Gurtenfestival, 14. – 18. Juli 2027', 'Open Air.') +
      block('Zibelemärit – am vierten Montag im November', 'Markt.') +
      block('Inline Night – alle 14 Tage', 'Skaten.'),
    now,
  );
  assert.deepEqual(
    bern.map((e) => [e.title, zurichDateKey(e.startsAt), zurichDateKey(e.endsAt), e.sizeHint]),
    [
      ['Gurtenfestival', '2027-07-14', '2027-07-18', 'XL'],
      ['Zibelemärit', '2027-11-22', '2027-11-22', 'XL'],
    ],
  );
  const tile = (href: string, title: string, when: string) =>
    `<a href="${href}" data-gall="g" class="tile__link"><p class=" header__line header__head "> ${title} </p><p class=" header__line header__sub "> ${when} </p></a>`;
  const top = parseTopEvents(
    tile('/planen/events/top-events/ironman-switzerland-thun', 'Ironman Switzerland Thun', '4. Juli 2027') +
      tile('/planen/events/top-events/thunfest', 'Thunfest', 'August 2027') +
      tile('/planen/events/top-events/greenfield-festival', 'Greenfield Festival', '10. – 12. Juni 2027'),
    now,
  );
  assert.deepEqual(top.map((e) => [e.title, e.city, e.sizeHint]), [
    ['Ironman Switzerland Thun', 'THUN', 'XL'],
    ['Greenfield Festival', 'INTERLAKEN', 'XL'],
  ]);
});

test('Fribourg school calendar links pick the majority calendar ICS files', () => {
  const html = `<a href="/document/574836">calendrier majoritaire 20262027 (PDF)</a>
    <a href="/document/508696">ics - Calendrier majoritaire 2026/27 (ICS, 426k)</a>
    <a href="/document/508646">ics - Calendrier Morat/Murten 2026/27 (ICS)</a>`;
  assert.deepEqual(fribourgCalendarLinks(html), ['https://www.fr.ch/document/508696']);
});
