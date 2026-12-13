'use client';

import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { clock, zurichDay, zurichDayStart } from './zurich';
import type { LoginAlert } from './types';

function useLoginAlerts(params: string) {
  return useQuery({
    queryKey: ['sessions', 'login-alerts', params],
    queryFn: () => api<{ since: string; alerts: LoginAlert[] }>(`/sessions/login-alerts?${params}`),
    refetchInterval: 60_000,
  });
}

function AlertLine({ alert, today }: { alert: LoginAlert; today: string }) {
  return (
    <li className="text-sm">
      <span className={clsx('font-medium', alert.suspicious ? 'text-red-200' : 'text-white')}>{alert.email}</span>
      <span className={alert.suspicious ? 'text-red-100/80' : 'text-slate-300'}>
        {' · '}
        {alert.failed === 1 ? '1 Fehlversuch' : `${alert.failed} Fehlversuche`}
        {alert.suspicious && `, davon ${alert.mostInWindow} innerhalb von 10 Minuten`}
        {' · '}zuletzt {clock(alert.lastAt, today)}
        {alert.reasons.length > 0 && ` · ${alert.reasons.join(', ')}`}
      </span>
      {alert.ipAddresses.length > 0 && (
        <span className="text-xs text-sidebar-muted"> · IP {alert.ipAddresses.slice(0, 3).join(', ')}</span>
      )}
    </li>
  );
}

/** Red notice when one account had many failed logins in a short time (last 24 hours). */
export function SuspiciousLoginsBanner() {
  const { data } = useLoginAlerts('hours=24');
  const suspicious = (data?.alerts ?? []).filter((a) => a.suspicious);
  if (suspicious.length === 0) return null;
  const today = zurichDay();
  return (
    <div role="alert" className="rounded-card border border-red-400/25 bg-red-500/[0.08] px-4 py-3">
      <p className="text-sm font-medium text-red-200">Auffällige Anmeldeversuche in den letzten 24 Stunden</p>
      <ul className="mt-1.5 space-y-1">
        {suspicious.map((a) => (
          <AlertLine key={a.email} alert={a} today={today} />
        ))}
      </ul>
    </div>
  );
}

/** All failed logins of today; many attempts in a short time are marked. */
export function FailedLoginsToday() {
  const today = zurichDay();
  const { data, isLoading } = useLoginAlerts(`from=${encodeURIComponent(zurichDayStart(today).toISOString())}`);
  const alerts = data?.alerts ?? [];
  const suspicious = alerts.some((a) => a.suspicious);
  if (isLoading) return null;

  return (
    <section
      className={clsx(
        APP_DARK_CARD,
        'px-4 py-3',
        suspicious && 'border-red-400/25 bg-red-500/[0.06]',
      )}
      role={suspicious ? 'alert' : undefined}
    >
      <h3 className={clsx('text-sm font-medium', suspicious ? 'text-red-200' : 'text-slate-300')}>
        {alerts.length === 0
          ? 'Keine fehlgeschlagenen Anmeldungen heute'
          : suspicious
            ? 'Auffällige Anmeldeversuche heute'
            : 'Fehlgeschlagene Anmeldungen heute'}
      </h3>
      {alerts.length > 0 && (
        <ul className="mt-1.5 space-y-1">
          {alerts.map((a) => (
            <AlertLine key={a.email} alert={a} today={today} />
          ))}
        </ul>
      )}
    </section>
  );
}
