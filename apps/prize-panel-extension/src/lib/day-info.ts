/* What the picture next to the greeting knows about today without asking anybody: week, sun, countdown. */

export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
}

export const dayOfYear = (d: Date) =>
  Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86_400_000);

/** Sunrise and sunset in Bern (the usual sunrise equation, good to about a minute or two). */
export function sunTimes(day: Date): { rise: Date; set: Date } {
  const lat = 46.948;
  const lon = 7.447;
  const rad = Math.PI / 180;
  const n = Math.round(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12) / 86_400_000 + 2440587.5 - 2451545.0);
  const noon = n - lon / 360 + 0.0008;
  const M = (357.5291 + 0.98560028 * noon) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 282.9372) % 360;
  const transit = 2451545.0 + noon + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
  const w =
    Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec))) / rad;
  const at = (julian: number) => new Date((julian - 2440587.5) * 86_400_000);
  return { rise: at(transit - w / 360), set: at(transit + w / 360) };
}

export function isDark(at: Date): boolean {
  const { rise, set } = sunTimes(at);
  return at < rise || at > set;
}

/** The fourth Monday in November. */
function zibelemaerit(year: number): Date {
  const first = new Date(year, 10, 1).getDay();
  return new Date(year, 10, 1 + ((8 - first) % 7) + 21);
}

export type DayEvent = 'valentine' | 'spring' | 'summer' | 'swissDay' | 'onionMarket' | 'christmas' | 'newYearsEve';

/** Next date people look forward to, with the days until then. */
export function nextEvent(now: Date): { event: DayEvent; days: number } {
  const y = now.getFullYear();
  const today = new Date(y, now.getMonth(), now.getDate()).getTime();
  const dates = [y, y + 1].flatMap((year): [DayEvent, Date][] => [
    ['valentine', new Date(year, 1, 14)],
    ['spring', new Date(year, 2, 20)],
    ['summer', new Date(year, 5, 21)],
    ['swissDay', new Date(year, 7, 1)],
    ['onionMarket', zibelemaerit(year)],
    ['christmas', new Date(year, 11, 24)],
    ['newYearsEve', new Date(year, 11, 31)],
  ]);
  const [event, date] = dates.find(([, d]) => d.getTime() > today)!;
  return { event, days: Math.round((date.getTime() - today) / 86_400_000) };
}

/** Bernese German, what it means in German and in English. */
export const BERNESE: readonly (readonly [string, string, string])[] = [
  ['Äuä!', 'Ach was, echt?', 'No way!'],
  ['Merci viumau', 'Vielen Dank', 'Thank you very much'],
  ['Gäbig', 'Praktisch', 'Handy'],
  ['Es Müntschi', 'Ein Kuss', 'A kiss'],
  ['Dr Gring', 'Der Kopf', 'The head'],
  ['Tschou zäme', 'Hallo oder Tschüss', 'Hi or bye, everyone'],
  ['Grüessech', 'Guten Tag', 'Good day'],
  ['Nume nid gsprängt', 'Nur keine Eile', 'No need to rush'],
  ['Dr Mutz', 'Der Berner Bär', 'The Bernese bear'],
  ['Aareböötle', 'Auf der Aare treiben', 'Drifting down the Aare'],
  ['Gäng wie gäng', 'Wie immer', 'The same as always'],
  ['Härdöpfu', 'Kartoffeln', 'Potatoes'],
  ['Ä Guete', 'Guten Appetit', 'Enjoy your meal'],
  ['D Loube', 'Die Arkaden', 'The arcades'],
  ['Hurti', 'Schnell', 'Quickly'],
  ['Schnouse', 'Naschen', 'Having something sweet'],
  ['Ds Znüni', 'Die Vormittagspause', 'The mid-morning snack'],
  ['Lose', 'Zuhören', 'To listen'],
  ['Exgüsee', 'Entschuldigung', 'Excuse me'],
  ['Dr Summervogu', 'Der Schmetterling', 'The butterfly'],
  ['Öppis', 'Etwas', 'Something'],
  ['Dr Fürabe', 'Der Feierabend', 'The end of the working day'],
  ['D Zibele', 'Die Zwiebel', 'The onion'],
  ['Wie geits?', 'Wie geht es dir?', 'How are you?'],
  ['Itz', 'Jetzt', 'Now'],
  ['Ds Büssi', 'Das Kätzchen', 'The kitten'],
  ['Gspässig', 'Seltsam', 'Strange'],
  ['Dr Anke', 'Die Butter', 'The butter'],
  ['Nid jufle', 'Nicht hetzen', 'Take your time'],
  ['Es Chuchichäschtli', 'Ein Küchenschrank', 'A kitchen cupboard'],
  ['D Stäge', 'Die Treppe', 'The stairs'],
  ['Schaffe', 'Arbeiten', 'To work'],
  ['Ds Zvieri', 'Die Nachmittagspause', 'The afternoon snack'],
  ['Öpper', 'Jemand', 'Somebody'],
  ['Uf Widerluege', 'Auf Wiedersehen', 'Goodbye'],
];
