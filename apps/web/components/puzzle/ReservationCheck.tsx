'use client';

/**
 * The reservation of a ticket on the check page. One the search was sure of is
 * already taken and shown in short; otherwise a person picks one here. The
 * server then prepares the reply and the invoices anew.
 */

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { DECIDE_BTN, DECIDE_LINK, DecisionError, NumberEntry, type useReservationDecision } from '@/components/puzzle/ReservationDecision';
import { SearchResultView, SideCard, lookupVerdict } from '@/components/puzzle/TicketSidebar';
import { apiErrorText, parseLooseDate, type PuzzelTicketDetail, type ReservationHit } from '@/lib/puzzel';

export function ReservationCheck({
  ticket,
  decideMut,
  busy,
  searching,
  onSearch,
  searchError,
  loc,
}: {
  ticket: PuzzelTicketDetail;
  decideMut: ReturnType<typeof useReservationDecision>;
  /** Something is being prepared: no decision now. */
  busy: boolean;
  searching: boolean;
  onSearch: () => void;
  searchError: unknown;
  loc: string;
}) {
  const t = useTranslations('puzzle');
  const requests = ticket.analysis?.details?.requests ?? [];
  const search = ticket.analysis?.details?.reservationSearch ?? null;
  const rights = ticket.reservationSearch;
  if (!requests.length || !rights?.available) return null;
  const canDecide = rights.canDecide ?? false;
  const rejected = rights.rejected ?? [];

  return (
    <SideCard
      title={t('detail.reservation')}
      aside={
        <button type="button" className={DECIDE_LINK} disabled={busy} onClick={onSearch}>
          {searching ? t('search.searching') : search ? t('search.again') : t('search.searchNow')}
        </button>
      }
    >
      <div className="space-y-3 text-sm">
        {requests.map((r, i) => {
          const result = search?.results.find((x) => x.requestIndex === i) ?? null;
          const seen = result && result.status !== 'skipped' ? result : null;
          const match = seen?.status === 'found' ? seen.match : null;
          const doubt = seen?.sender?.fits === false;
          const reject = match && (
            <button type="button" className={DECIDE_LINK} disabled={busy} onClick={() => decideMut.mutate({ reject: { requestIndex: i, reservationId: match.reservationId } })}>
              {t('decide.wrong')}
            </button>
          );
          return (
            <div key={i} className={clsx(i > 0 && 'border-t border-sidebar-border pt-3')}>
              {requests.length > 1 && (
                <p className="mb-1.5 text-xs text-sidebar-muted">
                  {t('detail.request', { n: i + 1 })}
                  {r.label && ` · ${r.label}`}
                </p>
              )}
              {match && seen?.confirmed && !doubt ? (
                // Clear: one line is enough, the invoice next to it says the rest.
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="min-w-0 text-slate-100">
                    <ShortHit hit={match} loc={loc} />
                    {!match.stay && <span className="mt-0.5 block text-xs text-[#F3D19B]">{t('decide.noData')}</span>}
                  </span>
                  {canDecide && reject}
                </div>
              ) : (
                <>
                  <div className="text-slate-100">
                    {seen ? (
                      <SearchResultView
                        result={seen}
                        hidden={rights.detailsHidden}
                        loc={loc}
                        decision={rights.confirmed?.find((c) => c.reservationId === match?.reservationId)}
                        onChoose={canDecide ? (reservationId) => decideMut.mutate({ confirm: [{ requestIndex: i, reservationId }] }) : undefined}
                        busy={busy}
                      />
                    ) : (
                      <span className="text-slate-300">{searching ? t('search.searching') : lookupVerdict(r, t).text}</span>
                    )}
                  </div>
                  {canDecide && search && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                      {match && !seen?.confirmed && (
                        <button
                          type="button"
                          className={DECIDE_BTN}
                          disabled={busy}
                          onClick={() => decideMut.mutate({ confirm: [{ requestIndex: i, reservationId: match.reservationId }] })}
                        >
                          {t('decide.confirm')}
                        </button>
                      )}
                      {reject}
                      {!seen?.confirmed && <NumberEntry disabled={busy} onTake={(reservationId) => decideMut.mutate({ confirm: [{ requestIndex: i, reservationId }] })} />}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      <DecisionError error={decideMut.error} />
      {searchError != null && <p className="mt-1.5 text-xs text-[#E08A8A]">{apiErrorText(searchError, t('actionFailed'))}</p>}
      {rejected.length > 0 && (
        <p className="mt-3 text-xs text-sidebar-muted">
          {t('decide.rejected')}:{' '}
          {rejected.map((x, n) => (
            <span key={x.reservationId} className="whitespace-nowrap">
              {n > 0 && ', '}
              <span className="tabular-nums">{x.reservationId}</span>
              {canDecide && (
                <button type="button" className={clsx(DECIDE_LINK, 'ml-1.5')} disabled={busy} onClick={() => decideMut.mutate({ undo: x.reservationId })}>
                  {t('decide.undo')}
                </button>
              )}
            </span>
          ))}
        </p>
      )}
    </SideCard>
  );
}

/** "Berger, Lukas · 12.11. – 14.11.2026 · Zimmer 412 · 70412233" */
function ShortHit({ hit, loc }: { hit: ReservationHit; loc: string }) {
  const t = useTranslations('puzzle');
  const s = hit.stay;
  const from = parseLooseDate(s?.arrivalDate);
  const to = parseLooseDate(s?.departureDate);
  const day = (d: Date, year: boolean) => d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: year ? 'numeric' : undefined });
  const rest = [
    from && to ? `${day(from, from.getFullYear() !== to.getFullYear())} – ${day(to, true)}` : null,
    s?.roomNumber ? `${t('detail.room')} ${s.roomNumber}` : null,
    s?.companies.join(', ') || null,
    s ? hit.reservationId : null,
  ].filter(Boolean);
  return (
    <>
      <span className="font-medium">{s?.guestName ?? `${t('detail.reservation')} ${hit.reservationId}`}</span>
      {rest.length > 0 && <span className="tabular-nums text-slate-300"> · {rest.join(' · ')}</span>}
    </>
  );
}
