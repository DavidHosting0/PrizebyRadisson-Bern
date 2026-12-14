'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  DataKeyId,
  DataKeyMeta,
  DataKeysMeta,
  DataKeyTestResult,
  DataKeyTestTarget,
  UpdateDataKeysInput,
} from '@housekeeping/shared';
import { api } from '@/lib/api';
import {
  AppPageChrome,
  AppPageBody,
  APP_DARK_CARD,
  APP_DARK_INPUT,
} from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

type KeyDef = {
  id: DataKeyId;
  label: string;
  what: string;
  /** When the Monitor Map uses the key, shown after the description. */
  usage: string;
};

type TestDef = { target: DataKeyTestTarget; label: string; needs: DataKeyId[] };

type ProviderDef = {
  id: string;
  title: string;
  subtitle: string;
  steps: string;
  link: { href: string; label: string };
  warning?: string;
  keys: KeyDef[];
  tests: TestDef[];
};

const PROVIDERS: ProviderDef[] = [
  {
    id: 'otd',
    title: 'opentransportdata.swiss',
    subtitle: 'ÖV und Autobahn',
    steps:
      'Im API-Manager registrieren, eine App anlegen und jede API einzeln abonnieren. Pro API gibt es einen eigenen Schlüssel.',
    link: { href: 'https://api-manager.opentransportdata.swiss/', label: 'API-Manager öffnen' },
    warning:
      'Schlüssel im Portal nicht widerrufen: Für dieselbe API lässt sich danach kein neuer Schlüssel selbst erstellen.',
    keys: [
      {
        id: 'otdSiriSx',
        label: 'SIRI-SX (Unplanned)',
        what: 'Störungsmeldungen im ÖV rund um Bern',
        usage: 'wird sofort genutzt',
      },
      {
        id: 'otdGtfsRt',
        label: 'GTFS-RT',
        what: 'Aktuelle Verspätungen der Busse, Trams und Züge; die Karte rückt die Fahrzeuge damit an die richtige Stelle',
        usage: 'wird sofort genutzt (ohne Schlüssel fahren die Fahrzeuge nach Fahrplan)',
      },
      {
        id: 'otdTraffic',
        label: 'Verkehrsmeldungen ASTRA',
        what: 'Staus, Unfälle, Sperrungen und Baustellen auf Autobahnen und Hauptstrassen (API «Road traffic – traffic situations»)',
        usage: 'wird sofort genutzt',
      },
      {
        id: 'otdTrafficCounters',
        label: 'Verkehrszähler ASTRA',
        what: 'Tempo und Fahrzeuge pro Minute an den Zählstellen der Autobahnen (API «Road traffic counters»)',
        usage: 'wird sofort genutzt',
      },
      {
        id: 'otdOjp',
        label: 'OJP 2.0',
        what: 'Reserve für Abfahrten; die Abfahrtstafel kommt im Moment ohne Schlüssel aus',
        usage: 'nicht nötig',
      },
    ],
    tests: [
      { target: 'otdSiriSx', label: 'SIRI-SX prüfen', needs: ['otdSiriSx'] },
      { target: 'otdGtfsRt', label: 'GTFS-RT prüfen', needs: ['otdGtfsRt'] },
      { target: 'otdTraffic', label: 'Verkehrsmeldungen prüfen', needs: ['otdTraffic'] },
      { target: 'otdTrafficCounters', label: 'Verkehrszähler prüfen', needs: ['otdTrafficCounters'] },
    ],
  },
  {
    id: 'opensky',
    title: 'OpenSky Network',
    subtitle: 'Flugzeuge und Helikopter',
    steps:
      'Gratis-Konto anlegen und unter «Account» einen API-Client erstellen. Client-ID und Client-Secret hier einfügen.',
    link: { href: 'https://opensky-network.org/my-opensky/account', label: 'OpenSky-Konto öffnen' },
    keys: [
      { id: 'openskyClientId', label: 'Client-ID', what: 'Name des API-Clients', usage: 'wird sofort genutzt' },
      {
        id: 'openskyClientSecret',
        label: 'Client-Secret',
        what: 'Geheimer Teil des API-Clients',
        usage: 'wird sofort genutzt',
      },
    ],
    tests: [{ target: 'opensky', label: 'Anmeldung prüfen', needs: ['openskyClientId', 'openskyClientSecret'] }],
  },
];

const QUERY_KEY = ['data-keys'] as const;

const whenFormat = new Intl.DateTimeFormat('de-CH', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Zurich',
});

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : whenFormat.format(d);
}

export default function AdminDataKeysPage() {
  const metaQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api<DataKeysMeta>('/data-keys'),
  });
  const byId = new Map<DataKeyId, DataKeyMeta>(
    (metaQuery.data?.keys ?? []).map((k) => [k.id, k]),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Daten-Keys"
        description="API-Schlüssel für ÖV-, Verkehrs- und Flugdaten der Monitor Map. Einfügen, speichern, fertig."
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="max-w-3xl space-y-6 p-4 md:p-6">
          {metaQuery.isLoading ? (
            <p className="text-sm text-sidebar-muted">Lädt…</p>
          ) : metaQuery.isError ? (
            <p className="text-sm text-rose-400">{(metaQuery.error as Error).message}</p>
          ) : (
            PROVIDERS.map((p) => <ProviderCard key={p.id} provider={p} byId={byId} />)
          )}

          <p className="rounded-lg border border-sidebar-border/60 bg-[#1A2332] p-3 text-xs text-sidebar-muted">
            Die Schlüssel werden mit AES-256-GCM verschlüsselt gespeichert (Schlüssel{' '}
            <code>FAVUR_ENCRYPTION_KEY</code> auf dem Server). Diese Seite zeigt nur die letzten vier
            Zeichen, nie den ganzen Schlüssel.
          </p>
        </div>
      </AppPageBody>
    </div>
  );
}

function ProviderCard({
  provider,
  byId,
}: {
  provider: ProviderDef;
  byId: Map<DataKeyId, DataKeyMeta>;
}) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Partial<Record<DataKeyId, string>>>({});
  const dirty = Object.values(drafts).some((v) => (v ?? '').trim().length > 0);

  const saveMut = useMutation({
    mutationFn: (body: UpdateDataKeysInput) =>
      api<DataKeysMeta>('/data-keys', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => {
      queryClient.setQueryData(QUERY_KEY, next);
      setDrafts({});
    },
  });

  const testMut = useMutation({
    mutationFn: (target: DataKeyTestTarget) =>
      api<{ result: DataKeyTestResult; meta: DataKeysMeta }>('/data-keys/test', {
        method: 'POST',
        body: JSON.stringify({ target }),
      }),
    onSuccess: ({ meta }) => queryClient.setQueryData(QUERY_KEY, meta),
  });

  const canRun = (test: TestDef) => test.needs.every((id) => byId.get(id)?.isSet);
  // The server stores each result on the tested keys and returns the new meta.
  const results = provider.tests
    .filter(canRun)
    .map((test) => ({ test, result: byId.get(test.needs[0])?.lastTest ?? null }))
    .filter((r): r is { test: TestDef; result: DataKeyTestResult } => r.result != null);

  const openSkyTest = byId.get('openskyClientId')?.lastTest ?? null;
  const openSkyNote = !canRun(provider.tests[0])
    ? 'Ohne Konto holt die Monitor Map Flugdaten nur alle 5 Minuten, damit das Gratis-Kontingent den ganzen Tag reicht.'
    : openSkyTest?.ok === true
      ? 'Aktiv: Die Monitor Map holt Flugdaten alle 30 Sekunden mit diesem Konto.'
      : openSkyTest?.ok === false
        ? 'Die Anmeldung klappt nicht. Bis das behoben ist, holt die Monitor Map Flugdaten nur alle 5 Minuten.'
        : 'Mit Konto holt die Monitor Map Flugdaten alle 30 Sekunden. «Anmeldung prüfen» zeigt, ob es klappt.';

  return (
    <section className={clsx(APP_DARK_CARD, 'p-5')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">{provider.title}</h2>
          <p className="text-sm text-sidebar-muted">{provider.subtitle}</p>
        </div>
        <a
          href={provider.link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-btn border border-sidebar-border px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-action hover:text-white"
        >
          {provider.link.label} ↗
        </a>
      </header>

      <p className="mt-3 text-sm text-slate-300">{provider.steps}</p>
      {provider.warning && (
        <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          {provider.warning}
        </p>
      )}
      {provider.id === 'opensky' && <p className="mt-2 text-xs text-sidebar-muted">{openSkyNote}</p>}

      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const values: Partial<Record<DataKeyId, string>> = {};
          for (const [id, v] of Object.entries(drafts) as [DataKeyId, string][]) {
            if (v.trim()) values[id] = v.trim();
          }
          if (Object.keys(values).length > 0) saveMut.mutate({ values });
        }}
      >
        {provider.keys.map((k) => (
          <KeyRow
            key={k.id}
            def={k}
            meta={byId.get(k.id)}
            value={drafts[k.id] ?? ''}
            onChange={(v) => setDrafts((d) => ({ ...d, [k.id]: v }))}
            onClear={() => {
              if (window.confirm(`${k.label} wirklich entfernen?`)) saveMut.mutate({ clear: [k.id] });
            }}
            busy={saveMut.isPending}
          />
        ))}

        <div className="flex flex-wrap items-center gap-3 border-t border-sidebar-border/50 pt-4">
          <button
            type="submit"
            disabled={!dirty || saveMut.isPending}
            className="rounded-btn bg-action px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-action/90 disabled:opacity-40"
          >
            {saveMut.isPending ? 'Speichert…' : 'Speichern'}
          </button>
          {provider.tests.map((test) => (
            <button
              key={test.target}
              type="button"
              disabled={!canRun(test) || testMut.isPending || saveMut.isPending}
              onClick={() => testMut.mutate(test.target)}
              className="rounded-btn border border-sidebar-border px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-action hover:text-white disabled:opacity-40"
            >
              {testMut.isPending && testMut.variables === test.target ? 'Prüft…' : test.label}
            </button>
          ))}
          {saveMut.isSuccess && !saveMut.isPending && !dirty && (
            <span className="text-sm text-emerald-400">Gespeichert.</span>
          )}
          {saveMut.isError && (
            <span className="text-sm text-rose-400">{(saveMut.error as Error).message}</span>
          )}
          {testMut.isError && (
            <span className="text-sm text-rose-400">{(testMut.error as Error).message}</span>
          )}
        </div>

        {results.map(({ test, result }) => (
          <p
            key={test.target}
            className={clsx('flex items-start gap-2 text-sm', result.ok ? 'text-emerald-300' : 'text-rose-300')}
          >
            <span aria-hidden>{result.ok ? '✓' : '✕'}</span>
            <span>
              {provider.tests.length > 1 && <span className="font-medium">{test.label.replace(/ prüfen$/, '')}: </span>}
              {result.message}
              <span className="ml-2 text-xs text-sidebar-muted">geprüft {formatWhen(result.at)}</span>
            </span>
          </p>
        ))}
      </form>
    </section>
  );
}

function KeyRow({
  def,
  meta,
  value,
  onChange,
  onClear,
  busy,
}: {
  def: KeyDef;
  meta: DataKeyMeta | undefined;
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
  busy: boolean;
}) {
  const isSet = !!meta?.isSet;
  const inputId = `data-key-${def.id}`;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <label htmlFor={inputId} className="text-sm font-medium text-white">
          {def.label}
        </label>
        <span
          className={clsx(
            'rounded-full px-2 py-0.5 text-[11px] font-medium',
            isSet ? 'bg-emerald-400/10 text-emerald-300' : 'bg-white/5 text-sidebar-muted',
          )}
        >
          {isSet ? `Gespeichert${meta?.hint ? ` ••••${meta.hint}` : ''}` : 'Nicht gesetzt'}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-sidebar-muted">
        {def.what} · {def.usage}
        {isSet && meta?.updatedAt ? ` · gespeichert ${formatWhen(meta.updatedAt)}` : ''}
      </p>
      <div className="mt-2 flex gap-2">
        <input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isSet ? 'Neuen Schlüssel einfügen, um ihn zu ersetzen' : 'Schlüssel einfügen'}
          className={clsx(APP_DARK_INPUT, 'min-w-0 flex-1 py-2 font-mono')}
        />
        {isSet && (
          <button
            type="button"
            onClick={onClear}
            disabled={busy}
            className="shrink-0 rounded-btn px-3 text-xs font-medium text-sidebar-muted transition-colors hover:bg-white/5 hover:text-rose-300 disabled:opacity-40"
          >
            Entfernen
          </button>
        )}
      </div>
    </div>
  );
}
