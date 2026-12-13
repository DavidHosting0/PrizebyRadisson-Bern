/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-hotels.test.ts
 * (from apps/api).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PermissionCode, UserRole } from '@prisma/client';
import {
  hotelLabel,
  hotelNameForTeam,
  isHomeTeam,
  mayOpenTeamTicket,
  maySwitchHotel,
  visibleTeams,
} from './puzzel-hotels';

const HOME = 'PZ | Billing Bern';
const team = (id: string, name: string, syncEnabled = true) => ({ id, name, syncEnabled });
const TEAMS = [
  team('all', 'All Team', false),
  team('wro', 'PZ | Billing Wroclaw'),
  team('bern', 'PZ | Billing Bern'),
  team('ham', 'PZ | Billing Hamburg-City'),
];

test('hotelLabel shortens billing team names', () => {
  assert.equal(hotelLabel('PZ | Billing Bern'), 'Bern');
  assert.equal(hotelLabel('PZ | Billing Hamburg-City'), 'Hamburg-City');
  assert.equal(hotelLabel('  pz|billing   Wroclaw '), 'Wroclaw');
  assert.equal(hotelLabel('All Team'), 'All Team');
});

test('isHomeTeam ignores case and spacing', () => {
  assert.equal(isHomeTeam('pz |  billing bern', HOME), true);
  assert.equal(isHomeTeam('PZ | Billing Hamburg-City', HOME), false);
  assert.equal(isHomeTeam(null, HOME), false);
});

test('maySwitchHotel: admins and the permission', () => {
  assert.equal(maySwitchHotel({ role: UserRole.ADMIN, effectivePermissions: [] }), true);
  assert.equal(maySwitchHotel({ role: UserRole.RECEPTION, effectivePermissions: [PermissionCode.PUZZEL_ACCESS] }), false);
  assert.equal(
    maySwitchHotel({ role: UserRole.RECEPTION, effectivePermissions: [PermissionCode.PUZZEL_HOTEL_SWITCH] }),
    true,
  );
});

test('visibleTeams: home only without the switch', () => {
  assert.deepEqual(visibleTeams(TEAMS, HOME, false).map((t) => t.id), ['bern']);
});

test('visibleTeams: switched-on teams, home first, others by name', () => {
  assert.deepEqual(visibleTeams(TEAMS, HOME, true).map((t) => t.id), ['bern', 'ham', 'wro']);
});

test('visibleTeams: nothing when the home team is off and there is no switch', () => {
  const teams = [team('bern', HOME, false), team('ham', 'PZ | Billing Hamburg-City')];
  assert.deepEqual(visibleTeams(teams, HOME, false), []);
  assert.deepEqual(visibleTeams(teams, HOME, true).map((t) => t.id), ['ham']);
});

test('mayOpenTeamTicket: other hotels and tickets without team need the switch', () => {
  assert.equal(mayOpenTeamTicket('PZ | Billing Bern', HOME, false), true);
  assert.equal(mayOpenTeamTicket('PZ | Billing Hamburg-City', HOME, false), false);
  assert.equal(mayOpenTeamTicket(null, HOME, false), false);
  assert.equal(mayOpenTeamTicket('PZ | Billing Hamburg-City', HOME, true), true);
  assert.equal(mayOpenTeamTicket(null, HOME, true), true);
});

test('hotelNameForTeam: Hamburg tickets are answered for Hamburg-City', () => {
  const bern = 'Prize by Radisson Bern';
  assert.equal(hotelNameForTeam('PZ | Billing Bern', HOME, bern), bern);
  assert.equal(hotelNameForTeam('PZ | Billing Hamburg-City', HOME, bern), 'Prize by Radisson Hamburg-City');
  assert.equal(hotelNameForTeam('All Team', HOME, bern), bern);
  assert.equal(hotelNameForTeam(null, HOME, bern), bern);
});
