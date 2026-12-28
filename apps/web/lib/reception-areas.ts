/**
 * Reception sidebar areas (left rail). Each page of RECEPTION_NAV belongs to exactly one area;
 * pages a user may not open are filtered out before the areas are built.
 */
export type ReceptionAreaId =
  | 'start'
  | 'chat'
  | 'forecast'
  | 'guests'
  | 'arrivalCheck'
  | 'bernticket'
  | 'service'
  | 'rooms'
  | 'puzzle'
  | 'shift'
  | 'guides'
  | 'reviews'
  | 'backup';

export type ReceptionAreaDef = { id: ReceptionAreaId; hrefs: string[] };

export const RECEPTION_AREAS: ReceptionAreaDef[] = [
  { id: 'start', hrefs: ['/r', '/r/monitor-map', '/r/event-radar'] },
  { id: 'chat', hrefs: ['/r/chat'] },
  { id: 'forecast', hrefs: ['/r/forecast'] },
  {
    id: 'guests',
    hrefs: ['/r/arrivals', '/r/room-suggestions', '/r/in-house', '/r/reservations'],
  },
  { id: 'arrivalCheck', hrefs: ['/r/arrival-check'] },
  /** The BernTicket pages come with feat/bernticket; until then this area has no pages and stays hidden. */
  { id: 'bernticket', hrefs: ['/r/bernticket', '/r/bernticket/import'] },
  {
    id: 'service',
    hrefs: ['/r/requests', '/r/fruehstueck-sonderwuensche', '/r/leihartikel', '/r/lost', '/r/beschwerden'],
  },
  { id: 'rooms', hrefs: ['/r/rooms', '/r/floor-plan', '/r/room-holds', '/r/room-management', '/r/damages'] },
  { id: 'puzzle', hrefs: ['/r/puzzle'] },
  { id: 'shift', hrefs: ['/r/schichtuebergabe', '/r/todo', '/r/schichtplan'] },
  { id: 'guides', hrefs: ['/r/guides'] },
  {
    id: 'reviews',
    hrefs: [
      '/r/review-analyzer',
      '/r/review-analyzer/reviews',
      '/r/review-analyzer/problems',
      '/r/review-analyzer/strengths',
      '/r/review-analyzer/trends',
      '/r/review-analyzer/qr',
      '/r/review-analyzer/reports',
      '/r/review-analyzer/alerts',
      '/r/review-analyzer/settings',
    ],
  },
  /** Shown at the bottom of the rail, only when the backup page is visible. */
  { id: 'backup', hrefs: ['/r/front-office/backup'] },
];
