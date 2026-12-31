'use client';

import { useState } from 'react';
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
  type PuzzelHotelEmma,
  type PuzzelLoginMeta,
  type PuzzelOverview,
  type PuzzelSearchQuality,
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
              <HotelEmmaSection />
              <ActionsSection />
              <SearchQualitySection />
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

/** EMMA of the hotels other than Bern. Only admins get it from the server. */
function HotelEmmaSection() {
  const queryClient = useQueryClient();
  const key = ['puzzle', 'hotel-emma'];
  const hotelsQuery = useQuery({
    queryKey: key,
    queryFn: () => api<PuzzelHotelEmma[]>('/puzzle/hotel-emma'),
    // A test can take several tries: look how it goes on.
    refetchInterval: (q) => (q.state.data?.some((h) => h.test && !h.test.result) ? 2000 : false),
  });
  const hotels = hotelsQuery.data;
  const setHotels = (next: PuzzelHotelEmma[]) => queryClient.setQueryData(key, next);
  return (
    <SettingsRow
      title="EMMA anderer Hotels"
      hint="Für Tickets anderer Hotels sucht PrizeBern im EMMA dieses Hotels. Der Zugang gilt nur für die Puzzel-Tickets dieses Hotels. Bern bleibt unter Admin → EMMA."
    >
      {hotelsQuery.isError ? (
        <p className="text-[#E08A8A]">{apiErrorText(hotelsQuery.error, 'Laden fehlgeschlagen.')}</p>
      ) : !hotels ? (
        <p className="text-sidebar-muted">Lädt …</p>
      ) : hotels.length === 0 ? (
        <p className="text-sidebar-muted">Sobald oben ein weiteres Hotel eingeschaltet ist, kannst du hier seinen EMMA-Zugang eintragen.</p>
      ) : (
        <div className="space-y-6">
          {hotels.map((h) => (
            <HotelEmmaForm key={h.teamId} hotel={h} onChange={setHotels} />
          ))}
        </div>
      )}
    </SettingsRow>
  );
}

const EMPTY_LOGIN = { hotelId: '', sapUser: '', sapPassword: '', operatorCode: '', operatorPassword: '' };

const EMMA_FIELDS: { key: keyof typeof EMPTY_LOGIN; label: string; hint: string; required?: boolean }[] = [
  { key: 'hotelId', label: 'Hotel-Kennung', hint: 'Kürzel des Hotels in EMMA, ohne das F und die Zahl vom Benutzer. Bei Bern ist es CHBRNPR.', required: true },
  { key: 'sapUser', label: 'SAP-Benutzer (Shared User)', hint: 'Bei Bern ist es chbrnprf2.', required: true },
  { key: 'sapPassword', label: 'SAP-Passwort', hint: '' },
  { key: 'operatorCode', label: 'Operator-Code', hint: 'Dein Code in diesem Hotel.' },
  { key: 'operatorPassword', label: 'Operator-Passwort', hint: '' },
];

function HotelEmmaForm({ hotel, onChange }: { hotel: PuzzelHotelEmma; onChange: (next: PuzzelHotelEmma[]) => void }) {
  const [form, setForm] = useState<typeof EMPTY_LOGIN | null>(null);
  const path = `/puzzle/hotel-emma/${encodeURIComponent(hotel.teamId)}`;
  const saveMut = useMutation({
    mutationFn: (body: typeof EMPTY_LOGIN) => api<PuzzelHotelEmma[]>(path, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => {
      setForm(null);
      onChange(next);
    },
  });
  const removeMut = useMutation({
    mutationFn: () => api<PuzzelHotelEmma[]>(path, { method: 'DELETE' }),
    onSuccess: onChange,
  });
  const testMut = useMutation({
    mutationFn: () => api<PuzzelHotelEmma[]>(`${path}/test`, { method: 'POST' }),
    onSuccess: onChange,
  });
  const saved: Partial<Record<keyof typeof EMPTY_LOGIN, boolean>> = { sapPassword: hotel.hasSapPassword, operatorPassword: hotel.hasOperatorPassword };
  const missing = <span className="text-sidebar-muted">fehlt</span>;
  const testing = testMut.isPending || (!!hotel.test && !hotel.test.result);
  const tested = testing ? null : hotel.test?.result;
  const busy = testing || removeMut.isPending;

  return (
    <div>
      <h3 className="mb-1 font-medium text-white">{hotel.hotel}</h3>
      {form ? (
        <form
          className="mt-3 grid max-w-md gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate(form);
          }}
        >
          {EMMA_FIELDS.map(({ key, label, hint, required }) => {
            const secret = key === 'sapPassword' || key === 'operatorPassword';
            return (
              <label key={key} className="block">
                <span className="mb-1 block text-xs text-sidebar-muted">{label}</span>
                <input
                  type={secret ? 'password' : 'text'}
                  required={required}
                  autoComplete={secret ? 'new-password' : 'off'}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  placeholder={saved[key] ? 'Leer lassen, um das gespeicherte zu behalten' : ''}
                  className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                />
                {hint && <span className="mt-1 block text-xs text-sidebar-muted">{hint}</span>}
              </label>
            );
          })}
          <p className="text-xs text-sidebar-muted">E-Mail, Passwort und 2FA kommen von Admin → EMMA, sie sind für alle Hotels gleich.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={PRIMARY_BTN} disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Speichert …' : 'Speichern'}
            </button>
            <button type="button" className={BTN} onClick={() => setForm(null)}>
              Abbrechen
            </button>
            {saveMut.isError && <span className="text-xs text-[#E08A8A]">{apiErrorText(saveMut.error, 'Speichern fehlgeschlagen.')}</span>}
          </div>
        </form>
      ) : (
        <>
          {hotel.stored && (
            <>
              <KeyValue label="Hotel-Kennung">{hotel.hotelId ?? missing}</KeyValue>
              <KeyValue label="SAP-Benutzer">{hotel.sapUser ?? missing}</KeyValue>
              <KeyValue label="SAP-Passwort">{hotel.hasSapPassword ? 'gespeichert' : missing}</KeyValue>
              <KeyValue label="Operator-Code">{hotel.operatorCode ?? <span className="text-sidebar-muted">nicht eingetragen</span>}</KeyValue>
              {hotel.operatorCode && <KeyValue label="Operator-Passwort">{hotel.hasOperatorPassword ? 'gespeichert' : missing}</KeyValue>}
            </>
          )}
          <KeyValue label="Status">
            <Dot color={hotel.problem || hotel.stopped ? 'bg-sidebar-muted' : hotel.signedInAt ? 'bg-success' : 'bg-warning'} />
            {hotel.problem ??
              (hotel.stopped
                ? 'angehalten, bitte den Fehler unten ansehen und dann testen'
                : hotel.pausedUntil
                  ? `Pause nach einem Fehler, nächster Versuch ab ${formatDateTimeShort(hotel.pausedUntil, LOC)}`
                  : hotel.signedInAt
                    ? `angemeldet seit ${formatDateTimeShort(hotel.signedInAt, LOC)}`
                    : 'noch nicht angemeldet, bitte testen')}
          </KeyValue>
          {hotel.lastError && (
            <KeyValue label="Letzter Fehler">
              <span className="text-[#E08A8A]">{hotel.lastError}</span>
            </KeyValue>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={BTN}
              disabled={busy}
              onClick={() => {
                saveMut.reset();
                setForm({ ...EMPTY_LOGIN, hotelId: hotel.hotelId ?? '', sapUser: hotel.sapUser ?? '', operatorCode: hotel.operatorCode ?? '' });
              }}
            >
              {hotel.stored ? 'Zugangsdaten ändern' : 'Zugangsdaten eintragen'}
            </button>
            {hotel.stored && (
              <>
                <button type="button" className={BTN} disabled={busy || !!hotel.problem} onClick={() => testMut.mutate()}>
                  {testing ? 'Anmeldung läuft …' : 'Anmeldung testen'}
                </button>
                <button
                  type="button"
                  className={BTN}
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`EMMA-Zugang für ${hotel.hotel} wirklich entfernen? Reservierungen dieses Hotels werden dann nicht mehr gesucht.`)) removeMut.mutate();
                  }}
                >
                  Entfernen
                </button>
              </>
            )}
            {testing && (
              <span className="text-xs text-sidebar-muted">
                {hotel.test?.step ?? 'Anmeldung läuft …'} PrizeBern probiert es weiter, bis EMMA das Hotel zeigt. Das kann einige Minuten dauern.
              </span>
            )}
          </div>
          {tested?.ok && (
            <p className="mt-3 text-xs text-[#9FE1CB]">
              Anmeldung erfolgreich{tested.attempts > 1 ? ` (beim ${tested.attempts}. Versuch)` : ''}. EMMA zeigt das Hotel {tested.hotelId}, Anreisen heute: {tested.arrivals}.
              {tested.was && ` Die Hotel-Kennung heißt in EMMA ${tested.hotelId}, nicht ${tested.was}; sie ist jetzt richtig gespeichert.`}
              {tested.bernSignedIn === true && ' Bern ist weiterhin angemeldet.'}
            </p>
          )}
          {tested?.ok && tested.bernSignedIn === false && (
            <p className="mt-1 text-xs text-[#F3D19B]">Achtung: Dabei wurde Bern abgemeldet. Bitte Bescheid geben, bevor das so weiterläuft.</p>
          )}
          {/* The server keeps a refused sign-in as the last error, shown above. */}
          {tested && !tested.ok && tested.error !== hotel.lastError && <p className="mt-3 text-xs text-[#E08A8A]">Anmeldung fehlgeschlagen: {tested.error}</p>}
          {(testMut.isError || removeMut.isError) && (
            <p className="mt-3 text-xs text-[#E08A8A]">{apiErrorText(testMut.error ?? removeMut.error, 'Das hat nicht geklappt.')}</p>
          )}
        </>
      )}
    </div>
  );
}

function ActionsSection() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: ['puzzle', 'action-settings'],
    queryFn: () => api<PuzzelActionSettings>('/puzzle/action-settings'),
  });
  const settings = settingsQuery.data;
  const saveMut = useMutation({
    mutationFn: (body: { actionsEnabled: boolean }) =>
      api<PuzzelActionSettings>('/puzzle/action-settings', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => queryClient.setQueryData(['puzzle', 'action-settings'], next),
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
          {saveMut.isError && <p className="mt-1 text-xs text-[#E08A8A]">{apiErrorText(saveMut.error, 'Speichern fehlgeschlagen.')}</p>}

          <h3 className="mb-1 mt-5 text-xs text-sidebar-muted">Wer was darf</h3>
          <p className="max-w-prose text-sm leading-relaxed text-slate-300">
            Das steuerst du unter{' '}
            <Link href="/a/roles" className="text-[#85B7EB] hover:underline">
              Rollen
            </Link>{' '}
            in der Gruppe „Puzzel-Tickets“ oder einzeln beim Benutzer:
          </p>
          <ul className="mt-2 space-y-1 text-sm text-slate-300">
            <li>
              <span className="text-slate-100">Puzzel sehen</span> – Menüeintrag und Ticketliste
            </li>
            <li>
              <span className="text-slate-100">Puzzel-Tickets öffnen</span> – E-Mails, Auswertung und Antwortvorschlag lesen
            </li>
            <li>
              <span className="text-slate-100">Puzzel-Tickets bearbeiten</span> – übernehmen, Status ändern, antworten, weiterleiten (nur wenn oben eingeschaltet)
            </li>
          </ul>
          <p className="mt-2 text-xs text-sidebar-muted">Admins dürfen immer alles. Alle anderen sehen Puzzel erst, wenn du ihnen die Rechte gibst – auch „Reception — Full“ hat sie standardmässig nicht.</p>
        </>
      )}
    </SettingsRow>
  );
}

const QUALITY: { key: 'right' | 'suggested' | 'wrong' | 'notFound'; label: string; hint: string; color: string }[] = [
  { key: 'right', label: 'Selbst gefunden', hint: 'richtig, nur noch bestätigt', color: 'bg-success' },
  { key: 'suggested', label: 'Vorgeschlagen', hint: 'eine Person hat aus den Vorschlägen gewählt', color: 'bg-action' },
  { key: 'notFound', label: 'Nicht gefunden', hint: 'eine Person hat die Nummer eingetragen', color: 'bg-sidebar-muted' },
  { key: 'wrong', label: 'Falsch', hint: 'eine andere Reservierung war gemeint', color: 'bg-danger' },
];

/** How well the reservation search does, from what people confirmed or marked as wrong. */
function SearchQualitySection() {
  const qualityQuery = useQuery({
    queryKey: ['puzzle', 'search-quality'],
    queryFn: () => api<PuzzelSearchQuality>('/puzzle/search-quality'),
  });
  const q = qualityQuery.data;
  const total = q ? q.right + q.suggested + q.wrong + q.notFound : 0;
  return (
    <SettingsRow
      title="Trefferquote"
      hint="Wie oft die Suche die richtige Reservierung findet. Gezählt wird, was Personen im Ticket bestätigen oder als falsch markieren."
    >
      {qualityQuery.isError ? (
        <p className="text-[#E08A8A]">{apiErrorText(qualityQuery.error, 'Laden fehlgeschlagen.')}</p>
      ) : !q ? (
        <p className="text-sidebar-muted">Lädt …</p>
      ) : total === 0 ? (
        <p className="text-sidebar-muted">In den letzten {q.days} Tagen wurde noch keine Reservierung bestätigt.</p>
      ) : (
        <>
          <p className="mb-3 text-slate-200">
            {total === 1 ? '1 Reservierung' : `${total} Reservierungen`} in den letzten {q.days} Tagen
          </p>
          <ul className="max-w-xl space-y-2.5">
            {QUALITY.map(({ key, label, hint, color }) => {
              const percent = Math.round((q[key] / total) * 100);
              return (
                <li key={key}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-slate-200">
                      {label} <span className="text-xs text-sidebar-muted">{hint}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-200">
                      {q[key]} <span className="text-xs text-sidebar-muted">({percent} %)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className={clsx('h-full rounded-full', color)} style={{ width: `${percent}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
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
      <KeyValue label="Automatisch">
        {settings.autoSync
          ? settings.syncMinutes === 1
            ? 'jede Minute'
            : `alle ${settings.syncMinutes} Minuten`
          : 'aus (PUZZEL_AUTO_SYNC=false auf dem Server)'}
      </KeyValue>
      <KeyValue label="Erledigte Tickets">letzte {settings.closedDays} Tage</KeyValue>
      <KeyValue label="Zeitzone">{settings.timeZone}</KeyValue>
      <KeyValue label="Auswertung">
        {overview.aiConfigured ? (
          'eingerichtet'
        ) : (
          <>
            nicht eingerichtet ·{' '}
            <Link href="/a/ai" className="text-[#85B7EB] hover:underline">
              Claude-Key hinterlegen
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
