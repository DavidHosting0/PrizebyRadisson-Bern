import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  OPEN_MANUAL_CASE_GRACE_DAYS,
  addDaysToIsoDate,
  isManualCaseResolved,
  isOpenManualCaseStatus,
  itemCheckedAt,
  openManualCaseBusinessDate,
  openManualCaseMinArrivalDate,
  pickOpenManualCases,
  type OpenManualCaseItem,
  type OpenManualCaseReservation,
} from './arrival-check-open-manual';

const TODAY = '2026-12-12';
const at = (iso: string) => new Date(iso);

let seq = 0;
function item(partial: Partial<OpenManualCaseItem> & { reservationId: string }): OpenManualCaseItem {
  seq += 1;
  return {
    id: `item-${String(seq).padStart(3, '0')}`,
    status: 'NEEDS_MANUAL',
    checkedAt: at(`${TODAY}T07:00:00Z`),
    alreadyCompletedAt: null,
    manualResolvedAt: null,
    ...partial,
  };
}

function reservations(
  entries: Record<string, Partial<OpenManualCaseReservation>>,
): Map<string, OpenManualCaseReservation> {
  return new Map(
    Object.entries(entries).map(([id, r]) => [
      id,
      { arrivalDate: TODAY, arrivalCheckCompletedAt: null, ...r },
    ]),
  );
}

function pick(items: OpenManualCaseItem[], res = reservations({}), minArrivalDate = '2026-12-11') {
  return pickOpenManualCases({ items, reservations: res, minArrivalDate });
}

describe('open manual cases: business date and window', () => {
  it('uses the business date of the latest reservation sync', () => {
    assert.equal(openManualCaseBusinessDate({ checkInBusinessDateIso: TODAY }, '2000-01-01'), TODAY);
    assert.equal(
      openManualCaseBusinessDate({ checkInBusinessDateIso: '2026-12-12T00:00:00' }, '2000-01-01'),
      TODAY,
    );
  });

  it('falls back to the given hotel date without a usable sync', () => {
    assert.equal(openManualCaseBusinessDate(null, TODAY), TODAY);
    assert.equal(openManualCaseBusinessDate(undefined, TODAY), TODAY);
    assert.equal(openManualCaseBusinessDate({}, TODAY), TODAY);
    assert.equal(openManualCaseBusinessDate([], TODAY), TODAY);
    assert.equal(openManualCaseBusinessDate({ checkInBusinessDateIso: 'gestern' }, TODAY), TODAY);
    assert.equal(openManualCaseBusinessDate({ checkInBusinessDateIso: 20261212 }, TODAY), TODAY);
  });

  it('keeps arrivals of the business date and the day before', () => {
    assert.equal(OPEN_MANUAL_CASE_GRACE_DAYS, 1);
    assert.equal(openManualCaseMinArrivalDate(TODAY), '2026-12-11');
    assert.equal(openManualCaseMinArrivalDate('2026-12-01'), '2026-11-30');
    assert.equal(openManualCaseMinArrivalDate('2027-01-01'), '2026-12-31');
    assert.equal(openManualCaseMinArrivalDate(TODAY, 0), TODAY);
    assert.equal(addDaysToIsoDate('2028-02-28', 1), '2028-02-29');
  });

  it('drops arrivals before the window, keeps today and yesterday', () => {
    const items = [
      item({ reservationId: 'RES-TODAY' }),
      item({ reservationId: 'RES-YESTERDAY' }),
      item({ reservationId: 'RES-OLD' }),
    ];
    const res = reservations({
      'RES-TODAY': { arrivalDate: TODAY },
      'RES-YESTERDAY': { arrivalDate: '2026-12-11' },
      'RES-OLD': { arrivalDate: '2026-12-10' },
    });
    const ids = pick(items, res).map((i) => i.reservationId).sort();
    assert.deepEqual(ids, ['RES-TODAY', 'RES-YESTERDAY']);
  });

  it('uses the hotel date of the check when the reservation is not stored', () => {
    // 23:30 UTC on the 10th is already the 11th in Bern.
    const late = item({ reservationId: 'RES-GONE-1', checkedAt: at('2026-12-10T23:30:00Z') });
    const older = item({ reservationId: 'RES-GONE-2', checkedAt: at('2026-12-10T20:00:00Z') });
    assert.deepEqual(
      pick([late, older]).map((i) => i.reservationId),
      ['RES-GONE-1'],
    );
  });
});

describe('open manual cases: one entry per reservation', () => {
  it('lists NEEDS_MANUAL and FAILED, nothing else', () => {
    assert.equal(isOpenManualCaseStatus('NEEDS_MANUAL'), true);
    assert.equal(isOpenManualCaseStatus('FAILED'), true);
    for (const s of ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED']) {
      assert.equal(isOpenManualCaseStatus(s), false, s);
    }
    const items = [
      item({ reservationId: 'RES-A', status: 'NEEDS_MANUAL' }),
      item({ reservationId: 'RES-B', status: 'FAILED' }),
      item({ reservationId: 'RES-C', status: 'SKIPPED' }),
      item({ reservationId: 'RES-D', status: 'PENDING' }),
    ];
    assert.deepEqual(pick(items).map((i) => i.reservationId).sort(), ['RES-A', 'RES-B']);
  });

  it('shows only the newest manual check of a reservation', () => {
    const first = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T06:00:00Z`) });
    const second = item({
      reservationId: 'RES-A',
      status: 'FAILED',
      checkedAt: at(`${TODAY}T09:00:00Z`),
    });
    const result = pick([second, first]);
    assert.equal(result.length, 1);
    assert.equal(result[0].id, second.id);
  });

  it('does not bring back an older case when the newest one was clicked away', () => {
    const older = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T06:00:00Z`) });
    const newer = item({
      reservationId: 'RES-A',
      checkedAt: at(`${TODAY}T09:00:00Z`),
      manualResolvedAt: at(`${TODAY}T09:30:00Z`),
    });
    assert.deepEqual(pick([older, newer]), []);
  });

  it('sorts the newest case first', () => {
    const items = [
      item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T06:00:00Z`) }),
      item({ reservationId: 'RES-B', checkedAt: at(`${TODAY}T10:00:00Z`) }),
      item({ reservationId: 'RES-C', checkedAt: at(`${TODAY}T08:00:00Z`) }),
    ];
    assert.deepEqual(
      pick(items).map((i) => i.reservationId),
      ['RES-B', 'RES-C', 'RES-A'],
    );
  });
});

describe('open manual cases: clicked away', () => {
  it('counts a click only for the outcome it was made on', () => {
    const checkedAt = at(`${TODAY}T07:00:00Z`);
    assert.equal(isManualCaseResolved({ manualResolvedAt: null, checkedAt }), false);
    assert.equal(
      isManualCaseResolved({ manualResolvedAt: at(`${TODAY}T07:05:00Z`), checkedAt }),
      true,
    );
    // Checked again after the click (retry) and manual again: open again.
    assert.equal(
      isManualCaseResolved({ manualResolvedAt: at(`${TODAY}T06:55:00Z`), checkedAt }),
      false,
    );
  });

  it('hides a clicked-away case and shows it again after a new manual outcome', () => {
    const done = item({
      reservationId: 'RES-A',
      manualResolvedAt: at(`${TODAY}T07:10:00Z`),
    });
    assert.deepEqual(pick([done]), []);
    const rechecked = { ...done, checkedAt: at(`${TODAY}T11:00:00Z`) };
    assert.deepEqual(pick([rechecked]).map((i) => i.id), [done.id]);
  });
});

describe('open manual cases: completed later', () => {
  it('hides the case when a later run completed the reservation', () => {
    const manual = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T07:00:00Z`) });
    const completed = item({
      reservationId: 'RES-A',
      status: 'COMPLETED',
      checkedAt: at(`${TODAY}T09:00:00Z`),
    });
    assert.deepEqual(pick([manual, completed]), []);
  });

  it('keeps the case when the completion was before it (forced re-run ended manual)', () => {
    const completed = item({
      reservationId: 'RES-A',
      status: 'COMPLETED',
      checkedAt: at(`${TODAY}T06:00:00Z`),
    });
    const manual = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T09:00:00Z`) });
    const res = reservations({ 'RES-A': { arrivalCheckCompletedAt: null } });
    assert.deepEqual(pick([completed, manual], res).map((i) => i.id), [manual.id]);
  });

  it('hides the case when the reservation snapshot records a later completion', () => {
    const manual = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T07:00:00Z`) });
    assert.deepEqual(
      pick([manual], reservations({ 'RES-A': { arrivalCheckCompletedAt: at(`${TODAY}T08:00:00Z`) } })),
      [],
    );
    assert.equal(
      pick([manual], reservations({ 'RES-A': { arrivalCheckCompletedAt: at(`${TODAY}T05:00:00Z`) } }))
        .length,
      1,
    );
  });

  it('hides the case when a later run skipped it as already completed after it', () => {
    const manual = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T07:00:00Z`) });
    const skipped = item({
      reservationId: 'RES-A',
      status: 'SKIPPED',
      checkedAt: at(`${TODAY}T10:00:00Z`),
      alreadyCompletedAt: at(`${TODAY}T08:00:00Z`),
    });
    assert.deepEqual(pick([manual, skipped]), []);
  });

  it('keeps the case when a later run only skipped or still queues the reservation', () => {
    const manual = item({ reservationId: 'RES-A', checkedAt: at(`${TODAY}T07:00:00Z`) });
    const skipped = item({
      reservationId: 'RES-A',
      status: 'SKIPPED',
      checkedAt: at(`${TODAY}T10:00:00Z`),
    });
    const queued = item({
      reservationId: 'RES-A',
      status: 'PENDING',
      checkedAt: at(`${TODAY}T11:00:00Z`),
    });
    assert.deepEqual(pick([manual, skipped, queued]).map((i) => i.id), [manual.id]);
  });
});

describe('itemCheckedAt', () => {
  it('prefers the end, then the start of the item, then the run start', () => {
    const run = { startedAt: at(`${TODAY}T05:00:00Z`) };
    const started = at(`${TODAY}T06:00:00Z`);
    const finished = at(`${TODAY}T06:01:00Z`);
    assert.equal(itemCheckedAt({ finishedAt: finished, startedAt: started, run }), finished);
    assert.equal(itemCheckedAt({ finishedAt: null, startedAt: started, run }), started);
    assert.equal(itemCheckedAt({ finishedAt: null, startedAt: null, run }), run.startedAt);
  });
});
