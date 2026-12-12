import type { EventRadarEventDto } from '@housekeeping/shared';

/** A show that runs on several dates is one series when the gap between two dates is at most this. */
const MAX_GAP_MS = 21 * 86_400_000;

function seriesKey(ev: EventRadarEventDto): string {
  const title = ev.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${ev.city}|${title}`;
}

/**
 * Repeated performances: same title and city, each date at most 21 days after the previous one.
 * Returns, for every event that belongs to a series of two or more, the whole series (by start).
 * Holidays are never grouped.
 */
export function buildSeries(events: EventRadarEventDto[]): Map<string, EventRadarEventDto[]> {
  const byKey = new Map<string, EventRadarEventDto[]>();
  for (const ev of events) {
    if (ev.size === 'INFO') continue;
    const key = seriesKey(ev);
    const list = byKey.get(key);
    if (list) list.push(ev);
    else byKey.set(key, [ev]);
  }
  const out = new Map<string, EventRadarEventDto[]>();
  for (const list of byKey.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    let run: EventRadarEventDto[] = [list[0]];
    const flush = () => {
      if (run.length >= 2) for (const ev of run) out.set(ev.id, run);
    };
    for (let i = 1; i < list.length; i++) {
      const gap = new Date(list[i].startsAt).getTime() - new Date(list[i - 1].endsAt).getTime();
      if (gap <= MAX_GAP_MS) run.push(list[i]);
      else {
        flush();
        run = [list[i]];
      }
    }
    flush();
  }
  return out;
}
