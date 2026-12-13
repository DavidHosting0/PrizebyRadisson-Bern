/**
 * Morning brief ("Morgentext"): the daily post the reception team shares in hotelkit.
 * Figures come from the EMMA House Status Dashboard, the roster from the shift plan.
 * The card text is always German; only the dialog around it is translated.
 */

export type MorningBriefFigures = {
  arrivals: number;
  departures: number;
  /** Rooms occupied tonight minus today's arrivals. */
  stayovers: number;
  departuresTomorrow: number | null;
  /** Rooms occupied tonight (dashboard "Occupancy"). */
  occupiedRooms: number;
  /** Dashboard "7 Days Occupancy" chart value for today, e.g. 64.32. */
  occupancyPercent: number;
};

export type MorningBriefShiftRow = {
  /** "Früh", "Spät", "Nacht", "Küche", "Housekeeping", … */
  label: string;
  /** Hotel local time "HH:MM". */
  start: string;
  end: string;
  names: string[];
};

export type MorningBriefSection = {
  key: 'RECEPTION' | 'TEAMS';
  title: string;
  rows: MorningBriefShiftRow[];
};

export type MorningBriefVipArrival = {
  /** EMMA VIP level text, e.g. "R3 VIP", "R2 Premium". */
  label: string;
  room: string | null;
};

/** Extra lines for "Heute wichtig", read in the same dashboard request as the figures. */
export type MorningBriefHighlights = {
  /** Today's R3 and R2 arrivals; null when EMMA did not answer that part. */
  vipArrivals: MorningBriefVipArrival[] | null;
  groupsToday: { arrivals: number; departures: number };
  /** Days of the coming week with group arrivals. */
  upcomingGroupArrivals: { dateIso: string; arrivals: number }[];
  /** Dashboard "Availability" for tonight (negative = overbooked). */
  freeRoomsTonight: number | null;
  tomorrow: { arrivals: number; occupancyPercent: number | null } | null;
  earlyCheckIns: number | null;
  lateCheckOuts: number | null;
  /** Remark field of the dashboard. */
  remark: string | null;
};

export type MorningBrief = {
  /** Hotel calendar day the brief is for (YYYY-MM-DD). */
  dateIso: string;
  generatedAt: string;
  figures: MorningBriefFigures | null;
  highlights: MorningBriefHighlights | null;
  /** When the figures were read from EMMA. */
  figuresAt: string | null;
  /** Why figures are missing (EMMA off, session expired, …). */
  figuresError: string | null;
  sections: MorningBriefSection[];
};

export const MORNING_BRIEF_GREETING = 'Guten Morgen';

/** "Samstag, 12. Dezember 2026" */
export function formatMorningBriefDate(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00.000Z`);
  return new Intl.DateTimeFormat('de-CH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

/** 64.32 → "64,32 %" */
export function formatOccupancyPercent(percent: number): string {
  return `${percent.toFixed(2).replace('.', ',')} %`;
}

export type MorningBriefStat = { label: string; value: string; hint?: string };

/** The five numbers in card order; "–" when EMMA figures are missing. */
export function morningBriefStats(figures: MorningBriefFigures | null): MorningBriefStat[] {
  const n = (v: number | null | undefined) => (v == null ? '–' : String(v));
  return [
    { label: 'Anreisen', value: n(figures?.arrivals) },
    { label: 'Abreisen', value: n(figures?.departures) },
    { label: 'Bleiber', value: n(figures?.stayovers) },
    { label: 'Abreisen morgen', value: n(figures?.departuresTomorrow) },
    {
      label: 'Belegung',
      value: figures ? formatOccupancyPercent(figures.occupancyPercent) : '–',
      hint: figures ? `${figures.occupiedRooms} Zimmer` : undefined,
    },
  ];
}

export const MORNING_BRIEF_HIGHLIGHTS_TITLE = 'Heute wichtig';

const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** "2026-12-16" → "Mi 16.12." */
export function formatMorningBriefShortDate(dateIso: string): string {
  const d = new Date(`${dateIso}T12:00:00.000Z`);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${WEEKDAYS_SHORT[d.getUTCDay()]} ${dd}.${mm}.`;
}

function roomSortKey(room: string | null): number {
  const n = room == null ? NaN : parseInt(room, 10);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

export type MorningBriefInfoRow = { label: string; value: string };

/**
 * "Heute wichtig" lines. VIP, groups, free rooms and tomorrow always show;
 * early check-ins, late check-outs and the remark only when there is something.
 */
export function morningBriefHighlightRows(h: MorningBriefHighlights | null): MorningBriefInfoRow[] {
  if (!h) return [];
  const rows: MorningBriefInfoRow[] = [];

  if (h.vipArrivals) {
    const byLabel = new Map<string, (string | null)[]>();
    for (const v of h.vipArrivals) {
      if (!byLabel.has(v.label)) byLabel.set(v.label, []);
      byLabel.get(v.label)!.push(v.room);
    }
    const labels = [...byLabel.keys()].sort((a, b) => b.localeCompare(a, 'de'));
    rows.push({
      label: 'VIP-Anreisen',
      value: labels.length
        ? labels
            .map((label) => {
              const rooms = byLabel
                .get(label)!
                .sort((a, b) => roomSortKey(a) - roomSortKey(b))
                .map((r) => r ?? 'ohne Zimmer');
              return `${label}: ${rooms.join(', ')}`;
            })
            .join(' · ')
        : 'keine',
    });
  }

  const groups: string[] = [];
  if (h.groupsToday.arrivals > 0) groups.push(`heute ${h.groupsToday.arrivals} Anreisen`);
  if (h.groupsToday.departures > 0) groups.push(`heute ${h.groupsToday.departures} Abreisen`);
  for (const g of h.upcomingGroupArrivals) {
    groups.push(`${formatMorningBriefShortDate(g.dateIso)}: ${g.arrivals} Anreisen`);
  }
  rows.push({ label: 'Gruppen', value: groups.length ? groups.join(' · ') : 'keine' });

  if (h.freeRoomsTonight != null) {
    rows.push({
      label: 'Freie Zimmer',
      value:
        h.freeRoomsTonight >= 0
          ? `${h.freeRoomsTonight} heute Nacht`
          : `keine, überbucht um ${-h.freeRoomsTonight}`,
    });
  }

  if (h.tomorrow) {
    const pct = h.tomorrow.occupancyPercent;
    rows.push({
      label: 'Morgen',
      value: `${h.tomorrow.arrivals} Anreisen${pct == null ? '' : ` · ${formatOccupancyPercent(pct)} Belegung`}`,
    });
  }

  if (h.earlyCheckIns) rows.push({ label: 'Early Check-in', value: String(h.earlyCheckIns) });
  if (h.lateCheckOuts) rows.push({ label: 'Late Check-out', value: String(h.lateCheckOuts) });

  const remark = h.remark?.replace(/\s+/g, ' ').trim();
  if (remark) rows.push({ label: 'Hinweis', value: remark.length > 300 ? `${remark.slice(0, 299)}…` : remark });

  return rows;
}

function rowTime(row: MorningBriefShiftRow): string {
  return `${row.start}–${row.end}`;
}

/** Plain-text version (fallback for editors that drop tables). */
export function morningBriefPlainText(brief: MorningBrief): string {
  const lines: string[] = [
    MORNING_BRIEF_GREETING,
    formatMorningBriefDate(brief.dateIso),
    '',
  ];
  for (const s of morningBriefStats(brief.figures)) {
    lines.push(`${s.label}: ${s.value}${s.hint ? ` (${s.hint})` : ''}`);
  }
  const highlights = morningBriefHighlightRows(brief.highlights);
  if (highlights.length) {
    lines.push('', MORNING_BRIEF_HIGHLIGHTS_TITLE);
    for (const row of highlights) lines.push(`${row.label}: ${row.value}`);
  }
  for (const section of brief.sections) {
    if (section.rows.length === 0) continue;
    lines.push('', section.title);
    for (const row of section.rows) {
      lines.push(`${row.label} ${rowTime(row)}: ${row.names.join(', ')}`);
    }
  }
  return lines.join('\n');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Card colors, shared by the HTML table and the PNG so both look the same.
 * hotelkit pink (#FF3399) for the header and accents, neutral grays for the roster.
 */
export const MORNING_BRIEF_COLORS = {
  headerBg: '#FF3399',
  headerText: '#FFFFFF',
  headerSub: '#FFE3F1',
  statsBg: '#FFF0F7',
  statsLine: '#FFC7E3',
  statsLabel: '#C2186F',
  statsValue: '#3D0A24',
  sectionBg: '#F4F4F5',
  sectionText: '#3F3F46',
  rowLine: '#E4E4E7',
  rowText: '#27272A',
  rowMuted: '#71717A',
  cardBg: '#FFFFFF',
  cardBorder: '#E4E4E7',
} as const;

/**
 * Table with inline styles for the clipboard (`text/html`). Editors that keep
 * pasted tables show the card; others fall back to the plain text.
 */
export function morningBriefHtml(brief: MorningBrief): string {
  const c = MORNING_BRIEF_COLORS;
  const font = 'font-family:Arial,Helvetica,sans-serif;';
  const cell = `padding:6px 12px;border-top:1px solid ${c.rowLine};`;
  const stats = morningBriefStats(brief.figures);
  const statCells = stats
    .map(
      (s) =>
        `<td style="${font}padding:8px 12px;background:${c.statsBg};vertical-align:top;">` +
        `<div style="font-size:12px;color:${c.statsLabel};">${escapeHtml(s.label)}</div>` +
        `<div style="font-size:20px;font-weight:bold;color:${c.statsValue};">${escapeHtml(s.value)}</div>` +
        (s.hint ? `<div style="font-size:12px;color:${c.statsLabel};">${escapeHtml(s.hint)}</div>` : '') +
        `</td>`,
    )
    .join('');
  const sectionHead = (title: string) =>
    `<tr><td colspan="${stats.length}" style="${font}${cell}background:${c.sectionBg};` +
    `font-size:13px;font-weight:bold;color:${c.sectionText};">${escapeHtml(title)}</td></tr>`;
  const highlights = morningBriefHighlightRows(brief.highlights);
  const highlightRows = highlights.length
    ? sectionHead(MORNING_BRIEF_HIGHLIGHTS_TITLE) +
      highlights
        .map(
          (row) =>
            `<tr>` +
            `<td style="${font}${cell}font-size:14px;color:${c.rowMuted};white-space:nowrap;">${escapeHtml(row.label)}</td>` +
            `<td colspan="${stats.length - 1}" style="${font}${cell}font-size:14px;color:${c.rowText};">${escapeHtml(row.value)}</td>` +
            `</tr>`,
        )
        .join('')
    : '';
  const sectionRows = brief.sections
    .filter((section) => section.rows.length > 0)
    .map((section) => {
      const head = sectionHead(section.title);
      const body = section.rows
        .map(
          (row) =>
            `<tr>` +
            `<td style="${font}${cell}font-size:14px;color:${c.rowText};">${escapeHtml(row.label)}</td>` +
            `<td style="${font}${cell}font-size:14px;color:${c.rowMuted};white-space:nowrap;">${escapeHtml(rowTime(row))}</td>` +
            `<td colspan="${stats.length - 2}" style="${font}${cell}font-size:14px;color:${c.rowText};">${escapeHtml(row.names.join(', '))}</td>` +
            `</tr>`,
        )
        .join('');
      return head + body;
    })
    .join('');
  return (
    `<table style="border-collapse:collapse;border:1px solid ${c.cardBorder};background:${c.cardBg};">` +
    `<tr><td colspan="${stats.length}" style="${font}padding:12px;background:${c.headerBg};">` +
    `<div style="font-size:20px;font-weight:bold;color:${c.headerText};">${MORNING_BRIEF_GREETING}</div>` +
    `<div style="font-size:13px;color:${c.headerSub};">${escapeHtml(formatMorningBriefDate(brief.dateIso))}</div>` +
    `</td></tr>` +
    `<tr>${statCells}</tr>` +
    highlightRows +
    sectionRows +
    `</table>`
  );
}
