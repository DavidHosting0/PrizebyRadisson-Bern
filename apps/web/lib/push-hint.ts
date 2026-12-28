/** Why the hint about notifications is shown above the page; each reason is closed for itself. */
export type PushHint = 'install' | 'enable' | 'blocked' | 'server';

/** The hint comes back after this time while notifications are still off. */
const CLOSED_MS = 7 * 86_400_000;

const storageKey = (hint: PushHint) => `hk_push_hint_closed_${hint}`;

export function isHintClosed(hint: PushHint, now = Date.now()): boolean {
  try {
    const closedAt = Number(localStorage.getItem(storageKey(hint)));
    return closedAt > 0 && now - closedAt < CLOSED_MS;
  } catch {
    return false;
  }
}

export function closeHint(hint: PushHint, now = Date.now()): void {
  try {
    localStorage.setItem(storageKey(hint), String(now));
  } catch {
    // Private mode without storage: the hint is back on the next page.
  }
}
