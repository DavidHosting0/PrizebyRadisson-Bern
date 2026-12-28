'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/lib/auth-context';
import { THEME_LAST_KEY, THEME_USERS_KEY, type Theme } from '@/lib/theme';

type ThemeCtx = {
  /** What is on screen now. */
  theme: Theme;
  /** Saves the choice of the signed-in user on this device. */
  setTheme: (theme: Theme) => void;
};

const Ctx = createContext<ThemeCtx>({ theme: 'dark', setTheme: () => {} });

const BROWSER_BAR: Record<Theme, string> = { dark: '#1A2332', light: '#ffffff' };
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function readChoices(): Record<string, Theme> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(THEME_USERS_KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? (raw as Record<string, Theme>) : {};
  } catch {
    return {};
  }
}

function readLast(): Theme {
  try {
    return window.localStorage.getItem(THEME_LAST_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function store(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage full or blocked: the choice lasts until the page is reloaded */
  }
}

/**
 * Light or dark, chosen by each user. The choice is kept per user id because several people
 * share the front office computers. Without a user (sign-in, help pages) the last choice on this
 * device stays. The light colours come from theme/light-theme.cjs and apply while <html> has
 * data-theme="light".
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [choices, setChoices] = useState<Record<string, Theme> | null>(null);

  useIsoLayoutEffect(() => setChoices(readChoices()), []);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_USERS_KEY) setChoices(readChoices());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const userId = user?.id;
  const ready = !loading && choices !== null;
  const theme: Theme = !ready ? 'dark' : !userId ? readLast() : choices[userId] === 'light' ? 'light' : 'dark';

  useIsoLayoutEffect(() => {
    // Until the user is known, the page keeps what the script in the root layout has set.
    if (!ready) return;
    if (theme === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_BAR[theme]);
  }, [ready, theme]);

  useEffect(() => {
    if (ready && userId) store(THEME_LAST_KEY, theme);
  }, [ready, userId, theme]);

  const setTheme = useCallback(
    (next: Theme) => {
      if (!userId) return;
      const all = { ...readChoices(), [userId]: next };
      store(THEME_USERS_KEY, JSON.stringify(all));
      setChoices(all);
    },
    [userId],
  );

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  return useContext(Ctx);
}
