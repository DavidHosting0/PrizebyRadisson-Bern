/** Link previews and search engines open addresses too, but nobody has scanned anything. */
const ROBOT = /bot\b|crawl|spider|preview|facebookexternalhit|whatsapp|slurp|curl|wget|python/i;

/** Set by the staff app (lib/locale-context); guests never open it. */
const STAFF_COOKIE = /(?:^|;\s*)hk_locale=/;

/** Whether opening a printed address counts as a scan by a guest. */
export function isGuestScan(headers: Headers): boolean {
  if (ROBOT.test(headers.get('user-agent') ?? '')) return false;
  if (/prefetch|prerender/.test(`${headers.get('sec-purpose')} ${headers.get('purpose')}`)) return false;
  return !STAFF_COOKIE.test(headers.get('cookie') ?? '');
}
