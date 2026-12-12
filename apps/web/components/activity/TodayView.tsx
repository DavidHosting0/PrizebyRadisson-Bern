'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { ActivityTimeline } from './ActivityTimeline';
import { FailedLoginsToday } from './FailedLogins';
import { SessionList } from './SessionList';
import { zurichDay, zurichDayStart } from './zurich';
import type { SessionsOverview } from './types';

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
      <h2 className="text-sm font-medium text-slate-300">{title}</h2>
      {hint && <p className="text-xs text-sidebar-muted">{hint}</p>}
    </div>
  );
}

/** Who was here today, who is active right now, and what important happened. */
export function TodayView({ onPerson, onShowHistory }: { onPerson: (id: string) => void; onShowHistory: () => void }) {
  const today = zurichDay();
  const { data, isLoading } = useQuery({
    queryKey: ['sessions', 'today', today],
    queryFn: () => api<SessionsOverview>(`/sessions?from=${encodeURIComponent(zurichDayStart(today).toISOString())}`),
    refetchInterval: 60_000,
  });
  const people = data?.people ?? [];
  const now = data ? new Date(data.now).getTime() : Date.now();
  const online = people.filter((p) => p.online).length;

  return (
    <div className="space-y-8">
      <FailedLoginsToday />

      <section>
        <SectionTitle
          title="Heute angemeldet"
          hint={
            people.length
              ? `${people.length} ${people.length === 1 ? 'Person' : 'Personen'} · ${online} gerade aktiv`
              : undefined
          }
        />
        <div className={APP_DARK_CARD + ' overflow-hidden'}>
          {isLoading ? (
            <p className="px-4 py-3 text-sm text-sidebar-muted">Lade…</p>
          ) : people.length === 0 ? (
            <p className="px-4 py-3 text-sm text-sidebar-muted">Heute hat sich noch niemand angemeldet.</p>
          ) : (
            <SessionList people={people} now={now} onPerson={onPerson} />
          )}
        </div>
        <p className="mt-2 px-1 text-xs text-sidebar-muted">
          „Gerade aktiv“ heisst: in den letzten 5 Minuten hat die App mit dem Server gesprochen. Das passiert auch,
          wenn die App nur offen ist.
        </p>
      </section>

      <section>
        <SectionTitle title="Wichtiges heute" hint="ohne An- und Abmeldungen" />
        <ActivityTimeline
          filter={{ fromDay: today, importance: 'IMPORTANT', excludeArea: 'AUTH' }}
          pageSize={20}
          maxPages={1}
          groupByDay={false}
          onPerson={onPerson}
          emptyText="Heute ist noch nichts Wichtiges passiert."
        />
        <div className="mt-3 px-1">
          <button
            type="button"
            onClick={onShowHistory}
            className="text-sm text-sky-300/90 underline decoration-sky-300/30 underline-offset-4 hover:decoration-sky-300/80"
          >
            Ganzen Verlauf ansehen →
          </button>
        </div>
      </section>
    </div>
  );
}
