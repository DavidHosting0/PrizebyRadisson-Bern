import type { NotificationDto } from '@housekeeping/shared';
import { toDesktopPath } from '@/lib/phone-mode';

/** The team chat of any area, on the PC (`/r/chat`) or in the phone view (`/r/m/chat`). */
export function isChatPath(path: string): boolean {
  return /\/chat(\/|$)/.test(path);
}

/**
 * The person already has the page open where the news appears by itself. A reminder or a
 * cancellation is easy to miss in a list, so these are always announced.
 */
export function isShownOnPage(n: Pick<NotificationDto, 'type' | 'linkPath'>, path: string): boolean {
  if (n.type === 'SERVICE_REQUEST_URGENT_OPEN' || n.type === 'SERVICE_REQUEST_CANCELLED') return false;
  if (isChatPath(n.linkPath)) return isChatPath(path);
  const page = toDesktopPath(path);
  return page === n.linkPath || page.startsWith(`${n.linkPath}/`);
}
