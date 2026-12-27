import { pickGuestLanguage, renderGuestReviewPage } from '@/lib/guest-review-page';

/** Guest page behind the printed QR codes; see lib/guest-review-page. */
export function GET(req: Request, { params }: { params: { slug: string } }) {
  const html = renderGuestReviewPage({
    slug: params.slug,
    language: pickGuestLanguage(new URL(req.url).searchParams.get('l'), req.headers.get('accept-language')),
    apiBase: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1',
  });
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-cache',
      Vary: 'Accept-Language',
    },
  });
}
