'use client';

/**
 * Change who an invoice is made out to, before it goes to the guest. The
 * original comes from EMMA (or a file); only the recipient is changed, and the
 * person sees the finished PDF before attaching it to the prepared reply.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { intlLocale } from '@housekeeping/shared';
import { useLocale } from '@/lib/locale-context';
import { MAX_ATTACHMENT_BYTES, apiErrorText } from '@/lib/puzzel';
import {
  attachInvoicePdf,
  changeInvoicePdf,
  fetchInvoiceSources,
  invoiceSourcesKey,
  loadSource,
  readInvoicePdf,
  sourceOfAttachment,
  sourceOfInvoice,
  type EditorInvoice,
  type EditorProposal,
  type EditorSource,
  type EditorView,
} from '@/lib/puzzel-invoice';

const LINK_BTN = 'text-sm text-[#85B7EB] hover:underline disabled:opacity-50 disabled:no-underline';
const BTN =
  'inline-flex items-center justify-center rounded-btn border border-sidebar-border px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY_BTN =
  'inline-flex items-center justify-center rounded-btn bg-action px-3 py-1.5 text-sm font-medium text-white hover:bg-action/90 disabled:cursor-not-allowed disabled:opacity-50';
const CARD = 'overflow-hidden rounded-lg border border-sidebar-border';
const CARD_HEAD = 'border-b border-sidebar-border px-4 py-2.5 text-sm font-medium text-slate-100';

/** An opened invoice: the PDF as it came, what is on it, and the changed one once there is one. */
type Open = { source: EditorSource; pdf: File; view: EditorView };
type Changed = { pdf: File; text: string; lineIds: string };

const toLines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const sameText = (a: string, b: string) => toLines(a).join('\n') === toLines(b).join('\n');

export function InvoiceEditor({ ticketId, wanted }: { ticketId: string; wanted: string | null }) {
  const t = useTranslations('puzzle.editor');
  const tp = useTranslations('puzzle');
  const { locale } = useLocale();
  const loc = intlLocale(locale);
  const queryClient = useQueryClient();
  const sources = useQuery({ queryKey: invoiceSourcesKey(ticketId), queryFn: () => fetchInvoiceSources(ticketId), refetchOnWindowFocus: false });

  const [open, setOpen] = useState<Open | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [lineIds, setLineIds] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [changed, setChanged] = useState<Changed | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [working, setWorking] = useState<'preview' | 'attach' | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** File names attached in this visit. */
  const [done, setDone] = useState<string[]>([]);
  // The recipient of the invoice attached last, offered for the next one of the same stay.
  const lastLines = useRef<{ reservationId: string | null; text: string } | null>(null);
  // Only the invoice opened last counts, also when an earlier one arrives later.
  const turn = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const fail = useCallback((e: unknown) => setError(apiErrorText(e, tp('actionFailed'))), [tp]);

  const preview = useCallback(
    async (target: Open, ids: string[], value: string) => {
      const mine = turn.current;
      setError(null);
      setWorking('preview');
      try {
        const pdf = await changeInvoicePdf(ticketId, target.pdf, target.source, { lineIds: ids, lines: toLines(value) });
        if (turn.current !== mine) return;
        setChanged({ pdf, text: value, lineIds: ids.join() });
        setShowOriginal(false);
      } catch (e) {
        if (turn.current === mine) fail(e);
      } finally {
        if (turn.current === mine) setWorking(null);
      }
    },
    [ticketId, fail],
  );

  const openSource = useCallback(
    async (source: EditorSource) => {
      const mine = ++turn.current;
      setOpening(source.key);
      setError(null);
      setWorking(null);
      setOpen(null);
      setChanged(null);
      setChoosing(false);
      setShowOriginal(false);
      try {
        const pdf = await loadSource(ticketId, source);
        const view = await readInvoicePdf(ticketId, pdf, source);
        if (turn.current !== mine) return;
        const next = { source, pdf, view };
        const reservationId = source.kind === 'emma' ? source.reservationId : null;
        const own = view.platform ? [] : proposalsFor(next);
        const proposal = own.length === 1 && own[0].changed ? own[0] : null;
        const ids = view.recipient?.lineIds ?? [];
        const now = (view.recipient?.lines ?? []).join('\n');
        // What the person made of the first invoice counts more than the proposal, unless the mail wants several.
        const last = !view.platform && own.length < 2 && reservationId && lastLines.current?.reservationId === reservationId ? lastLines.current.text : null;
        const value = last ?? proposal?.lines.join('\n') ?? now;
        setOpen(next);
        setText(value);
        setLineIds(ids);
        setChoosing(!ids.length && view.lines.length > 0);
        // Nothing left to decide: show the result right away.
        if (ids.length && view.recipient?.sure && !sameText(value, now) && (last || !proposal?.doubts.length)) void preview(next, ids, value);
      } catch (e) {
        if (turn.current === mine) fail(e);
      } finally {
        if (turn.current === mine) setOpening(null);
      }
    },
    [ticketId, preview, fail],
  );

  // One invoice only, or the one the person came for: open it without another click.
  const started = useRef(false);
  const data = sources.data;
  useEffect(() => {
    if (!data || started.current) return;
    started.current = true;
    const all = listOf(data);
    const toSend = all.filter((s) => !(s.kind === 'emma' && s.platform));
    const pick = all.find((s) => s.fileName === wanted) ?? (toSend.length === 1 ? toSend[0] : all.length === 1 ? all[0] : null);
    if (pick) void openSource(pick);
  }, [data, wanted, openSource]);

  const attach = async (pdf: File) => {
    if (!open) return;
    const mine = turn.current;
    setError(null);
    setWorking('attach');
    try {
      await attachInvoicePdf(ticketId, pdf, open.source);
      lastLines.current = { reservationId: open.source.kind === 'emma' ? open.source.reservationId : null, text };
      setDone((d) => [...d, pdf.name]);
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'ticket', ticketId] });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
      void sources.refetch();
    } catch (e) {
      if (turn.current === mine) fail(e);
    } finally {
      if (turn.current === mine) setWorking(null);
    }
  };

  const original = useMemo(
    () =>
      open?.view.lines
        .filter((l) => lineIds.includes(l.id))
        .map((l) => l.text)
        .join('\n') ?? '',
    [open, lineIds],
  );
  const edited = !sameText(text, original);
  const fresh = !!changed && changed.text === text && changed.lineIds === lineIds.join();
  const shown = open ? (changed && !showOriginal ? changed.pdf : open.pdf) : null;
  // What the buttons attach or save: the changed PDF as seen, or the invoice as it is.
  const ready = !open ? null : fresh ? changed.pdf : edited ? null : open.pdf;
  const isDone = !!open && done.includes(open.pdf.name) && working !== 'attach';
  const proposals = open ? proposalsFor(open) : [];
  const platform = open?.view.platform;

  return (
    <div className="grid min-h-full lg:h-full lg:grid-cols-[26rem_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3 p-4 text-sm md:p-5 lg:overflow-y-auto lg:border-r lg:border-sidebar-border">
        <section className={CARD}>
          <h2 className={CARD_HEAD}>{t('invoices')}</h2>
          {sources.isError && <p className="px-4 py-3 text-[#E08A8A]">{apiErrorText(sources.error, tp('actionFailed'))}</p>}
          {sources.isPending && <p className="px-4 py-3 text-sidebar-muted">{t('loadingList')}</p>}
          {data && !data.connected && <p className="px-4 py-3 text-sidebar-muted">{t('notConnected')}</p>}
          {data?.connected && data.confirmed === 0 && <p className="px-4 py-3 text-sidebar-muted">{t('notConfirmed')}</p>}
          {data?.reservations.map((r) => (
            <div key={r.reservationId} className="border-b border-sidebar-border/60 last:border-b-0">
              <p className="px-4 pb-1 pt-2.5 text-xs text-sidebar-muted">{r.label}</p>
              {r.error && <p className="px-4 pb-2.5 text-[#E08A8A]">{r.error}</p>}
              {!r.error && !r.invoices.length && <p className="px-4 pb-2.5 text-slate-300">{t('noInvoices')}</p>}
              {r.invoices.map((i) => (
                <SourceRow
                  key={i.invoiceNumber}
                  title={i.invoiceNumber}
                  detail={[formatDay(i.date, loc), i.holder].filter(Boolean).join(' · ')}
                  amount={amountOf(i)}
                  badge={
                    data.attached.some((a) => a.fileName === i.fileName)
                      ? t('attachedBadge')
                      : i.platform
                        ? t('platformBadge', { platform: i.platform })
                        : i.status && !/^billed$/i.test(i.status)
                          ? i.status
                          : null
                  }
                  active={(open?.source.key ?? opening) === `emma:${i.invoiceNumber}`}
                  loading={opening === `emma:${i.invoiceNumber}`}
                  onClick={() => void openSource(sourceOfInvoice(i))}
                />
              ))}
            </div>
          ))}
          {data && otherFiles(data).length > 0 && (
            <div className="border-t border-sidebar-border/60">
              <p className="px-4 pb-1 pt-2.5 text-xs text-sidebar-muted">{t('attachedFiles')}</p>
              {otherFiles(data).map((a) => (
                <SourceRow
                  key={a.id}
                  title={a.fileName}
                  active={(open?.source.key ?? opening) === `file:${a.id}`}
                  loading={opening === `file:${a.id}`}
                  onClick={() => void openSource(sourceOfAttachment(a))}
                />
              ))}
            </div>
          )}
          <div className="border-t border-sidebar-border px-4 py-2.5">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > MAX_ATTACHMENT_BYTES) setError(tp('actions.attachments.tooBig', { name: file.name }));
                else void openSource({ kind: 'file', key: `local:${file.name}`, fileName: file.name, file });
              }}
            />
            <button type="button" className={LINK_BTN} onClick={() => fileRef.current?.click()}>
              {t('openFile')}
            </button>
          </div>
        </section>

        {error && <p className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-2.5 text-[#F0A3A3]">{error}</p>}
        {opening && <p className="px-1 text-sidebar-muted">{t('opening')}</p>}

        {open && platform && (
          <section className={CARD}>
            <h2 className={CARD_HEAD}>{t('platformTitle')}</h2>
            <p className="px-4 py-3 text-[#F3D19B]">{t('platformNote', { platform })}</p>
            <footer className="border-t border-sidebar-border px-4 py-2.5">
              <button type="button" className={BTN} onClick={() => save(open.pdf)}>
                {t('download')}
              </button>
            </footer>
          </section>
        )}

        {open && !platform && (
          <>
            {proposals.length > 0 && (
              <section className={CARD}>
                <h2 className={CARD_HEAD}>{t('wishes')}</h2>
                <ul className="divide-y divide-sidebar-border/60">
                  {proposals.map((p) => (
                    <Wish
                      key={p.requestIndex}
                      proposal={p}
                      used={sameText(text, p.lines.join('\n'))}
                      onUse={() => {
                        const value = p.lines.join('\n');
                        setText(value);
                        if (lineIds.length && !sameText(value, original)) void preview(open, lineIds, value);
                      }}
                    />
                  ))}
                </ul>
              </section>
            )}

            <section className={CARD}>
              <h2 className={clsx(CARD_HEAD, 'flex items-baseline justify-between gap-3')}>
                {t('recipient')}
                {open.view.lines.length > 0 && !open.view.recipient?.emma && (
                  <button type="button" className={clsx(LINK_BTN, 'font-normal')} onClick={() => setChoosing((v) => !v)}>
                    {choosing ? t('chooseDone') : t('chooseLines')}
                  </button>
                )}
              </h2>
              {!open.view.lines.length ? (
                <p className="px-4 py-3 text-[#F3D19B]">{t('noText')}</p>
              ) : choosing ? (
                <LinePicker view={open.view} chosen={lineIds} onChange={setLineIds} />
              ) : (
                <>
                  <div className="px-4 pt-3">
                    <p className="text-xs text-sidebar-muted">{t('now')}</p>
                    <p className="mt-0.5 whitespace-pre-line text-slate-300">{original || '–'}</p>
                    {open.view.recipient && !open.view.recipient.sure && <p className="mt-1.5 text-xs text-[#F3D19B]">{t('unsure')}</p>}
                  </div>
                  <div className="p-4 pt-3">
                    <label htmlFor="invoice-recipient" className="text-xs text-sidebar-muted">
                      {t('new')}
                    </label>
                    <textarea
                      id="invoice-recipient"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      rows={Math.min(9, Math.max(5, text.split('\n').length))}
                      spellCheck={false}
                      className="mt-1 block w-full resize-y rounded-btn border border-sidebar-border bg-sidebar px-3 py-2 leading-relaxed text-white focus:border-action focus:outline-none focus:ring-2 focus:ring-action/30"
                    />
                    <p className="mt-1.5 text-xs text-sidebar-muted">{t(open.view.recipient?.emma ? 'hintEmma' : 'hint')}</p>
                    {fresh && open.view.alsoNamed.length > 0 && <p className="mt-1.5 text-xs text-[#F3D19B]">{t('alsoNamed', { text: open.view.alsoNamed[0] })}</p>}
                  </div>
                </>
              )}
              <footer className="flex flex-wrap items-center gap-2 border-t border-sidebar-border px-4 py-2.5">
                {edited && !fresh && (
                  <button type="button" className={PRIMARY_BTN} disabled={!!working || !lineIds.length || !text.trim()} onClick={() => void preview(open, lineIds, text)}>
                    {working === 'preview' ? t('previewing') : t('preview')}
                  </button>
                )}
                {ready && data?.canAttach && (
                  <button type="button" className={PRIMARY_BTN} disabled={!!working || isDone} onClick={() => void attach(ready)}>
                    {working === 'attach' ? t('attaching') : isDone ? t('attachedBadge') : fresh ? t('attach') : t('attachSame')}
                  </button>
                )}
                {ready && (
                  <button type="button" className={BTN} onClick={() => save(ready)}>
                    {t('download')}
                  </button>
                )}
              </footer>
              {ready && data && !data.canAttach && <p className="border-t border-sidebar-border/60 px-4 py-2.5 text-xs text-sidebar-muted">{t('noDraft')}</p>}
              {isDone && (
                <p className="border-t border-sidebar-border/60 px-4 py-2.5 text-[#8FD9BE]">
                  {t('attachedDone')}{' '}
                  <Link href={`/r/puzzle/${encodeURIComponent(ticketId)}/antwort`} className={LINK_BTN}>
                    {t('back')}
                  </Link>
                </p>
              )}
            </section>
            <p className="px-1 text-xs leading-relaxed text-sidebar-muted">{t('rules')}</p>
          </>
        )}
      </div>

      <div className="flex min-h-[70vh] min-w-0 flex-col p-4 md:p-5 lg:min-h-0">
        {changed && (
          <div className="mb-3 flex items-center gap-1 self-start rounded-btn border border-sidebar-border p-0.5 text-sm" role="group">
            {[true, false].map((orig) => (
              <button
                key={String(orig)}
                type="button"
                aria-pressed={showOriginal === orig}
                className={clsx('rounded px-3 py-1', showOriginal === orig ? 'bg-white/10 text-white' : 'text-sidebar-muted hover:text-white')}
                onClick={() => setShowOriginal(orig)}
              >
                {orig ? t('before') : t('after')}
              </button>
            ))}
          </div>
        )}
        <PdfView file={shown} title={shown?.name ?? t('title')} empty={opening ? t('opening') : t('empty')} />
      </div>
    </div>
  );
}

type Sources = NonNullable<Awaited<ReturnType<typeof fetchInvoiceSources>>>;

/** Attached PDFs that are not one of the invoices listed from EMMA. */
const otherFiles = (s: Sources) => s.attached.filter((a) => !s.reservations.some((r) => r.invoices.some((i) => i.fileName === a.fileName)));
const listOf = (s: Sources): EditorSource[] => [...s.reservations.flatMap((r) => r.invoices.map(sourceOfInvoice)), ...otherFiles(s).map(sourceOfAttachment)];

/** The wishes for this invoice: those of its reservation, else all of the mail. */
function proposalsFor({ source, view }: Open): EditorProposal[] {
  const own = source.kind === 'emma' ? view.proposals.filter((p) => (p.reservationIds ?? [p.reservationId]).includes(source.reservationId)) : [];
  return own.length ? own : view.proposals;
}

function formatDay(iso: string | null, loc: string): string | null {
  if (!iso) return null;
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
}

const amountOf = (i: EditorInvoice) => (i.total ? `${i.currency ?? ''} ${i.total}`.trim() : null);

function save(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function SourceRow({
  title,
  detail,
  amount,
  badge,
  active,
  loading,
  onClick,
}: {
  title: string;
  detail?: string;
  amount?: string | null;
  badge?: string | null;
  active: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx('flex w-full items-start justify-between gap-3 px-4 py-2 text-left hover:bg-white/5', active && 'bg-white/[0.07]', loading && 'opacity-70')}
    >
      <span className="min-w-0">
        <span className="block truncate text-slate-100">{title}</span>
        {detail && <span className="block truncate text-xs text-sidebar-muted">{detail}</span>}
      </span>
      <span className="shrink-0 text-right">
        {amount && <span className="block tabular-nums text-slate-200">{amount}</span>}
        {badge && <span className="mt-0.5 inline-block rounded bg-white/[0.08] px-1.5 text-xs text-slate-200">{badge}</span>}
      </span>
    </button>
  );
}

function Wish({ proposal: p, used, onUse }: { proposal: EditorProposal; used: boolean; onUse: () => void }) {
  const t = useTranslations('puzzle.editor');
  return (
    <li className="space-y-1 px-4 py-2.5">
      <p className="text-slate-200">{p.label || t('wishFallback')}</p>
      {p.notes.map((n) => (
        <p key={n} className="text-xs text-sidebar-muted">
          {n}
        </p>
      ))}
      {p.inEmma.length > 0 && <p className="text-xs text-[#F3D19B]">{t('inEmma', { items: p.inEmma.join(', ') })}</p>}
      {p.changed && p.doubts.length > 0 && <p className="text-xs text-[#F3D19B]">{t('check', { items: p.doubts.join('; ') })}</p>}
      {p.changed ? (
        !used && (
          <button type="button" className={LINK_BTN} onClick={onUse}>
            {t('useWish')}
          </button>
        )
      ) : (
        !p.inEmma.length && <p className="text-xs text-[#8FD9BE]">{t('alreadyRight')}</p>
      )}
    </li>
  );
}

/** Choose the recipient's lines by hand; what may not be changed cannot be ticked. */
function LinePicker({ view, chosen, onChange }: { view: EditorView; chosen: string[]; onChange: (ids: string[]) => void }) {
  const t = useTranslations('puzzle.editor');
  return (
    <div>
      <p className="px-4 py-2.5 text-xs text-sidebar-muted">{t('chooseHint')}</p>
      <ul className="max-h-80 overflow-y-auto border-t border-sidebar-border/60 py-1">
        {view.lines.map((l) => (
          <li key={l.id}>
            <label className={clsx('flex items-center gap-2.5 px-4 py-1', l.locked ? 'cursor-not-allowed text-sidebar-muted' : 'cursor-pointer text-slate-200 hover:bg-white/5')}>
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 accent-action"
                checked={chosen.includes(l.id)}
                disabled={!!l.locked}
                onChange={(e) => onChange(e.target.checked ? view.lines.filter((x) => x.id === l.id || chosen.includes(x.id)).map((x) => x.id) : chosen.filter((id) => id !== l.id))}
              />
              <span className="min-w-0 truncate">{l.text}</span>
              {l.locked && <span className="ml-auto shrink-0 text-xs">{t(`lock.${l.locked}`)}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PdfView({ file, title, empty }: { file: File | null; title: string; empty: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  if (!url) return <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-sidebar-border p-8 text-center text-sm text-sidebar-muted">{empty}</div>;
  return <iframe key={url} src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={title} className="min-h-[70vh] w-full flex-1 rounded-lg border border-sidebar-border bg-white lg:min-h-0" />;
}
