/**
 * Reads the note of a shift in Mirus ("12-21 Uhr", "lost&found/Puzzle bis 18 Uhr").
 * The planned time in Mirus is not always right; the note then holds the real one, and the task.
 */

/** Minutes since local midnight of the shift's day; `end` is after `start`, past 24:00 on the next day. */
export type ShiftSpan = { start: number; end: number };

export type ShiftNoteReading = ShiftSpan & {
  /** Known tasks, as written on the morning post. */
  tasks: string[];
  /** Something in the note was not understood, so a person has to look at it. */
  open: boolean;
};

const DAY = 24 * 60;
const MIN_SHIFT = 60;
const MAX_SHIFT = 14 * 60;

const TASKS: { label: string; pattern: RegExp }[] = [
  { label: 'Puzzel', pattern: /puzz(?:el|le)/gi },
  { label: 'Lost & Found', pattern: /lost\s*(?:&|\+|\/|-|and|und|n)?\s*found|\bl\s*&\s*f\b|fundsachen/gi },
];

const TIME = String.raw`(\d{1,2})(?:([:.h])(\d{2}))?`;
const NOT_INSIDE_NUMBER = String.raw`(?<![\d.:/])`;
const NUMBER_ENDS = String.raw`(?![.:]?\d)`;
const HOUR_WORD = String.raw`\s*(?:uhr\b|h\b)?`;
const RANGE = new RegExp(
  `${NOT_INSIDE_NUMBER}${TIME}${HOUR_WORD}\\s*(?:-|–|—|bis)\\s*${TIME}${NUMBER_ENDS}${HOUR_WORD}`,
  'gi',
);
const ONE_SIDED = new RegExp(`\\b(ab|bis)\\s*${TIME}${NUMBER_ENDS}${HOUR_WORD}`, 'gi');

/** Words that say nothing beyond the time or task next to them. */
const FILLER = /\b(?:uhr|von|ab|arbeitszeit|zeit|dienst|schicht|heute|und|nur)\b/gi;

function minutes(hour: string, separator: string | undefined, minute: string | undefined): number | null {
  const h = Number(hour);
  const m = Number(minute ?? 0);
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
  // "12.12" is a date, "7.30" is a time.
  if (separator === '.' && m % 15 !== 0) return null;
  return h * 60 + m;
}

/** Same time of day, on the day that is closest to the planned start. */
function nearPlan(time: number, plan: ShiftSpan): number {
  if (time - plan.start > DAY / 2) return time - DAY;
  if (plan.start - time > DAY / 2) return time + DAY;
  return time;
}

/** A working time has a sensible length and touches the planned shift. */
function asWorkingTime(start: number, end: number, plan: ShiftSpan): ShiftSpan | null {
  const length = end - start;
  if (length < MIN_SHIFT || length > MAX_SHIFT) return null;
  return start < plan.end && end > plan.start ? { start, end } : null;
}

function saysNothingMore(text: string): boolean {
  return text.replace(FILLER, ' ').replace(/[^\p{L}\p{N}]+/gu, '') === '';
}

export function readShiftNote(note: string | null | undefined, plan: ShiftSpan): ShiftNoteReading {
  let rest = (note ?? '').replace(/\s+/g, ' ').trim();
  const tasks: string[] = [];
  for (const task of TASKS) {
    const without = rest.replace(task.pattern, ' ');
    if (without === rest) continue;
    tasks.push(task.label);
    rest = without;
  }
  let span: ShiftSpan = { start: plan.start, end: plan.end };

  const ranges = [...rest.matchAll(RANGE)];
  if (ranges.length === 1) {
    const m = ranges[0];
    const from = minutes(m[1], m[2], m[3]);
    const to = minutes(m[4], m[5], m[6]);
    const without = rest.replace(m[0], ' ');
    if (from != null && to != null) {
      const start = nearPlan(from, plan);
      const length = (((to - from) % DAY) + DAY) % DAY;
      const working = asWorkingTime(start, start + length, plan);
      // Next to other words a short time belongs to them ("Sitzung 10-11 Uhr"), not to the shift.
      const wholeShift = length >= plan.end - plan.start - 60;
      if (working && (wholeShift || (tasks.length === 0 && saysNothingMore(without)))) {
        span = working;
        rest = without;
      }
    }
  } else if (ranges.length === 0) {
    const sides = [...rest.matchAll(ONE_SIDED)];
    if (sides.length === 1) {
      const m = sides[0];
      const time = minutes(m[2], m[3], m[4]);
      const without = rest.replace(m[0], ' ');
      if (time != null && saysNothingMore(without)) {
        if (tasks.length > 0) {
          // "Puzzle bis 18 Uhr": until then the task, the shift stays as planned.
          rest = without;
        } else {
          const at = nearPlan(time, plan);
          const working =
            m[1].toLowerCase() === 'ab'
              ? asWorkingTime(at, plan.end, plan)
              : asWorkingTime(plan.start, at <= plan.start ? at + DAY : at, plan);
          if (working) {
            span = working;
            rest = without;
          }
        }
      }
    }
  }

  return { ...span, tasks, open: !saysNothingMore(rest) };
}
