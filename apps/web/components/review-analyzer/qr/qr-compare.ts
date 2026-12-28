import type { ReviewQrCodeRow } from '@housekeeping/shared';

export const QR_GROUPINGS = ['code', 'placement', 'material'] as const;
export type QrGrouping = (typeof QR_GROUPINGS)[number];

export type QrCompareRow = {
  key: string;
  scans: number;
  /** Scans per displayed piece; null as long as a number of pieces is missing. */
  perPiece: number | null;
  /** Share of all scans in the comparison, 0–1. */
  share: number | null;
};

/** Codes, places or kinds next to each other, the most scanned first. */
export function compareQrCodes(codes: ReviewQrCodeRow[], grouping: QrGrouping): QrCompareRow[] {
  const total = codes.reduce((n, c) => n + c.scans, 0);
  const groups = new Map<string, ReviewQrCodeRow[]>();
  for (const code of codes) {
    const key = grouping === 'code' ? code.id : code[grouping];
    groups.set(key, [...(groups.get(key) ?? []), code]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const scans = list.reduce((n, c) => n + c.scans, 0);
      // Without every number of pieces the value would look better than it is.
      const pieces = list.every((c) => c.quantity) ? list.reduce((n, c) => n + (c.quantity ?? 0), 0) : 0;
      return {
        key,
        scans,
        perPiece: pieces ? scans / pieces : null,
        share: total ? scans / total : null,
      };
    })
    .sort((a, b) => b.scans - a.scans);
}
