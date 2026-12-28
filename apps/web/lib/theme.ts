export type Theme = 'dark' | 'light';

/** `{ [userId]: 'light' | 'dark' }`: the choice of everyone who uses this device. */
export const THEME_USERS_KEY = 'hk_theme';
/** Choice of whoever was signed in last, for the first paint and the pages without a user. */
export const THEME_LAST_KEY = 'hk_theme_last';

/** Runs before the first paint, so a reload in the light theme does not flash dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem('${THEME_LAST_KEY}')==='light')document.documentElement.dataset.theme='light'}catch(e){}`;
