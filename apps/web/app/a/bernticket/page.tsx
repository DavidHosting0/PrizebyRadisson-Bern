'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import type { BernTicketConnectionStatus, BernTicketPumaMeta } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { TwoFactorDialog } from '@/components/bernticket/BtDialog';
import { btError } from '@/lib/bernticket';

type PumaForm = {
  baseUrl: string;
  username: string;
  password: string;
  apiToken: string;
  clearApiToken: boolean;
  hostId: string;
};

const LABEL = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-sidebar-muted';

function dateTime(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '–'
    : d.toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Admin → BernTicket: access to Bern's Puma platform (api.bern.com), used by
 * the reception tickets, the Excel import, the arrival check and the panel.
 */
export default function AdminBernTicketPage() {
  const queryClient = useQueryClient();
  const metaQuery = useQuery({
    queryKey: ['bernticket', 'admin', 'puma'],
    queryFn: () => api<BernTicketPumaMeta>('/bernticket/admin/puma'),
  });
  const statusQuery = useQuery({
    queryKey: ['bernticket', 'admin', 'status'],
    queryFn: () => api<BernTicketConnectionStatus>('/bernticket/admin/status'),
    refetchInterval: 30_000,
  });

  const [form, setForm] = useState<PumaForm>({
    baseUrl: '',
    username: '',
    password: '',
    apiToken: '',
    clearApiToken: false,
    hostId: '',
  });
  const [show2FA, setShow2FA] = useState(false);
  const [loginMsg, setLoginMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const meta = metaQuery.data;
  useEffect(() => {
    if (!meta || metaQuery.isFetching) return;
    setForm((f) => ({
      ...f,
      baseUrl: meta.baseUrl ?? '',
      username: meta.username ?? '',
      hostId: meta.hostId ?? '',
    }));
  }, [meta, metaQuery.isFetching]);

  const refreshStatus = () => void queryClient.invalidateQueries({ queryKey: ['bernticket', 'admin', 'status'] });

  const saveMut = useMutation({
    mutationFn: (body: Partial<PumaForm>) =>
      api<BernTicketPumaMeta>('/bernticket/admin/puma', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (next) => {
      queryClient.setQueryData(['bernticket', 'admin', 'puma'], next);
      setForm((f) => ({ ...f, password: '', apiToken: '', clearApiToken: false }));
      refreshStatus();
    },
  });

  const syncMut = useMutation({
    mutationFn: () => api<NonNullable<BernTicketConnectionStatus['lastSync']>>('/bernticket/admin/sync', { method: 'POST' }),
    onSettled: refreshStatus,
  });

  const loginMut = useMutation({
    mutationFn: () =>
      api<{ authenticated: boolean; requires2FA?: boolean; error?: string }>('/bernticket/pre-auth', { method: 'POST' }),
    onSuccess: (res) => {
      if (res.requires2FA) {
        setLoginMsg(null);
        setShow2FA(true);
      } else if (res.authenticated) {
        setLoginMsg({ ok: true, text: 'Verbindung zu Puma steht.' });
      } else {
        setLoginMsg({ ok: false, text: res.error || 'Anmeldung fehlgeschlagen.' });
      }
    },
    onError: (e) => setLoginMsg({ ok: false, text: btError(e, 'Anmeldung fehlgeschlagen.').message }),
    onSettled: refreshStatus,
  });

  const status = statusQuery.data;
  const env = meta?.env;

  const submit = () => {
    const body: Partial<PumaForm> = {
      baseUrl: form.baseUrl.trim(),
      username: form.username.trim(),
      hostId: form.hostId.trim(),
    };
    if (form.password.trim()) body.password = form.password;
    if (form.apiToken.trim()) body.apiToken = form.apiToken.trim();
    if (form.clearApiToken) body.clearApiToken = true;
    saveMut.mutate(body);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="BernTicket"
        description="Zugang zur Bern-Ticket-Plattform (Puma). Gilt für Tickets an der Rezeption, den Excel-Import, den Anreise-Check und das Panel."
        actions={
          <>
            <Link
              href="/r/bernticket"
              className="rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10"
            >
              Zu den Tickets
            </Link>
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <div className="grid gap-6 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className={clsx(APP_DARK_CARD, 'p-5')}>
            <h2 className="mb-4 text-sm font-semibold text-white">Verbindung</h2>
            {statusQuery.isLoading ? (
              <p className="text-sm text-sidebar-muted">Lädt…</p>
            ) : statusQuery.isError || !status ? (
              <p className="text-sm text-rose-400">{btError(statusQuery.error, 'Status nicht verfügbar.').message}</p>
            ) : (
              <div className="space-y-4">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <Item label="Eingerichtet">
                    <Dot ok={status.configured} /> {status.configured ? 'Ja' : 'Nein – Zugang unten eintragen'}
                  </Item>
                  <Item label="Anmeldung">
                    {status.mode === 'API_TOKEN' ? 'API-Token (kein 2FA nötig)' : 'Benutzer + Passwort'}
                  </Item>
                  <Item label="Server">{status.baseUrl || '–'}</Item>
                  {status.username && <Item label="Benutzer">{status.username}</Item>}
                  <Item label="Host-ID">{status.hostId ?? 'wird beim Login ermittelt'}</Item>
                  {status.mode === 'LOGIN' && (
                    <Item label="Sitzung">
                      <Dot ok={status.tokenValid} />{' '}
                      {status.tokenValid
                        ? `gültig, noch ${Math.max(1, Math.round(status.tokenExpiresInSeconds / 60))} Min.`
                        : 'keine aktive Sitzung'}
                    </Item>
                  )}
                  {status.pending2FA && (
                    <Item label="2FA">
                      <span className="text-amber-300">
                        Code ausstehend ({status.pending2FAType === 'totp' ? 'Authenticator-App' : 'E-Mail'})
                      </span>
                    </Item>
                  )}
                  <Item label="TLS-Fingerprint">{status.cycleTls ? 'CycleTLS aktiv' : 'Standard (fetch)'}</Item>
                  <Item label="Status-Abgleich">
                    {status.lastSync ? (
                      <>
                        {dateTime(status.lastSync.at)} · {status.lastSync.checked} geprüft, {status.lastSync.updated}{' '}
                        aktualisiert
                        {status.lastSync.errors ? `, ${status.lastSync.errors} Fehler` : ''}
                        {status.lastSync.skipped && (
                          <span className="block text-xs text-sidebar-muted">Übersprungen: {status.lastSync.skipped}</span>
                        )}
                      </>
                    ) : (
                      'seit dem letzten Neustart noch nicht gelaufen (alle 30 Min.)'
                    )}
                  </Item>
                  {status.lastSync?.recovered !== undefined && (
                    <Item label="Fehlende Tickets">
                      {status.lastSync.recovered} von Puma nachgetragen seit dem letzten Neustart
                      {status.lastSync.recoverProblem && (
                        <span className="block text-xs text-amber-300">{status.lastSync.recoverProblem}</span>
                      )}
                    </Item>
                  )}
                </dl>

                <div className="flex flex-wrap items-center gap-2">
                  {status.pending2FA ? (
                    <button
                      type="button"
                      onClick={() => setShow2FA(true)}
                      className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white hover:bg-action/90"
                    >
                      2FA-Code eingeben
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!status.configured || loginMut.isPending}
                      onClick={() => loginMut.mutate()}
                      className="rounded-lg border border-sidebar-border px-4 py-2 text-sm text-white hover:bg-white/10 disabled:opacity-50"
                      title={
                        status.mode === 'LOGIN'
                          ? 'Meldet sich bei Puma an. Puma kann dabei einen 2FA-Code per E-Mail schicken.'
                          : undefined
                      }
                    >
                      {loginMut.isPending ? 'Verbindet…' : 'Verbindung testen'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!status.configured || syncMut.isPending}
                    onClick={() => syncMut.mutate()}
                    className="rounded-lg border border-sidebar-border px-4 py-2 text-sm text-white hover:bg-white/10 disabled:opacity-50"
                  >
                    {syncMut.isPending ? 'Gleicht ab…' : 'Status jetzt abgleichen'}
                  </button>
                </div>
                {loginMsg && (
                  <p className={clsx('text-sm', loginMsg.ok ? 'text-emerald-400' : 'text-rose-400')}>{loginMsg.text}</p>
                )}
                {syncMut.isError && (
                  <p className="text-sm text-rose-400">{btError(syncMut.error, 'Abgleich fehlgeschlagen.').message}</p>
                )}
                {status.mode === 'LOGIN' && (
                  <p className="text-xs text-sidebar-muted">
                    Der Abgleich meldet sich nie selbst an (eine Anmeldung kann einen 2FA-Code per E-Mail auslösen).
                    Ohne API-Token läuft er nur, solange eine Sitzung besteht.
                  </p>
                )}
              </div>
            )}
          </section>

          <section className={clsx(APP_DARK_CARD, 'p-5')}>
            <h2 className="mb-4 text-sm font-semibold text-white">Puma-Zugang</h2>
            {metaQuery.isLoading ? (
              <p className="text-sm text-sidebar-muted">Lädt…</p>
            ) : (
              <form
                className="grid grid-cols-1 gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <label className="block">
                  <span className={LABEL}>Server</span>
                  <input
                    value={form.baseUrl}
                    onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                    className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                    placeholder={env?.baseUrl || meta?.defaultBaseUrl || 'https://api.bern.com'}
                  />
                </label>
                <label className="block">
                  <span className={LABEL}>API-Token</span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={form.apiToken}
                    onChange={(e) => setForm({ ...form, apiToken: e.target.value })}
                    className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                    placeholder={meta?.hasApiToken ? 'Gespeichert – neu eintragen zum Ersetzen' : 'Optional'}
                  />
                  <span className="mt-1 block text-xs text-sidebar-muted">
                    Mit API-Token ist kein Login und kein 2FA nötig.
                    {!meta?.hasApiToken && env?.hasApiToken ? ' Aktuell wird der Token aus der .env verwendet.' : ''}
                  </span>
                  {meta?.hasApiToken && (
                    <label className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={form.clearApiToken}
                        onChange={(e) => setForm({ ...form, clearApiToken: e.target.checked })}
                      />
                      Gespeicherten Token entfernen
                    </label>
                  )}
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className={LABEL}>Benutzer (E-Mail)</span>
                    <input
                      autoComplete="off"
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                      placeholder={env?.username || 'name@hotel.ch'}
                    />
                  </label>
                  <label className="block">
                    <span className={LABEL}>Passwort</span>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                      placeholder={
                        meta?.hasPassword
                          ? 'Gespeichert – leer lassen'
                          : env?.hasPassword
                            ? 'Aus .env – leer lassen'
                            : 'Passwort'
                      }
                    />
                  </label>
                </div>
                <label className="block">
                  <span className={LABEL}>Host-ID</span>
                  <input
                    value={form.hostId}
                    onChange={(e) => setForm({ ...form, hostId: e.target.value })}
                    className={clsx(APP_DARK_INPUT, 'w-full py-2')}
                    placeholder={env?.hostId || 'Leer = automatisch aus dem Login'}
                  />
                </label>
                <p className="rounded-lg border border-sky-400/30 bg-sky-400/10 p-3 text-xs text-sky-100">
                  Passwort und Token werden verschlüsselt gespeichert. Leere Felder übernehmen die Werte aus der
                  Server-.env (BERN_TICKET_*), falls dort gesetzt.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={saveMut.isPending}
                    className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white hover:bg-action/90 disabled:opacity-50"
                  >
                    {saveMut.isPending ? 'Speichert…' : 'Speichern'}
                  </button>
                  {saveMut.isError && (
                    <span className="text-sm text-rose-400">{btError(saveMut.error, 'Speichern fehlgeschlagen.').message}</span>
                  )}
                  {saveMut.isSuccess && !saveMut.isPending && <span className="text-sm text-emerald-400">Gespeichert.</span>}
                </div>
              </form>
            )}
          </section>
        </div>
      </AppPageBody>
      {show2FA && (
        <TwoFactorDialog
          onCancel={() => setShow2FA(false)}
          onDone={() => {
            setShow2FA(false);
            setLoginMsg({ ok: true, text: 'Angemeldet.' });
            refreshStatus();
          }}
        />
      )}
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sidebar-muted">{label}</dt>
      <dd className="text-slate-200">{children}</dd>
    </>
  );
}

function Dot({ ok }: { ok: boolean }) {
  return <span className={clsx('inline-block h-2 w-2 rounded-full', ok ? 'bg-success' : 'bg-sidebar-muted')} />;
}
