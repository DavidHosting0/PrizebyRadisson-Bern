/**
 * Reception sidebar areas (left rail). Each page of RECEPTION_NAV belongs to exactly one area;
 * pages a user may not open are filtered out before the areas are built.
 */
export type ReceptionAreaId =
  | 'start'
  | 'guests'
  | 'service'
  | 'rooms'
  | 'inbox'
  | 'shift'
  | 'reviews'
  | 'backup';

export type ReceptionAreaDef = { id: ReceptionAreaId; hrefs: string[] };

export const RECEPTION_AREAS: ReceptionAreaDef[] = [
  { id: 'start', hrefs: ['/r', '/r/monitor-map'] },
  {
    id: 'guests',
    hrefs: ['/r/arrivals', '/r/room-suggestions', '/r/arrival-check', '/r/in-house', '/r/reservations'],
  },
  {
    id: 'service',
    hrefs: ['/r/requests', '/r/fruehstueck-sonderwuensche', '/r/leihartikel', '/r/lost', '/r/beschwerden'],
  },
  { id: 'rooms', hrefs: ['/r/rooms', '/r/floor-plan', '/r/room-management', '/r/damages'] },
  { id: 'inbox', hrefs: ['/r/chat', '/r/puzzle'] },
  { id: 'shift', hrefs: ['/r/schichtuebergabe', '/r/todo', '/r/schichtplan', '/r/guides'] },
  {
    id: 'reviews',
    hrefs: [
      '/r/review-analyzer',
      '/r/review-analyzer/reviews',
      '/r/review-analyzer/problems',
      '/r/review-analyzer/strengths',
      '/r/review-analyzer/trends',
      '/r/review-analyzer/reports',
      '/r/review-analyzer/alerts',
      '/r/review-analyzer/settings',
    ],
  },
  /** Shown at the bottom of the rail, only when the backup page is visible. */
  { id: 'backup', hrefs: ['/r/front-office/backup'] },
];

/** The most specific nav href that matches the current path (`/r` only matches exactly). */
export function matchNavHref(path: string, hrefs: string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    const hit = href === '/r' ? path === '/r' : path === href || path.startsWith(`${href}/`);
    if (hit && (!best || href.length > best.length)) best = href;
  }
  return best;
}
