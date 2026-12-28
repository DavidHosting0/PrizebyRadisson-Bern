import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  lastDepartureBeforeHold,
  roomNumbersOnFloor,
  roomsFreeAgainOn,
  roomsHeldForStay,
  roomsOfHold,
  stayTouchesHold,
} from '@housekeeping/shared';

const hold = {
  fromDate: '2027-02-10',
  toDate: '2027-02-14',
  allowDepartureOnFirstDay: false,
  floors: [] as number[],
  roomNumbers: ['402'],
};
const stay = (arrivalDate: string, departureDate: string) => ({ arrivalDate, departureDate });

describe('room holds', () => {
  it('blocks every stay that would still be there during the hold', () => {
    assert.equal(stayTouchesHold(stay('2027-02-07', '2027-02-09'), hold), false);
    assert.equal(stayTouchesHold(stay('2027-02-07', '2027-02-10'), hold), true);
    assert.equal(stayTouchesHold(stay('2027-02-07', '2027-02-12'), hold), true);
    assert.equal(stayTouchesHold(stay('2027-02-01', '2027-02-28'), hold), true);
    assert.equal(stayTouchesHold(stay('2027-02-14', '2027-02-15'), hold), true);
    assert.equal(stayTouchesHold(stay('2027-02-15', '2027-02-16'), hold), false);
  });

  it('can allow departures on the first day', () => {
    const relaxed = { ...hold, allowDepartureOnFirstDay: true };
    assert.equal(stayTouchesHold(stay('2027-02-07', '2027-02-10'), relaxed), false);
    assert.equal(stayTouchesHold(stay('2027-02-07', '2027-02-11'), relaxed), true);
    assert.equal(lastDepartureBeforeHold(hold), '2027-02-09');
    assert.equal(lastDepartureBeforeHold(relaxed), '2027-02-10');
    assert.equal(roomsFreeAgainOn(hold), '2027-02-15');
    assert.equal(roomsFreeAgainOn({ toDate: '2027-02-28' }), '2027-03-01');
  });

  it('opens floors into their rooms, each room once', () => {
    const rooms = roomsOfHold({ floors: [4], roomNumbers: ['402', '0502', 'x'] });
    assert.equal(rooms.length, roomNumbersOnFloor(4).length + 1);
    assert.equal(rooms.includes('413'), false);
    assert.equal(rooms.at(-1), '502');
    assert.deepEqual(roomNumbersOnFloor(-1).slice(0, 2), ['1', '2']);
    assert.equal(roomNumbersOnFloor(7).length, 17);
  });

  it('collects the rooms of all holds that touch a stay', () => {
    const later = { ...hold, fromDate: '2027-03-01', toDate: '2027-03-02', roomNumbers: ['601'] };
    assert.deepEqual(roomsHeldForStay(stay('2027-02-09', '2027-02-11'), [hold, later]), ['402']);
    assert.deepEqual(roomsHeldForStay(stay('2027-02-09', '2027-03-01'), [hold, later]), ['402', '601']);
    assert.deepEqual(roomsHeldForStay(stay('2027-02-01', '2027-02-02'), [hold, later]), []);
  });
});
