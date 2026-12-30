import type { MorningBriefSection, MorningBriefShiftRow, ReceptionHandoverShift } from '@housekeeping/shared';

/** Pure rules for the morning brief roster: which team a person is in and how rows are grouped. */

export type MorningBriefTeam = 'DUTY' | 'RECEPTION' | 'KITCHEN' | 'HOUSEKEEPING' | 'TECHNIK' | 'BAR' | 'OTHER';

const TEAM_LABELS: Record<Exclude<MorningBriefTeam, 'RECEPTION'>, string> = {
  DUTY: 'Duty',
  KITCHEN: 'Küche',
  HOUSEKEEPING: 'Housekeeping',
  TECHNIK: 'Technik',
  BAR: 'Rooftopbar',
  OTHER: 'Weitere',
};

const TEAM_ORDER: MorningBriefTeam[] = ['DUTY', 'RECEPTION', 'KITCHEN', 'HOUSEKEEPING', 'TECHNIK', 'BAR', 'OTHER'];

/**
 * People whose website role does not match where they work (normalized full name → team).
 * Andrea Pala has the Kitchen role but works at the Rooftopbar.
 */
export const MORNING_BRIEF_TEAM_OVERRIDES: Readonly<Record<string, MorningBriefTeam>> = {
  'andrea pala': 'BAR',
};

/** Always listed as Duty, whatever their role or shift time (normalized first names). */
export const MORNING_BRIEF_DUTY_FIRST_NAMES: ReadonlySet<string> = new Set(['martin', 'yevhen']);

/** Mirus entries that are not work shifts. */
const ABSENCE_LABEL = /ferien|absenz|abwesen|urlaub|krank|frei\b/i;

export type MorningBriefPerson = {
  id: string;
  name: string;
  /** App area shown on the website ("Reception", "Kitchen", …). */
  titlePrefix: string | null;
  /** Account type. */
  role: string;
  /** Role badges from the website's role management. */
  roleNames: string[];
};

export type MorningBriefShiftInput = {
  startsAt: Date;
  endsAt: Date;
  label: string | null;
  person: MorningBriefPerson;
};

export function normalizePersonName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function teamFromRoleName(name: string): MorningBriefTeam | null {
  if (/rooftop|\bbar\b/i.test(name)) return 'BAR';
  if (/recep|rezep/i.test(name)) return 'RECEPTION';
  if (/kitchen|küche|kueche/i.test(name)) return 'KITCHEN';
  if (/housekeep|supervisor|cleaner|\bhtc\b/i.test(name)) return 'HOUSEKEEPING';
  if (/techn/i.test(name)) return 'TECHNIK';
  return null;
}

/** Team from the website role: fixed exceptions, then app area, then role badges, then account type. */
export function teamForPerson(person: MorningBriefPerson): MorningBriefTeam {
  const name = normalizePersonName(person.name);
  if (MORNING_BRIEF_DUTY_FIRST_NAMES.has(name.split(' ')[0])) return 'DUTY';
  const override = MORNING_BRIEF_TEAM_OVERRIDES[name];
  if (override) return override;
  if (person.roleNames.some((n) => teamFromRoleName(n) === 'BAR')) return 'BAR';

  switch (person.titlePrefix) {
    case 'RECEPTION':
      return 'RECEPTION';
    case 'KITCHEN':
      return 'KITCHEN';
    case 'CLEANER':
    case 'HTC':
    case 'HTC_IN_TRAINING':
    case 'HOUSEKEEPING_SUPERVISOR':
      return 'HOUSEKEEPING';
    case 'TECHNICIAN':
      return 'TECHNIK';
    default:
      break;
  }
  for (const n of person.roleNames) {
    const team = teamFromRoleName(n);
    if (team) return team;
  }
  switch (person.role) {
    case 'RECEPTION':
      return 'RECEPTION';
    case 'KITCHEN':
      return 'KITCHEN';
    case 'HOUSEKEEPER':
    case 'SUPERVISOR':
      return 'HOUSEKEEPING';
    case 'TECHNICIAN':
      return 'TECHNIK';
    default:
      return 'OTHER';
  }
}

const RECEPTION_SHIFT_LABELS: Record<ReceptionHandoverShift, string> = { MORNING: 'Früh', LATE: 'Spät', NIGHT: 'Nacht' };

/** Reception shift by local start hour: before 11 early, before 20 late, else night. */
function receptionShift(startHour: number): ReceptionHandoverShift {
  if (startHour < 11) return 'MORNING';
  if (startHour < 20) return 'LATE';
  return 'NIGHT';
}

export function receptionShiftLabel(startHour: number): string {
  return RECEPTION_SHIFT_LABELS[receptionShift(startHour)];
}

function localTime(at: Date, timeZone: string): { hhmm: string; hour: number } {
  const parts = new Intl.DateTimeFormat('de-CH', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(at);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return { hhmm: `${hour}:${minute}`, hour: Number(hour) };
}

function tzOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Instant of local midnight at the start of `dateIso` in `timeZone`. */
export function hotelMidnightUtc(dateIso: string, timeZone: string): Date {
  const guess = Date.parse(`${dateIso}T00:00:00.000Z`);
  let t = guess - tzOffsetMs(new Date(guess), timeZone);
  t = guess - tzOffsetMs(new Date(t), timeZone);
  return new Date(t);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/** First names; "Maria S." when two people in the brief share a first name. */
export function displayNames(people: { id: string; name: string }[]): Map<string, string> {
  const firstOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  const idsByFirst = new Map<string, Set<string>>();
  for (const p of people) {
    const key = normalizePersonName(firstOf(p.name));
    if (!idsByFirst.has(key)) idsByFirst.set(key, new Set());
    idsByFirst.get(key)!.add(p.id);
  }
  const out = new Map<string, string>();
  for (const p of people) {
    const parts = p.name.trim().split(/\s+/);
    const first = parts[0] ?? p.name;
    const shared = (idsByFirst.get(normalizePersonName(first))?.size ?? 0) > 1;
    const last = parts.length > 1 ? parts[parts.length - 1] : '';
    out.set(p.id, shared && last ? `${first} ${last.charAt(0).toUpperCase()}.` : first);
  }
  return out;
}

const isWork = ({ label }: MorningBriefShiftInput) => !(label && ABSENCE_LABEL.test(label));

/** Everyone planned at the reception in one shift. Duty is a team of its own. */
export function plannedAtReception(
  shifts: MorningBriefShiftInput[],
  shift: ReceptionHandoverShift,
  timeZone = 'Europe/Zurich',
): MorningBriefShiftInput[] {
  return shifts.filter(
    (planned) =>
      isWork(planned) &&
      teamForPerson(planned.person) === 'RECEPTION' &&
      receptionShift(localTime(planned.startsAt, timeZone).hour) === shift,
  );
}

/** Group today's shifts into the Rezeption (Duty first) and Weitere Teams sections. */
export function buildMorningBriefSections(
  shifts: MorningBriefShiftInput[],
  timeZone = 'Europe/Zurich',
): MorningBriefSection[] {
  const seen = new Set<string>();
  const work = shifts
    .filter(isWork)
    .filter((s) => {
      const key = `${s.person.id}|${s.startsAt.getTime()}|${s.endsAt.getTime()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort(
      (a, b) =>
        a.startsAt.getTime() - b.startsAt.getTime() ||
        a.endsAt.getTime() - b.endsAt.getTime() ||
        a.person.name.localeCompare(b.person.name, 'de'),
    );

  const names = displayNames(
    [...new Map(work.map((s) => [s.person.id, s.person])).values()],
  );

  type Group = { team: MorningBriefTeam; startMs: number; row: MorningBriefShiftRow };
  const groups = new Map<string, Group>();
  for (const s of work) {
    const team = teamForPerson(s.person);
    const start = localTime(s.startsAt, timeZone);
    const end = localTime(s.endsAt, timeZone);
    const label = team === 'RECEPTION' ? receptionShiftLabel(start.hour) : TEAM_LABELS[team];
    const key = `${team}|${label}|${start.hhmm}|${end.hhmm}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        team,
        startMs: s.startsAt.getTime(),
        row: { label, start: start.hhmm, end: end.hhmm, names: [] },
      };
      groups.set(key, group);
    }
    const display = names.get(s.person.id) ?? s.person.name;
    if (!group.row.names.includes(display)) group.row.names.push(display);
  }

  const ordered = [...groups.values()].sort(
    (a, b) => TEAM_ORDER.indexOf(a.team) - TEAM_ORDER.indexOf(b.team) || a.startMs - b.startMs,
  );
  const atReception = (g: Group) => g.team === 'DUTY' || g.team === 'RECEPTION';
  return [
    {
      key: 'RECEPTION',
      title: 'Rezeption',
      rows: ordered.filter(atReception).map((g) => g.row),
    },
    {
      key: 'TEAMS',
      title: 'Weitere Teams',
      rows: ordered.filter((g) => !atReception(g)).map((g) => g.row),
    },
  ];
}
