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
import { useQueryClient } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import {
  DEFAULT_LOCALE,
  HOTEL_TIME_ZONE,
  resolveLocale,
  type SupportedLocale,
} from '@housekeeping/shared';
import deMessages from '@/messages/de.json';
import enMessages from '@/messages/en.json';
import ptMessages from '@/messages/pt.json';
import esMessages from '@/messages/es.json';
import trMessages from '@/messages/tr.json';
import ukMessages from '@/messages/uk.json';
import plMessages from '@/messages/pl.json';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { CHAT_ANNOUNCEMENTS_QUERY_KEY } from '@/lib/team-chat-announcements';

const COOKIE_KEY = 'hk_locale';
const MESSAGES: Record<SupportedLocale, typeof deMessages> = {
  de: deMessages,
  en: enMessages,
  pt: ptMessages,
  es: esMessages,
  tr: trMessages,
  uk: ukMessages,
  pl: plMessages,
};

type LocaleCtx = {
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => Promise<void>;
};

const LocaleContext = createContext<LocaleCtx | null>(null);

function readCookieLocale(): string | null {
  const match = document.cookie.match(new RegExp(`${COOKIE_KEY}=([^;]+)`));
  return match?.[1] ?? null;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const { user, refreshMe } = useAuth();
  const queryClient = useQueryClient();
  // The first render must match the server's HTML, which is the same for everybody (the pages are
  // static). Anything read from the browser here makes React rebuild the whole page.
  const [locale, setLocaleState] = useState<SupportedLocale>(DEFAULT_LOCALE);

  // The reader's language follows right after mounting, before the browser paints again.
  useLayoutEffect(() => {
    setLocaleState(resolveLocale(readCookieLocale(), navigator.language));
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if (user?.preferredLocale) {
      const next = resolveLocale(user.preferredLocale);
      setLocaleState(next);
      document.cookie = `${COOKIE_KEY}=${next};path=/;max-age=31536000`;
    }
  }, [user?.preferredLocale]);

  const setLocale = useCallback(
    async (next: SupportedLocale) => {
      setLocaleState(next);
      document.cookie = `${COOKIE_KEY}=${next};path=/;max-age=31536000`;
      try {
        await api('/users/me/locale', {
          method: 'PATCH',
          body: JSON.stringify({ locale: next }),
        });
        await refreshMe();
        // The server sends the to-do list and the announcements in the language of the profile.
        void queryClient.invalidateQueries({ queryKey: ['shift-handover'] });
        void queryClient.invalidateQueries({ queryKey: CHAT_ANNOUNCEMENTS_QUERY_KEY });
      } catch {
        // keep local preference
      }
    },
    [refreshMe, queryClient],
  );

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);

  return (
    <LocaleContext.Provider value={value}>
      <NextIntlClientProvider
        locale={locale}
        messages={MESSAGES[locale]}
        timeZone={HOTEL_TIME_ZONE}
      >
        {children}
      </NextIntlClientProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale outside LocaleProvider');
  return ctx;
}
