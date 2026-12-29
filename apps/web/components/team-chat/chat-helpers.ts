/** Small parts that the team chat and the private chats share. */

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function formatDayLabel(iso: string, t: (key: 'today' | 'yesterday') => string): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return t('today');
  if (sameDay(d, yesterday)) return t('yesterday');
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export function truncateBody(s: string, max = 100) {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

/** The mouse is on marked text: there the menu of the browser is wanted, it can copy the text. */
export function isOnMarkedText(e: { target: EventTarget }): boolean {
  const marked = window.getSelection();
  return !!marked && !marked.isCollapsed && marked.containsNode(e.target as Node, true);
}

const NEAR_BOTTOM_THRESHOLD_PX = 80;

/**
 * With `flex-col-reverse`, the scroll origin is the visual bottom (newest messages):
 * scrollTop is 0 there and turns negative as you scroll up (current Chrome, Safari and
 * Firefox; very old engines counted up instead). So always use the absolute value.
 * No scroll-into-view needed on open — the browser starts there.
 */
export function distanceFromLatest(el: HTMLElement): number {
  return Math.abs(el.scrollTop);
}

/** Pixels left until the visual top (the oldest loaded message). */
export function distanceFromOldest(el: HTMLElement): number {
  return el.scrollHeight - el.clientHeight - distanceFromLatest(el);
}

export function isNearLatest(el: HTMLElement, threshold = NEAR_BOTTOM_THRESHOLD_PX): boolean {
  return distanceFromLatest(el) <= threshold;
}

/** Only devices with an on-screen keyboard move the message field; with a mouse the page stays as it is. */
export function hasTouchKeyboard(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}
