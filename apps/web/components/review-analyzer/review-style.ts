import type { ReviewScoreBands } from '@housekeeping/shared';

/** Colours of the review charts, checked for colour blindness and contrast on the dark surface. */
export const REVIEW_COLORS = {
  /** The hotel's average: brand pink, the one accent on the page. */
  average: '#E62E8A',
  /** Last year, only as context. */
  yearAgo: '#94a3b8',
  scans: '#338ced',
  grid: 'rgba(148,163,184,0.14)',
  axis: '#94a3b8',
  surface: '#141d2a',
} as const;

/** Order and colour of the three score groups are the same everywhere. */
export const SCORE_BANDS: Array<{ key: keyof ReviewScoreBands; color: string }> = [
  { key: 'top', color: '#1a9d72' },
  { key: 'middle', color: '#c98a1f' },
  { key: 'low', color: '#e0526b' },
];
