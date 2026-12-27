import { PHONE_MODE_KEYS } from '@/lib/phone-mode';

export type Theme = 'dark' | 'light';

/** `{ [userId]: 'light' | 'dark' }`: the choice of everyone who uses this device. */
export const THEME_USERS_KEY = 'hk_theme';
/** Choice of whoever was signed in last, for the first paint. */
export const THEME_LAST_KEY = 'hk_theme_last';

/** Areas with a light theme: the front office, and the supervisor in the phone mode. */
const LIGHT_AREAS = /^\/r(\/|$)/;
const LIGHT_AREAS_PHONE = /^\/s(\/|$)/;

export function hasLightTheme(path: string | null, supervisorPhoneMode: boolean): boolean {
  return LIGHT_AREAS.test(path ?? '') || (supervisorPhoneMode && LIGHT_AREAS_PHONE.test(path ?? ''));
}

/** Runs before the first paint, so a reload in the light theme does not flash dark. */
export const THEME_SCRIPT = `try{var p=location.pathname,s=localStorage;if(s.getItem('${THEME_LAST_KEY}')==='light'&&(${LIGHT_AREAS}.test(p)||(s.getItem('${PHONE_MODE_KEYS.supervisor}')==='1'&&${LIGHT_AREAS_PHONE}.test(p))))document.documentElement.dataset.theme='light'}catch(e){}`;
