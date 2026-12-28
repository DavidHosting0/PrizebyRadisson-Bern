'use client';

import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { AuthProvider } from '@/lib/auth-context';
import { LocaleProvider } from '@/lib/locale-context';
import { ThemeProvider } from '@/lib/theme-context';
import { ToastProvider } from '@/components/toast/ToastProvider';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';
import { CommandPaletteHost } from '@/components/command/CommandPaletteHost';
import { AnnouncementGate } from '@/components/team-chat/announcements/AnnouncementGate';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => {
    // After any successful change (request resolved, complaint closed, …) refresh the small
    // sidebar numbers. Only refetches while the reception sidebar is mounted.
    const qc: QueryClient = new QueryClient({
      mutationCache: new MutationCache({
        onSuccess: () => void qc.invalidateQueries({ queryKey: ['nav-counts'] }),
      }),
    });
    return qc;
  });
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <ThemeProvider>
          <LocaleProvider>
            <ToastProvider>
              <ServiceWorkerRegister />
              <CommandPaletteHost />
              <AnnouncementGate />
              {children}
            </ToastProvider>
          </LocaleProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
