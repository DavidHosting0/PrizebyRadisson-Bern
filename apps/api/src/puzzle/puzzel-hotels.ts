import { PermissionCode, UserRole } from '@prisma/client';

/**
 * Hotels in the Puzzel section. Each Puzzel team is the billing queue of one
 * hotel ("PZ | Billing Bern", "PZ | Billing Hamburg-City"), so the page's
 * hotel switch chooses a team.
 *
 * The home team (PUZZEL_DEFAULT_TEAM, Bern) is for everyone with Puzzel
 * access. The other teams switched on under Admin → Puzzel, and their
 * tickets, are only for users with PUZZEL_HOTEL_SWITCH (admins always).
 */

export type HotelTeam = { id: string; name: string; syncEnabled: boolean };

export type HotelUser = { role: UserRole; effectivePermissions?: PermissionCode[] };

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

const BILLING_TEAM = /^\s*PZ\s*\|\s*Billing\s+/i;

/** "PZ | Billing Hamburg-City" → "Hamburg-City"; other names stay as they are. */
export function hotelLabel(teamName: string): string {
  const short = teamName.replace(BILLING_TEAM, '').trim();
  return short || teamName.trim();
}

export function isHomeTeam(teamName: string | null | undefined, homeTeamName: string): boolean {
  return Boolean(teamName) && norm(teamName) === norm(homeTeamName);
}

export function maySwitchHotel(user: HotelUser): boolean {
  return user.role === UserRole.ADMIN || (user.effectivePermissions ?? []).includes(PermissionCode.PUZZEL_HOTEL_SWITCH);
}

/** The switched-on teams this user sees in the list, home team first, then by name. */
export function visibleTeams<T extends HotelTeam>(teams: T[], homeTeamName: string, canSwitch: boolean): T[] {
  const enabled = teams.filter((t) => t.syncEnabled);
  const home = enabled.filter((t) => isHomeTeam(t.name, homeTeamName));
  if (!canSwitch) return home;
  const others = enabled
    .filter((t) => !isHomeTeam(t.name, homeTeamName))
    .sort((a, b) => hotelLabel(a.name).localeCompare(hotelLabel(b.name), 'de'));
  return [...home, ...others];
}

/**
 * May this user open a ticket of this team? Without the switch only home-team
 * tickets; a ticket without a team counts as another hotel's.
 */
export function mayOpenTeamTicket(teamName: string | null | undefined, homeTeamName: string, canSwitch: boolean): boolean {
  return canSwitch || isHomeTeam(teamName, homeTeamName);
}

/**
 * The hotel the AI writes for. The home team is the hotel from the settings;
 * another billing team is "Prize by Radisson <hotel>" (e.g. Hamburg-City).
 */
export function hotelNameForTeam(teamName: string | null | undefined, homeTeamName: string, homeHotelName: string): string {
  if (!teamName || isHomeTeam(teamName, homeTeamName) || !BILLING_TEAM.test(teamName)) return homeHotelName;
  return `Prize by Radisson ${hotelLabel(teamName)}`;
}
