import { useCallback, useSyncExternalStore } from 'react';
import { useAuth } from './auth-context';
import { applyTheme, chooseTheme, loadTheme, watchTheme, type Theme } from './theme';

let theme: Theme = 'dark';
const listeners = new Set<() => void>();

function show(next: Theme) {
  theme = next;
  applyTheme(next);
  listeners.forEach((tell) => tell());
}

/** Before the first picture, or a light panel would flash dark. */
export async function startTheme() {
  watchTheme(show);
  show(await loadTheme());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** Light or dark look of the panel; the choice is kept per user. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const { user } = useAuth();
  const now = useSyncExternalStore(subscribe, () => theme);
  const choose = useCallback((next: Theme) => void (user && chooseTheme(user.id, next)), [user]);
  return [now, choose];
}
