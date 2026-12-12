'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';

type SessionView = {
  id: string;
  startedAt: string;
  lastSeenAt: string;
  endedAt: string | null;
  endReason: 'LOGOUT' | 'EXPIRED' | 'ENDED_BY_ADMIN' | null;
  device: string | null;
  ipAddress: string | null;
  active: boolean;
  online: boolean;
};

type PersonSessions = {
  user: { id: string; name: string; email: string };
  online: boolean;
  firstStartedAt: string;
  lastSeenAt: string;
  sessions: SessionView[];
};

type OverviewResponse = { now: string; people: PersonSessions[] };

const END_LABELS: Record<NonNullable<SessionView['endReason']>, string> = {
  LOGOUT: 'abgemeldet',
  EXPIRED: 'abgelaufen',
  ENDED_BY_ADMIN: 'von Admin beendet',
};

function clock(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString('de-CH', {
    timeZone: 'Europe/Zurich',
    ...(sameDay ? {} : { day: '2-digit', month: '2-digit' }),
    hour: '2-digit',
    minute: '2-digit',
  });
}

function lastSeen(iso: string, now: number): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  return `um ${clock(iso)}`;
}

function startOfToday(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** Who signed in today, on which device, and who is active right now. */
export function SessionsToday() {
  const queryClient = useQueryClient();
  const canEnd = usePermission('USERS_WRITE');

  const { data, isLoading } = useQuery({
    queryKey: ['sessions', 'today'],
    queryFn: () => api<OverviewResponse>(`/sessions?from=${encodeURIComponent(startOfToday())}`),
    refetchInterval: 60_000,
  });

  const endSession = useMutation({
    mutationFn: (id: string) => api(`/sessions/${encodeURIComponent(id)}/end`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['activity-log'] });
    },
  });

  function confirmEnd(person: PersonSessions, session: SessionView) {
    const where = session.device ? ` auf „${session.device}“` : '';
    if (window.confirm(`Sitzung von ${person.user.name}${where} beenden? Das Gerät wird innerhalb einer Minute abgemeldet.`)) {
      endSession.mutate(session.id);
    }
  }

  const people = data?.people ?? [];
  const now = data ? new Date(data.now).getTime() : Date.now();
  const onlineCount = people.filter((p) => p.online).length;

  return (
    <div className={APP_DARK_CARD + ' p-4'}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-sidebar-muted">Heute angemeldet</p>
        {people.length > 0 && (
          <p className="text-xs text-sidebar-muted">
            {people.length} {people.length === 1 ? 'Person' : 'Personen'} · {onlineCount} gerade aktiv
          </p>
        )}
      </div>

      {isLoading && <p className="mt-3 text-sm text-sidebar-muted">Lade…</p>}
      {!isLoading && people.length === 0 && (
        <p className="mt-3 text-sm text-sidebar-muted">Heute hat sich noch niemand angemeldet.</p>
      )}

      <ul className="mt-3 divide-y divide-sidebar-border/50">
        {people.map((person) => (
          <li key={person.user.id} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-center gap-2">
              <span
                className={clsx('h-2 w-2 shrink-0 rounded-full', person.online ? 'bg-emerald-400' : 'bg-white/20')}
                title={person.online ? 'Gerade aktiv' : 'Nicht aktiv'}
              />
              <span className="font-medium text-white">{person.user.name}</span>
              <span className="text-xs text-sidebar-muted">
                {person.online ? 'aktiv' : `zuletzt ${lastSeen(person.lastSeenAt, now)}`}
              </span>
            </div>
            <ul className="mt-1 space-y-1 pl-4">
              {person.sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sidebar-muted">
                  <span className="text-white/80">{s.device ?? 'Unbekanntes Gerät'}</span>
                  <span>· angemeldet {clock(s.startedAt)}</span>
                  {s.active ? (
                    <span>· zuletzt aktiv {lastSeen(s.lastSeenAt, now)}</span>
                  ) : (
                    <span>
                      · {s.endReason ? END_LABELS[s.endReason] : 'beendet'} {s.endedAt ? clock(s.endedAt) : ''}
                    </span>
                  )}
                  {canEnd && s.active && (
                    <button
                      type="button"
                      onClick={() => confirmEnd(person, s)}
                      disabled={endSession.isPending}
                      className="rounded-md border border-sidebar-border px-1.5 py-0.5 text-[11px] text-white/80 hover:bg-white/10 disabled:opacity-50"
                    >
                      Abmelden
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {endSession.isError && (
        <p className="mt-2 text-xs text-red-300">Die Sitzung konnte nicht beendet werden.</p>
      )}
    </div>
  );
}
