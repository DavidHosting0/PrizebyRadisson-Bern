import type { Me } from '@/lib/api';
import { getFirstAllowedPath, getHomePath, RECEPTION_MOBILE_NAV } from '@/lib/permission-routes';

/**
 * Phone mode of the front office (`/r`) and the housekeeping supervisor (`/s`), remembered per
 * device. Every page works in it. A few pages have their own phone version under `/r/m` or `/s/m`,
 * which takes the place of the desktop one.
 */
export type PhoneArea = 'reception' | 'supervisor';

export const PHONE_MODE_KEYS: Record<PhoneArea, string> = {
  reception: 'hk_reception_mobile_ui',
  supervisor: 'hk_supervisor_mobile_ui',
};

/** Desktop page → its phone version. */
const PHONE_VERSIONS: Record<string, string> = {
  '/r/requests': '/r/m/requests',
  '/r/rooms': '/r/m/rooms',
  '/r/chat': '/r/m/chat',
  '/r/lost': '/r/m/lost',
  '/s/requests': '/s/m/requests',
  '/s/open-tasks': '/s/m/tasks',
  '/s/chat': '/s/m/chat',
};

/** Phone page (and everything below it) → where the desktop view goes on. Most specific first. */
const DESKTOP_VERSIONS: Array<[string, string]> = [
  ...Object.entries(PHONE_VERSIONS).map(([desktop, phone]): [string, string] => [phone, desktop]),
  ['/s/m/rack', '/s/floor-plan'],
  ['/s/m', '/s'],
  ['/r/m', '/r'],
];

/** The path to show in phone mode; pages without a phone version stay as they are. */
export function toPhonePath(path: string): string {
  return PHONE_VERSIONS[path] ?? path;
}

/** The path to show in the desktop view. */
export function toDesktopPath(path: string): string {
  const hit = DESKTOP_VERSIONS.find(([phone]) => path === phone || path.startsWith(`${phone}/`));
  return hit ? hit[1] : path;
}

const CHANGED = 'hk-phone-mode';

export function readPhoneMode(area: PhoneArea): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(PHONE_MODE_KEYS[area]) === '1';
}

export function storePhoneMode(area: PhoneArea, on: boolean) {
  if (on) window.localStorage.setItem(PHONE_MODE_KEYS[area], '1');
  else window.localStorage.removeItem(PHONE_MODE_KEYS[area]);
  window.dispatchEvent(new Event(CHANGED));
}

/** Calls back when the mode changes here or in another tab. */
export function subscribePhoneMode(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** First page of the phone mode: the first tab of the bottom bar the user may open. */
export function getPhoneHome(user: Me | null | undefined, area: PhoneArea): string {
  return area === 'supervisor' ? '/s/m' : (getFirstAllowedPath(user, RECEPTION_MOBILE_NAV) ?? '/r');
}

/** Where the app opens after signing in. */
export function getStartPath(user: Me | null | undefined): string {
  if (user?.role === 'RECEPTION' && readPhoneMode('reception')) return getPhoneHome(user, 'reception');
  if (user?.role === 'SUPERVISOR' && readPhoneMode('supervisor')) return getPhoneHome(user, 'supervisor');
  return getHomePath(user);
}
