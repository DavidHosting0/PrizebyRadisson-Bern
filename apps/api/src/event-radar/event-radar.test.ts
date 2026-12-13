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
import { GUIDLE_REGIONS, guidleCategory, guidleEvents, guidleOccurrences, guidleTagIds } from './sources/guidle';
import { eventfrogToRadar, type EventfrogLocation, type EventfrogRubric } from './sources/eventfrog';
import { nearestRadarCity } from './venues';
import { stableId } from './parsers/http';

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
  const groups = mergeDuplicates(rows, (id) => (id === 'yb' ? 1 : 5));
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
  const groups = mergeDuplicates(rows, (id) => ({ bernexpo: 2, 'bern-big-events': 5, 'kursaal-bern': 4 })[id] ?? 9);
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

test('guidle: wanted categories are picked from the category tree', () => {
  const tree = {
    uniqueId: 0,
    label: 'Alle',
    childNodes: [
      { uniqueId: 1, label: 'Musik', childNodes: [{ uniqueId: 11, label: 'Pop' }] },
      {
        uniqueId: 2,
        label: 'Klassisch',
        childNodes: [
          { uniqueId: 21, label: 'Kunst' },
          { uniqueId: 22, label: 'Musik' },
          { uniqueId: 23, label: 'Theater' },
        ],
      },
      { uniqueId: 3, label: 'Kinder', childNodes: [{ uniqueId: 31, label: 'Musik' }] },
      { uniqueId: 4, label: 'Sport', childNodes: [{ uniqueId: 41, label: 'Fitness' }, { uniqueId: 42, label: 'Ballsport' }] },
      {
        uniqueId: 5,
        label: 'Dies & Das',
        childNodes: [
          { uniqueId: 51, label: 'Markt / Messe' },
          { uniqueId: 52, label: 'Hobbys' },
        ],
      },
    ],
  };
  assert.deepEqual(guidleTagIds(tree), ['1', '22', '23', '42', '51']);
});

test('guidle: day groups become events, runs of days become one span', () => {
  const now = new Date('2026-12-13T09:00:00Z');
  const market = {
    id: 1,
    title: 'Weihnachtsmarkt Testplatz',
    category: 'Brauchtum',
    city: 'Bern',
    textLine2: 'Bern - Testplatz',
    lat: '46.9490',
    lng: '7.4441',
    schedule: '10:00 Uhr',
    url: 'https://www.guidle.com/x/1',
  };
  const jazz = {
    id: 2,
    title: 'Jazz im Keller',
    category: 'Kleinkunst',
    city: 'Bern',
    textLine2: 'Bern - Kleiner Keller',
    lat: '46.947',
    lng: '7.448',
    schedule: '19:30 Uhr',
  };
  const kids = { id: 3, title: 'Kasperli', category: 'Kinder,Kleinkunst', city: 'Bern', schedule: '14:00 Uhr' };
  const zurich = { id: 4, title: 'Konzert weit weg', category: 'Musik', city: 'Zürich', lat: '47.37', lng: '8.54' };
  const arena = {
    id: 5,
    title: 'Grosses Konzert – ABGESAGT',
    category: 'Musik,Populär',
    city: 'Bern',
    textLine2: 'Bern - PostFinance Arena',
    lat: '46.958',
    lng: '7.470',
    schedule: '20:00 Uhr',
  };
  // Same arena and time under another name, and an exhibition: both are dropped.
  const arenaAgain = { ...arena, id: 6, title: 'Konzertabend in der Halle', schedule: '20:15 Uhr' };
  const exhibition = { ...market, id: 7, title: 'Krippen-Ausstellung' };
  const page = {
    moreExists: false,
    groups: [
      { label: '13. Dezember 2026  | Sonntag', offers: [market, jazz, kids] },
      { label: '14. Dezember 2026  | Montag', offers: [market, zurich] },
      { label: '15. Dezember 2026  | Dienstag', offers: [market] },
      { label: '18. Dezember 2026  | Freitag', offers: [market, arena, arenaAgain, exhibition] },
    ],
  };
  const occurrences = guidleOccurrences(page, now);
  assert.equal(occurrences.length, 10);
  const events = guidleEvents(occurrences, GUIDLE_REGIONS[0], now);
  assert.deepEqual(
    events.map((e) => [
      e.title,
      e.startsAt.toISOString(),
      e.endsAt.toISOString(),
      e.allDay,
      e.category,
      e.sizeHint ?? null,
      e.status,
      e.venue,
      e.city,
    ]),
    [
      ['Weihnachtsmarkt Testplatz', '2026-12-12T23:00:00.000Z', '2026-12-15T22:59:59.999Z', true, 'FESTIVAL', 'S', 'CONFIRMED', 'Testplatz', 'BERN'],
      ['Weihnachtsmarkt Testplatz', '2026-12-18T09:00:00.000Z', '2026-12-18T12:00:00.000Z', false, 'FESTIVAL', 'S', 'CONFIRMED', 'Testplatz', 'BERN'],
      ['Jazz im Keller', '2026-12-13T18:30:00.000Z', '2026-12-13T21:30:00.000Z', false, 'CONCERT', 'S', 'CONFIRMED', 'Kleiner Keller', 'BERN'],
      ['Grosses Konzert – ABGESAGT', '2026-12-18T19:00:00.000Z', '2026-12-18T22:00:00.000Z', false, 'CONCERT', null, 'CANCELLED', 'PostFinance Arena', 'BERN'],
    ],
  );
  // The run that is already going on keeps its id while its first listed day moves on.
  assert.equal(events[0].externalId, stableId('guidle', '1', 'ongoing'));
  assert.equal(events[1].externalId, stableId('guidle', '1', '2026-12-18'));
});

test('guidle: categories map to radar categories', () => {
  assert.equal(guidleCategory(['Sport'], 'Cup-Final'), 'SPORT');
  assert.equal(guidleCategory(['Klassisch'], 'Sinfoniekonzert'), 'CONCERT');
  assert.equal(guidleCategory(['Klassisch', 'Populär'], 'Hamlet'), 'CULTURE');
  assert.equal(guidleCategory(['Dies & Das'], 'Hochzeitsmesse'), 'FAIR');
  assert.equal(guidleCategory(['Wissen'], 'Jahrestagung'), 'CONGRESS');
  assert.equal(guidleCategory(['Brauchtum'], 'Zibelemärit'), 'FESTIVAL');
});

test('mergeDuplicates joins the same arena at the same time under two names', () => {
  const base = { description: null, latitude: null, longitude: null, allDay: false, category: 'SPORT', size: 'L', expectedVisitors: null, status: 'CONFIRMED', url: null, aiAnalysis: null, firstSeenAt: new Date(), lastSeenAt: new Date(), externalId: 'x' };
  const rows = [
    { ...base, id: 'g', sourceId: 'guidle-fribourg', title: 'Eishockey NL: Fribourg-Gottéron — EHC Biel-Bienne', venue: 'BCF-Arena', city: 'FRIBOURG' as const, startsAt: new Date('2027-01-23T18:45:00Z'), endsAt: new Date('2027-01-23T21:45:00Z'), source: { id: 'guidle-fribourg', name: 'guidle' } },
    { ...base, id: 's', sourceId: 'gotteron', title: 'HC Fribourg-Gottéron - EHC Biel', venue: 'BCF Arena', city: 'FRIBOURG' as const, startsAt: new Date('2027-01-23T18:45:00Z'), endsAt: new Date('2027-01-23T21:15:00Z'), source: { id: 'gotteron', name: 'Gottéron' } },
    { ...base, id: 'o', sourceId: 'guidle-fribourg', title: 'Jazz im Keller', venue: 'Keller', city: 'FRIBOURG' as const, startsAt: new Date('2027-01-23T18:45:00Z'), endsAt: new Date('2027-01-23T21:45:00Z'), source: { id: 'guidle-fribourg', name: 'guidle' } },
  ];
  const groups = mergeDuplicates(rows, (id) => ({ gotteron: 3, 'guidle-fribourg': 8 })[id] ?? 9);
  assert.deepEqual(groups.map((g) => [g.main.id, g.others.map((o) => o.id)]), [['s', ['g']], ['o', []]]);
});

test('nearestRadarCity picks the closest city within its radius', () => {
  const radius = { BERN: 20, THUN: 12 } as const;
  assert.equal(nearestRadarCity({ latitude: 46.95, longitude: 7.44 }, radius), 'BERN');
  assert.equal(nearestRadarCity({ latitude: 46.73, longitude: 7.64 }, radius), 'THUN');
  assert.equal(nearestRadarCity({ latitude: 47.37, longitude: 8.54 }, radius), null);
});

test('Eventfrog: events with places and rubrics become radar events', () => {
  const rubrics = new Map<number, EventfrogRubric>(
    [
      { id: 1, parentId: 0, title: { de: 'Konzert' } },
      { id: 2, parentId: 1, title: { de: 'Rock' } },
      { id: 3, parentId: 0, title: { de: 'Kurse' } },
      { id: 4, parentId: 0, title: { de: 'Festival' } },
    ].map((r) => [r.id, r]),
  );
  const locations = new Map<string, EventfrogLocation>(
    [
      { id: 'L1', title: { de: 'Bierhübeli' }, city: 'Bern', lat: 46.9556, lng: 7.4381 },
      { id: 'L2', title: { de: 'Seewiese' }, city: 'Thun', lat: 46.757, lng: 7.63 },
      { id: 'L3', title: { de: 'Halle' }, city: 'Zürich', lat: 47.37, lng: 8.54 },
      { id: 'L4', title: { de: 'Saal' }, city: 'Fribourg', lat: 46.8, lng: 7.16 },
    ].map((l) => [l.id, l]),
  );
  const base = { visible: true, published: true, cancelled: false, soldOut: false };
  const events = eventfrogToRadar(
    [
      {
        ...base,
        id: '101',
        rubricId: 2,
        title: { fr: 'Concert rock', de: 'Rockkonzert' },
        begin: '2027-02-05T20:00:00+01:00',
        end: '2027-02-05T23:30:00+01:00',
        soldOut: true,
        locationIds: ['L1'],
        url: 'https://eventfrog.ch/x/101',
      },
      { ...base, id: '102', rubricId: 3, title: { de: 'Gitarrenkurs' }, begin: '2027-02-06T18:00:00+01:00', locationIds: ['L1'] },
      {
        ...base,
        id: '103',
        rubricId: 4,
        title: { de: 'Seefest' },
        begin: '2027-07-02T16:00:00+02:00',
        end: '2027-07-04T23:00:00+02:00',
        cancelled: true,
        locationIds: ['L2'],
      },
      { ...base, id: '104', rubricId: 1, title: { de: 'Weit weg' }, begin: '2027-02-07T20:00:00+01:00', locationIds: ['L3'] },
      { ...base, id: '105', rubricId: 1, title: { de: 'Versteckt' }, begin: '2027-02-08T20:00:00+01:00', visible: false, locationIds: ['L1'] },
      {
        ...base,
        id: '106',
        rubricId: 1,
        title: { en: 'Jazz Night' },
        begin: '2027-03-01T19:00:00+01:00',
        locationIds: ['L4'],
        locationAlias: { de: 'Grosser Saal' },
      },
    ],
    locations,
    rubrics,
  );
  assert.deepEqual(
    events.map((e) => [
      e.externalId,
      e.title,
      e.city,
      e.venue,
      e.category,
      e.status,
      e.allDay,
      e.startsAt.toISOString(),
      e.endsAt.toISOString(),
      e.sizeHint ?? null,
    ]),
    [
      ['101', 'Rockkonzert', 'BERN', 'Bierhübeli', 'CONCERT', 'SOLD_OUT', false, '2027-02-05T19:00:00.000Z', '2027-02-05T22:30:00.000Z', null],
      ['103', 'Seefest', 'THUN', 'Seewiese', 'FESTIVAL', 'CANCELLED', true, '2027-07-01T22:00:00.000Z', '2027-07-04T21:59:59.999Z', 'S'],
      ['106', 'Jazz Night', 'FRIBOURG', 'Grosser Saal', 'CONCERT', 'CONFIRMED', false, '2027-03-01T18:00:00.000Z', '2027-03-01T21:00:00.000Z', 'S'],
    ],
  );
});

// ------------------------------------------------------------------ AI estimate

import {
  aiFingerprint,
  aiSeriesKey,
  aiSizeFor,
  buildAiUserPrompt,
  currentAnalysis,
  EVENT_RADAR_AI_VERSION,
  parseStoredAnalysis,
  readAiAnswer,
  sizeWithAi,
  type AiEventInput,
  type StoredAiAnalysis,
} from './event-radar-ai';
import { EventRadarAiService } from './event-radar-ai.service';
import { AiError } from '../ai/claude.service';

const aiRow = {
  title: 'Weihnachtsmarkt auf dem Waisenhausplatz',
  description: 'Rund 50 Stände mit Kunsthandwerk.',
  venue: 'Waisenhausplatz',
  city: 'BERN',
  startsAt: new Date('2026-11-26T23:00:00Z'),
  endsAt: new Date('2026-12-24T22:59:59Z'),
  category: 'FESTIVAL',
  status: 'CONFIRMED',
};

function estimate(over: Partial<StoredAiAnalysis> = {}): StoredAiAnalysis {
  return {
    v: EVENT_RADAR_AI_VERSION,
    fingerprint: aiFingerprint(aiRow),
    visitorsLow: 3000,
    visitorsHigh: 8000,
    confidence: 'medium',
    audience: 'regional',
    hotelImpact: 'medium',
    reason: 'Bekannter Markt in der Altstadt.',
    model: 'claude-haiku-5-5',
    analysedAt: '2026-12-13T20:00:00.000Z',
    ...over,
  };
}

test('AI fingerprint changes with the event, so a changed event is assessed again', () => {
  const same = aiFingerprint({ ...aiRow });
  assert.equal(aiFingerprint(aiRow), same);
  assert.notEqual(aiFingerprint({ ...aiRow, title: 'Weihnachtsmarkt Münsterplatz' }), same);
  assert.notEqual(aiFingerprint({ ...aiRow, startsAt: new Date('2026-11-27T23:00:00Z') }), same);
  assert.notEqual(aiFingerprint({ ...aiRow, description: null }), same);
  assert.notEqual(aiFingerprint({ ...aiRow, status: 'CANCELLED' }), same);

  assert.deepEqual(currentAnalysis({ ...aiRow, aiAnalysis: estimate() }), estimate());
  assert.equal(currentAnalysis({ ...aiRow, title: 'Anders', aiAnalysis: estimate() }), null);
  assert.equal(currentAnalysis({ ...aiRow, aiAnalysis: null }), null);
});

test('stored AI estimates are checked before use', () => {
  assert.deepEqual(parseStoredAnalysis(estimate()), estimate());
  assert.equal(parseStoredAnalysis({ ...estimate(), hotelImpact: 'huge' }), null);
  assert.equal(parseStoredAnalysis({ ...estimate(), visitorsLow: 'viele' }), null);
  assert.equal(parseStoredAnalysis([estimate()]), null);
  assert.equal(parseStoredAnalysis('x'), null);
});

test('AI size: the middle of the range, capped at the venue, never over a source number', () => {
  const base = { category: 'FESTIVAL' as const, expectedVisitors: null, venueCapacity: null };
  assert.equal(aiSizeFor(estimate(), base), 'L'); // middle 5 500
  assert.equal(aiSizeFor(estimate({ visitorsLow: 20000, visitorsHigh: 40000 }), base), 'XL');
  assert.equal(aiSizeFor(estimate({ visitorsLow: 50, visitorsHigh: 150 }), base), 'S');
  assert.equal(aiSizeFor(estimate({ visitorsLow: 20000, visitorsHigh: 40000 }), { ...base, venueCapacity: 1200 }), 'M');
  assert.equal(aiSizeFor(estimate({ confidence: 'low' }), base), null);
  assert.equal(aiSizeFor(estimate(), { ...base, expectedVisitors: 900 }), null);
  assert.equal(aiSizeFor(estimate(), { ...base, category: 'POLITICS' }), null);
  assert.equal(aiSizeFor(null, base), null);
});

test('AI size replaces the rule size, but only raises hand-chosen sizes', () => {
  assert.equal(sizeWithAi('L', 'S', false), 'S');
  assert.equal(sizeWithAi('S', 'XL', false), 'XL');
  assert.equal(sizeWithAi('M', null, false), 'M');
  assert.equal(sizeWithAi('XL', 'M', true), 'XL');
  assert.equal(sizeWithAi('M', 'L', true), 'L');
  assert.equal(sizeWithAi('INFO', 'XL', false), 'INFO');
});

test('series key groups the dates of one show, not different places', () => {
  const show = { title: 'Das Phantom der Oper', venue: 'Theater National', city: 'BERN', allDay: false };
  const a = aiSeriesKey({ ...show, startsAt: new Date('2027-01-10T18:30:00Z'), endsAt: new Date('2027-01-10T21:30:00Z') });
  const b = aiSeriesKey({ ...show, startsAt: new Date('2027-01-17T18:30:00Z'), endsAt: new Date('2027-01-17T21:30:00Z') });
  const c = aiSeriesKey({ ...show, venue: 'Kursaal', startsAt: new Date('2027-01-17T18:30:00Z'), endsAt: new Date('2027-01-17T21:30:00Z') });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

function aiInput(over: Partial<AiEventInput> = {}): AiEventInput {
  return {
    id: 'e1',
    title: 'BSC Young Boys – FC Basel',
    description: null,
    venue: 'Stadion Wankdorf',
    city: 'BERN',
    startsAt: new Date('2027-02-14T15:30:00Z'),
    endsAt: new Date('2027-02-14T17:30:00Z'),
    allDay: false,
    category: 'SPORT',
    status: 'CONFIRMED',
    expectedVisitors: null,
    venueCapacity: 32000,
    distanceKm: 1.4,
    sources: ['YB Heimspiele'],
    dates: 1,
    lastStartsAt: null,
    ...over,
  };
}

test('AI prompt lists every event with date, place, capacity and a short description', () => {
  const longText = 'Sehr lange Beschreibung. '.repeat(60);
  const prompt = buildAiUserPrompt(
    [
      aiInput(),
      aiInput({
        id: 'e2',
        title: 'Jazz im Keller',
        venue: null,
        venueCapacity: null,
        distanceKm: null,
        category: 'CONCERT',
        status: 'SOLD_OUT',
        description: longText,
        dates: 4,
        lastStartsAt: new Date('2027-03-07T19:00:00Z'),
      }),
    ],
    new Date('2026-12-13T12:00:00Z'),
  );
  const lines = prompt.split('\n').filter((l) => l.startsWith('{'));
  assert.equal(lines.length, 2);
  const first = JSON.parse(lines[0]);
  assert.equal(first.id, 'e1');
  assert.equal(first.kapazitaetOrt, 32000);
  assert.equal(first.ort, 'Stadion Wankdorf');
  assert.match(first.wann, /14\.02\.2027, 16:30 bis 18:30/);
  const second = JSON.parse(lines[1]);
  assert.equal(second.status, 'ausverkauft');
  assert.match(second.serie, /^4 Termine bis /);
  assert.ok(second.beschreibung.length <= 602);
  assert.equal(second.ort, undefined);
  assert.ok(!prompt.includes('undefined') && !prompt.includes('null'));
  assert.match(prompt, /^Heute ist /);
});

test('AI answers are checked: unknown ids, bad values and doubles are dropped', () => {
  const answers = readAiAnswer(
    {
      events: [
        { id: 'e1', visitorsLow: 30000, visitorsHigh: 25000, confidence: 'high', audience: 'national', hotelImpact: 'high', reason: '  Ausverkauftes   Spitzenspiel. ' },
        { id: 'e1', visitorsLow: 1, visitorsHigh: 2, confidence: 'low', audience: 'local', hotelImpact: 'none', reason: 'doppelt' },
        { id: 'e2', visitorsLow: -5, visitorsHigh: 9e9, confidence: 'medium', audience: 'local', hotelImpact: 'low', reason: 'x' },
        { id: 'e3', visitorsLow: 10, visitorsHigh: 20, confidence: 'sure', audience: 'local', hotelImpact: 'low', reason: 'x' },
        { id: 'e9', visitorsLow: 10, visitorsHigh: 20, confidence: 'low', audience: 'local', hotelImpact: 'low', reason: 'x' },
        'kaputt',
      ],
    },
    new Set(['e1', 'e2', 'e3']),
  );
  assert.deepEqual([...answers.keys()], ['e1', 'e2']);
  assert.deepEqual(answers.get('e1'), {
    visitorsLow: 25000,
    visitorsHigh: 30000,
    confidence: 'high',
    audience: 'national',
    hotelImpact: 'high',
    reason: 'Ausverkauftes Spitzenspiel.',
  });
  assert.equal(answers.get('e2')!.visitorsLow, 0);
  assert.equal(answers.get('e2')!.visitorsHigh, 2_000_000);
  assert.equal(readAiAnswer(null, new Set(['e1'])).size, 0);
  assert.equal(readAiAnswer({ events: 'nein' }, new Set(['e1'])).size, 0);
});

type FakeRow = Record<string, unknown> & { id: string; sourceId: string; size: string; aiAnalysis: unknown };

function fakeRow(over: Partial<FakeRow> & { id: string; sourceId: string; title: string; startsAt: Date }): FakeRow {
  return {
    externalId: over.id,
    description: null,
    venue: null,
    city: 'BERN',
    latitude: null,
    longitude: null,
    endsAt: new Date(over.startsAt.getTime() + 3 * 3_600_000),
    allDay: false,
    category: 'CONCERT',
    size: 'S',
    expectedVisitors: null,
    status: 'CONFIRMED',
    url: null,
    aiAnalysis: null,
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
    source: { id: over.sourceId, name: over.sourceId },
    ...over,
  };
}

function aiServiceWith(rows: FakeRow[], answer: (user: string) => unknown) {
  const updates: Array<{ id: string; size: string; analysis: StoredAiAnalysis }> = [];
  const calls: string[] = [];
  const prisma = {
    eventRadarSource: { findMany: async () => [...new Set(rows.map((r) => r.sourceId))].map((id) => ({ id })) },
    eventRadarEvent: {
      findMany: async () => rows,
      count: async () => updates.length,
      updateMany: async ({ where, data }: { where: { id: string }; data: { size: string; aiAnalysis: StoredAiAnalysis } }) => {
        updates.push({ id: where.id, size: data.size, analysis: data.aiAnalysis });
        return { count: 1 };
      },
    },
  };
  const claude = {
    isConfigured: async () => true,
    json: async (_module: string, opts: { user: string }) => {
      calls.push(opts.user);
      const data = answer(opts.user);
      if (data instanceof Error) throw data;
      return { data, model: 'claude-haiku-5-5' };
    },
  };
  const service = new EventRadarAiService(prisma as never, claude as never);
  return { service, updates, calls };
}

/** Answers every event in the prompt with the given values. */
function answerAll(values: Record<string, unknown>) {
  return (user: string) => ({
    events: user
      .split('\n')
      .filter((l) => l.startsWith('{'))
      .map((l) => ({ id: JSON.parse(l).id, ...values })),
  });
}

test('AI run: one request item per event and series, answer stored on every date with the size', async () => {
  const day = (d: number) => new Date(Date.UTC(2027, 0, d, 19, 0));
  const show = { title: 'Musical Cats', venue: 'Theater National' };
  const rows = [
    // Same concert from two sources: only the row of the stronger source (lower priority number) is assessed.
    fakeRow({ id: 'a1', sourceId: 'guidle-bern', title: 'Konzert Patent Ochsner', startsAt: day(5) }),
    fakeRow({ id: 'a2', sourceId: 'kursaal-bern', title: 'Konzert Patent Ochsner', startsAt: day(5) }),
    // Three dates of one show: one item, three stored rows.
    fakeRow({ id: 's1', sourceId: 'guidle-bern', ...show, startsAt: day(10) }),
    fakeRow({ id: 's2', sourceId: 'guidle-bern', ...show, startsAt: day(11) }),
    fakeRow({ id: 's3', sourceId: 'guidle-bern', ...show, startsAt: day(12) }),
  ];
  const { service, updates, calls } = aiServiceWith(
    rows,
    answerAll({ visitorsLow: 1000, visitorsHigh: 1600, confidence: 'high', audience: 'regional', hotelImpact: 'low', reason: 'Mittlerer Saal.' }),
  );
  const run = await service.run('manual');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].split('\n').filter((l) => l.startsWith('{')).length, 2);
  assert.match(calls[0], /3 Termine bis/);
  assert.deepEqual(updates.map((u) => u.id).sort(), ['a2', 's1', 's2', 's3']);
  assert.ok(updates.every((u) => u.size === 'M'));
  assert.equal(updates.find((u) => u.id === 's2')!.analysis.fingerprint, aiFingerprint(rows[3] as never));
  assert.equal(run!.analysed, 4);
  assert.equal(run!.failed, 0);
  assert.equal(run!.pending, 0);
});

test('AI run: a new date of an assessed series is copied without asking Claude', async () => {
  const show = { title: 'Musical Cats', venue: 'Theater National' };
  const known = fakeRow({ id: 's1', sourceId: 'guidle-bern', ...show, startsAt: new Date(Date.UTC(2027, 0, 10, 19)) });
  known.aiAnalysis = { ...estimate({ visitorsLow: 900, visitorsHigh: 1100 }), fingerprint: aiFingerprint(known as never) };
  const added = fakeRow({ id: 's2', sourceId: 'guidle-bern', ...show, startsAt: new Date(Date.UTC(2027, 0, 11, 19)) });
  const { service, updates, calls } = aiServiceWith([known, added], () => {
    throw new Error('must not be called');
  });
  const run = await service.run('scan');
  assert.equal(calls.length, 0);
  assert.deepEqual(updates.map((u) => u.id), ['s2']);
  assert.equal(updates[0].analysis.visitorsLow, 900);
  assert.equal(run!.analysed, 1);
});

test('AI run: a rejected key stops the run and is reported', async () => {
  const rows = Array.from({ length: 45 }, (_, i) =>
    fakeRow({ id: `r${i}`, sourceId: 'guidle-bern', title: `Konzert Nummer ${i}`, startsAt: new Date(Date.UTC(2027, 0, 1 + i, 19)) }),
  );
  const { service, updates, calls } = aiServiceWith(rows, () => new AiError('auth', 'Der Claude-Key wurde abgelehnt.'));
  const run = await service.run('scan');
  assert.equal(calls.length, 1);
  assert.equal(updates.length, 0);
  assert.equal(run!.failed, 20);
  assert.equal(run!.pending, 25);
  assert.equal(run!.error, 'Der Claude-Key wurde abgelehnt.');
});

test('AI run does nothing without a key', async () => {
  const { service, calls } = aiServiceWith([fakeRow({ id: 'x', sourceId: 'guidle-bern', title: 'Konzert', startsAt: new Date(Date.UTC(2027, 0, 1, 19)) })], () => ({ events: [] }));
  (service as unknown as { claude: { isConfigured: () => Promise<boolean> } }).claude.isConfigured = async () => false;
  assert.equal(await service.run('scan'), null);
  assert.equal(calls.length, 0);
});
