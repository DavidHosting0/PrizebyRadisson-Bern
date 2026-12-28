import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyMorningBriefEdits,
  formatMorningBriefDate,
  formatOccupancyPercent,
  hasMorningBriefEdits,
  morningBriefHtml,
  morningBriefHighlightRows,
  morningBriefLineDrafts,
  morningBriefPlainText,
  morningBriefSectionDrafts,
  normalizeMorningBriefTime,
  type MorningBrief,
} from '@housekeeping/shared';
import {
  houseStatusStatisticsBatchPath,
  parseHouseStatusHighlights,
  parseHouseStatusStatistics,
} from '../emma/emma-house-status-fetch';
import {
  buildMorningBriefSections,
  hotelMidnightUtc,
  receptionShiftLabel,
  teamForPerson,
  type MorningBriefPerson,
  type MorningBriefShiftInput,
} from './morning-brief';

const TODAY = '2026-12-12';
const odataDate = (iso: string) => `/Date(${Date.parse(`${iso}T00:00:00.000Z`)})/`;

/** Shape and numbers of the dashboard's StatisticsSet answer (housestatusdashboard.har). */
function statistics(opts: { withChart?: boolean } = {}) {
  const top = (iso: string, itemId: string, value: number) => ({
    ItemId: itemId,
    ParentId: '',
    Value: value,
    Date: odataDate(iso),
  });
  return {
    OccupancyStatisticsSet: {
      results: [
        top(TODAY, 'S001', 66),
        { ItemId: 'S001', ParentId: 'S001', Value: 60, Date: odataDate(TODAY) },
        top(TODAY, 'S002', 83),
        top(TODAY, 'S005', 105),
        { ItemId: 'S004', ParentId: 'S002', Value: 0, Date: odataDate(TODAY) },
        { ItemId: 'S007', ParentId: 'S005', Value: 16, Date: odataDate(TODAY) },
        top('2026-12-13', 'S002', 48),
        { ItemId: 'S004', ParentId: 'S002', Value: 15, Date: odataDate('2026-12-16') },
        { ItemId: 'S004', ParentId: 'S002', Value: 39, Date: odataDate('2026-12-17') },
        { ItemId: 'S004', ParentId: 'S002', Value: 12, Date: odataDate('2026-12-19') },
        { ItemId: 'S009', ParentId: 'S009', Value: 95, Date: odataDate(TODAY) },
        top(TODAY, 'S009', 119),
        top('2026-12-13', 'S005', 96),
        top('2026-12-13', 'S009', 71),
      ],
    },
    BarChartSet: {
      results:
        opts.withChart === false
          ? []
          : [
              { Date: odataDate(TODAY), OccupancyRate: '0.6432' },
              { Date: odataDate('2026-12-13'), OccupancyRate: '0.3838' },
            ],
    },
  };
}

describe('EMMA House Status Dashboard', () => {
  it('sends the same statistics request as the dashboard', () => {
    assert.equal(
      houseStatusStatisticsBatchPath('CHBRNPR', '100', TODAY),
      "StatisticsSet(HotelId='CHBRNPR',Mode='01',DateFrom=datetime'2026-12-12T11%3A00%3A00')" +
        '?sap-client=100&$expand=BarChartSet%2COccupancyStatisticsSet' +
        '&$filter=DateFrom%20eq%20datetime%272026-12-12T11%3a00%3a00%27%20and%20DateTo%20eq%20datetime%272026-12-18T11%3a00%3a00%27',
    );
  });

  it("reads today's figures with the chart occupancy", () => {
    assert.deepEqual(parseHouseStatusStatistics(statistics(), TODAY), {
      arrivals: 83,
      departures: 105,
      stayovers: 36,
      departuresTomorrow: 96,
      occupiedRooms: 119,
      occupancyPercent: 64.32,
    });
  });

  it('computes the chart value from availability when the chart is missing', () => {
    const figures = parseHouseStatusStatistics(statistics({ withChart: false }), TODAY);
    assert.equal(figures?.occupancyPercent, 64.32);
  });

  it('gives no figures for a day the dashboard does not cover', () => {
    assert.equal(parseHouseStatusStatistics(statistics(), '2026-12-20'), null);
  });
});

const person = (name: string, titlePrefix: string | null, extra: Partial<MorningBriefPerson> = {}) => ({
  id: name,
  name,
  titlePrefix,
  role: 'HOUSEKEEPER',
  roleNames: [],
  ...extra,
});

describe('morning brief teams', () => {
  it('takes the team from the website role', () => {
    assert.equal(teamForPerson(person('Elias Muster', 'RECEPTION')), 'RECEPTION');
    assert.equal(teamForPerson(person('Laura Muster', 'KITCHEN')), 'KITCHEN');
    assert.equal(teamForPerson(person('Everton Muster', 'CLEANER')), 'HOUSEKEEPING');
    assert.equal(teamForPerson(person('Hana Muster', 'HTC')), 'HOUSEKEEPING');
    assert.equal(teamForPerson(person('Luca Muster', 'TECHNICIAN')), 'TECHNIK');
  });

  it('puts Andrea Pala at the Rooftopbar despite the Kitchen role', () => {
    assert.equal(teamForPerson(person('Andrea Pala', 'KITCHEN', { role: 'KITCHEN' })), 'BAR');
    assert.equal(teamForPerson(person('  andrea   PALA ', 'KITCHEN')), 'BAR');
    assert.equal(teamForPerson(person('Andrea Muster', 'KITCHEN')), 'KITCHEN');
  });

  it('always lists Martin and Yevhen as Duty', () => {
    assert.equal(teamForPerson(person('Martin Muster', 'RECEPTION')), 'DUTY');
    assert.equal(teamForPerson(person('Yevhen Muster', 'RECEPTION', { roleNames: ['Bar'] })), 'DUTY');
    assert.equal(teamForPerson(person(' MARTIN ', 'ADMIN', { role: 'ADMIN' })), 'DUTY');
    assert.equal(teamForPerson(person('Martina Muster', 'RECEPTION')), 'RECEPTION');
    assert.equal(teamForPerson(person('Elias Martin', 'KITCHEN')), 'KITCHEN');
  });

  it('uses role badges for admins and a Bar role for anyone', () => {
    assert.equal(
      teamForPerson(person('Admin Muster', 'ADMIN', { role: 'ADMIN', roleNames: ['Reception — Full'] })),
      'RECEPTION',
    );
    assert.equal(teamForPerson(person('Admin Muster', 'ADMIN', { role: 'ADMIN' })), 'OTHER');
    assert.equal(teamForPerson(person('Bar Muster', 'KITCHEN', { roleNames: ['Bar'] })), 'BAR');
  });

  it('splits reception shifts by start hour', () => {
    assert.equal(receptionShiftLabel(7), 'Früh');
    assert.equal(receptionShiftLabel(14), 'Spät');
    assert.equal(receptionShiftLabel(19), 'Spät');
    assert.equal(receptionShiftLabel(22), 'Nacht');
  });
});

/** Local Zurich time on TODAY (winter, UTC+1). */
const at = (hhmm: string, plusDays = 0) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2026, 11, 12 + plusDays, h - 1, m));
};
const shift = (
  p: MorningBriefPerson,
  start: string,
  end: string,
  label: string | null = null,
): MorningBriefShiftInput => {
  const endsNextDay = end <= start;
  return { person: p, startsAt: at(start), endsAt: at(end, endsNextDay ? 1 : 0), label };
};

describe('morning brief roster', () => {
  it('groups the day like the hand-written post', () => {
    const sections = buildMorningBriefSections([
      shift(person('Martin Muster', 'RECEPTION'), '14:00', '23:00'),
      shift(person('Maria Muster', 'RECEPTION'), '07:00', '16:00'),
      shift(person('Elias Muster', 'RECEPTION'), '07:00', '16:00'),
      shift(person('Sarah Muster', 'RECEPTION'), '14:30', '23:30'),
      shift(person('Yevhen Muster', 'RECEPTION'), '22:00', '07:00'),
      shift(person('Julian Muster', 'RECEPTION'), '22:00', '07:00'),
      shift(person('Laura Muster', 'KITCHEN'), '05:00', '14:00'),
      shift(person('Ricardo Muster', 'KITCHEN'), '05:00', '14:00'),
      shift(person('Everton Muster', 'CLEANER'), '08:00', '17:00'),
      shift(person('Marcelo Muster', 'HOUSEKEEPING_SUPERVISOR'), '08:00', '17:00'),
      shift(person('Andrea Pala', 'KITCHEN'), '14:15', '23:15'),
    ]);
    assert.deepEqual(sections, [
      {
        key: 'RECEPTION',
        title: 'Rezeption',
        rows: [
          { label: 'Duty', start: '14:00', end: '23:00', names: ['Martin'] },
          { label: 'Duty', start: '22:00', end: '07:00', names: ['Yevhen'] },
          { label: 'Früh', start: '07:00', end: '16:00', names: ['Elias', 'Maria'] },
          { label: 'Spät', start: '14:30', end: '23:30', names: ['Sarah'] },
          { label: 'Nacht', start: '22:00', end: '07:00', names: ['Julian'] },
        ],
      },
      {
        key: 'TEAMS',
        title: 'Weitere Teams',
        rows: [
          { label: 'Küche', start: '05:00', end: '14:00', names: ['Laura', 'Ricardo'] },
          { label: 'Housekeeping', start: '08:00', end: '17:00', names: ['Everton', 'Marcelo'] },
          { label: 'Rooftopbar', start: '14:15', end: '23:15', names: ['Andrea'] },
        ],
      },
    ]);
  });

  it('adds the last initial when a first name appears twice', () => {
    const [reception] = buildMorningBriefSections([
      shift(person('Maria Keller', 'RECEPTION'), '07:00', '16:00'),
      shift(person('Maria Steiner', 'RECEPTION'), '07:00', '16:00'),
    ]);
    assert.deepEqual(reception.rows[0].names, ['Maria K.', 'Maria S.']);
  });

  it('skips absences and duplicate entries', () => {
    const elias = person('Elias Muster', 'RECEPTION');
    const [reception] = buildMorningBriefSections([
      shift(elias, '07:00', '16:00'),
      shift(elias, '07:00', '16:00'),
      shift(person('Maria Muster', 'RECEPTION'), '07:00', '16:00', 'Ferien'),
    ]);
    assert.deepEqual(reception.rows, [
      { label: 'Früh', start: '07:00', end: '16:00', names: ['Elias'] },
    ]);
  });

  it('finds local midnight in winter and summer', () => {
    assert.equal(hotelMidnightUtc('2026-12-12', 'Europe/Zurich').toISOString(), '2026-12-11T23:00:00.000Z');
    assert.equal(hotelMidnightUtc('2026-07-01', 'Europe/Zurich').toISOString(), '2026-06-30T22:00:00.000Z');
  });
});

describe('morning brief text', () => {
  const brief: MorningBrief = {
    dateIso: TODAY,
    generatedAt: '2026-12-12T06:12:00.000Z',
    figures: {
      arrivals: 83,
      departures: 105,
      stayovers: 36,
      departuresTomorrow: 96,
      occupiedRooms: 119,
      occupancyPercent: 64.32,
    },
    highlights: null,
    figuresAt: '2026-12-12T06:12:00.000Z',
    figuresError: null,
    sections: [
      {
        key: 'RECEPTION',
        title: 'Rezeption',
        rows: [{ label: 'Früh', start: '07:00', end: '16:00', names: ['Elias', 'Maria'] }],
      },
      { key: 'TEAMS', title: 'Weitere Teams', rows: [] },
    ],
  };

  it('formats date and occupancy in Swiss German', () => {
    assert.equal(formatMorningBriefDate(TODAY), 'Samstag, 12. Dezember 2026');
    assert.equal(formatOccupancyPercent(64.32), '64,32 %');
    assert.equal(formatOccupancyPercent(79.5), '79,50 %');
  });

  it('builds the plain text and leaves out empty sections', () => {
    assert.equal(
      morningBriefPlainText(brief),
      [
        'Guten Morgen',
        'Samstag, 12. Dezember 2026',
        '',
        'Anreisen: 83',
        'Abreisen: 105',
        'Bleiber: 36',
        'Abreisen morgen: 96',
        'Belegung: 64,32 % (119 Zimmer)',
        '',
        'Rezeption',
        'Früh 07:00–16:00: Elias, Maria',
      ].join('\n'),
    );
  });

  it('shows dashes when EMMA figures are missing', () => {
    const text = morningBriefPlainText({ ...brief, figures: null });
    assert.match(text, /Anreisen: –/);
    assert.match(text, /Belegung: –/);
  });

  it('escapes names in the clipboard table', () => {
    const html = morningBriefHtml({
      ...brief,
      sections: [
        {
          key: 'RECEPTION',
          title: 'Rezeption',
          rows: [{ label: 'Früh', start: '07:00', end: '16:00', names: ['<b>X</b>'] }],
        },
      ],
    });
    assert.ok(html.includes('&lt;b&gt;X&lt;/b&gt;'));
    assert.ok(!html.includes('<b>X</b>'));
    assert.ok(html.includes('64,32 %'));
  });
});

describe('morning brief changed by hand', () => {
  const brief: MorningBrief = {
    dateIso: TODAY,
    generatedAt: '2026-12-12T06:12:00.000Z',
    figures: {
      arrivals: 83,
      departures: 105,
      stayovers: 36,
      departuresTomorrow: 96,
      occupiedRooms: 119,
      occupancyPercent: 64.32,
    },
    highlights: {
      vipArrivals: [],
      groupsToday: { arrivals: 0, departures: 0 },
      upcomingGroupArrivals: [],
      freeRoomsTonight: 66,
      tomorrow: null,
      earlyCheckIns: null,
      lateCheckOuts: null,
      remark: null,
    },
    figuresAt: null,
    figuresError: null,
    sections: [
      {
        key: 'RECEPTION',
        title: 'Rezeption',
        rows: [{ label: 'Früh', start: '07:00', end: '16:00', names: ['Elias', 'Maria'] }],
      },
      { key: 'TEAMS', title: 'Weitere Teams', rows: [] },
    ],
  };

  it('shows the same card without changes', () => {
    assert.equal(hasMorningBriefEdits({}), false);
    assert.equal(hasMorningBriefEdits({ figures: {} }), false);
    assert.equal(morningBriefPlainText(applyMorningBriefEdits(brief, {})), morningBriefPlainText(brief));
    const untouched = { sections: morningBriefSectionDrafts(brief), highlights: morningBriefLineDrafts(brief) };
    assert.equal(hasMorningBriefEdits(untouched), true);
    assert.equal(morningBriefPlainText(applyMorningBriefEdits(brief, untouched)), morningBriefPlainText(brief));
  });

  it('takes over people, times, lines and figures', () => {
    const sections = morningBriefSectionDrafts(brief);
    sections[0].rows[0] = { ...sections[0].rows[0], start: '06:30', names: 'Elias, David ,, ' };
    sections[0].rows.push({ id: 'new', label: 'Nacht', start: '22:00', end: '', names: 'Julian' });
    sections[0].rows.push({ id: 'empty', label: ' ', start: '', end: '', names: '' });
    sections[1].rows.push({ id: 'bar', label: 'Rooftopbar', start: '', end: '', names: 'Andrea' });
    const card = applyMorningBriefEdits(brief, {
      sections,
      highlights: [
        { id: 'a', label: 'Hinweis', value: 'Feueralarm-Test 10:00' },
        { id: 'b', label: '', value: ' ' },
      ],
      figures: { arrivals: '84', occupancyPercent: '65,1 %', departures: '' },
    });
    const text = morningBriefPlainText(card);
    assert.match(text, /Anreisen: 84\nAbreisen: –\nBleiber: 36\n/);
    assert.match(text, /Belegung: 65,10 % \(119 Zimmer\)/);
    assert.ok(
      text.endsWith(
        [
          'Heute wichtig',
          'Hinweis: Feueralarm-Test 10:00',
          '',
          'Rezeption',
          'Früh 06:30–16:00: Elias, David',
          'Nacht ab 22:00: Julian',
          '',
          'Weitere Teams',
          'Rooftopbar: Andrea',
        ].join('\n'),
      ),
      text,
    );
    assert.ok(morningBriefHtml(card).includes('Elias, David'));
  });

  it('reads times however they are typed', () => {
    for (const [typed, time] of [
      ['7', '07:00'],
      ['22', '22:00'],
      ['730', '07:30'],
      ['1430', '14:30'],
      ['7.30', '07:30'],
      [' 6:45 ', '06:45'],
      ['', ''],
      ['2560', '2560'],
      ['offen', 'offen'],
    ]) {
      assert.equal(normalizeMorningBriefTime(typed), time);
    }
  });

  it('lets the figures be typed when EMMA does not answer', () => {
    const card = applyMorningBriefEdits(
      { ...brief, figures: null, highlights: null },
      { figures: { arrivals: '12', occupiedRooms: '80' } },
    );
    const text = morningBriefPlainText(card);
    assert.match(text, /Anreisen: 12\nAbreisen: –/);
    assert.match(text, /Belegung: – \(80 Zimmer\)/);
  });
});

describe('morning brief highlights', () => {
  const vip = {
    VIPArrivalsSet: {
      results: [
        { ReservationId: '1001', VipDesc: 'R3 VIP', Room: '0405', ArrivalDate: odataDate(TODAY) },
        { ReservationId: '1002', VipDesc: 'R3 VIP', Room: '0312', ArrivalDate: odataDate(TODAY) },
        { ReservationId: '1002', VipDesc: 'R3 VIP', Room: '0312', ArrivalDate: odataDate(TODAY) },
        { ReservationId: '1003', VipDesc: 'R2 Premium', Room: '', ArrivalDate: odataDate(TODAY) },
        { ReservationId: '1004', VipDesc: 'R1 Club', Room: '0101', ArrivalDate: odataDate(TODAY) },
        { ReservationId: '1005', VipDesc: 'R3 VIP', Room: '0501', ArrivalDate: odataDate('2026-12-13') },
      ],
    },
  };
  const checkInOut = {
    CheckInOutAllSet: {
      CheckInOutAllCISet: { results: [{ Id: 'H002', Value: 2 }, { Id: 'H003', Value: 83 }] },
      CheckInOutAllCOSet: { results: [{ Id: 'H006', Value: 0 }] },
    },
  };

  it('reads VIP, groups, free rooms, tomorrow and check-in tiles', () => {
    const h = parseHouseStatusHighlights(
      { statistics: statistics(), vip, remarks: { Remark: '  Feueralarm-Test 10:00  ' }, checkInOut },
      TODAY,
    );
    assert.deepEqual(h, {
      vipArrivals: [
        { label: 'R3 VIP', room: '405' },
        { label: 'R3 VIP', room: '312' },
        { label: 'R2 Premium', room: null },
      ],
      groupsToday: { arrivals: 0, departures: 16 },
      upcomingGroupArrivals: [
        { dateIso: '2026-12-16', arrivals: 15 },
        { dateIso: '2026-12-17', arrivals: 39 },
      ],
      freeRoomsTonight: 66,
      tomorrow: { arrivals: 48, occupancyPercent: 38.38 },
      earlyCheckIns: 2,
      lateCheckOuts: 0,
      remark: 'Feueralarm-Test 10:00',
    });
  });

  it('keeps the statistics lines when the other dashboard parts fail', () => {
    const h = parseHouseStatusHighlights(
      { statistics: statistics(), vip: null, remarks: null, checkInOut: null },
      TODAY,
    );
    assert.equal(h.vipArrivals, null);
    assert.equal(h.earlyCheckIns, null);
    assert.equal(h.remark, null);
    assert.deepEqual(
      morningBriefHighlightRows(h).map((r) => r.label),
      ['Gruppen', 'Freie Zimmer', 'Morgen'],
    );
  });

  it('writes the lines for the card', () => {
    const h = parseHouseStatusHighlights(
      { statistics: statistics(), vip, remarks: { Remark: 'Feueralarm-Test 10:00' }, checkInOut },
      TODAY,
    );
    assert.deepEqual(morningBriefHighlightRows(h), [
      { label: 'VIP-Anreisen', value: 'R3 VIP: 312, 405 · R2 Premium: ohne Zimmer' },
      { label: 'Gruppen', value: 'heute 16 Abreisen · Mi 16.12.: 15 Anreisen · Do 17.12.: 39 Anreisen' },
      { label: 'Freie Zimmer', value: '66 heute Nacht' },
      { label: 'Morgen', value: '48 Anreisen · 38,38 % Belegung' },
      { label: 'Early Check-in', value: '2' },
      { label: 'Hinweis', value: 'Feueralarm-Test 10:00' },
    ]);
  });

  it('says "keine" and flags overbooking', () => {
    const rows = morningBriefHighlightRows({
      vipArrivals: [],
      groupsToday: { arrivals: 0, departures: 0 },
      upcomingGroupArrivals: [],
      freeRoomsTonight: -3,
      tomorrow: null,
      earlyCheckIns: 0,
      lateCheckOuts: 1,
      remark: '   ',
    });
    assert.deepEqual(rows, [
      { label: 'VIP-Anreisen', value: 'keine' },
      { label: 'Gruppen', value: 'keine' },
      { label: 'Freie Zimmer', value: 'keine, überbucht um 3' },
      { label: 'Late Check-out', value: '1' },
    ]);
  });

  it('puts "Heute wichtig" between the figures and the roster in the text', () => {
    const text = morningBriefPlainText({
      dateIso: TODAY,
      generatedAt: '2026-12-12T06:12:00.000Z',
      figures: parseHouseStatusStatistics(statistics(), TODAY),
      highlights: parseHouseStatusHighlights(
        { statistics: statistics(), vip: null, remarks: null, checkInOut: null },
        TODAY,
      ),
      figuresAt: null,
      figuresError: null,
      sections: [
        {
          key: 'RECEPTION',
          title: 'Rezeption',
          rows: [{ label: 'Früh', start: '07:00', end: '16:00', names: ['Elias'] }],
        },
      ],
    });
    assert.match(
      text,
      /Belegung: 64,32 % \(119 Zimmer\)\n\nHeute wichtig\nGruppen: heute 16 Abreisen[^\n]*\nFreie Zimmer: 66 heute Nacht\nMorgen: 48 Anreisen · 38,38 % Belegung\n\nRezeption\n/,
    );
  });
});
