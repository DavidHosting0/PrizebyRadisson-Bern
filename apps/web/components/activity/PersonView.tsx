'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { Avatar } from '@/components/ui/Avatar';
import { APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { HistoryView } from './HistoryView';
import { usePeople } from './people';
import { DeviceList, OnlineDot } from './SessionList';
import { addDays, lastSeen, zurichDay, zurichDayStart } from './zurich';
import type { Person, SessionsOverview } from './types';

function status(person: Person, now: number): string {
  if (person.online) return 'gerade aktiv';
  if (person.lastSeenAt) return `zuletzt aktiv ${lastSeen(person.lastSeenAt, now)}`;
  return 'noch keine Anmeldung erfasst';
}

/** Pick a person: everyone with an account, searchable. */
function PersonPicker({ onPerson }: { onPerson: (id: string) => void }) {
  const { people, isLoading } = usePeople();
  const [query, setQuery] = useState('');
  const now = Date.now();
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? people.filter((p) => p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q))
      : people;
    return [...list].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'de'));
  }, [people, query]);

  return (
    <div className="space-y-3">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Person suchen…"
        className={clsx(APP_DARK_INPUT, 'min-h-[40px] w-full max-w-sm')}
        aria-label="Person suchen"
        autoFocus
      />
      {isLoading ? (
        <p className="px-1 text-sm text-sidebar-muted">Lade…</p>
      ) : shown.length === 0 ? (
        <p className="px-1 text-sm text-sidebar-muted">Niemand gefunden.</p>
      ) : (
        <ul className={APP_DARK_CARD + ' divide-y divide-sidebar-border/40 overflow-hidden'}>
          {shown.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPerson(p.id)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/[0.03]"
              >
                <Avatar name={p.name} url={p.avatarUrl} size={32} className="shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={clsx('truncate font-medium', p.isActive ? 'text-white' : 'text-slate-400')}>
                      {p.name}
                    </span>
                    <OnlineDot online={p.online} />
                    {!p.isActive && (
                      <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-sidebar-muted">deaktiviert</span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-sidebar-muted">{p.email}</span>
                </span>
                <span className="hidden shrink-0 text-xs text-sidebar-muted sm:block">{status(p, now)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One person: devices and sessions of the last 30 days, then everything they did. */
function PersonDetail({ personId, onBack }: { personId: string; onBack: () => void }) {
  const { byId, isLoading } = usePeople();
  const person = byId.get(personId);
  const today = zurichDay();
  const { data: sessions, isLoading: sessionsLoading } = useQuery({
    queryKey: ['sessions', 'person', personId, today],
    queryFn: () =>
      api<SessionsOverview>(
        `/sessions?userId=${encodeURIComponent(personId)}&from=${encodeURIComponent(
          zurichDayStart(addDays(today, -29)).toISOString(),
        )}`,
      ),
    refetchInterval: 60_000,
  });
  const now = sessions ? new Date(sessions.now).getTime() : Date.now();
  const personSessions = sessions?.people[0];

  return (
    <div className="space-y-8">
      <button type="button" onClick={onBack} className="text-sm text-sidebar-muted hover:text-slate-200">
        ← Alle Personen
      </button>

      {isLoading ? (
        <p className="text-sm text-sidebar-muted">Lade…</p>
      ) : !person ? (
        <p className="text-sm text-sidebar-muted">Diese Person gibt es nicht mehr.</p>
      ) : (
        <div className="flex items-center gap-4">
          <Avatar name={person.name} url={person.avatarUrl} size={52} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-white">{person.name}</h2>
              <OnlineDot online={person.online} />
              {!person.isActive && (
                <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-sidebar-muted">Konto deaktiviert</span>
              )}
            </div>
            <p className="text-sm text-sidebar-muted">
              {person.email} · {status(person, now)}
            </p>
          </div>
        </div>
      )}

      <section>
        <h3 className="mb-2 px-1 text-sm font-medium text-slate-300">Geräte und Anmeldungen der letzten 30 Tage</h3>
        <div className={APP_DARK_CARD + ' px-4 py-3'}>
          {sessionsLoading ? (
            <p className="text-sm text-sidebar-muted">Lade…</p>
          ) : !personSessions ? (
            <p className="text-sm text-sidebar-muted">In den letzten 30 Tagen nicht angemeldet.</p>
          ) : (
            <DeviceList person={personSessions} now={now} showDay />
          )}
        </div>
      </section>

      <section>
        <h3 className="mb-2 px-1 text-sm font-medium text-slate-300">Verlauf</h3>
        <HistoryView key={personId} personId={personId} />
      </section>
    </div>
  );
}

export function PersonView({
  personId,
  onPerson,
  onBack,
}: {
  personId: string | null;
  onPerson: (id: string) => void;
  onBack: () => void;
}) {
  return personId ? <PersonDetail personId={personId} onBack={onBack} /> : <PersonPicker onPerson={onPerson} />;
}
