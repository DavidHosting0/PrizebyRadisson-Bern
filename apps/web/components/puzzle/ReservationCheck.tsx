'use client';

/**
 * The reservation of a ticket on the check page. One the search was sure of is
 * already taken and shown in short; otherwise a person picks one here, or
 * several when the mail means more than one. The server then prepares the
 * reply and the invoices anew.
 */

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { DECIDE_BTN, DECIDE_LINK, DecisionError, NumberEntry, type useReservationDecision } from '@/components/puzzle/ReservationDecision';
import { ConfirmedStays, StayChoice, StayLine } from '@/components/puzzle/ReservationStays';
import { LeftOutHint, SearchResultView, SideCard, lookupVerdict, searchVerdict, similarNameOnly } from '@/components/puzzle/TicketSidebar';
import { MAX_STAYS, apiErrorText, severalCanFit, staysOf, type PuzzelTicketDetail } from '@/lib/puzzel';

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
          // "Not found" is true only once EMMA itself has answered.
          const unanswered = ticket.waitsForEmma === true && result?.status === 'not_found';
          const seen = result && result.status !== 'skipped' && !unanswered ? result : null;
          const match = seen?.status === 'found' ? seen.match : null;
          const doubt = seen?.sender?.fits === false;
          const stays = seen?.status === 'found' ? staysOf(seen) : [];
          const confirm = (ids: string[]) => decideMut.mutate({ confirm: ids.map((reservationId) => ({ requestIndex: i, reservationId })) });
          // The server replaces what was confirmed for a request, so the new one goes along with the others.
          const addMore = canDecide && seen?.confirmed && stays.length > 0 && stays.length < MAX_STAYS && (r.allStays || stays.length > 1) && (
            <NumberEntry key={stays.length} label={t('decide.addMore')} disabled={busy} onTake={(id) => confirm([...stays.map((s) => s.reservationId), id])} />
          );
          const reject = match && (
            <button type="button" className={DECIDE_LINK} disabled={busy} onClick={() => decideMut.mutate({ reject: { requestIndex: i, reservationId: match.reservationId } })}>
              {t('decide.wrong')}
            </button>
          );
          return (
            <div key={i} className={clsx(i > 0 && 'border-t border-sidebar-border pt-3')}>
              {result?.status === 'skipped' && result.note && <p className="mb-1.5 text-xs text-[#F3D19B]">{result.note}</p>}
              {requests.length > 1 && (
                <p className="mb-1.5 text-xs text-sidebar-muted">
                  {t('detail.request', { n: i + 1 })}
                  {r.label && ` · ${r.label}`}
                </p>
              )}
              {seen?.confirmed && stays.length > 1 ? (
                <>
                  <ConfirmedStays stays={stays} busy={busy} onTakeBack={canDecide ? (reservationId) => decideMut.mutate({ undo: reservationId }) : undefined} loc={loc} />
                  {addMore && <div className="mt-2">{addMore}</div>}
                </>
              ) : match && seen?.confirmed && !doubt ? (
                // Clear: one line is enough, the invoice next to it says the rest.
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="min-w-0 text-slate-100">
                      <StayLine hit={match} loc={loc} />
                      {!match.stay && <span className="mt-0.5 block text-xs text-[#F3D19B]">{t('decide.noData')}</span>}
                    </span>
                    {canDecide && reject}
                  </div>
                  {addMore && <div className="mt-2">{addMore}</div>}
                </>
              ) : canDecide && seen?.status === 'choose' && severalCanFit(r, seen.candidates) ? (
                <>
                  <p className="text-slate-100">{searchVerdict(seen, rights.detailsHidden, t)}</p>
                  {similarNameOnly(seen) && <p className="text-xs text-[#F3D19B]">{t('search.similarName')}</p>}
                  <StayChoice key={seen.candidates.map((c) => c.reservationId).join()} candidates={seen.candidates} busy={busy} onConfirm={confirm} loc={loc} />
                </>
              ) : (
                <>
                  <div className="text-slate-100">
                    {seen ? (
                      <SearchResultView
                        result={seen}
                        hidden={rights.detailsHidden}
                        loc={loc}
                        decision={rights.confirmed?.find((c) => c.reservationId === match?.reservationId)}
                        onChoose={canDecide ? (reservationId) => confirm([reservationId]) : undefined}
                        busy={busy}
                      />
                    ) : (
                      <span className="text-slate-300">{searching ? t('search.searching') : unanswered ? t('search.noAnswer') : lookupVerdict(r, t).text}</span>
                    )}
                  </div>
                  {canDecide && search && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                      {match && !seen?.confirmed && (
                        <button
                          type="button"
                          className={DECIDE_BTN}
                          disabled={busy}
                          onClick={() => confirm([match.reservationId])}
                        >
                          {t('decide.confirm')}
                        </button>
                      )}
                      {reject}
                      {seen?.confirmed ? addMore : <NumberEntry disabled={busy} onTake={(reservationId) => confirm([reservationId])} />}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      {!canDecide && !rights.detailsHidden && <p className="mt-2 text-xs text-sidebar-muted">{t('actions.notAllowed')}</p>}
      {rights.detailsHidden && <p className="mt-2 text-xs text-sidebar-muted">{t('decide.needsRight')}</p>}
      <LeftOutHint count={ticket.draft?.invoiceNote ? 0 : ticket.analysis?.details?.requestsLeftOut} />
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
