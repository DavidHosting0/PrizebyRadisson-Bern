import type { HousePart } from '@/lib/occupancy-forecast';

/**
 * One colour per movement, the same in the table, the tiles and the house bar. Checked for colour
 * blindness and contrast on the card colour #1A2332; numbers always stand next to the marks.
 */
export const MOVE_COLOR = {
  arrivals: '#00A888',
  departures: '#E76624',
  stays: '#338CED',
} as const;

export const HOUSE_PART_STYLE: Record<HousePart['id'], { background: string; ink: string }> = {
  stays: { background: MOVE_COLOR.stays, ink: '#0B1220' },
  arrivals: { background: MOVE_COLOR.arrivals, ink: '#0B1220' },
  free: { background: '#40526C', ink: '#F1F5F9' },
  blocked: { background: '#64748B', ink: '#0B1220' },
};
