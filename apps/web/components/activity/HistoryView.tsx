'use client';

import { FormEvent, useMemo, useState } from 'react';
import clsx from 'clsx';
import { DateInput } from '@/components/ui/DateInput';
import { APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { ActivityTimeline } from './ActivityTimeline';
import { useAreaLabels, usePeople } from './people';
import { addDays, zurichDay } from './zurich';
import type { TimelineFilter } from './types';

type Period = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

const PERIODS: { id: Period; label: string }[] = [
  { id: 'today', label: 'Heute' },
  { id: 'yesterday', label: 'Gestern' },
  { id: '7d', label: '7 Tage' },
  { id: '30d', label: '30 Tage' },
  { id: 'custom', label: 'Zeitraum' },
];

function periodDays(period: Period, today: string, custom: { from: string; to: string }) {
  switch (period) {
    case 'today':
      return { fromDay: today, toDay: today };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { fromDay: y, toDay: y };
    }
    case '7d':
      return { fromDay: addDays(today, -6), toDay: today };
    case '30d':
      return { fromDay: addDays(today, -29), toDay: today };
    case 'custom':
      return { fromDay: custom.from || undefined, toDay: custom.to || undefined };
  }
}

const select = clsx(APP_DARK_INPUT, 'min-h-[38px] w-full');

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-300">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-sidebar-border accent-[#3B6FA0]"
      />
      {children}
    </label>
  );
}

/** The whole history with filters; with `personId` it is that person's history. */
export function HistoryView({
  personId,
  onPerson,
  defaultPeriod = '7d',
}: {
  personId?: string;
  onPerson?: (id: string) => void;
  defaultPeriod?: Period;
}) {
  const today = zurichDay();
  const { people } = usePeople();
  const { areas } = useAreaLabels();
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [custom, setCustom] = useState({ from: addDays(today, -6), to: today });
  const [actor, setActor] = useState('');
  const [area, setArea] = useState('');
  const [kind, setKind] = useState<'' | 'CHANGE' | 'VIEW'>('');
  const [onlyFailed, setOnlyFailed] = useState(false);
  const [includeTechnical, setIncludeTechnical] = useState(false);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const filter: TimelineFilter = useMemo(
    () => ({
      ...periodDays(period, today, custom),
      actorUserId: personId ?? (actor || undefined),
      area: area || undefined,
      kind: kind || undefined,
      onlyFailed,
      includeTechnical,
      search: appliedSearch || undefined,
    }),
    [period, today, custom, personId, actor, area, kind, onlyFailed, includeTechnical, appliedSearch],
  );

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setAppliedSearch(search.trim());
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex max-w-full overflow-x-auto rounded-btn bg-white/[0.04] p-0.5" role="group" aria-label="Zeitraum">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                aria-pressed={period === p.id}
                className={clsx(
                  'whitespace-nowrap rounded-[7px] px-2 py-1.5 text-sm transition-colors sm:px-3',
                  period === p.id ? 'bg-white/10 text-white' : 'text-sidebar-muted hover:text-slate-200',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex items-center gap-2 text-sm text-sidebar-muted">
              <DateInput
                value={custom.from}
                max={custom.to || undefined}
                onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                aria-label="Von"
              />
              <span>bis</span>
              <DateInput
                value={custom.to}
                min={custom.from || undefined}
                onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                aria-label="Bis"
              />
            </div>
          )}
        </div>

        <form
          onSubmit={onSearch}
          className={clsx('grid gap-2 sm:grid-cols-2', personId ? 'lg:grid-cols-[1fr_1fr_1.5fr]' : 'lg:grid-cols-[1fr_1fr_1fr_1.5fr]')}
        >
          {!personId && (
            <select value={actor} onChange={(e) => setActor(e.target.value)} className={select} aria-label="Person">
              <option value="">Alle Personen</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.isActive ? '' : ' (deaktiviert)'}
                </option>
              ))}
            </select>
          )}
          <select value={area} onChange={(e) => setArea(e.target.value)} className={select} aria-label="Bereich">
            <option value="">Alle Bereiche</option>
            {areas.map((a) => (
              <option key={a.code} value={a.code}>
                {a.label}
              </option>
            ))}
          </select>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as '' | 'CHANGE' | 'VIEW')}
            className={select}
            aria-label="Art"
          >
            <option value="">Alle Arten</option>
            <option value="CHANGE">Nur Änderungen</option>
            <option value="VIEW">Nur Geöffnetes</option>
          </select>
          <div className="flex gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onBlur={() => setAppliedSearch(search.trim())}
              placeholder="Suchen…"
              title="Sucht in Text, Name und Objekt, z. B. Zimmer 214 oder eine Ticketnummer"
              className={clsx(APP_DARK_INPUT, 'min-h-[38px] min-w-0 flex-1')}
              aria-label="Suche"
            />
            <button
              type="submit"
              className="rounded-btn border border-sidebar-border px-3 text-sm text-slate-200 hover:bg-white/5"
            >
              Suchen
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-x-6 gap-y-2 px-1">
          <Toggle checked={onlyFailed} onChange={setOnlyFailed}>
            Nur Fehler
          </Toggle>
          <Toggle checked={includeTechnical} onChange={setIncludeTechnical}>
            Technisches anzeigen
          </Toggle>
        </div>
      </div>

      <ActivityTimeline filter={filter} onPerson={onPerson} />
    </div>
  );
}
