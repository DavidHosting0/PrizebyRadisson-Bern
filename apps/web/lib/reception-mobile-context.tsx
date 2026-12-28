'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { getPhoneHome, readPhoneMode, storePhoneMode, toDesktopPath, toPhonePath } from '@/lib/phone-mode';

type Ctx = {
  mobileUi: boolean;
  hydrated: boolean;
  enterMobile: () => void;
  exitMobile: () => void;
};

const Context = createContext<Ctx | null>(null);

/**
 * Preference-persisted mobile/desktop mode for the Reception surface.
 * Mirrors the Supervisor implementation so the two roles behave the same way.
 */
export function ReceptionMobileModeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { user } = useAuth();
  const [mobileUi, setMobileUiState] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setMobileUiState(readPhoneMode('reception'));
    setHydrated(true);
  }, []);

  const persistMobile = useCallback((v: boolean) => {
    setMobileUiState(v);
    storePhoneMode('reception', v);
  }, []);

  /** Stays on the page; the start page opens as the first tab of the bottom bar. */
  const enterMobile = useCallback(() => {
    persistMobile(true);
    router.push(path === '/r' ? getPhoneHome(user, 'reception') : toPhonePath(path));
  }, [path, persistMobile, router, user]);

  const exitMobile = useCallback(() => {
    persistMobile(false);
    router.replace(toDesktopPath(path));
  }, [path, persistMobile, router]);

  const value = useMemo(
    () => ({ mobileUi, hydrated, enterMobile, exitMobile }),
    [mobileUi, hydrated, enterMobile, exitMobile],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useReceptionMobileMode() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useReceptionMobileMode must be used within ReceptionMobileModeProvider');
  return ctx;
}
