'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { Avatar } from '@/components/ui/Avatar';
import { usePeople } from './people';
import { clock, lastSeen, zurichDay } from './zurich';
import type { PersonSessions, SessionView } from './types';

const END_LABELS: Record<NonNullable<SessionView['endReason']>, string> = {
  LOGOUT: 'abgemeldet',
  EXPIRED: 'abgelaufen',
  ENDED_BY_ADMIN: 'von Admin beendet',
};

export function OnlineDot({ online, className }: { online: boolean; className?: string }) {
  return (
    <span
      className={clsx('inline-block h-2 w-2 shrink-0 rounded-full', online ? 'bg-emerald-400' : 'bg-white/15', className)}
      title={online ? 'Gerade aktiv' : 'Nicht aktiv'}
      aria-label={online ? 'Gerade aktiv' : 'Nicht aktiv'}
    />
  );
}

/** One person's devices: when they signed in, last activity, how it ended. */
export function DeviceList({
  person,
  now,
  showDay = false,
}: {
  person: PersonSessions;
  now: number;
  showDay?: boolean;
}) {
  const queryClient = useQueryClient();
  const canEnd = usePermission('USERS_WRITE');
  const today = zurichDay(new Date(now));
  const endSession = useMutation({
    mutationFn: (id: string) => api(`/sessions/${encodeURIComponent(id)}/end`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['activity-log'] });
    },
  });

  function confirmEnd(session: SessionView) {
    const where = session.device ? ` auf „${session.device}“` : '';
    if (
      window.confirm(
        `Sitzung von ${person.user.name}${where} beenden?\n\nDas Gerät wird innerhalb einer Minute abgemeldet und muss sich neu anmelden.`,
      )
    ) {
      endSession.mutate(session.id);
    }
  }

  const at = (iso: string) => (showDay ? clock(iso, '') : clock(iso, today));

  return (
    <ul className="space-y-1.5">
      {person.sessions.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sidebar-muted">
          <OnlineDot online={s.online} className="h-1.5 w-1.5" />
          <span className="text-slate-300">{s.device ?? 'Unbekanntes Gerät'}</span>
          <span>angemeldet {at(s.startedAt)}</span>
          {s.active ? (
            <span>· zuletzt aktiv {lastSeen(s.lastSeenAt, now)}</span>
          ) : (
            <span>
              · {s.endReason ? END_LABELS[s.endReason] : 'beendet'} {s.endedAt ? at(s.endedAt) : ''}
            </span>
          )}
          {canEnd && s.active && (
            <button
              type="button"
              onClick={() => confirmEnd(s)}
              disabled={endSession.isPending}
              className="rounded-md border border-sidebar-border/80 px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-white/5 disabled:opacity-50"
            >
              Abmelden
            </button>
          )}
        </li>
      ))}
      {endSession.isError && <li className="text-xs text-red-300/90">Die Sitzung konnte nicht beendet werden.</li>}
    </ul>
  );
}

/** People with their devices, online people first. */
export function SessionList({
  people,
  now,
  onPerson,
}: {
  people: PersonSessions[];
  now: number;
  onPerson?: (userId: string) => void;
}) {
  const { byId } = usePeople();
  const today = zurichDay(new Date(now));
  return (
    <ul className="divide-y divide-sidebar-border/40">
      {people.map((person) => (
        <li key={person.user.id} className="flex gap-3 px-4 py-3">
          <Avatar name={person.user.name} url={byId.get(person.user.id)?.avatarUrl} size={32} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {onPerson ? (
                <button
                  type="button"
                  onClick={() => onPerson(person.user.id)}
                  className="font-medium text-white hover:underline hover:decoration-white/40 hover:underline-offset-4"
                >
                  {person.user.name}
                </button>
              ) : (
                <span className="font-medium text-white">{person.user.name}</span>
              )}
              <OnlineDot online={person.online} />
              <span className="text-xs text-sidebar-muted">
                {person.online ? 'gerade aktiv' : `zuletzt aktiv ${lastSeen(person.lastSeenAt, now)}`}
                {' · '}erste Anmeldung {clock(person.firstStartedAt, today)}
              </span>
            </div>
            <div className="mt-1.5">
              <DeviceList person={person} now={now} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
