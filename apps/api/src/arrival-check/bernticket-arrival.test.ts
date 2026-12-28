import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BERN_TICKET_MAX_PAX,
  BERN_TICKET_MAX_STAY_DAYS,
  bernTicketStayDays,
  prepareBernTicketForArrival,
} from '@housekeeping/shared';
import { BERN_TICKET_2FA_REQUIRED, BtApiError } from '../bernticket/bernticket.types';
import { ArrivalCheckService } from './arrival-check.service';

describe('bernTicketStayDays', () => {
  it('counts calendar days between arrival and departure', () => {
    assert.equal(bernTicketStayDays('2026-06-01', '2026-06-03'), 2);
    assert.equal(bernTicketStayDays('2026-06-01', '2026-06-01'), 0);
  });

  it('returns null for invalid dates', () => {
    assert.equal(bernTicketStayDays('bad', '2026-06-01'), null);
  });
});

describe('prepareBernTicketForArrival', () => {
  const base = {
    guestName: 'Anna Müller',
    bookingNumber: '123456',
    arrivalDate: '2026-06-29',
    departureDate: '2026-07-01',
    numPax: 2,
  };

  it('builds a valid create body with dates and pax', () => {
    const result = prepareBernTicketForArrival(base);
    assert.deepEqual(result, {
      ok: true,
      body: {
        guestName: 'Anna Müller',
        bookingNumber: '123456',
        validFrom: '2026-06-29',
        validTo: '2026-07-01',
        ticketsAmount: 2,
      },
    });
  });

  it('drops the leading zeros of the EMMA reservation number', () => {
    const result = prepareBernTicketForArrival({ ...base, bookingNumber: ' 0175792544 ' });
    assert.equal(result.ok && result.body.bookingNumber, '175792544');
  });

  it('gives children and babies a ticket too', () => {
    const amount = (numPax: number, otherPax: Array<number | null | undefined>) => {
      const result = prepareBernTicketForArrival({ ...base, numPax, otherPax });
      return result.ok ? result.body.ticketsAmount : result.error;
    };
    assert.equal(amount(2, [1, 0, 0]), 3);
    assert.equal(amount(2, [2, 1, null]), 5);
    assert.equal(amount(2, [undefined, null, null]), 2);
    // The cap stays on adults: a family is not a group.
    assert.equal(amount(BERN_TICKET_MAX_PAX, [1]), BERN_TICKET_MAX_PAX + 1);
    assert.match(String(amount(BERN_TICKET_MAX_PAX + 1, [])), /Erwachsene/);
  });

  it('fails when guest name is missing', () => {
    const result = prepareBernTicketForArrival({ ...base, guestName: '  ' });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Gastname/);
  });

  it('fails on EMMA placeholder guest names like a missing name', () => {
    for (const guestName of ['WEB GUEST', 'web guest', '  Web   Guest ']) {
      const result = prepareBernTicketForArrival({ ...base, guestName });
      assert.equal(result.ok, false, guestName);
      if (!result.ok) assert.match(result.error, /^Gastname fehlt.*BernTicket nicht erstellt\.$/);
    }
  });

  it('still accepts real names that contain "guest"', () => {
    for (const guestName of ['Guest Anna', 'Webb Guestman']) {
      const result = prepareBernTicketForArrival({ ...base, guestName });
      assert.equal(result.ok, true, guestName);
      if (result.ok) assert.equal(result.body.guestName, guestName);
    }
  });

  it('fails when booking number is missing', () => {
    const result = prepareBernTicketForArrival({ ...base, bookingNumber: '' });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Buchungsnummer/);
  });

  it('fails when numPax is 0', () => {
    const result = prepareBernTicketForArrival({ ...base, numPax: 0 });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Personenanzahl/);
  });

  it('fails when numPax exceeds max', () => {
    const result = prepareBernTicketForArrival({
      ...base,
      numPax: BERN_TICKET_MAX_PAX + 1,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Erwachsene/);
  });

  it('fails when stay exceeds max days', () => {
    assert.equal(bernTicketStayDays('2026-01-01', '2026-02-01'), BERN_TICKET_MAX_STAY_DAYS + 1);
    const result = prepareBernTicketForArrival({
      ...base,
      arrivalDate: '2026-01-01',
      departureDate: '2026-02-01',
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Aufenthalt/);
  });

  it('allows exactly max stay days and max pax', () => {
    const result = prepareBernTicketForArrival({
      ...base,
      arrivalDate: '2026-01-01',
      departureDate: '2026-01-31',
      numPax: 3,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.body.ticketsAmount, 3);
      assert.equal(result.body.validFrom, '2026-01-01');
      assert.equal(result.body.validTo, '2026-01-31');
    }
  });

  it('fails when departure is before arrival', () => {
    const result = prepareBernTicketForArrival({
      ...base,
      arrivalDate: '2026-07-02',
      departureDate: '2026-07-01',
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /Abreise/);
  });
});

describe('ArrivalCheckService BernTicket step', () => {
  type ItemData = Record<string, unknown>;
  type BernTicketStep = {
    createBernTicketForArrivalItem(params: {
      itemId: string;
      reservationId: string;
      guestName: string | null;
      arrivalDate: string;
      departureDate: string;
      numPax: number | null;
      otherPax: Array<number | null | undefined>;
      classifyBase: string;
      emailNote: string | null;
      creator: { id: string | null; name: string | null; email: string | null };
    }): Promise<string | null>;
  };

  const STARTER = { id: 'user-7', name: 'Anna Rezeption', email: 'anna@example.test' };

  /** Fake Prisma + BernTicket: records item updates and ticket calls, no network. */
  async function runStep(guestName: string | null, found: { existed?: boolean; gap?: string | null } = {}) {
    const updates: ItemData[] = [];
    const tickets: unknown[] = [];
    const actors: unknown[] = [];
    const prisma = {
      arrivalCheckRunItem: {
        update: async (args: { data: ItemData }) => {
          updates.push(args.data);
          return {};
        },
      },
    };
    const bernTicket = {
      ensureTicket: async (body: unknown, actor: unknown) => {
        tickets.push(body);
        actors.push(actor);
        return { ticket: { id: 'bt-1' }, existed: !!found.existed, gap: found.gap ?? null };
      },
    };
    const service = new ArrivalCheckService(
      prisma as never,
      {} as never,
      {} as never,
      bernTicket as never,
      {} as never,
      {} as never,
    ) as unknown as BernTicketStep;
    const note = await service.createBernTicketForArrivalItem({
      itemId: 'item-1',
      reservationId: '0175792544',
      guestName,
      arrivalDate: '2026-12-11',
      departureDate: '2026-12-13',
      numPax: 2,
      otherPax: [1, 0, null],
      classifyBase: 'OK',
      emailNote: null,
      creator: STARTER,
    });
    return { updates, tickets, actors, note, last: updates[updates.length - 1] };
  }

  it('issues no ticket for EMMA "WEB GUEST" and records the missing-name message', async () => {
    const { tickets, last } = await runStep('WEB GUEST');
    assert.equal(tickets.length, 0);
    assert.equal(last.bernTicketStatus, 'FAILED');
    assert.equal(last.bernTicketId, null);
    assert.match(String(last.bernTicketError), /^Gastname fehlt/);
    assert.equal(last.statusMessage, 'OK');
  });

  it('records the same kind of message when the name is missing', async () => {
    const { tickets, last } = await runStep(null);
    assert.equal(tickets.length, 0);
    assert.equal(last.bernTicketStatus, 'FAILED');
    assert.match(String(last.bernTicketError), /^Gastname fehlt/);
  });

  it('creates the ticket for every person, with the number Puma knows from the import', async () => {
    const { tickets, last, note } = await runStep('Anna Müller');
    assert.equal(note, null);
    assert.deepEqual(tickets, [
      {
        guestName: 'Anna Müller',
        bookingNumber: '175792544',
        validFrom: '2026-12-11',
        validTo: '2026-12-13',
        ticketsAmount: 3,
      },
    ]);
    assert.equal(last.bernTicketStatus, 'CREATED');
    assert.equal(last.bernTicketId, 'bt-1');
  });

  it('tells the reception when an existing ticket does not cover the stay', async () => {
    const gap = 'BernTicket besteht schon, aber für 2 statt 3 Personen – bitte bearbeiten.';
    const { last, note } = await runStep('Anna Müller', { existed: true, gap });
    assert.equal(last.bernTicketStatus, 'CREATED');
    assert.equal(last.bernTicketId, 'bt-1');
    assert.equal(last.bernTicketError, gap);
    assert.equal(last.statusMessage, `OK ${gap}`);
    assert.equal(note, gap);
  });

  it('creates the ticket as the user who started the run', async () => {
    const { actors } = await runStep('Anna Müller');
    assert.deepEqual(actors, [STARTER]);
  });
});

describe('BtApiError 2FA', () => {
  it('carries BERN_TICKET_2FA_REQUIRED code for non-blocking failure mapping', () => {
    const err = new BtApiError(
      'BernTicket verlangt 2FA — Ticket nicht erstellt.',
      403,
      BERN_TICKET_2FA_REQUIRED,
    );
    assert.equal(err.code, BERN_TICKET_2FA_REQUIRED);
    assert.match(err.message, /2FA/);
  });
});
