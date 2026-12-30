import type {
  MorningBriefOpenNote,
  MorningBriefSection,
  MorningBriefShiftRow,
  ReceptionHandoverShift,
} from '@housekeeping/shared';
import { readShiftNote } from './shift-note';

/** Pure rules for the morning brief roster: which team a shift belongs to and how rows are grouped. */

export type MorningBriefTeam = 'DUTY' | 'RECEPTION' | 'KITCHEN' | 'HOUSEKEEPING' | 'TECHNIK' | 'BAR' | 'OTHER';

const TEAM_LABELS: Record<Exclude<MorningBriefTeam, 'RECEPTION'>, string> = {
  DUTY: 'Duty',
  KITCHEN: 'Küche',
  HOUSEKEEPING: 'Housekeeping',
  TECHNIK: 'Technik',
  BAR: 'Rooftopbar',
  OTHER: 'Weitere',
};

const TEAM_ORDER: MorningBriefTeam[] = ['DUTY', 'RECEPTION', 'KITCHEN', 'BAR', 'HOUSEKEEPING', 'TECHNIK', 'OTHER'];

type ReceptionShift = 'Früh' | 'Mittel' | 'Spät' | 'Nacht';

/** The to-do lists know three shifts; the middle one hands over with the late one. */
const HANDOVER_SHIFTS: Record<ReceptionShift, ReceptionHandoverShift> = {
  Früh: 'MORNING',
  Mittel: 'LATE',
  Spät: 'LATE',
  Nacht: 'NIGHT',
};

type ShiftCode = {
  team: MorningBriefTeam;
  reception?: ReceptionShift;
  /** Late housekeeping shift; it is not on the post. */
  late?: boolean;
};

/**
 * Shift codes in Mirus (seen in the plan of 30 December 2026). They say what a person does on that
 * day, also when someone helps out in another team. Unknown codes fall back to the website role.
 */
const SHIFT_CODES: { pattern: RegExp; code: ShiftCode }[] = [
  { pattern: /^F\d+$/, code: { team: 'RECEPTION', reception: 'Früh' } },
  { pattern: /^T\d+$/, code: { team: 'RECEPTION', reception: 'Mittel' } },
  { pattern: /^S\d+$/, code: { team: 'RECEPTION', reception: 'Spät' } },
  { pattern: /^N\d+$/, code: { team: 'RECEPTION', reception: 'Nacht' } },
  { pattern: /^K\d+$/, code: { team: 'KITCHEN' } },
  { pattern: /^B\/K$/, code: { team: 'BAR' } },
  { pattern: /^H$/, code: { team: 'HOUSEKEEPING' } },
  { pattern: /^HSP$/, code: { team: 'HOUSEKEEPING', late: true } },
  { pattern: /^T$/, code: { team: 'TECHNIK' } },
];

/** Housekeeping shifts from this time on are the late shift. */
const HOUSEKEEPING_LATE_FROM = 10 * 60 + 30;
const NIGHT_FROM = 20 * 60;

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
  /** Has the supervisor role, but works as a cleaner (switch on the admin page, also used by the room plan). */
  plannedAsCleaner?: boolean;
};

export type MorningBriefShiftInput = {
  startsAt: Date;
  endsAt: Date;
  /** Shift code from Mirus ("F1", "HSP", …) or the kind of absence. */
  label: string | null;
  /** Note of the shift in Mirus. */
  note?: string | null;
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

/** Fixed exceptions by name; they win over everything else. */
function teamByName(person: MorningBriefPerson): MorningBriefTeam | null {
  const name = normalizePersonName(person.name);
  if (MORNING_BRIEF_DUTY_FIRST_NAMES.has(name.split(' ')[0])) return 'DUTY';
  return MORNING_BRIEF_TEAM_OVERRIDES[name] ?? null;
}

/** Team from the website role: fixed exceptions, then app area, then role badges, then account type. */
export function teamForPerson(person: MorningBriefPerson): MorningBriefTeam {
  const byName = teamByName(person);
  if (byName) return byName;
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

/** Reception shift by local start hour, for shifts without a known code. */
export function receptionShiftLabel(startHour: number): ReceptionShift {
  if (startHour < 10) return 'Früh';
  if (startHour < 13) return 'Mittel';
  if (startHour < 20) return 'Spät';
  return 'Nacht';
}

function readShiftCode(label: string | null): ShiftCode | null {
  const code = (label ?? '').replace(/\s+/g, '').toUpperCase();
  return SHIFT_CODES.find((c) => c.pattern.test(code))?.code ?? null;
}

/** The people responsible for housekeeping: the supervisors who also work as one. */
export function isHousekeepingLead(person: MorningBriefPerson): boolean {
  if (person.plannedAsCleaner) return false;
  return (
    person.titlePrefix === 'HOUSEKEEPING_SUPERVISOR' ||
    person.role === 'SUPERVISOR' ||
    person.roleNames.some((n) => /supervisor/i.test(n))
  );
}

type PlacedShift = {
  shift: MorningBriefShiftInput;
  team: MorningBriefTeam;
  /** Only for shifts at the reception. */
  reception: ReceptionShift | null;
  label: string;
  /** Local minutes, already corrected by the note. */
  start: number;
  end: number;
  tasks: string[];
  noteOpen: boolean;
};

/** Where a shift stands on the post, or null when it is not shown. */
function placeShift(shift: MorningBriefShiftInput, timeZone: string): PlacedShift | null {
  const { person } = shift;
  const plannedStart = localMinutes(shift.startsAt, timeZone);
  const { start, end, tasks, open } = readShiftNote(shift.note, {
    start: plannedStart,
    end: plannedStart + Math.round((shift.endsAt.getTime() - shift.startsAt.getTime()) / 60_000),
  });

  let code = readShiftCode(shift.label);
  // T1 is a reception shift, T the technician's; keep a technician there whatever the number.
  if (code?.reception === 'Mittel' && teamForPerson(person) === 'TECHNIK') code = { team: 'TECHNIK' };

  let team = teamByName(person) ?? code?.team ?? teamForPerson(person);
  // Housekeeping has no night shift: whoever works at night is at the reception.
  if (team === 'HOUSEKEEPING' && start >= NIGHT_FROM) team = 'RECEPTION';

  if (team === 'HOUSEKEEPING') {
    // Only who is responsible during the day, so the post does not show how many people work there.
    if (code?.late || start >= HOUSEKEEPING_LATE_FROM || !isHousekeepingLead(person)) return null;
  }
  const reception =
    team === 'RECEPTION' ? (code?.reception ?? receptionShiftLabel(Math.floor(start / 60))) : null;
  const label = team === 'RECEPTION' ? reception! : TEAM_LABELS[team];
  return { shift, team, reception, label, start, end, tasks, noteOpen: open };
}

function localMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('de-CH', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** 1860 → "07:00" */
function clock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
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

/** Everyone planned at the reception in one shift, by the same rules as the post. Duty is a team of its own. */
export function plannedAtReception(
  shifts: MorningBriefShiftInput[],
  shift: ReceptionHandoverShift,
  timeZone = 'Europe/Zurich',
): MorningBriefShiftInput[] {
  return shifts.filter((planned) => {
    const reception = isWork(planned) ? placeShift(planned, timeZone)?.reception : null;
    return reception != null && HANDOVER_SHIFTS[reception] === shift;
  });
}

/**
 * Today's shifts as the Rezeption (Duty first) and Weitere Teams sections, plus the notes that
 * could not be read completely.
 */
export function buildMorningBriefRoster(
  shifts: MorningBriefShiftInput[],
  timeZone = 'Europe/Zurich',
): { sections: MorningBriefSection[]; openNotes: MorningBriefOpenNote[] } {
  const seen = new Set<string>();
  const work = shifts
    .filter(isWork)
    .filter((s) => {
      const key = `${s.person.id}|${s.startsAt.getTime()}|${s.endsAt.getTime()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((s) => placeShift(s, timeZone))
    .filter((s): s is PlacedShift => s != null)
    .sort(
      (a, b) =>
        TEAM_ORDER.indexOf(a.team) - TEAM_ORDER.indexOf(b.team) ||
        a.start - b.start ||
        a.end - b.end ||
        a.shift.person.name.localeCompare(b.shift.person.name, 'de'),
    );

  const names = displayNames([...new Map(work.map((s) => [s.shift.person.id, s.shift.person])).values()]);
  const nameOf = (s: PlacedShift) => names.get(s.shift.person.id) ?? s.shift.person.name;

  type Group = { team: MorningBriefTeam; tasks: string[]; row: MorningBriefShiftRow };
  const groups = new Map<string, Group>();
  for (const s of work) {
    const start = clock(s.start);
    const end = clock(s.end);
    // People with a task get their own row, so it is clear whose task it is.
    const key = [s.team, s.label, start, end, ...s.tasks].join('|');
    let group = groups.get(key);
    if (!group) {
      group = { team: s.team, tasks: s.tasks, row: { label: s.label, start, end, names: [] } };
      groups.set(key, group);
    }
    if (!group.row.names.includes(nameOf(s))) group.row.names.push(nameOf(s));
  }

  const rows = [...groups.values()].map(({ team, tasks, row }) => ({
    atReception: team === 'DUTY' || team === 'RECEPTION',
    row: tasks.length
      ? { ...row, names: [...row.names.slice(0, -1), `${row.names.at(-1)} · ${tasks.join(', ')}`] }
      : row,
  }));
  return {
    sections: [
      { key: 'RECEPTION', title: 'Rezeption', rows: rows.filter((r) => r.atReception).map((r) => r.row) },
      { key: 'TEAMS', title: 'Weitere Teams', rows: rows.filter((r) => !r.atReception).map((r) => r.row) },
    ],
    openNotes: work
      .filter((s) => s.noteOpen)
      .map((s) => ({ name: nameOf(s), note: (s.shift.note ?? '').replace(/\s+/g, ' ').trim() })),
  };
}
