import { DEFAULT_REVIEW_QR_SETTINGS } from '@housekeeping/shared';
import { isGuestScan } from '@/lib/review-redirect';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

/**
 * Address behind the printed QR codes: counts the scan and sends the guest straight on to
 * Booking.com. If the API does not answer, only the count is missing.
 */
async function forward(req: Request, slug: string, count: boolean): Promise<Response> {
  let url = DEFAULT_REVIEW_QR_SETTINGS.bookingReviewUrl;
  const path = count ? `${encodeURIComponent(slug.toLowerCase())}/scan` : 'target';
  try {
    const res = await fetch(`${API_BASE}/public/review-qr/${path}`, {
      method: count ? 'POST' : 'GET',
      headers: { 'X-Forwarded-For': req.headers.get('x-forwarded-for') ?? '' },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    url = ((await res.json()) as { url: string }).url;
  } catch (e) {
    console.error(`QR code "${slug}": API not reached, scan not counted`, e);
  }
  return new Response(null, {
    status: 302,
    headers: { Location: url, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

type Context = { params: { slug: string } };

export const GET = (req: Request, { params }: Context) => forward(req, params.slug, isGuestScan(req.headers));

/** Next would answer HEAD with GET and count it. */
export const HEAD = (req: Request, { params }: Context) => forward(req, params.slug, false);
