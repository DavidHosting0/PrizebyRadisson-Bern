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
import { IconTile, Notice, SectionLabel, card, AddButton, AreaHeader } from '@/components/ui/panel-ui';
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
    <ul aria-hidden className={clsx(card, 'mx-2.5 mt-2.5 animate-pulse divide-y divide-p-line')}>
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-2.5 px-3 py-3">
          <span className="flex-1 space-y-1.5">
            <span className="block h-2.5 w-2/3 rounded bg-p-tile" />
            <span className="block h-2 w-1/3 rounded bg-p-tile" />
          </span>
          <span className="h-4 w-14 rounded-[7px] bg-p-tile" />
        </li>
      ))}
    </ul>
  );
}

export function BernTicketBoard() {
  const { m, intl } = useI18n();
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
    return <p className="p-3 text-[11px] text-p-muted">{m.nav.noPermission}</p>;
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
      {notice && <Notice>{notice}</Notice>}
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
      <div className="flex h-full min-h-0 flex-col bg-p-canvas">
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
      <TicketRow key={t.id} ticket={t} withDay={!!query} onOpen={() => setOpenId(t.id)} />
    );

  /** The last tickets under the day they were made. */
  const days: [string, BtTicket[]][] = [];
  if (!query) {
    const key = (d: Date) => d.toDateString();
    const now = new Date();
    const before = new Date(now);
    before.setDate(before.getDate() - 1);
    for (const t of list) {
      const d = new Date(t.createdAt);
      const label = key(d) === key(now) ? b.today : key(d) === key(before) ? b.yesterday : d.toLocaleDateString(intl, { weekday: 'long', day: 'numeric', month: 'long' });
      const last = days[days.length - 1];
      if (last?.[0] === label) last[1].push(t);
      else days.push([label, [t]]);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-p-canvas">
      <AreaHeader
        title={b.title}
        actions={
          <>
          {twoFaQ.data && (
            <button
              type="button"
              onClick={() => askTwoFa(() => undefined)}
              title={b.twoFaPending}
              aria-label={b.twoFaPending}
              className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-p-amber-bg px-2 text-[11.5px] font-semibold text-p-amber transition hover:opacity-80"
            >
              <Icon name="lock" size={14} />
              2FA
            </button>
          )}
          {canWrite && <AddButton label={b.newTicket} onClick={() => startCreate()} />}
          </>
        }
      />
      <div className="shrink-0 px-2.5 pb-1">
        <form
          className="flex gap-1.5"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(search.trim());
          }}
        >
          <label className="relative flex min-w-0 flex-1 items-center">
            <Icon name="search" size={17} className="pointer-events-none absolute left-2.5 text-p-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={b.searchPlaceholder}
              aria-label={b.searchPlaceholder}
              className="h-10 w-full min-w-0 rounded-[12px] border border-p-line bg-p-surface shadow-soft pl-[34px] pr-8 text-[13px] text-p-text placeholder:text-p-muted transition hover:border-p-ring focus:border-p-focus focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={b.clearSearch}
                className="absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-p-muted transition hover:bg-p-hover hover:text-p-text"
              >
                <Icon name="x" size={12} />
              </button>
            )}
          </label>
        </form>
      </div>

      <div className="panel-scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
        {loading ? (
          <SkeletonRows />
        ) : failed ? (
          <div className="space-y-2 px-3 py-4">
            <Alert>{errorText(failure, query ? b.searchError : b.loadError)}</Alert>
            <button
              type="button"
              onClick={() => void (query ? searchQ.refetch() : recentQ.refetch())}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-p-edge bg-p-surface px-3 text-[12px] text-p-text transition hover:bg-p-hover"
            >
              <Icon name="refresh" size={13} />
              {m.common.retry}
            </button>
          </div>
        ) : list.length === 0 ? (
          query ? (
            <div className="flex flex-col items-center px-4 py-8 text-center">
              <IconTile name="ticket" size={42} className="mb-3" />
              <p className="text-[12px] text-p-soft">{interpolate(b.notFound, { query })}</p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() =>
                    startCreate(/^\d+$/.test(query) ? { bookingNumber: query } : { guestName: query })
                  }
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-p-action px-3 text-[12px] font-semibold text-white transition hover:bg-p-action-hover"
                >
                  <Icon name="plus" size={13} />
                  {b.createTicket}
                </button>
              )}
            </div>
          ) : (
            <p className="px-3 py-6 text-center text-[12px] text-p-muted">{b.recentEmpty}</p>
          )
        ) : !query ? (
          days.map(([label, group]) => (
            <section key={label}>
              <SectionLabel>{label.charAt(0).toLocaleUpperCase(intl) + label.slice(1)}</SectionLabel>
              <ul className="mx-2 divide-y divide-p-line">{group.map(renderTicket)}</ul>
            </section>
          ))
        ) : (
          <ul className={clsx('mx-2 divide-y divide-p-line', query && 'mt-1')}>
            {query && expandedId === results[0]?.id && results.length > 1 ? (
              <>
                {renderTicket(results[0])}
                <li className="bg-p-hover px-3 py-1.5 text-[11px] font-semibold text-p-muted">{b.moreResults}</li>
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
