'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { AppPageChrome, AppPageBody, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import {
  apiErrorText,
  formatDateTimeShort,
  type PuzzelActionSettings,
  type PuzzelLoginMeta,
  type PuzzelOverview,
  type PuzzelSessionState,
  type PuzzelSyncRun,
  type PuzzelTeam,
} from '@/lib/puzzel';

const LOC = 'de-CH';
const BTN = 'rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50';
const PRIMARY_BTN = 'rounded-btn bg-action px-3 py-1.5 text-sm text-white hover:bg-action/90 disabled:opacity-50';
const CHROME_BTN =
  'inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border bg-transparent px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-50';

type TestResult = { ok: boolean; error?: string; session: PuzzelSessionState };

export default function AdminPuzzelPage() {
  const queryClient = useQueryClient();
  const overviewQuery = useQuery({
    queryKey: ['puzzle', 'overview'],
    queryFn: () => api<PuzzelOverview>('/puzzle/overview'),
    refetchInterval: (query) => (query.state.data?.syncRunning ? 3000 : 30_000),
  });
  const runsQuery = useQuery({
    queryKey: ['puzzle', 'sync-runs', overviewQuery.data?.lastRun?.id, overviewQuery.data?.lastRun?.status],
    queryFn: () => api<PuzzelSyncRun[]>('/puzzle/sync-runs'),
  });
  const overview = overviewQuery.data;
  const syncMut = useMutation({
    mutationFn: () => api('/puzzle/sync', { method: 'POST' }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['puzzle'] }),
  });
  const syncing = Boolean(overview?.syncRunning) || syncMut.isPending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Puzzel"
        description="Anbindung an Puzzel Case Management: Zugang, Teams, Synchronisation und Aktionen."
        actions={
          <>
            <button type="button" className={CHROME_BTN} disabled={syncing || !overview} onClick={() => syncMut.mutate()}>
              {syncing ? 'Synchronisiert …' : 'Jetzt synchronisieren'}
            </button>
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <div className="mx-auto max-w-5xl px-4 pb-10 md:px-6">
          {overviewQuery.isError && (
            <p className="mt-6 text-sm text-[#E08A8A]">{apiErrorText(overviewQuery.error, 'Laden fehlgeschlagen.')}</p>
          )}
          {syncMut.isError && (
            <p className="mt-6 text-sm text-[#E08A8A]">{apiErrorText(syncMut.error, 'Synchronisation nicht gestartet.')}</p>
          )}
          {!overview ? (
            !overviewQuery.isError && <p className="mt-6 text-sm text-sidebar-muted">Lädt …</p>
          ) : (
            <>
              <ConnectionSection overview={overview} />
              <TeamsSection teams={overview.teams} />
              <ActionsSection />
              <SyncSection overview={overview} runs={runsQuery.data ?? []} loading={runsQuery.isLoading} />
            </>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}

function SettingsRow({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b border-sidebar-border py-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm font-medium text-white">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-sidebar-muted">{hint}</p>
      </div>
      <div className="min-w-0 text-sm">{children}</div>
    </section>
  );
}

function KeyValue({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-3 py-1">
      <span className="text-sidebar-muted">{label}</span>
      <span className="min-w-0 break-words text-slate-200">{children}</span>
    </div>
  );
}

function Dot({ color }: { color: string }) {
  return <span className={clsx('mr-1.5 inline-block h-2 w-2 rounded-full align-[1px]', color)} />;
}

function ConnectionSection({ overview }: { overview: PuzzelOverview }) {
  const queryClient = useQueryClient();
  const { login, session } = overview;
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpSecret, setTotpSecret] = useState('');

  const saveMut = useMutation({
    mutationFn: (body: { email: string; password?: string; totpSecret?: string }) =>
      api<PuzzelLoginMeta>('/settings/puzzle-login', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      setEditing(false);
      setPassword('');
      setTotpSecret('');
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'overview'] });
    },
  });
  const testMut = useMutation({
    mutationFn: () => api<TestResult>('/puzzle/connection/test', { method: 'POST' }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['puzzle', 'overview'] }),
  });

  const startEdit = () => {
    setEmail(login.email ?? '');
    setPassword('');
    setTotpSecret('');
    saveMut.reset();
    setEditing(true);
  };

  return (
    <SettingsRow
      title="Verbindung"
      hint="Puzzel-Konto, mit dem sich der Server anmeldet. Passwort und 2FA-Schlüssel werden verschlüsselt gespeichert und nie angezeigt."
    >
      {!editing ? (
        <>
          <KeyValue label="Konto">{login.email ?? <span className="text-sidebar-muted">nicht eingetragen</span>}</KeyValue>
          <KeyValue label="Passwort">{login.hasPassword ? 'gespeichert' : <span className="text-sidebar-muted">fehlt</span>}</KeyValue>
          <KeyValue label="2FA-Schlüssel">
            {login.hasTotpSecret ? 'gespeichert' : <span className="text-sidebar-muted">nicht hinterlegt</span>}
          </KeyValue>
          <KeyValue label="Sitzung">
            {session.hasSession ? (
              <>
                <Dot color="bg-success" />
                aktiv{session.lastLoginAt ? `, letzte Anmeldung ${formatDateTimeShort(session.lastLoginAt, LOC)}` : ''}
              </>
            ) : (
              <>
                <Dot color="bg-sidebar-muted" />
                keine Sitzung
              </>
            )}
          </KeyValue>
          <KeyValue label="Fehlversuche">
            {session.failedLogins}
            {session.loginPausedUntil && (
              <span className="text-[#F3D19B]">
                {' '}
                · automatische Anmeldung pausiert bis {formatDateTimeShort(session.loginPausedUntil, LOC)}
              </span>
            )}
          </KeyValue>
          {session.lastLoginError && session.failedLogins > 0 && (
            <KeyValue label="Letzter Fehler">
              <span className="text-[#E08A8A]">{session.lastLoginError}</span>
            </KeyValue>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className={BTN} onClick={startEdit}>
              Zugangsdaten ändern
            </button>
            <button
              type="button"
              className={BTN}
              disabled={testMut.isPending || !login.email || !login.hasPassword}
              onClick={() => testMut.mutate()}
            >
              {testMut.isPending ? 'Anmeldung läuft …' : 'Verbindung testen'}
            </button>
            {testMut.isPending && <span className="text-xs text-sidebar-muted">Das kann bis zu einer Minute dauern.</span>}
            {testMut.data?.ok && <span className="text-xs text-[#9FE1CB]">Anmeldung erfolgreich.</span>}
            {testMut.data && !testMut.data.ok && (
              <span className="text-xs text-[#E08A8A]">Anmeldung fehlgeschlagen: {testMut.data.error}</span>
            )}
            {testMut.isError && (
              <span className="text-xs text-[#E08A8A]">{apiErrorText(testMut.error, 'Test fehlgeschlagen.')}</span>
            )}
          </div>
        </>
      ) : (
        <form
          className="grid max-w-md gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const body: { email: string; password?: string; totpSecret?: string } = { email: email.trim() };
            if (password.trim()) body.password = password;
            if (totpSecret.trim()) body.totpSecret = totpSecret.replace(/\s+/g, '');
            saveMut.mutate(body);
          }}
        >
          <label className="block">
            <span className="mb-1 block text-xs text-sidebar-muted">E-Mail des Puzzel-Kontos</span>
            <input
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={clsx(APP_DARK_INPUT, 'w-full py-2')}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-sidebar-muted">Passwort</span>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={login.hasPassword ? 'Leer lassen, um das gespeicherte zu behalten' : ''}
              className={clsx(APP_DARK_INPUT, 'w-full py-2')}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-sidebar-muted">2FA-Schlüssel (Base32, optional)</span>
            <input
              type="password"
              autoComplete="off"
              value={totpSecret}
              onChange={(e) => setTotpSecret(e.target.value)}
              placeholder={login.hasTotpSecret ? 'Leer lassen, um den gespeicherten zu behalten' : ''}
              className={clsx(APP_DARK_INPUT, 'w-full py-2')}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={PRIMARY_BTN} disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Speichert …' : 'Speichern'}
            </button>
            <button type="button" className={BTN} onClick={() => setEditing(false)}>
              Abbrechen
            </button>
            {saveMut.isError && (
              <span className="text-xs text-[#E08A8A]">{apiErrorText(saveMut.error, 'Speichern fehlgeschlagen.')}</span>
            )}
          </div>
        </form>
      )}
    </SettingsRow>
  );
}

function TeamsSection({ teams }: { teams: PuzzelTeam[] }) {
  const queryClient = useQueryClient();
  const teamMut = useMutation({
    mutationFn: ({ id, syncEnabled }: { id: string; syncEnabled: boolean }) =>
      api<PuzzelTeam>(`/puzzle/teams/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ syncEnabled }) }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['puzzle'] }),
  });
  return (
    <SettingsRow title="Teams" hint="Tickets dieser Puzzel-Teams werden geladen und in der Rezeption angezeigt.">
      {teams.length === 0 ? (
        <p className="text-sidebar-muted">Die Teams erscheinen nach der ersten Synchronisation.</p>
      ) : (
        <ul className="space-y-1">
          {teams.map((tm) => (
            <li key={tm.id}>
              <label className="inline-flex cursor-pointer items-center gap-2.5 py-1">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#3B6FA0]"
                  checked={tm.syncEnabled}
                  disabled={teamMut.isPending}
                  onChange={(e) => teamMut.mutate({ id: tm.id, syncEnabled: e.target.checked })}
                />
                <span className={tm.syncEnabled ? 'text-slate-100' : 'text-slate-400'}>{tm.name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {teamMut.isError && (
        <p className="mt-2 text-xs text-[#E08A8A]">{apiErrorText(teamMut.error, 'Änderung fehlgeschlagen.')}</p>
      )}
    </SettingsRow>
  );
}

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Admin',
  RECEPTION: 'Rezeption',
  SUPERVISOR: 'Supervisor',
  HOUSEKEEPER: 'Housekeeping',
  TECHNICIAN: 'Technik',
  KITCHEN: 'Küche',
};

function ActionsSection() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: ['puzzle', 'action-settings'],
    queryFn: () => api<PuzzelActionSettings>('/puzzle/action-settings'),
  });
  const settings = settingsQuery.data;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  useEffect(() => {
    if (settings) setSelected(new Set(settings.actorUserIds));
  }, [settings]);

  const saveMut = useMutation({
    mutationFn: (body: { actionsEnabled?: boolean; actorUserIds?: string[] }) =>
      api<PuzzelActionSettings>('/puzzle/action-settings', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => queryClient.setQueryData(['puzzle', 'action-settings'], next),
  });

  const users = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (settings?.users ?? []).filter((u) => !q || u.name.toLowerCase().includes(q));
  }, [settings, filter]);
  const dirty =
    !!settings &&
    (selected.size !== settings.actorUserIds.length || settings.actorUserIds.some((id) => !selected.has(id)));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <SettingsRow
      title="Aktionen"
      hint="Übernehmen, Status ändern und Antworten direkt aus PrizeBern. Alles läuft über das gemeinsame Puzzel-Konto oben; PrizeBern merkt sich, wer geklickt hat."
    >
      {settingsQuery.isError ? (
        <p className="text-[#E08A8A]">{apiErrorText(settingsQuery.error, 'Laden fehlgeschlagen.')}</p>
      ) : !settings ? (
        <p className="text-sidebar-muted">Lädt …</p>
      ) : (
        <>
          <label className="inline-flex cursor-pointer items-center gap-2.5 py-1">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#3B6FA0]"
              checked={settings.actionsEnabled}
              disabled={saveMut.isPending}
              onChange={(e) => saveMut.mutate({ actionsEnabled: e.target.checked })}
            />
            <span className="text-slate-100">Aktionen in Puzzel erlauben</span>
          </label>
          <p className="mt-1 text-xs text-sidebar-muted">
            {settings.actionsEnabled ? (
              <>
                <Dot color="bg-success" />
                eingeschaltet: Berechtigte können Tickets in Puzzel ändern und Antworten senden.
              </>
            ) : (
              <>
                <Dot color="bg-sidebar-muted" />
                ausgeschaltet: PrizeBern verändert in Puzzel nichts.
              </>
            )}
          </p>

          <h3 className="mb-1 mt-5 text-xs text-sidebar-muted">Darf in Puzzel handeln</h3>
          <p className="mb-2 text-xs text-sidebar-muted">Admins dürfen immer. Alle anderen nur, wenn sie hier angehakt sind.</p>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Name suchen"
            className={clsx(APP_DARK_INPUT, 'mb-2 w-full max-w-xs py-1.5')}
          />
          <ul className="max-h-72 space-y-0.5 overflow-y-auto rounded-lg border border-sidebar-border px-3 py-2">
            {users.length === 0 && <li className="py-1 text-sidebar-muted">Keine Treffer.</li>}
            {users.map((u) => {
              const admin = u.role === 'ADMIN';
              return (
                <li key={u.id}>
                  <label className={clsx('inline-flex items-center gap-2.5 py-1', admin ? 'cursor-default' : 'cursor-pointer')}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#3B6FA0]"
                      checked={admin || selected.has(u.id)}
                      disabled={admin || saveMut.isPending}
                      onChange={() => toggle(u.id)}
                    />
                    <span className="text-slate-100">{u.name}</span>
                    <span className="text-xs text-sidebar-muted">{ROLE_LABEL[u.role] ?? u.role}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={PRIMARY_BTN}
              disabled={!dirty || saveMut.isPending}
              onClick={() => saveMut.mutate({ actorUserIds: [...selected] })}
            >
              {saveMut.isPending ? 'Speichert …' : 'Berechtigte speichern'}
            </button>
            {dirty && (
              <button type="button" className={BTN} onClick={() => setSelected(new Set(settings.actorUserIds))}>
                Verwerfen
              </button>
            )}
            {saveMut.isError && (
              <span className="text-xs text-[#E08A8A]">{apiErrorText(saveMut.error, 'Speichern fehlgeschlagen.')}</span>
            )}
          </div>
        </>
      )}
    </SettingsRow>
  );
}

function runResult(run: PuzzelSyncRun): { label: string; color: string } {
  if (run.status === 'RUNNING') return { label: 'läuft', color: 'bg-action' };
  if (run.status === 'FAILED') return { label: 'Fehler', color: 'bg-danger' };
  if (run.error) return { label: 'mit Hinweisen', color: 'bg-warning' };
  return { label: 'OK', color: 'bg-success' };
}

function duration(run: PuzzelSyncRun): string {
  if (!run.finishedAt) return '–';
  const s = Math.max(0, Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

function SyncSection({ overview, runs, loading }: { overview: PuzzelOverview; runs: PuzzelSyncRun[]; loading: boolean }) {
  const { settings } = overview;
  return (
    <SettingsRow
      title="Synchronisation"
      hint="Liest Tickets und E-Mails aus Puzzel. In Puzzel wird dabei nichts verändert; der gespeicherte Listenfilter des Kontos wird danach wiederhergestellt."
    >
      <KeyValue label="Automatisch">{settings.autoSync ? 'alle 15 Minuten' : 'aus (PUZZEL_AUTO_SYNC=false)'}</KeyValue>
      <KeyValue label="Erledigte Tickets">letzte {settings.closedDays} Tage</KeyValue>
      <KeyValue label="Zeitzone">{settings.timeZone}</KeyValue>
      <KeyValue label="Auswertung">
        {overview.aiConfigured ? (
          'eingerichtet'
        ) : (
          <>
            nicht eingerichtet ·{' '}
            <Link href="/a/ai" className="text-[#85B7EB] hover:underline">
              OpenAI-Schlüssel hinterlegen
            </Link>
          </>
        )}
      </KeyValue>

      <h3 className="mb-2 mt-6 text-xs text-sidebar-muted">Letzte Läufe</h3>
      {loading ? (
        <p className="text-sidebar-muted">Lädt …</p>
      ) : runs.length === 0 ? (
        <p className="text-sidebar-muted">Noch keine Synchronisation gelaufen.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-sidebar-border">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <thead>
              <tr className="whitespace-nowrap border-b border-sidebar-border bg-[#1A2332] text-left text-xs text-sidebar-muted">
                <th className="px-3 py-2 font-normal">Start</th>
                <th className="px-3 py-2 font-normal">Auslöser</th>
                <th className="px-3 py-2 font-normal">Ergebnis</th>
                <th className="px-3 py-2 text-right font-normal">Dauer</th>
                <th className="px-3 py-2 text-right font-normal">Tickets</th>
                <th className="px-3 py-2 text-right font-normal">Geändert</th>
                <th className="px-3 py-2 text-right font-normal">E-Mails</th>
                <th className="px-3 py-2 font-normal">Hinweis</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => {
                const r = runResult(run);
                const note = run.error?.replace(/^Hinweise:\s*/, '') ?? '';
                return (
                  <tr key={run.id} className="border-b border-[#222d3d] last:border-b-0 align-top">
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-300">
                      {formatDateTimeShort(run.startedAt, LOC)}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{run.trigger === 'schedule' ? 'Zeitplan' : 'manuell'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-200">
                      <Dot color={r.color} />
                      {r.label}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-300">{duration(run)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-300">{run.ticketsSeen}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-300">{run.ticketsUpdated}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-300">{run.messagesLoaded}</td>
                    <td className="max-w-[18rem] px-3 py-2 text-xs text-sidebar-muted">
                      <span className="line-clamp-2" title={note || undefined}>
                        {note || '–'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SettingsRow>
  );
}
