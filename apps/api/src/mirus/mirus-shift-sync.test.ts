import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { MirusService } from './mirus.service';
import { mirusLoginAccountId, scrapeShiftsInBrowser, type MirusSelfPerson } from './mirus-shift-sync';
import type { MirusShift } from './mirus-shift.types';

const DAY = '2026-08-04';
const SELF: MirusSelfPerson = {
  externalUserId: mirusLoginAccountId('Login.Person@example.com '),
  displayName: 'Lea Person',
  aliases: ['b78a7f90-0000-4000-8000-000000000000', 'login.person@example.com'],
};

/** Page structure as recorded from Mirus NEO in August 2026; people are invented. */
const OWN_WORK = `
  <div class="card-text small">
    <div class="row mb-1"><div class="col-4">Arbeitszeit</div> <div class="col-8">07:00 - 16:00</div></div>
    <div class="row mb-1"><div class="col-4">Pause</div> <div class="col-8">12:00 - 13:00</div></div>
  </div>`;
const OWN_ABSENT = `
  <div class="card-text small">
    <div class="row mb-1"><div class="col-4">Absenztyp</div> <div class="col-8">Ganzer Tag | Frei</div></div>
  </div>`;
const compactPage = (own: string, badge: string) => `
  <div class="card card-default shadow p-2 mb-5">
    <div class="card-title"><h5>prizeotel Bern-City</h5></div>
    <div class="card-subtitle"><span>Dienstag, 4. August 2026</span></div>
    <div class="row mb-2">
      <div class="col-6"><div class="mud-avatar">LP</div></div>
      <div class="col-6"><span class="badge rounded-pill"><i class="fa fa-circle"></i>${badge}</span></div>
    </div>
    ${own}
    <div class="card p-4 card-default shadow mt-3 small">
      <div class="card-text bg-lightgrey pointer">prize Schweiz GmbH</div>
      <div class="team-color-container"><div class="mud-avatar">EM</div></div>
    </div>
  </div>`;
const NOTE_LINE = (note: string) => `<div class="row mb-1"><div class="col-12 small fg-grey">${note}</div></div>`;
/** As recorded on 30 December 2026; the note line is only there when the shift has a note. */
const teamRow = (name: string, time: string, badge: string, note = '') => `
  <div class="row mb-3 ">
    <div class="col-auto"><div class="mud-avatar">XX</div></div>
    <div class="col">
      <div class="row mb-2 align-items-center">
        <div class="col-6 text-start small fw-bold">${name}</div>
        <div class="col-6 text-end"><span class="badge rounded-pill pointer">${badge} <i class="fa-solid fa-message"></i></span></div>
      </div>
      <div class="small">${note && NOTE_LINE(note)}
        <div class="row mb-1"><div class="col-6 ellipsis">Arbeitszeit</div> <div class="col-6 text-end">${time}</div></div>
        <div class="row mb-1"><div class="col-6 ellipsis">Pause</div> <div class="col-6 text-end">12:00 - 12:36</div></div>
      </div>
    </div>
  </div>`;
const TEAM_PAGE = `
  <div class="card card-default shadow p-2"><h6>Anwesend</h6>
    ${teamRow('Elias Muster', '06:30 - 15:00', 'F1')}
    ${teamRow('Nora Muster', '22:00 - 07:00', 'N')}
  </div>`;

/** Playwright's own browser, or the one named in MIRUS_TEST_CHROMIUM. */
async function launch(): Promise<Browser | null> {
  try {
    return await chromium.launch({ executablePath: process.env.MIRUS_TEST_CHROMIUM || undefined });
  } catch {
    return null;
  }
}

describe('reading the Mirus day page', () => {
  let browser: Browser | null = null;
  let page: Page;

  before(async () => {
    browser = await launch();
    if (browser) page = await browser.newPage({ timezoneId: 'Europe/Zurich' });
  });
  after(async () => browser?.close());

  const read = async (html: string, scope: 'own' | 'team' | 'all') => {
    await page.setContent(html);
    const rows = await page.evaluate(scrapeShiftsInBrowser, { dateStr: DAY, selfPerson: SELF, scope });
    return rows.map((r) => [r.externalUserId, r.startsAt, r.endsAt, r.label]);
  };
  const OWN_SHIFT = [SELF.externalUserId, '2026-08-04T05:00:00.000Z', '2026-08-04T14:00:00.000Z', 'F1'];
  const TEAM_SHIFTS = [
    ['elias muster', '2026-08-04T04:30:00.000Z', '2026-08-04T13:00:00.000Z', 'F1'],
    ['nora muster', '2026-08-04T20:00:00.000Z', '2026-08-05T05:00:00.000Z', 'N'],
  ];

  it('reads the login account from the compact page', async (t) => {
    if (!browser) return t.skip('no browser installed');
    assert.deepEqual(await read(compactPage(OWN_WORK, 'F1'), 'own'), [OWN_SHIFT]);
  });

  it('still finds the own shift when Mirus renames the card classes', async (t) => {
    if (!browser) return t.skip('no browser installed');
    const html = compactPage(OWN_WORK, 'F1').replace('shadow p-2 mb-5', 'other').replace('card-text small', 'other');
    assert.deepEqual(await read(html, 'own'), [OWN_SHIFT]);
  });

  it('reads nothing on a day off', async (t) => {
    if (!browser) return t.skip('no browser installed');
    assert.deepEqual(await read(compactPage(OWN_ABSENT, 'Absenz'), 'own'), []);
  });

  it('never gives a colleague’s time to the login account', async (t) => {
    if (!browser) return t.skip('no browser installed');
    assert.deepEqual(await read(TEAM_PAGE, 'own'), []);
    assert.deepEqual(await read(TEAM_PAGE, 'all'), TEAM_SHIFTS);
  });

  it('reads the note of a shift, in the team list and on the own card', async (t) => {
    if (!browser) return t.skip('no browser installed');
    const notes = async (html: string, scope: 'own' | 'team') => {
      await page.setContent(html);
      const rows = await page.evaluate(scrapeShiftsInBrowser, { dateStr: DAY, selfPerson: SELF, scope });
      return rows.map((r) => [r.displayName, r.label, r.note]);
    };
    const team = `<div class="card card-default shadow p-2"><h6>Anwesend</h6>
      ${teamRow('Elias Muster', '08:00 - 17:00', 'B', '12-21 Uhr')}
      ${teamRow('Sina Muster', '11:00 - 20:00', 'T1', 'lost&amp;found/Puzzle \n bis 18 Uhr')}
      ${teamRow('Nora Muster', '22:00 - 07:00', 'N2')}
    </div>`;
    assert.deepEqual(await notes(team, 'team'), [
      ['Elias Muster', 'B', '12-21 Uhr'],
      ['Sina Muster', 'T1', 'lost&found/Puzzle bis 18 Uhr'],
      ['Nora Muster', 'N2', null],
    ]);
    const own = OWN_WORK.replace('<div class="card-text small">', `<div class="card-text small">${NOTE_LINE('13-22 Uhr')}`);
    assert.deepEqual(await notes(compactPage(own, 'S3'), 'own'), [[SELF.displayName, 'S3', '13-22 Uhr']]);
    assert.deepEqual(await notes(compactPage(OWN_WORK, 'S3'), 'own'), [[SELF.displayName, 'S3', null]]);
  });

  it('does not turn the hotel name into a person when only the own card is shown', async (t) => {
    if (!browser) return t.skip('no browser installed');
    assert.deepEqual(await read(compactPage(OWN_WORK, 'F1'), 'team'), []);
  });
});

type MapRow = {
  id: string;
  favurUserId: string;
  favurDisplayName: string | null;
  userId: string | null;
  lastSeenAt: Date;
};

/** Just enough of Prisma for the employee map and the shift rows. */
function fakeService(rows: MapRow[]) {
  const map = [...rows];
  const shifts: { userId: string; startsAt: Date; note?: string | null }[] = [];
  const favurUserMap = {
    findMany: async ({ where }: { where?: { userId?: { not: null }; favurUserId?: { in: string[] } } } = {}) =>
      map
        .filter((r) => !where?.userId || r.userId != null)
        .filter((r) => !where?.favurUserId || where.favurUserId.in.includes(r.favurUserId)),
    upsert: async ({ where, create }: { where: { favurUserId: string }; create: Partial<MapRow> }) => {
      const row = map.find((r) => r.favurUserId === where.favurUserId);
      if (row) row.favurDisplayName = create.favurDisplayName ?? null;
      else {
        map.push({
          id: `new-${map.length}`,
          favurUserId: where.favurUserId,
          favurDisplayName: create.favurDisplayName ?? null,
          userId: null,
          lastSeenAt: new Date(),
        });
      }
    },
    update: async ({ where, data }: { where: { favurUserId: string }; data: { userId: string } }) => {
      map.find((r) => r.favurUserId === where.favurUserId)!.userId = data.userId;
    },
    updateMany: async ({ where, data }: { where: { favurUserId: string }; data: { userId: string } }) => {
      for (const r of map) if (r.favurUserId === where.favurUserId && r.userId == null) r.userId = data.userId;
    },
    deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
      for (const id of where.id.in) map.splice(map.findIndex((r) => r.id === id), 1);
    },
  };
  const shift = {
    count: async () => shifts.length,
    deleteMany: async () => void (shifts.length = 0),
    createMany: async ({ data }: { data: typeof shifts }) => void shifts.push(...data),
  };
  const prisma = { favurUserMap, shift, $transaction: async (fn: (tx: unknown) => unknown) => fn({ shift }) };
  const service = new MirusService(prisma as never, {} as never, {} as never);
  const persist = (list: MirusShift[], self: MirusSelfPerson | null) =>
    service['persistShifts'](list, new Date(`${DAY}T00:00:00Z`), new Date('2026-08-05T00:00:00Z'), self);
  return { map, shifts, persist };
}

const mapRow = (favurUserId: string, favurDisplayName: string, userId: string | null): MapRow => ({
  id: `row-${favurUserId}`,
  favurUserId,
  favurDisplayName,
  userId,
  lastSeenAt: new Date(),
});
const shiftOf = (externalUserId: string, displayName: string): MirusShift => ({
  externalUserId,
  displayName,
  startsAt: new Date(`${DAY}T05:00:00Z`),
  endsAt: new Date(`${DAY}T14:00:00Z`),
  sourceId: `${externalUserId}-x`,
});

describe('saving the login account’s shifts', () => {
  it('keeps a mapping made under the old id and lists the account once', async () => {
    const s = fakeService([mapRow('login.person@example.com', 'Nachname E-Mail', 'user-lea')]);
    const result = await s.persist([shiftOf(SELF.externalUserId, SELF.displayName)], SELF);
    assert.deepEqual(result.own, { linked: true, shifts: 1 });
    assert.deepEqual(s.shifts.map((x) => x.userId), ['user-lea']);
    assert.deepEqual(s.map.map((r) => [r.favurUserId, r.userId]), [[SELF.externalUserId, 'user-lea']]);
  });

  it('stores the note with the shift', async () => {
    const s = fakeService([mapRow('elias muster', 'Elias Muster', 'user-elias')]);
    await s.persist([{ ...shiftOf('elias muster', 'Elias Muster'), note: '12-21 Uhr' }], null);
    assert.deepEqual(s.shifts.map((x) => [x.userId, x.note]), [['user-elias', '12-21 Uhr']]);
  });

  it('says so when the account is not linked yet', async () => {
    const s = fakeService([mapRow('elias muster', 'Elias Muster', 'user-elias')]);
    const result = await s.persist(
      [shiftOf(SELF.externalUserId, SELF.displayName), shiftOf('elias muster', 'Elias Muster')],
      SELF,
    );
    assert.deepEqual(result.own, { linked: false, shifts: 1 });
    assert.deepEqual(s.shifts.map((x) => x.userId), ['user-elias']);
  });

  it('saves one shift when the same person is also in the team list', async () => {
    const s = fakeService([
      mapRow(SELF.externalUserId, SELF.displayName, 'user-lea'),
      mapRow(SELF.aliases[0], 'Lea Person', 'user-lea'),
    ]);
    await s.persist(
      [shiftOf(SELF.externalUserId, SELF.displayName), shiftOf(SELF.aliases[0], 'Lea Person')],
      SELF,
    );
    assert.equal(s.shifts.length, 1);
    assert.equal(s.map.length, 2);
  });

  it('keeps an account with a numeric user name in the list', async () => {
    const self = { ...SELF, externalUserId: mirusLoginAccountId('40211'), aliases: ['40211'] };
    const s = fakeService([mapRow(self.externalUserId, 'Lea Person', 'user-lea')]);
    await s.persist([shiftOf(self.externalUserId, 'Lea Person')], self);
    assert.equal(s.shifts.length, 1);
    assert.equal(s.map[0].userId, 'user-lea');
  });
});
