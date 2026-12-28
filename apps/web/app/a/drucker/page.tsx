'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import type {
  AutomaticPrintDto,
  AutomaticPrintKind,
  PrintJobLogDto,
  PrintJobStatus,
  PrintPairingCodeDto,
  PrintPrinterAdminDto,
  PrintStationDto,
} from '@housekeeping/shared';
import { API_BASE, api } from '@/lib/api';
import { useToast } from '@/components/toast/ToastProvider';
import { Button } from '@/components/ui/Button';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

const STATIONS = ['print', 'stations'] as const;
const JOBS = ['print', 'jobs'] as const;
const AUTOMATIC = ['print', 'automatic'] as const;

/** The setup on the stick looks for this name. */
const STICK_FILE = 'druck-pc.json';

const SMALL_BUTTON = '!min-h-[36px] border border-sidebar-border bg-transparent px-3 !py-1.5 text-white shadow-none hover:bg-white/10';

const KIND: Record<PrintJobLogDto['kind'], string> = {
  REGISTRATION_CARD: 'Meldeschein',
  TEST_PAGE: 'Testseite',
  SHIFT_HANDOVER: 'Übergabeblatt',
};
const AUTOMATIC_TEXT: Record<AutomaticPrintKind, { title: string; when: string }> = {
  SHIFT_HANDOVER: { title: 'Übergabeblatt', when: 'Nach jeder Schichtübergabe in der To-Do-Liste, auf Englisch und mit Unterschriftsfeld.' },
};

const STATUS: Record<PrintJobStatus, { text: string; className: string }> = {
  PREPARING: { text: 'Wird erstellt', className: 'text-sky-300' },
  QUEUED: { text: 'Wartet', className: 'text-sky-300' },
  SENT: { text: 'Wird gesendet', className: 'text-sky-300' },
  PRINTING: { text: 'Druckt', className: 'text-sky-300' },
  PRINTED: { text: 'Gedruckt', className: 'text-emerald-300' },
  FAILED: { text: 'Fehlgeschlagen', className: 'text-red-300' },
};

function errorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : '';
  try {
    const { message } = JSON.parse(raw) as { message?: string | string[] };
    if (message) return Array.isArray(message) ? message.join(', ') : message;
  } catch {
    /* plain text */
  }
  return raw || 'Das hat nicht geklappt.';
}

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function StatusDot({ tone, children }: { tone: 'good' | 'warn' | 'off'; children: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-slate-200">
      <span
        className={clsx(
          'h-2 w-2 shrink-0 rounded-full',
          tone === 'good' ? 'bg-emerald-400' : tone === 'warn' ? 'bg-amber-300' : 'bg-slate-500',
        )}
      />
      {children}
    </span>
  );
}

const apiAddress = () => new URL(API_BASE, window.location.href).href;

/** The file the USB stick needs so that the new computer connects by itself. */
function downloadStickFile({ code }: PrintPairingCodeDto) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ server: apiAddress(), code }, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: STICK_FILE });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Two ways to set up the computer: with the USB stick, or with a command. The code works once. */
function SetupSteps({
  pairing,
  onPair,
  onClose,
}: {
  pairing: PrintPairingCodeDto;
  onPair: (code: PrintPairingCodeDto) => void;
  onClose: () => void;
}) {
  const [byHand, setByHand] = useState(false);
  return (
    <section className={clsx(APP_DARK_CARD, 'space-y-4 border-sky-400/40 p-5')}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-white">Druck-PC einrichten</h2>
        <Button variant="ghostOnDark" className="!min-h-[36px] px-3 !py-1.5" onClick={onClose}>
          Schliessen
        </Button>
      </div>
      {byHand ? <CommandSteps pairing={pairing} /> : <StickSteps stationId={pairing.stationId} onPair={onPair} />}
      <button
        type="button"
        className="block rounded text-sm text-sidebar-muted underline underline-offset-2 hover:text-white"
        onClick={() => setByHand(!byHand)}
      >
        {byHand ? 'Mit dem USB-Stick einrichten' : 'Ohne USB-Stick einrichten'}
      </button>
    </section>
  );
}

function StickSteps({ stationId, onPair }: { stationId: string; onPair: (code: PrintPairingCodeDto) => void }) {
  const toast = useToast();
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const file = useMutation({
    mutationFn: () => api<PrintPairingCodeDto>(`/print/stations/${stationId}/stick-code`, { method: 'POST' }),
    onSuccess: (code) => {
      downloadStickFile(code);
      setValidUntil(code.expiresAt);
      onPair(code);
    },
    onError: (error) => toast.push(errorText(error), 'warning'),
  });
  return (
    <>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-200">
        <li>Die Verbindungsdatei herunterladen und auf den USB-Stick kopieren, nicht in einen Ordner.</li>
        <li>Netzwerkkabel und Drucker am Druck-PC anschliessen, die Drucker einschalten.</li>
        <li>Den PC vom Stick starten. Alles auf diesem PC wird dabei gelöscht. Danach verbindet er sich von selbst.</li>
      </ol>
      <Button variant="action" className="!min-h-[40px]" disabled={file.isPending} onClick={() => file.mutate()}>
        {validUntil ? 'Neue Verbindungsdatei' : 'Verbindungsdatei herunterladen'}
      </Button>
      {validUntil && (
        <p className="text-sm text-sidebar-muted">
          «{STICK_FILE}» ist bei deinen Downloads. Die Datei gilt für einen PC und bis {dateTime(validUntil)} Uhr.
        </p>
      )}
    </>
  );
}

function CommandSteps({ pairing }: { pairing: PrintPairingCodeDto }) {
  const toast = useToast();
  const server = apiAddress();
  const command = `wget -qO- ${server}/print/station/install.sh | sudo bash -s -- ${server} ${pairing.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      toast.push('Befehl kopiert', 'success');
    } catch {
      toast.push('Kopieren ging nicht. Bitte den Befehl von Hand markieren.', 'warning');
    }
  };
  return (
    <>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-200">
        <li>Debian 13 auf dem PC installieren. Das Root-Passwort dabei leer lassen.</li>
        <li>Die Drucker per USB anschliessen und einschalten.</li>
        <li>
          Den Befehl unten im Terminal starten. Zum Kopieren am einfachsten diese Seite auf dem Druck-PC öffnen und dort
          «Einrichten» drücken.
        </li>
      </ol>
      <div className="flex flex-wrap items-stretch gap-2">
        <code className="min-w-0 flex-1 select-all break-all rounded-btn bg-[#0e1520] px-3 py-2.5 font-mono text-[13px] [font-variant-ligatures:none] leading-relaxed text-slate-100">
          {command}
        </code>
        <Button variant="action" className="!min-h-[40px]" onClick={() => void copy()}>
          Kopieren
        </Button>
      </div>
      <p className="text-sm text-sidebar-muted">
        Der Code {pairing.code} gilt einmal und bis {dateTime(pairing.expiresAt)} Uhr. Läuft auf dem PC das Druckprogramm schon, kann man
        ihn auch dort am Bildschirm eingeben.
      </p>
    </>
  );
}

function PrinterRow({ printer, online }: { printer: PrintPrinterAdminDto; online: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState<string | null>(null);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: STATIONS });
    void queryClient.invalidateQueries({ queryKey: JOBS });
  };
  const onError = (error: unknown) => toast.push(errorText(error), 'warning');

  const update = useMutation({
    mutationFn: (body: { name?: string; enabled?: boolean }) =>
      api<void>(`/print/printers/${printer.id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => setName(null),
    onError,
    onSettled: refresh,
  });
  const test = useMutation({
    mutationFn: () => api(`/print/printers/${printer.id}/test-page`, { method: 'POST' }),
    onSuccess: () => toast.push('Testseite geschickt', 'success'),
    onError,
    onSettled: refresh,
  });

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (name?.trim()) update.mutate({ name: name.trim() });
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-sidebar-border/40 px-5 py-3.5">
      <div className="min-w-[14rem] flex-1">
        {name === null ? (
          <p className="flex items-center gap-2 text-sm font-medium text-white">
            {printer.name}
            <button
              type="button"
              className="rounded px-1.5 py-0.5 text-xs font-normal text-sidebar-muted hover:bg-white/10 hover:text-white"
              onClick={() => setName(printer.name)}
            >
              Umbenennen
            </button>
          </p>
        ) : (
          <form onSubmit={save} className="flex gap-2">
            <input
              autoFocus
              value={name}
              maxLength={60}
              aria-label="Name des Druckers"
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => event.key === 'Escape' && setName(null)}
              className={clsx(APP_DARK_INPUT, 'h-9 min-w-0 flex-1')}
            />
            <Button type="submit" variant="action" className="!min-h-[36px] px-3 !py-1.5" disabled={!name.trim() || update.isPending}>
              Speichern
            </Button>
          </form>
        )}
        <p className="mt-0.5 text-xs text-sidebar-muted">{printer.model ?? printer.queue}</p>
      </div>
      <div className="w-44">
        {!online ? (
          <StatusDot tone="off">PC offline</StatusDot>
        ) : !printer.available ? (
          <StatusDot tone="off">Nicht gefunden</StatusDot>
        ) : printer.problem ? (
          <StatusDot tone="warn">{printer.problem}</StatusDot>
        ) : (
          <StatusDot tone="good">Bereit</StatusDot>
        )}
      </div>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
        <input
          type="checkbox"
          checked={printer.enabled}
          disabled={update.isPending}
          onChange={(event) => update.mutate({ enabled: event.target.checked })}
          className="h-[18px] w-[18px] accent-action"
        />
        Zur Auswahl
      </label>
      <Button
        variant="secondary"
        className={SMALL_BUTTON}
        disabled={!printer.available || !printer.enabled || test.isPending}
        onClick={() => test.mutate()}
      >
        {test.isPending ? 'Sendet…' : 'Testseite'}
      </Button>
    </li>
  );
}

function StationCard({ station, onPair }: { station: PrintStationDto; onPair: (code: PrintPairingCodeDto) => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const onError = (error: unknown) => toast.push(errorText(error), 'warning');

  const newCode = useMutation({
    mutationFn: () => api<PrintPairingCodeDto>(`/print/stations/${station.id}/pairing-code`, { method: 'POST' }),
    onSuccess: onPair,
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: STATIONS }),
  });
  const remove = useMutation({
    mutationFn: () => api<void>(`/print/stations/${station.id}`, { method: 'DELETE' }),
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['print'] }),
  });

  return (
    <section className={clsx(APP_DARK_CARD, 'overflow-hidden')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
        <div className="min-w-[14rem] flex-1">
          <h2 className="text-base font-semibold text-white">{station.name}</h2>
          <p className="mt-0.5">
            {station.online ? (
              <StatusDot tone="good">Online</StatusDot>
            ) : !station.paired ? (
              <StatusDot tone="off">Noch nicht eingerichtet</StatusDot>
            ) : (
              <StatusDot tone="warn">
                {station.lastSeenAt ? `Offline, zuletzt da ${dateTime(station.lastSeenAt)}` : 'Offline'}
              </StatusDot>
            )}
          </p>
        </div>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-200">Mit allen Druckern entfernen?</span>
            <Button variant="danger" className="!min-h-[36px] px-3 !py-1.5" disabled={remove.isPending} onClick={() => remove.mutate()}>
              Entfernen
            </Button>
            <Button variant="ghostOnDark" className="!min-h-[36px] px-3 !py-1.5" onClick={() => setConfirming(false)}>
              Abbrechen
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className={SMALL_BUTTON} disabled={newCode.isPending} onClick={() => newCode.mutate()}>
              {station.paired ? 'Neu einrichten' : 'Einrichten'}
            </Button>
            <Button variant="ghostOnDark" className="!min-h-[36px] px-3 !py-1.5" onClick={() => setConfirming(true)}>
              Entfernen
            </Button>
          </div>
        )}
      </div>
      {station.printers.length > 0 ? (
        <ul>
          {station.printers.map((printer) => (
            <PrinterRow key={printer.id} printer={printer} online={station.online} />
          ))}
        </ul>
      ) : (
        station.paired && (
          <p className="border-t border-sidebar-border/40 px-5 py-4 text-sm text-sidebar-muted">
            Dieser PC hat noch keinen Drucker gemeldet.
          </p>
        )
      )}
    </section>
  );
}

/** Documents that print without anyone pressing a print button: on which printer, or not at all. */
function AutomaticPrints({ stations }: { stations: PrintStationDto[] }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const printers = stations.flatMap((station) => station.printers).filter((printer) => printer.enabled);
  const automatic = useQuery({
    queryKey: AUTOMATIC,
    queryFn: () => api<AutomaticPrintDto[]>('/print/automatic'),
    refetchInterval: 5_000,
  });
  const choose = useMutation({
    mutationFn: ({ kind, printerId }: { kind: AutomaticPrintKind; printerId: string | null }) =>
      api<AutomaticPrintDto>(`/print/automatic/${kind}`, { method: 'PUT', body: JSON.stringify({ printerId }) }),
    onSuccess: () => toast.push('Gespeichert', 'success'),
    onError: (error) => toast.push(errorText(error), 'warning'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: AUTOMATIC }),
  });

  if (!printers.length || !automatic.data) return null;
  return (
    <section className={clsx(APP_DARK_CARD, 'overflow-hidden')}>
      <h2 className="px-5 pb-3 pt-4 text-base font-semibold text-white">Druckt von selbst</h2>
      <ul>
        {automatic.data.map(({ kind, state, printerId }) => (
          <li key={kind} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-sidebar-border/40 px-5 py-3.5">
            <div className="min-w-[14rem] flex-1">
              <p className="text-sm font-medium text-white">{AUTOMATIC_TEXT[kind].title}</p>
              <p className="mt-0.5 text-xs text-sidebar-muted">{AUTOMATIC_TEXT[kind].when}</p>
            </div>
            <select
              aria-label={`Drucker für ${AUTOMATIC_TEXT[kind].title}`}
              value={printerId ?? state}
              disabled={choose.isPending}
              onChange={(event) => choose.mutate({ kind, printerId: event.target.value === 'OFF' ? null : event.target.value })}
              className={clsx(APP_DARK_INPUT, 'h-10 w-64', state === 'UNCHOSEN' && '!border-amber-300/60')}
            >
              {state === 'UNCHOSEN' && (
                <option value="UNCHOSEN" disabled>
                  Bitte Drucker wählen
                </option>
              )}
              {printers.map((printer) => (
                <option key={printer.id} value={printer.id}>
                  {printer.name}
                </option>
              ))}
              <option value="OFF">Nicht drucken</option>
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Admin → Drucker: the print computer at the front office, its printers and what was printed. */
export default function AdminPrintersPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [pairing, setPairing] = useState<PrintPairingCodeDto | null>(null);

  const stations = useQuery({
    queryKey: STATIONS,
    queryFn: () => api<PrintStationDto[]>('/print/stations'),
    refetchInterval: 5_000,
  });
  const jobs = useQuery({
    queryKey: JOBS,
    queryFn: () => api<PrintJobLogDto[]>('/print/jobs'),
    refetchInterval: 5_000,
  });

  const create = useMutation({
    mutationFn: () => api<PrintPairingCodeDto>('/print/stations', { method: 'POST', body: JSON.stringify({ name: name.trim() }) }),
    onSuccess: (code) => {
      setPairing(code);
      setName('');
    },
    onError: (error) => toast.push(errorText(error), 'warning'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STATIONS }),
  });

  // Gone by itself as soon as the computer has used the code.
  const showSetup = pairing && stations.data?.some((station) => station.id === pairing.stationId && station.codeOpen);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Drucker"
        description="Der Druck-PC an der Rezeption und seine Drucker."
        actions={<AppChromeTools />}
      />
      <AppPageBody>
        <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
          {showSetup && <SetupSteps key={pairing.stationId} pairing={pairing} onPair={setPairing} onClose={() => setPairing(null)} />}

          {stations.isLoading && <p className="text-sm text-sidebar-muted">Lädt…</p>}
          {stations.isError && <p className="text-sm text-red-300">Die Drucker konnten nicht geladen werden.</p>}
          {stations.data?.map((station) => <StationCard key={station.id} station={station} onPair={setPairing} />)}
          {stations.data && <AutomaticPrints stations={stations.data} />}

          {stations.data && (
            <form
              className={clsx(APP_DARK_CARD, 'flex flex-wrap items-end gap-3 p-5')}
              onSubmit={(event) => {
                event.preventDefault();
                if (name.trim()) create.mutate();
              }}
            >
              <label className="min-w-[16rem] flex-1 text-sm text-slate-200">
                {stations.data.length ? 'Weiteren Druck-PC hinzufügen' : 'Druck-PC hinzufügen'}
                <input
                  value={name}
                  maxLength={60}
                  placeholder="z. B. Rezeption"
                  onChange={(event) => setName(event.target.value)}
                  className={clsx(APP_DARK_INPUT, 'mt-1.5 h-10 w-full')}
                />
              </label>
              <Button type="submit" variant="action" className="!min-h-[40px] !py-2" disabled={!name.trim() || create.isPending}>
                Hinzufügen
              </Button>
            </form>
          )}

          {!!jobs.data?.length && (
            <section className={clsx(APP_DARK_CARD, 'overflow-x-auto')}>
              <h2 className="px-5 pb-2 pt-4 text-base font-semibold text-white">Zuletzt gedruckt</h2>
              <table className="w-full min-w-[42rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-sidebar-muted">
                    {['Zeit', 'Was', 'Drucker', 'Person', 'Stand'].map((title) => (
                      <th key={title} className="px-5 py-2 font-medium">
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {jobs.data.map((job) => (
                    <tr key={job.id} className="border-t border-sidebar-border/30 align-top text-slate-200">
                      <td className="whitespace-nowrap px-5 py-2.5 tabular-nums">{dateTime(job.createdAt)}</td>
                      <td className="px-5 py-2.5">
                        {KIND[job.kind]}
                        {job.reservationId && <span className="text-sidebar-muted"> {job.reservationId}</span>}
                      </td>
                      <td className="px-5 py-2.5">{job.printerName}</td>
                      <td className="px-5 py-2.5">{job.createdByName ?? '–'}</td>
                      <td className="px-5 py-2.5">
                        <span className={STATUS[job.status].className}>{STATUS[job.status].text}</span>
                        {job.message && <span className="block text-xs text-sidebar-muted">{job.message}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </AppPageBody>
    </div>
  );
}
