/**
 * Supervisor sidebar areas (left rail). Each page of SUPERVISOR_NAV belongs to exactly one area;
 * pages a user may not open are filtered out before the areas are built.
 */
export type SupervisorAreaId =
  | 'start'
  | 'chat'
  | 'forecast'
  | 'board'
  | 'cleaning'
  | 'rooms'
  | 'service'
  | 'team'
  | 'setup';

export type SupervisorAreaDef = { id: SupervisorAreaId; hrefs: string[] };

export const SUPERVISOR_AREAS: SupervisorAreaDef[] = [
  { id: 'start', hrefs: ['/s', '/s/monitor-map', '/s/event-radar'] },
  { id: 'chat', hrefs: ['/s/chat'] },
  { id: 'forecast', hrefs: ['/s/forecast'] },
  /** One wide page: the sidebar hides its page list while the board is open. */
  { id: 'board', hrefs: ['/s/board'] },
  { id: 'cleaning', hrefs: ['/s/open-tasks', '/s/departures'] },
  { id: 'rooms', hrefs: ['/s/floor-plan', '/s/room-management', '/s/damages'] },
  { id: 'service', hrefs: ['/s/requests', '/s/lost'] },
  { id: 'team', hrefs: ['/s/schichtplan', '/s/performance'] },
  /** Settings pages, shown at the bottom of the rail. */
  { id: 'setup', hrefs: ['/s/room-tasks', '/s/public-areas'] },
];
