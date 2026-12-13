import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { interpolate, useI18n } from '@/i18n';
import { usePermission } from '@/lib/auth-context';
import {
  btCreateTicket,
  btInvalidateTicket,
  btSearchTickets,
  btStats,
  btTwoFaPending,
  btUpdateTicket,
  needs2fa,
  toDateInputValue,
  type BtTicket,
} from '@/lib/bernticket-api';
import { addDaysIso, localTodayIso } from '@/lib/emma-dates';
import { Alert, Icon } from '@/components/bernticket/bt-ui';
import { TicketCard, TicketRow } from '@/components/bernticket/TicketItem';
import { TicketForm, type TicketFormValues } from '@/components/bernticket/TicketForm';
import { CancelSheet, PdfSheet, TwoFaSheet } from '@/components/bernticket/BtSheets';

type View = { kind: 'list' } | { kind: 'create'; initial: TicketFormValues } | { kind: 'edit'; ticket: BtTicket };

/** null = default (first search hit open), 'none' = everything closed. */
type OpenId = string | null | 'none';

function emptyForm(prefill?: Partial<TicketFormValues>): TicketFormValues {
  const today = localTodayIso();
  return {
    guestName: '',
    bookingNumber: '',
    otaNumber: '',
    validFrom: today,
    validTo: addDaysIso(today, 1),
    ticketsAmount: 1,
    ...prefill,
  };
}

function errorText(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

function SkeletonRows() {
  return (
    <ul aria-hidden className="animate-pulse">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-2.5 border-t border-[#243044] px-3 py-3">
          <span className="h-[7px] w-[7px] rounded-full bg-white/10" />
          <span className="flex-1 space-y-1.5">
            <span className="block h-2.5 w-2/3 rounded bg-white/10" />
            <span className="block h-2 w-1/3 rounded bg-white/[0.06]" />
          </span>
          <span className="h-4 w-14 rounded-[7px] bg-white/[0.07]" />
        </li>
      ))}
    </ul>
  );
}

export function BernTicketBoard() {
  const { m } = useI18n();
  const b = m.bernticket;
  const qc = useQueryClient();
  const canWrite = usePermission('BERNTICKET_WRITE');
  const canRead = usePermission('BERNTICKET_ACCESS');

  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>({ kind: 'list' });
  const [openId, setOpenId] = useState<OpenId>(null);
  const [formPending, setFormPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<BtTicket | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [pdfFor, setPdfFor] = useState<BtTicket | null>(null);
  const [twoFa, setTwoFa] = useState<{ retry: () => void } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Search while typing: at once when cleared, after a short pause otherwise.
  useEffect(() => {
    const s = search.trim();
    if (s === query) return;
    if (!s) {
      setQuery('');
      return;
    }
    if (s.length < 2) return;
    const id = window.setTimeout(() => setQuery(s), 300);
    return () => window.clearTimeout(id);
  }, [search, query]);

  useEffect(() => setOpenId(null), [query]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const searchQ = useQuery({
    queryKey: ['bt-tickets', query],
    queryFn: () => btSearchTickets(query),
    enabled: canRead && query.length > 0,
  });

  const recentQ = useQuery({
    queryKey: ['bt-stats'],
    queryFn: btStats,
    enabled: canRead && !query,
    staleTime: 15_000,
    refetchInterval: 60_000,
  });

  const twoFaQ = useQuery({
    queryKey: ['bt-2fa'],
    queryFn: btTwoFaPending,
    enabled: canRead,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['bt-tickets'] });
    void qc.invalidateQueries({ queryKey: ['bt-stats'] });
  }, [qc]);

  /** Puma wants a 2FA code: ask for it, then run `retry`. */
  const askTwoFa = useCallback((retry: () => void) => setTwoFa({ retry }), []);

  async function submitForm(values: TicketFormValues) {
    if (view.kind === 'list') return;
    setFormPending(true);
    setFormError(null);
    try {
      if (view.kind === 'create') {
        const created = await btCreateTicket({
          guestName: values.guestName,
          bookingNumber: values.bookingNumber.trim() || undefined,
          otaNumber: values.otaNumber.trim() || undefined,
          validFrom: values.validFrom,
          validTo: values.validTo,
          ticketsAmount: values.ticketsAmount,
        });
        const find = created.bookingNumber || created.otaNumber || created.guestName;
        setSearch(find);
        setQuery(find);
        setNotice(interpolate(b.created, { name: created.guestName }));
        setView({ kind: 'list' });
        refresh();
        // After the query reset above, open the new ticket.
        window.setTimeout(() => setOpenId(created.id), 0);
      } else {
        const saved = await btUpdateTicket(view.ticket.id, {
          guestName: values.guestName,
          bookingNumber: values.bookingNumber.trim() || undefined,
          validFrom: values.validFrom,
          validTo: values.validTo,
          ticketsAmount: values.ticketsAmount,
        });
        setNotice(interpolate(b.saved, { name: saved.guestName }));
        setView({ kind: 'list' });
        setOpenId(saved.id);
        refresh();
      }
    } catch (e) {
      if (needs2fa(e)) {
        askTwoFa(() => void submitForm(values));
      } else {
        setFormError(errorText(e, view.kind === 'create' ? b.createError : b.saveError));
      }
    } finally {
      setFormPending(false);
    }
  }

  async function confirmCancel(ticket: BtTicket) {
    setCancelPending(true);
    setCancelError(null);
    try {
      await btInvalidateTicket(ticket.id);
      setCancelFor(null);
      setNotice(interpolate(b.cancelled, { name: ticket.guestName }));
      refresh();
    } catch (e) {
      if (needs2fa(e)) askTwoFa(() => void confirmCancel(ticket));
      else setCancelError(errorText(e, b.cancelFailed));
    } finally {
      setCancelPending(false);
    }
  }

  if (!canRead) {
    return <p className="p-3 text-[11px] text-sidebar-muted">{m.nav.noPermission}</p>;
  }

  const sheets = (
    <>
      {cancelFor && (
        <CancelSheet
          ticket={cancelFor}
          busy={cancelPending}
          error={cancelError}
          onConfirm={() => void confirmCancel(cancelFor)}
          onClose={() => setCancelFor(null)}
        />
      )}
      {pdfFor && (
        <PdfSheet
          ticket={pdfFor}
          onNeedTwoFa={askTwoFa}
          onDone={() => {
            setPdfFor(null);
            setNotice(b.pdfDone);
            refresh();
          }}
          onClose={() => setPdfFor(null)}
        />
      )}
      {twoFa && (
        <TwoFaSheet
          onClose={() => setTwoFa(null)}
          onDone={() => {
            const { retry } = twoFa;
            setTwoFa(null);
            void qc.invalidateQueries({ queryKey: ['bt-2fa'] });
            retry();
          }}
        />
      )}
      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-3 bottom-3 z-40 flex items-center gap-2 rounded-xl border border-[#2F5443] bg-[#1F332B] px-3 py-2 text-[12px] text-[#CDEBDA] shadow-lift"
        >
          <Icon name="check" size={14} className="text-[#7FCFA0]" />
          <span className="min-w-0 truncate">{notice}</span>
        </div>
      )}
    </>
  );

  if (view.kind !== 'list') {
    const initial =
      view.kind === 'create'
        ? view.initial
        : emptyForm({
            guestName: view.ticket.guestName,
            bookingNumber: view.ticket.bookingNumber ?? '',
            otaNumber: view.ticket.otaNumber ?? '',
            validFrom: toDateInputValue(view.ticket.validFrom) || localTodayIso(),
            validTo: toDateInputValue(view.ticket.validTo) || addDaysIso(localTodayIso(), 1),
            ticketsAmount: Math.max(1, view.ticket.ticketsAmount),
          });
    return (
      <div className="flex h-full min-h-0 flex-col bg-sidebar">
        <TicketForm
          key={view.kind === 'edit' ? view.ticket.id : 'create'}
          mode={view.kind}
          initial={initial}
          pending={formPending}
          error={formError}
          onSubmit={(values) => void submitForm(values)}
          onCancel={() => {
            setView({ kind: 'list' });
            setFormError(null);
          }}
        />
        {sheets}
      </div>
    );
  }

  const startCreate = (prefill?: Partial<TicketFormValues>) => {
    setFormError(null);
    setView({ kind: 'create', initial: emptyForm(prefill) });
  };

  const results = searchQ.data ?? [];
  const list = query ? results : recentQ.data?.recent ?? [];
  const autoId = query ? results[0]?.id ?? null : null;
  const expandedId = openId === 'none' ? null : openId ?? autoId;
  const loading = query ? searchQ.isLoading : recentQ.isLoading;
  const failed = query ? searchQ.isError : recentQ.isError;
  const failure = query ? searchQ.error : recentQ.error;

  const renderTicket = (t: BtTicket) =>
    t.id === expandedId ? (
      <TicketCard
        key={t.id}
        ticket={t}
        canWrite={canWrite}
        onCollapse={() => setOpenId('none')}
        onPdf={() => setPdfFor(t)}
        onEdit={() => {
          setFormError(null);
          setView({ kind: 'edit', ticket: t });
        }}
        onCancel={() => {
          setCancelError(null);
          setCancelFor(t);
        }}
      />
    ) : (
      <TicketRow key={t.id} ticket={t} onOpen={() => setOpenId(t.id)} />
    );

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <header className="shrink-0 border-b border-sidebar-border px-3 pb-2.5 pt-2">
        <div className="mb-2 flex min-h-[22px] items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-white">{b.title}</h2>
          {twoFaQ.data && (
            <button
              type="button"
              onClick={() => askTwoFa(() => undefined)}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-[11px] text-amber-100 transition hover:bg-amber-400/20"
            >
              <Icon name="lock" size={11} />
              {b.twoFaPending}
            </button>
          )}
        </div>
        <form
          className="flex gap-1.5"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
          }}
        >
          <label className="relative flex min-w-0 flex-1 items-center">
            <Icon name="search" size={13} className="pointer-events-none absolute left-2.5 text-sidebar-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={b.searchPlaceholder}
              aria-label={b.searchPlaceholder}
              className="h-9 w-full min-w-0 rounded-[10px] border border-white/[0.12] bg-white/[0.05] pl-8 pr-8 text-[12px] text-white placeholder:text-sidebar-muted/80 transition hover:border-white/20 focus:border-sky-400/45 focus:outline-none focus:ring-1 focus:ring-sky-400/25 [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={b.clearSearch}
                className="absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-sidebar-muted transition hover:bg-white/10 hover:text-white"
              >
                <Icon name="x" size={12} />
              </button>
            )}
          </label>
          {canWrite && (
            <button
              type="button"
              onClick={() => startCreate()}
              aria-label={b.newTicket}
              title={b.newTicket}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-action text-white shadow-sm transition hover:bg-[#4a82b5]"
            >
              <Icon name="plus" size={16} />
            </button>
          )}
        </form>
      </header>

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain pb-14">
        {!query && <p className="px-3 pb-1.5 pt-3 text-[11px] font-medium text-sidebar-muted">{b.recent}</p>}

        {loading ? (
          <SkeletonRows />
        ) : failed ? (
          <div className="space-y-2 px-3 py-4">
            <Alert>{errorText(failure, query ? b.searchError : b.loadError)}</Alert>
            <button
              type="button"
              onClick={() => void (query ? searchQ.refetch() : recentQ.refetch())}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-white/[0.12] bg-white/[0.04] px-3 text-[12px] text-slate-100 transition hover:bg-white/[0.09]"
            >
              <Icon name="refresh" size={13} />
              {m.common.retry}
            </button>
          </div>
        ) : list.length === 0 ? (
          query ? (
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-sidebar-muted">
                <Icon name="ticket" size={18} />
              </span>
              <p className="text-[12px] text-slate-300">{interpolate(b.notFound, { query })}</p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() =>
                    startCreate(/^\d+$/.test(query) ? { bookingNumber: query } : { guestName: query })
                  }
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-action px-3 text-[12px] font-semibold text-white transition hover:bg-[#4a82b5]"
                >
                  <Icon name="plus" size={13} />
                  {b.createTicket}
                </button>
              )}
            </div>
          ) : (
            <p className="px-3 py-6 text-center text-[12px] text-sidebar-muted">{b.recentEmpty}</p>
          )
        ) : (
          <ul className={clsx(query && 'pt-1.5')}>
            {query && expandedId === results[0]?.id && results.length > 1 ? (
              <>
                {renderTicket(results[0])}
                <li className="px-3 pb-1.5 pt-2 text-[11px] font-medium text-sidebar-muted">{b.moreResults}</li>
                {results.slice(1).map(renderTicket)}
              </>
            ) : (
              list.map(renderTicket)
            )}
          </ul>
        )}
      </div>

      {sheets}
    </div>
  );
}
