'use client';

import type {
  ReviewCardDesign,
  ReviewPrintFormat,
  ReviewQrCodeRow,
  ReviewQrMaterial,
  ReviewQrPlacement,
  ReviewQrSettings,
  ReviewQrStats,
} from '@housekeeping/shared';
import { api, getTokens, refreshAccess } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

export type NewReviewQrCode = {
  name: string;
  placement: ReviewQrPlacement;
  material: ReviewQrMaterial;
  design?: ReviewCardDesign;
  quantity?: number;
};

export const reviewQrApi = {
  stats: (range: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (range.from) qs.set('from', range.from);
    if (range.to) qs.set('to', range.to);
    return api<ReviewQrStats>(`/review-qr/stats?${qs}`);
  },
  create: (body: NewReviewQrCode) =>
    api<ReviewQrCodeRow>('/review-qr/codes', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: string, body: { name?: string; quantity?: number | null; active?: boolean }) =>
    api<ReviewQrCodeRow>(`/review-qr/codes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  settings: () => api<ReviewQrSettings>('/review-qr/settings'),
  updateSettings: (body: Partial<ReviewQrSettings>) =>
    api<ReviewQrSettings>('/review-qr/settings', { method: 'PATCH', body: JSON.stringify(body) }),
};

/** Saves the print file; a plain link cannot send the login. */
export async function downloadPrintFile({ id, slug }: ReviewQrCodeRow, format: ReviewPrintFormat): Promise<void> {
  const load = (access: string | null) =>
    fetch(`${API_BASE}/review-qr/codes/${id}/print?format=${format}`, {
      headers: access ? { Authorization: `Bearer ${access}` } : {},
    });
  let res = await load(getTokens().access);
  if (res.status === 401) res = await load(await refreshAccess());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1];
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name ?? `qr-${slug}-${format}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
