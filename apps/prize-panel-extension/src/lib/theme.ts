import { STORAGE_KEYS, storageSet } from './storage';

export type Theme = 'dark' | 'light';

/** What lies on the web page itself: frame of the panel, its button and the chat message. The panel has its own colours in panel/index.css. */
export const CHROME: Record<
  Theme,
  Record<'surface' | 'line' | 'text' | 'muted' | 'chip' | 'hover' | 'focus' | 'button' | 'buttonLine' | 'logo', string>
> = {
  dark: {
    surface: '#18212f',
    line: '#2a374b',
    text: '#f1f5f9',
    muted: '#94a3b8',
    chip: '#263347',
    hover: '#263347',
    focus: '#4a7fb2',
    button: '#18212f',
    buttonLine: '#2a374b',
    logo: 'brightness(0) invert(1)',
  },
  light: {
    surface: '#fff',
    line: '#dde3eb',
    text: '#1b2533',
    muted: '#59677a',
    chip: '#eef1f5',
    hover: '#eef1f5',
    focus: '#97a3b3',
    button: '#fff',
    buttonLine: '#c5ced9',
    logo: 'brightness(0)',
  },
};

/** Counters and dots over the page. */
export const PINK = '#e62e8a';

const themeOf = (value: unknown): Theme => (value === 'light' ? 'light' : 'dark');

/** The look on this computer; dark until somebody chooses light. */
export async function loadTheme(): Promise<Theme> {
  const saved = await chrome.storage.local.get(STORAGE_KEYS.theme);
  return themeOf(saved[STORAGE_KEYS.theme]);
}

export function watchTheme(onChange: (theme: Theme) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    const change = area === 'local' && changes[STORAGE_KEYS.theme];
    if (change) onChange(themeOf(change.newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

async function choices(): Promise<Record<string, Theme>> {
  const saved = await chrome.storage.local.get(STORAGE_KEYS.themeChoices);
  return (saved[STORAGE_KEYS.themeChoices] as Record<string, Theme> | undefined) ?? {};
}

/** Several people share the computers at the desk, so everybody gets their own choice back when they sign in, as on the website. */
export async function loadThemeOf(userId: string) {
  await storageSet({ [STORAGE_KEYS.theme]: themeOf((await choices())[userId]) });
}

export async function chooseTheme(userId: string, theme: Theme) {
  await storageSet({ [STORAGE_KEYS.theme]: theme, [STORAGE_KEYS.themeChoices]: { ...(await choices()), [userId]: theme } });
}

export function applyTheme(theme: Theme) {
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
}
