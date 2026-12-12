import { zurichLocalToDate } from '../event-radar-time';

export type IcsEvent = {
  uid: string | null;
  summary: string;
  description: string | null;
  location: string | null;
  url: string | null;
  status: string | null;
  start: Date;
  end: Date;
  allDay: boolean;
};

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function unescapeText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

type IcsProp = { name: string; params: Record<string, string>; value: string };

function parseLine(line: string): IcsProp | null {
  const colon = line.indexOf(':');
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const [name, ...rawParams] = head.split(';');
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value };
}

/** DTSTART/DTEND value → instant. Floating and TZID times are read as Zurich time. */
function parseIcsDate(prop: IcsProp): { date: Date; allDay: boolean } | null {
  const v = prop.value.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (dateOnly || prop.params.VALUE === 'DATE') {
    const m = dateOnly ?? /^(\d{4})(\d{2})(\d{2})/.exec(v);
    if (!m) return null;
    return { date: zurichLocalToDate(Number(m[1]), Number(m[2]), Number(m[3])), allDay: true };
  }
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
  if (!dt) return null;
  const [y, mo, d, h, mi, s] = [dt[1], dt[2], dt[3], dt[4], dt[5], dt[6] ?? '0'].map(Number);
  if (dt[7] === 'Z') return { date: new Date(Date.UTC(y, mo - 1, d, h, mi, s)), allDay: false };
  // TZID other than Zurich is rare for Swiss feeds; Zurich wall-clock is the best guess.
  return { date: zurichLocalToDate(y, mo, d, h, mi, s), allDay: false };
}

/** Parses the VEVENTs of an iCalendar feed. Recurrence rules are ignored. */
export function parseIcs(text: string): IcsEvent[] {
  const events: IcsEvent[] = [];
  let current: IcsProp[] | null = null;
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      current = [];
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current) {
        const ev = toEvent(current);
        if (ev) events.push(ev);
      }
      current = null;
      continue;
    }
    if (current) {
      const prop = parseLine(line);
      if (prop) current.push(prop);
    }
  }
  return events;
}

function toEvent(props: IcsProp[]): IcsEvent | null {
  const get = (name: string) => props.find((p) => p.name === name) ?? null;
  const summary = get('SUMMARY');
  const dtStart = get('DTSTART');
  if (!summary || !dtStart) return null;
  const start = parseIcsDate(dtStart);
  if (!start) return null;
  const dtEnd = get('DTEND');
  let end = dtEnd ? parseIcsDate(dtEnd) : null;
  let endDate: Date;
  if (end && start.allDay) {
    // DTEND of an all-day event is exclusive: the event ends just before that day.
    endDate = new Date(end.date.getTime() - 1);
    if (endDate < start.date) endDate = new Date(start.date.getTime() + 86_400_000 - 1);
  } else if (end) {
    endDate = end.date < start.date ? start.date : end.date;
  } else if (start.allDay) {
    endDate = new Date(start.date.getTime() + 86_400_000 - 1);
  } else {
    endDate = new Date(start.date.getTime() + 3 * 3_600_000);
  }
  return {
    uid: get('UID')?.value.trim() ?? null,
    summary: unescapeText(summary.value),
    description: get('DESCRIPTION') ? unescapeText(get('DESCRIPTION')!.value) : null,
    location: get('LOCATION') ? unescapeText(get('LOCATION')!.value) : null,
    url: get('URL')?.value.trim() ?? null,
    status: get('STATUS')?.value.trim().toUpperCase() ?? null,
    start: start.date,
    end: endDate,
    allDay: start.allDay,
  };
}
