import type { MorningBriefEdits } from '@housekeeping/shared';

/** One entry for the current day; a new day starts without changes. */
const KEY = 'hk_morning_brief_edits';

/** Changes made by hand for this day, kept on this device until the day is over. */
export function loadMorningBriefEdits(dateIso: string): MorningBriefEdits {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      dateIso?: string;
      edits?: MorningBriefEdits;
    } | null;
    if (saved?.dateIso === dateIso && saved.edits) return saved.edits;
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked or unreadable: start without changes */
  }
  return {};
}

export function saveMorningBriefEdits(dateIso: string, edits: MorningBriefEdits | null): void {
  try {
    if (edits) localStorage.setItem(KEY, JSON.stringify({ dateIso, edits }));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the changes last until the dialog closes */
  }
}
