export type Theme = 'dark' | 'light';

/** `{ [userId]: 'light' | 'dark' }`: the choice of everyone who uses this device. */
export const THEME_USERS_KEY = 'hk_theme';
/** Choice of whoever was signed in last, for the first paint. */
export const THEME_LAST_KEY = 'hk_theme_last';

/** Areas that have a light theme. So far only the front office. */
const LIGHT_AREAS = /^\/r(\/|$)/;

export function hasLightTheme(path: string | null): boolean {
  return LIGHT_AREAS.test(path ?? '');
}

/** Runs before the first paint, so a reload in the light theme does not flash dark. */
export const THEME_SCRIPT = `try{if(${LIGHT_AREAS}.test(location.pathname)&&localStorage.getItem('${THEME_LAST_KEY}')==='light')document.documentElement.dataset.theme='light'}catch(e){}`;
