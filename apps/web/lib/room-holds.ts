import { intlLocale, type RoomHoldRooms, type SupportedLocale } from '@housekeeping/shared';

/** Hotel day, not the day of the reader's computer. */
export function todayInBern(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(now);
}

/** "Mi., 10. Feb." – with the year only when it is another one. */
export function formatHoldDay(iso: string, locale: string): string {
  const date = new Date(`${iso}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(intlLocale(locale as SupportedLocale), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: iso.slice(0, 4) === todayInBern().slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** "Etage 4, Etage 2, 502, 503" */
export function holdRoomsLabel(hold: RoomHoldRooms, floorLabel: (floor: string) => string): string {
  const floors = [...hold.floors]
    .sort((a, b) => b - a)
    .map((floor) => floorLabel(floor < 0 ? `−${Math.abs(floor)}` : String(floor)));
  return [...floors, ...hold.roomNumbers].join(', ');
}
