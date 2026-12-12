'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

type LoginAlert = {
  email: string;
  failed: number;
  mostInWindow: number;
  suspicious: boolean;
  firstAt: string;
  lastAt: string;
  ipAddresses: string[];
  reasons: string[];
};

function clock(iso: string): string {
  return new Date(iso).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' });
}

/** Warns when one account had many failed logins in a short time (last 24 hours). */
export function LoginAlertsBanner() {
  const { data } = useQuery({
    queryKey: ['sessions', 'login-alerts'],
    queryFn: () => api<{ since: string; alerts: LoginAlert[] }>('/sessions/login-alerts?hours=24'),
    refetchInterval: 60_000,
  });

  const suspicious = (data?.alerts ?? []).filter((a) => a.suspicious);
  if (suspicious.length === 0) return null;

  return (
    <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4">
      <p className="text-sm font-semibold text-red-200">Auffällige Anmeldeversuche in den letzten 24 Stunden</p>
      <ul className="mt-2 space-y-1.5 text-sm text-red-100/90">
        {suspicious.map((a) => (
          <li key={a.email}>
            <span className="font-medium">{a.email}</span>: {a.failed} Fehlversuche, davon {a.mostInWindow} innerhalb
            von 10 Minuten · zuletzt {clock(a.lastAt)}
            {a.reasons.length > 0 && <> · {a.reasons.join(', ')}</>}
            {a.ipAddresses.length > 0 && (
              <span className="text-red-100/60"> · IP {a.ipAddresses.slice(0, 3).join(', ')}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
