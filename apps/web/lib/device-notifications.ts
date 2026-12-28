/**
 * The messages this device already shows outside the app, see public/sw.js. What somebody reads in
 * the app goes away there as well, and with it on a watch that mirrors the phone.
 */

type Shown = { id?: string; group?: unknown };

async function close(isRead: (n: Notification, data: Shown) => boolean) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    for (const n of (await reg?.getNotifications()) ?? []) {
      if (isRead(n, (n.data as Shown | null) ?? {})) n.close();
    }
  } catch {
    // They stay until somebody swipes them away.
  }
}

export const closeOnDevice = (notificationId: string) => close((_, { id }) => id === notificationId);
export const closeAllOnDevice = () => close(() => true);
export const closeChatOnDevice = () => close((n) => n.tag.startsWith('hk-chat'));
export const closeDirectOnDevice = (personId: string) => close((n) => n.tag === `hk-direct-${personId}`);

/** The number on the icon of the app on the home screen. */
export function showUnreadOnIcon(count: number) {
  void navigator.setAppBadge?.(count).catch(() => undefined);
}
