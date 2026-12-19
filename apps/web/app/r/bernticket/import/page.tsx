'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  intlLocale,
  type BernTicketImportDetail,
  type BernTicketImportResult,
  type BernTicketImportSummary,
  type BernTicketType,
} from '@housekeeping/shared';
import { api, apiResponse } from '@/lib/api';
import { useAuth, usePermission } from '@/lib/auth-context';
import { useLocale } from '@/lib/locale-context';
import { AppPageChrome, AppPageBody, APP_DARK_CARD } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import {
  BT_BTN_PRIMARY,
  BT_BTN_SECONDARY,
  BtAlert,
  BtDialog,
  TwoFactorDialog,
  useTwoFactorGate,
} from '@/components/bernticket/BtDialog';
import { btError, filenameFrom, formatBtDate, formatBtDateTime, saveBlob } from '@/lib/bernticket';

const HISTORY_STEP = 5;

/**
 * Arrival list (Excel) → Puma, as in the former gateway: the rows are stored
 * as an import first, then sent to Puma; past imports can be opened again.
 */
export default function BernTicketImportPage() {
  const t = useTranslations('bernticket');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const { user } = useAuth();
  const canWrite = usePermission('BERNTICKET_WRITE');
  const queryClient = useQueryClient();
  const gate = useTwoFactorGate();
  const fileInput = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [ticketType, setTicketType] = useState<BernTicketType>('SINGLE');
  const [busy, setBusy] = useState<'import' | 'preview' | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<BernTicketImportResult | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [preAuth2FA, setPreAuth2FA] = useState(false);
  const [visible, setVisible] = useState(HISTORY_STEP);
  const [openId, setOpenId] = useState<string | null>(null);

  // As before: log in to Puma when the page opens, so a 2FA code is asked
  // for before the upload and not in the middle of it.
  const preAuthDone = useRef(false);
  useEffect(() => {
    if (!canWrite || preAuthDone.current) return;
    preAuthDone.current = true;
    setConnecting(true);
    api<{ authenticated: boolean; requires2FA?: boolean }>('/bernticket/pre-auth', { method: 'POST' })
      .then((res) => {
        if (res.requires2FA) setPreAuth2FA(true);
      })
      .catch(() => undefined)
      .finally(() => setConnecting(false));
  }, [canWrite]);

  const importsQuery = useQuery({
    queryKey: ['bernticket', 'imports'],
    queryFn: () => api<BernTicketImportSummary[]>('/bernticket/imports'),
  });

  const pick = (f: File | null | undefined) => {
    setFile(f ?? null);
    setError('');
    setResult(null);
  };

  const formData = () => {
    const fd = new FormData();
    fd.append('file', file!);
    fd.append('ticketType', ticketType);
    return fd;
  };

  const runImport = async () => {
    if (!file) {
      setError(t('import.noFile'));
      return;
    }
    setBusy('import');
    setError('');
    setResult(null);
    try {
      const res = await api<BernTicketImportResult>('/bernticket/imports', { method: 'POST', body: formData() });
      setResult(res);
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      void queryClient.invalidateQueries({ queryKey: ['bernticket'] });
    } catch (e) {
      if (!gate.guard(e, () => void runImport())) setError(btError(e, t('import.failed')).message);
      void queryClient.invalidateQueries({ queryKey: ['bernticket', 'imports'] });
    } finally {
      setBusy(null);
    }
  };

  const previewCsv = async () => {
    if (!file) return;
    setBusy('preview');
    setError('');
    try {
      const res = await apiResponse('/bernticket/imports/preview-csv', { method: 'POST', body: formData() });
      saveBlob(await res.blob(), filenameFrom(res, 'bern-ticket-import.csv'));
    } catch (e) {
      setError(btError(e, t('import.previewFailed')).message);
    } finally {
      setBusy(null);
    }
  };

  const imports = importsQuery.data ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={t('import.title')}
        description={t('import.description')}
        actions={
          <>
            <Link
              href="/r/bernticket"
              className="inline-flex items-center gap-1.5 rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10"
            >
              {t('import.backToList')}
            </Link>
            <AppChromeTools />
          </>
        }
      />
      <AppPageBody>
        <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
          {!canWrite && <BtAlert tone="info">{t('import.readOnly')}</BtAlert>}
          {connecting && <BtAlert tone="info">{t('import.connecting')}</BtAlert>}
          {error && <BtAlert>{error}</BtAlert>}
          {result && (
            <BtAlert tone="success">
              {t('import.success', { count: result.imported })}
              {result.existing ? (
                <span className="mt-1 block">{t('import.existing', { count: result.existing })}</span>
              ) : null}
              {result.errors?.length ? (
                <span className="mt-1 block text-[#F3D19B]">
                  {t('import.partialErrors', { count: result.errors.length })}{' '}
                  {result.errors.map((e) => `${e.bookingNumber}: ${e.error}`).join(' · ')}
                </span>
              ) : null}
            </BtAlert>
          )}

          {canWrite && (
            <form
              className={clsx(APP_DARK_CARD, 'space-y-5 p-5')}
              onSubmit={(e) => {
                e.preventDefault();
                void runImport();
              }}
            >
              <div>
                <h2 className="mb-2 text-sm font-semibold text-white">{t('import.uploadTitle')}</h2>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    pick(e.dataTransfer.files?.[0]);
                  }}
                  className={clsx(
                    'flex w-full flex-col items-center gap-1 rounded-card border-2 border-dashed px-4 py-8 text-center',
                    dragOver ? 'border-action bg-action/10' : 'border-sidebar-border hover:border-sidebar-muted',
                  )}
                >
                  {file ? (
                    <>
                      <span className="text-slate-100">{file.name}</span>
                      <span className="text-xs text-sidebar-muted">{(file.size / 1024).toFixed(1)} KB</span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-200">{t('import.dropHint')}</span>
                      <span className="text-xs text-sidebar-muted">.xlsx / .xls</span>
                    </>
                  )}
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={(e) => pick(e.target.files?.[0])}
                />
              </div>

              <div>
                <h2 className="mb-2 text-sm font-semibold text-white">{t('import.typeTitle')}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['SINGLE', 'GROUP'] as const).map((tt) => (
                    <button
                      key={tt}
                      type="button"
                      onClick={() => setTicketType(tt)}
                      className={clsx(
                        'rounded-card border-2 px-4 py-3 text-left',
                        ticketType === tt ? 'border-action bg-action/10' : 'border-sidebar-border hover:border-sidebar-muted',
                      )}
                    >
                      <span className="block font-medium text-white">{t(`type.${tt}`)}</span>
                      <span className="block text-xs text-sidebar-muted">{t(`import.typeHint.${tt}`)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className={BT_BTN_PRIMARY} disabled={!file || busy !== null}>
                  {busy === 'import' ? t('import.running') : t('import.run')}
                </button>
                <button
                  type="button"
                  className={BT_BTN_SECONDARY}
                  disabled={!file || busy !== null}
                  onClick={() => void previewCsv()}
                >
                  {busy === 'preview' ? t('import.previewing') : t('import.preview')}
                </button>
              </div>
            </form>
          )}

          <section className={clsx(APP_DARK_CARD, 'p-5')}>
            <h2 className="mb-3 text-sm font-semibold text-white">{t('import.historyTitle')}</h2>
            {importsQuery.isLoading ? (
              <p className="text-sm text-sidebar-muted">{t('loading')}</p>
            ) : imports.length === 0 ? (
              <p className="text-sm text-sidebar-muted">{t('import.historyEmpty')}</p>
            ) : (
              <ul className="divide-y divide-sidebar-border/60">
                {imports.slice(0, visible).map((imp) => (
                  <li key={imp.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(imp.id)}
                      className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 text-left hover:bg-white/5"
                    >
                      <span className="min-w-0 text-sm text-slate-100">
                        <span className="tabular-nums">{formatBtDateTime(imp.createdAt, loc)}</span>
                        {imp.originalFileName && <span className="text-slate-300"> · {imp.originalFileName}</span>}
                      </span>
                      <span className="text-xs text-sidebar-muted">
                        {imp.importedAt
                          ? t('import.historyTickets', { count: imp.ticketCount })
                          : t('import.notSent', { rows: imp.rowCount })}
                        {' · '}
                        {imp.createdByName || imp.createdByEmail || '–'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {imports.length > visible && (
              <button
                type="button"
                className="mt-3 text-xs text-sidebar-muted hover:text-white"
                onClick={() => setVisible((v) => v + HISTORY_STEP * 2)}
              >
                {t('import.showMore', { count: imports.length - visible })}
              </button>
            )}
          </section>
        </div>
      </AppPageBody>

      {openId && (
        <ImportDetailDialog
          id={openId}
          canExecute={canWrite}
          ownEmail={user?.email ?? null}
          onClose={() => setOpenId(null)}
        />
      )}
      {preAuth2FA && <TwoFactorDialog onDone={() => setPreAuth2FA(false)} onCancel={() => setPreAuth2FA(false)} />}
      {gate.dialog}
    </div>
  );
}

function ImportDetailDialog({
  id,
  canExecute,
  ownEmail,
  onClose,
}: {
  id: string;
  canExecute: boolean;
  ownEmail: string | null;
  onClose: () => void;
}) {
  const t = useTranslations('bernticket');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const queryClient = useQueryClient();
  const gate = useTwoFactorGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<BernTicketImportResult | null>(null);

  const detailQuery = useQuery({
    queryKey: ['bernticket', 'imports', id],
    queryFn: () => api<BernTicketImportDetail>(`/bernticket/imports/${id}`),
  });
  const d = detailQuery.data;
  const own = Boolean(d && ownEmail && d.createdByEmail?.toLowerCase() === ownEmail.toLowerCase());

  const execute = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api<BernTicketImportResult>(`/bernticket/imports/${id}/execute`, { method: 'POST' });
      setDone(res);
      void queryClient.invalidateQueries({ queryKey: ['bernticket'] });
    } catch (e) {
      if (!gate.guard(e, () => void execute())) setError(btError(e, t('import.failed')).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <BtDialog
        title={t('import.detailTitle')}
        subtitle={d ? [formatBtDateTime(d.createdAt, loc), d.originalFileName].filter(Boolean).join(' · ') : undefined}
        onClose={onClose}
        busy={busy}
        width="max-w-4xl"
        footer={
          <>
            {d && !d.importedAt && canExecute && own && !done && (
              <button type="button" className={BT_BTN_PRIMARY} onClick={() => void execute()} disabled={busy}>
                {busy ? t('import.running') : t('import.execute')}
              </button>
            )}
            <button type="button" className={BT_BTN_SECONDARY} onClick={onClose} disabled={busy}>
              {t('close')}
            </button>
          </>
        }
      >
        {detailQuery.isLoading ? (
          <p className="text-sidebar-muted">{t('loading')}</p>
        ) : detailQuery.isError || !d ? (
          <BtAlert>{btError(detailQuery.error, t('loadError')).message}</BtAlert>
        ) : (
          <div className="space-y-3">
            {error && <BtAlert>{error}</BtAlert>}
            {done && <BtAlert tone="success">{t('import.success', { count: done.imported })}</BtAlert>}
            {!d.importedAt && !done && (
              <BtAlert tone="info">{own ? t('import.notSentOwn') : t('import.notSentOther')}</BtAlert>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-sidebar-border text-left text-xs text-sidebar-muted">
                    <th className="py-1.5 pr-3 font-normal">{t('col.booking')}</th>
                    <th className="py-1.5 pr-3 font-normal">{t('col.guest')}</th>
                    <th className="py-1.5 pr-3 font-normal">{t('col.valid')}</th>
                    <th className="py-1.5 pr-3 text-right font-normal">{t('col.persons')}</th>
                    <th className="py-1.5 font-normal">{t('form.ticketType')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r, i) => (
                    <tr key={`${r.bookingNumber}-${i}`} className="border-b border-[#222d3d]">
                      <td className="py-1.5 pr-3 tabular-nums text-slate-300">{r.bookingNumber || r.otaNumber || '–'}</td>
                      <td className="py-1.5 pr-3 text-slate-100">{r.guestName}</td>
                      <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums text-slate-300">
                        {formatBtDate(r.validFrom, loc)} – {formatBtDate(r.validTo, loc)}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-300">{r.ticketsAmount}</td>
                      <td className="py-1.5 text-slate-300">
                        {r.typeOfTicket ? t(`type.${r.typeOfTicket}`) : d.ticketType ? t(`type.${d.ticketType as BernTicketType}`) : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </BtDialog>
      {gate.dialog}
    </>
  );
}
