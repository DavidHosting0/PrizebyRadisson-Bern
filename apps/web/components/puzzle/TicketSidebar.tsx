'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import {
  DECIDE_BTN,
  DECIDE_LINK,
  DecisionError,
  NumberEntry,
  RESERVATION_CARD_ID,
  confirmingFetches,
  useReservationDecision,
} from '@/components/puzzle/ReservationDecision';
import {
  STATUS_DOT,
  apiErrorText,
  extraTopics,
  formatActivity,
  formatDateTimeCompact,
  parseLooseDate,
  readyToConfirm,
  relativeTime,
  type GuestRequest,
  type LookupKey,
  type PuzzelAnalysisDetails,
  type PuzzelDraft,
  type PuzzelTicketDetail,
  type RelatedTicket,
  type ReservationDecisionInfo,
  type ReservationHit,
  type ReservationSearchResult,
  type SearchStepRun,
} from '@/lib/puzzel';

const ACTIVE = ['OPEN', 'PENDING', 'ON_HOLD'];

/** A titled box in the ticket sidebar. */
export function SideCard({ id, title, aside, children }: { id?: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-lg border border-sidebar-border bg-[#1A2332]">
      <header className="flex items-center justify-between gap-2 px-4 pb-1 pt-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">{title}</h3>
        {aside}
      </header>
      <div className="px-4 pb-4 pt-1">{children}</div>
    </section>
  );
}

/** What the guest wants and what is to do, from the automatic assessment. */
export function TaskCard({
  ticket,
  aiConfigured,
  analyzing = false,
  analyzeError = null,
  loc,
}: {
  ticket: PuzzelTicketDetail;
  aiConfigured: boolean;
  /** The page is analysing the ticket because it was opened. */
  analyzing?: boolean;
  analyzeError?: unknown;
  loc: string;
}) {
  const t = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const analyzeMut = useMutation({
    mutationFn: () => api(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/analysis`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'ticket', ticket.id] });
      void queryClient.invalidateQueries({ queryKey: ['puzzle', 'tickets'] });
    },
  });
  const a = ticket.analysis;
  const busy = analyzeMut.isPending || analyzing;
  const error = analyzeMut.error ?? analyzeError;
  const urgency = a?.details?.urgency;
  const requests = a?.details?.requests ?? [];
  const missing = a?.details?.missingInfo ?? [];

  return (
    <SideCard title={t('detail.task')}>
      {a ? (
        <>
          <p className="text-[15px] font-medium leading-snug text-slate-100">{a.details?.issueLabel || t(`category.${a.category}`)}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Chip>{t(`category.${a.category}`)}</Chip>
            {extraTopics(a.category, a.details?.topics).map((topic) => (
              <Chip key={topic} tone="topic">
                {t(`topic.${topic}`)}
              </Chip>
            ))}
            {urgency && (
              <Chip tone={urgency === 'critical' ? 'danger' : urgency === 'high' ? 'warn' : urgency === 'low' ? 'muted' : 'neutral'}>
                {t('detail.urgency')}: {t(`urgency.${urgency}`)}
              </Chip>
            )}
          </div>
          {a.summary && <p className="mt-3 text-sm leading-relaxed text-slate-300">{a.summary}</p>}
          {requests.length > 0 && (
            <ol className="mt-3 space-y-3 border-t border-sidebar-border pt-3">
              {requests.map((r, i) => (
                <li key={i}>
                  <p className="text-sm font-medium text-slate-100">
                    {requests.length > 1 && <span className="mr-1 text-sidebar-muted">{i + 1}.</span>}
                    {r.label || t(`invoiceAction.${r.action}`)}
                  </p>
                  <p className="text-xs text-sidebar-muted">{t(`invoiceAction.${r.action}`)}</p>
                  {r.changes.length > 0 && (
                    <ul className="mt-1.5 space-y-1 text-sm">
                      {r.changes.map((c, j) => (
                        <li key={j} className="leading-snug">
                          <span className="text-sidebar-muted">{t(`change.${c.field}`)}: </span>
                          <span className="text-slate-100">{c.value ?? '–'}</span>
                          {c.note && <span className="block text-xs text-sidebar-muted">{c.note}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {r.sendTo && <p className="mt-1 text-xs text-slate-300">{t('detail.sendTo', { email: r.sendTo })}</p>}
                </li>
              ))}
            </ol>
          )}
          {missing.length > 0 && (
            <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 px-3 py-2">
              <p className="text-xs font-medium text-[#F3D19B]">{t('detail.missingInfo')}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-slate-200 marker:text-[#F3D19B]">
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-sidebar-muted">
          {!aiConfigured ? t('detail.aiNotConfigured') : busy ? t('detail.assessing') : t('detail.notAssessed')}
        </p>
      )}
      {aiConfigured && (
        <div className="mt-3 border-t border-sidebar-border pt-2 text-xs text-sidebar-muted">
          {a && <span>{t('detail.assessedAt', { time: formatDateTimeCompact(a.updatedAt, loc) })} · </span>}
          <button
            type="button"
            className="text-[#85B7EB] hover:underline disabled:opacity-50"
            disabled={busy || ticket.messages.length === 0}
            onClick={() => analyzeMut.mutate()}
          >
            {busy ? t('detail.assessing') : a ? t('detail.reassess') : t('detail.assess')}
          </button>
          {error != null && <p className="mt-1 text-[#E08A8A]">{apiErrorText(error, t('actionFailed'))}</p>}
        </div>
      )}
    </SideCard>
  );
}

const STRENGTH_DOT: Record<LookupKey['strength'], string> = {
  exact: 'bg-[#5DCAA5]',
  strong: 'bg-[#85B7EB]',
  weak: 'bg-[#F3D19B]',
};

/** How sure the details find the reservation: the best key, in words. */
export function lookupVerdict(r: GuestRequest, t: ReturnType<typeof useTranslations>) {
  const best = r.lookup?.keys[0];
  if (!best) return { strength: null, text: t('lookup.none') };
  return { strength: best.strength, text: t(`lookup.${best.strength}`, { by: t(`lookup.kind.${best.kind}`) }) };
}

const SEARCH_DOT: Record<ReservationSearchResult['status'], string> = {
  found: 'bg-[#5DCAA5]',
  choose: 'bg-[#F3D19B]',
  not_found: 'bg-[#E08A8A]',
  skipped: 'bg-white/20',
};

/** Guest, dates and room, or only the number when PrizeBern has no data for it. */
const hitLabel = (hit: ReservationHit, confirmed: boolean, t: ReturnType<typeof useTranslations>) =>
  confirmed && !hit.stay ? `${t('detail.reservation')} ${hit.reservationId}` : hit.label;

/** What the search brought for one reservation, or what a person confirmed, in words. */
export function searchVerdict(result: ReservationSearchResult, hidden: boolean, t: ReturnType<typeof useTranslations>): string {
  if (result.status === 'found') {
    if (!result.match) return result.confirmed ? t('decide.confirmed') : t('search.foundHidden');
    const label = hitLabel(result.match, !!result.confirmed, t);
    return result.confirmed ? `${t('decide.confirmed')}: ${label}` : t('lookup.found', { label });
  }
  if (result.status === 'choose') return hidden ? t('search.chooseHidden') : t('search.choose', { count: result.candidates.length });
  if (result.status === 'not_found') return t('search.notFound');
  return t('lookup.none');
}

/**
 * The reservation of each request with its data, for a person to confirm with
 * one click, and everything the emails say that helps to find it.
 */
export function ReservationCard({
  ticket,
  found,
  analyzing = false,
  loc,
}: {
  ticket: PuzzelTicketDetail;
  /** Reservations the invoice step of the prepared reply used. */
  found: PuzzelDraft['reservations'];
  /** The ticket is being analysed: its search follows on the server. */
  analyzing?: boolean;
  loc: string;
}) {
  const t = useTranslations('puzzle');
  const queryClient = useQueryClient();
  const details: PuzzelAnalysisDetails | null = ticket.analysis?.details ?? null;
  const requests = details?.requests ?? [];
  const other = details?.otherDetails ?? [];
  const search = details?.reservationSearch ?? null;
  const available = ticket.reservationSearch?.available ?? false;
  const hidden = ticket.reservationSearch?.detailsHidden ?? true;

  const searchMut = useMutation({
    mutationFn: () => api<PuzzelTicketDetail>(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/reservation-search`, { method: 'POST' }),
    onSuccess: (next) => {
      queryClient.setQueryData<PuzzelTicketDetail>(['puzzle', 'ticket', ticket.id], (prev) => (prev ? { ...prev, ...next } : next));
    },
  });
  const decideMut = useReservationDecision(ticket.id);
  const canDecide = ticket.reservationSearch?.canDecide ?? false;
  const rejected = ticket.reservationSearch?.rejected ?? [];
  // Analyses from before the search have none yet: search once when the ticket is opened (reads only).
  const searchedFor = useRef<string | null>(null);
  const due = available && !!details && !search && requests.length > 0 && !analyzing && !ticket.analysisDue;
  useEffect(() => {
    const key = ticket.analysis?.updatedAt ?? '';
    if (!due || searchMut.isPending || searchedFor.current === key) return;
    searchedFor.current = key;
    searchMut.mutate();
  }, [due, ticket.analysis?.updatedAt, searchMut]);

  if (!details || (!requests.length && !other.length)) return null;
  const ready = readyToConfirm(details);
  const busy = decideMut.isPending || searchMut.isPending || analyzing;

  const aside =
    available && requests.length > 0 ? (
      <button
        type="button"
        className="text-xs text-[#85B7EB] hover:underline disabled:opacity-50"
        disabled={busy}
        onClick={() => searchMut.mutate()}
      >
        {searchMut.isPending ? t('search.searching') : search ? t('search.again') : t('search.searchNow')}
      </button>
    ) : undefined;

  return (
    <SideCard id={RESERVATION_CARD_ID} title={t('detail.sectionReservation')} aside={aside}>
      <div className="space-y-4">
        {requests.map((r, i) => {
          const hit = found?.find((f) => f.requestIndex === i);
          const result = search?.results.find((x) => x.requestIndex === i) ?? null;
          const v = lookupVerdict(r, t);
          const searched = result?.status === 'found' && result.sender?.fits === false ? 'choose' : result?.status;
          const seen = !!result && result.status !== 'skipped';
          const dot = hit && !seen ? SEARCH_DOT.found : searched && searched !== 'skipped' ? SEARCH_DOT[searched] : v.strength ? STRENGTH_DOT[v.strength] : 'bg-white/20';
          return (
            <div key={i} className={clsx(i > 0 && 'border-t border-sidebar-border pt-3')}>
              {requests.length > 1 && (
                <p className="mb-2 text-xs font-medium text-sidebar-muted">
                  {t('detail.request', { n: i + 1 })}
                  {r.label && <span className="font-normal"> · {r.label}</span>}
                </p>
              )}
              <div className="mb-2.5 flex items-start gap-2 text-sm text-slate-100">
                <span className={clsx('mt-1.5 h-2 w-2 shrink-0 rounded-full', dot)} />
                <div className="min-w-0 flex-1">
                  {seen ? (
                    <SearchResultView
                      result={result}
                      hidden={hidden}
                      loc={loc}
                      decision={ticket.reservationSearch?.confirmed?.find((c) => c.reservationId === result.match?.reservationId)}
                      onChoose={canDecide ? (reservationId) => decideMut.mutate({ confirm: [{ requestIndex: i, reservationId }] }) : undefined}
                      busy={busy}
                    />
                  ) : hit ? (
                    <>
                      {t('lookup.found', { label: hit.label })}
                      {hit.note && <span className="block text-xs text-sidebar-muted">{hit.note}</span>}
                    </>
                  ) : (
                    <>
                      {v.text}
                      {r.lookup && !r.lookup.enough && r.lookup.keys.length > 0 && (
                        <span className="block text-xs text-[#F3D19B]">{t('lookup.notEnough')}</span>
                      )}
                    </>
                  )}
                </div>
              </div>
              {canDecide && search && (
                <div className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 pl-4">
                  {result?.status === 'found' && result.match && !result.confirmed && (
                    <>
                      <button
                        type="button"
                        className={DECIDE_BTN}
                        disabled={busy}
                        onClick={() => decideMut.mutate({ confirm: [{ requestIndex: i, reservationId: result.match!.reservationId }] })}
                      >
                        {decideMut.isPending ? t('decide.confirming') : t(confirmingFetches(ticket) ? 'decide.confirmFetch' : 'decide.confirm')}
                      </button>
                      <button
                        type="button"
                        className={DECIDE_LINK}
                        disabled={busy}
                        onClick={() => decideMut.mutate({ reject: { requestIndex: i, reservationId: result.match!.reservationId } })}
                      >
                        {t('decide.wrong')}
                      </button>
                    </>
                  )}
                  {result?.confirmed && result.match ? (
                    <button type="button" className={DECIDE_LINK} disabled={busy} onClick={() => decideMut.mutate({ undo: result.match!.reservationId })}>
                      {t('decide.undo')}
                    </button>
                  ) : (
                    <NumberEntry disabled={busy} onTake={(reservationId) => decideMut.mutate({ confirm: [{ requestIndex: i, reservationId }] })} />
                  )}
                </div>
              )}
              <MailDetails rows={reservationRows(r, t, loc)} titled={seen && result.status !== 'not_found' && !hidden} />
              {result && result.steps.length > 0 && <SearchSteps steps={result.steps} loc={loc} />}
            </div>
          );
        })}
      </div>
      {canDecide && ready.length > 1 && (
        <button
          type="button"
          className={clsx(DECIDE_BTN, 'mt-3 w-full')}
          disabled={busy}
          onClick={() => decideMut.mutate({ confirm: ready.map((r) => ({ requestIndex: r.requestIndex, reservationId: r.match!.reservationId })) })}
        >
          {decideMut.isPending ? t('decide.confirming') : t('decide.confirmAll', { count: ready.length })}
        </button>
      )}
      <DecisionError error={decideMut.error} />
      {rejected.length > 0 && (
        <p className="mt-3 text-xs text-sidebar-muted">
          {t('decide.rejected')}:{' '}
          {rejected.map((x, n) => (
            <span key={x.reservationId} className="whitespace-nowrap">
              {n > 0 && ', '}
              <span className="font-mono">{x.reservationId}</span>
              {canDecide && (
                <button type="button" className={clsx(DECIDE_LINK, 'ml-1.5')} disabled={busy} onClick={() => decideMut.mutate({ undo: x.reservationId })}>
                  {t('decide.undo')}
                </button>
              )}
            </span>
          ))}
        </p>
      )}
      {(search || searchMut.error != null || (requests.length > 0 && !available)) && (
        <div className="mt-3 border-t border-sidebar-border pt-2 text-xs text-sidebar-muted">
          {search && (
            <p>
              {t('search.searchedAt', { time: formatDateTimeCompact(search.searchedAt, loc) })} · {t(`search.source.${search.source === 'emma_stored' || search.source === 'emma_live' ? search.source : 'other'}`)}
            </p>
          )}
          {requests.length > 0 && !available && <p>{t('search.unavailable')}</p>}
          {searchMut.error != null && <p className="mt-1 text-[#E08A8A]">{apiErrorText(searchMut.error, t('actionFailed'))}</p>}
        </div>
      )}
      {other.length > 0 && (
        <div className={clsx(requests.length > 0 && 'mt-3 border-t border-sidebar-border pt-3')}>
          <p className="mb-1 text-xs text-sidebar-muted">{t('detail.otherDetails')}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-slate-300 marker:text-sidebar-muted">
            {other.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </div>
      )}
    </SideCard>
  );
}

/** What the email says, under its own heading when the data of a reservation stands above it. */
function MailDetails({ rows, titled }: { rows: { label: string; value: React.ReactNode }[]; titled: boolean }) {
  const t = useTranslations('puzzle');
  if (!rows.length) return null;
  return (
    <>
      {titled && <p className="mb-1.5 text-xs text-sidebar-muted">{t('decide.fromMail')}</p>}
      <Rows rows={rows} />
    </>
  );
}

/** One reservation from the hotel system with its data. */
function ReservationFacts({ hit, loc, children }: { hit: ReservationHit; loc: string; children?: React.ReactNode }) {
  const t = useTranslations('puzzle');
  const s = hit.stay;
  const stay = s && stayText(s.arrivalDate, s.departureDate, loc);
  const rows: { label: string; value: React.ReactNode }[] = [];
  if (stay) {
    rows.push({
      label: t('detail.stay'),
      value: (
        <>
          <span className="whitespace-nowrap">{stay.text}</span>{' '}
          {stay.nights !== null && <span className="whitespace-nowrap text-sidebar-muted">· {t('detail.nights', { count: stay.nights })}</span>}
        </>
      ),
    });
  }
  if (s?.roomNumber) rows.push({ label: t('detail.room'), value: s.roomNumber });
  if (s?.companies.length) rows.push({ label: t('detail.company'), value: s.companies.join(', ') });
  if (s?.references.length) rows.push({ label: t('detail.bookingReference'), value: s.references.map((r) => <CopyValue key={r} value={r} />) });
  rows.push({ label: t('detail.reservation'), value: <CopyValue value={hit.reservationId} /> });
  return (
    <div className="mt-2 rounded-md border border-sidebar-border bg-[#141C28] px-3 py-2.5">
      {/* Searches from before the data was kept only have the label. */}
      {(s?.guestName || !s) && <p className="mb-1.5 text-[15px] font-medium leading-snug text-slate-100">{s?.guestName ?? hit.label}</p>}
      <Rows rows={rows} tight />
      {children}
    </div>
  );
}

function SearchResultView({
  result,
  hidden,
  loc,
  decision,
  onChoose,
  busy,
}: {
  result: ReservationSearchResult;
  hidden: boolean;
  loc: string;
  /** Who confirmed the reservation. */
  decision?: ReservationDecisionInfo;
  /** Set for people who may decide which one it is. */
  onChoose?: (reservationId: string) => void;
  busy: boolean;
}) {
  const t = useTranslations('puzzle');
  const { match } = result;
  const similarOnly = result.status === 'choose' && result.steps.some((s) => s.match.similar && (s.outcome === 'found' || s.outcome === 'several'));
  return (
    <>
      <span className="block">
        {result.confirmed && decision?.byName
          ? t('decide.confirmedBy', { name: decision.byName, time: formatDateTimeCompact(decision.at, loc) })
          : result.confirmed
            ? t('decide.confirmed')
            : match
              ? t('filter.reservationLong.found')
              : searchVerdict(result, hidden, t)}
      </span>
      {similarOnly && <span className="block text-xs text-[#F3D19B]">{t('search.similarName')}</span>}
      {result.status === 'found' && result.via && <span className="block text-xs text-sidebar-muted">{t('search.via', { via: t(`search.kind.${result.via}`) })}</span>}
      {match && <ReservationFacts hit={{ ...match, label: hitLabel(match, !!result.confirmed, t) }} loc={loc} />}
      {match && result.confirmed && !match.stay && <span className="mt-1.5 block text-xs text-[#F3D19B]">{t('decide.noData')}</span>}
      {result.status === 'found' && result.sender && (result.sender.reason || !result.sender.fits) && (
        <span className={clsx('mt-1.5 block text-xs', result.sender.fits ? 'text-sidebar-muted' : 'text-[#F3D19B]')}>
          {t(`search.sender.${result.sender.reason ?? 'hidden'}`)}
        </span>
      )}
      {result.status === 'choose' && result.candidates.length > 0 && (
        <ul>
          {result.candidates.map((c) => (
            <li key={c.reservationId}>
              <ReservationFacts hit={c} loc={loc}>
                {onChoose && (
                  <button type="button" className={clsx(DECIDE_BTN, 'mt-2.5')} disabled={busy} onClick={() => onChoose(c.reservationId)}>
                    {t('decide.choose')}
                  </button>
                )}
              </ReservationFacts>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const OUTCOME_TONE: Record<SearchStepRun['outcome'], string> = {
  found: 'text-[#5DCAA5]',
  several: 'text-[#F3D19B]',
  conflict: 'text-[#F3D19B]',
  none: 'text-sidebar-muted',
  unsupported: 'text-sidebar-muted',
  error: 'text-[#E08A8A]',
  skipped: 'text-sidebar-muted/70',
};

/** The search plan of one reservation and what each step brought; folded by default. */
function SearchSteps({ steps, loc }: { steps: SearchStepRun[]; loc: string }) {
  const t = useTranslations('puzzle');
  return (
    <details className="group mt-2.5">
      <summary className="cursor-pointer select-none text-xs text-[#85B7EB] hover:underline">{t('search.steps', { count: steps.length })}</summary>
      <ol className="mt-2 space-y-1.5">
        {steps.map((st, i) => (
          <li key={i} className={clsx('flex gap-2 text-xs leading-snug', st.outcome === 'skipped' ? 'text-sidebar-muted/80' : 'text-slate-300')}>
            <span className="w-4 shrink-0 text-right tabular-nums text-sidebar-muted">{i + 1}.</span>
            <span className="min-w-0 flex-1">
              {stepText(st, t, loc)}
              {st.strength === 'weak' && <span className="text-sidebar-muted"> · {t('search.onlySuggestion')}</span>}
            </span>
            <span className={clsx('shrink-0', OUTCOME_TONE[st.outcome])}>{t(`search.outcome.${st.outcome}`, { count: st.hits })}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

function day(iso: string | null | undefined, loc: string): string {
  const d = parseLooseDate(iso);
  return d ? d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }) : (iso ?? '');
}

/** One step of the search plan in the page's language. */
export function stepText(st: SearchStepRun, t: ReturnType<typeof useTranslations>, loc: string): string {
  const m = st.match;
  const q = st.query;
  const dates =
    m.arrivalDate && m.departureDate
      ? `${day(m.arrivalDate, loc)} – ${day(m.departureDate, loc)}`
      : m.arrivalDate
        ? t('search.arrivalOn', { date: day(m.arrivalDate, loc) })
        : m.departureDate
          ? t('search.departureOn', { date: day(m.departureDate, loc) })
          : '';
  return t(`search.step.${st.kind}`, {
    value: q.by === 'number' ? q.value : (m.reference ?? ''),
    name: m.names[0] ?? '',
    company: m.companyName ?? '',
    room: m.roomNumber ?? '',
    address: q.by === 'address' ? q.address : '',
    from: q.by === 'number' ? '' : day(q.from, loc),
    to: q.by === 'number' ? '' : day(q.to, loc),
    dates,
  });
}

function reservationRows(r: GuestRequest, t: ReturnType<typeof useTranslations>, loc: string) {
  const b = r.reservation;
  const rows: { label: string; value: React.ReactNode }[] = [];
  if (b.guestName) rows.push({ label: t('detail.guestName'), value: <span className="font-medium text-slate-100">{b.guestName}</span> });
  if (b.otherGuestNames) rows.push({ label: t('detail.otherGuests'), value: b.otherGuestNames });
  if (b.guestEmail) rows.push({ label: t('detail.guestEmail'), value: <span className="break-all">{b.guestEmail}</span> });
  if (b.reservationNumber) rows.push({ label: t('detail.reservation'), value: <CopyValue value={b.reservationNumber} /> });
  if (b.bookingReference) {
    rows.push({
      label: t('detail.bookingReference'),
      value: (
        <>
          <CopyValue value={b.bookingReference} />
          {b.bookingPlatform && <span className="block text-xs text-sidebar-muted">{b.bookingPlatform}</span>}
        </>
      ),
    });
  } else if (b.bookingPlatform) {
    rows.push({ label: t('detail.bookingPlatform'), value: b.bookingPlatform });
  }
  const stay = stayText(b.arrivalDate, b.departureDate, loc);
  if (stay) {
    rows.push({
      label: t('detail.stay'),
      value: (
        <>
          {stay.text}
          {stay.nights !== null ? (
            <span className="text-sidebar-muted"> · {t('detail.nights', { count: stay.nights })}</span>
          ) : (
            b.nights && <span className="text-sidebar-muted"> · {t('detail.nights', { count: Number(b.nights) })}</span>
          )}
          {b.datesText && (!b.arrivalDate || !b.departureDate) && <span className="block text-xs text-sidebar-muted">„{b.datesText}“</span>}
        </>
      ),
    });
  } else if (b.datesText) {
    rows.push({
      label: t('detail.stay'),
      value: (
        <>
          „{b.datesText}“
          {b.nights && <span className="text-sidebar-muted"> · {t('detail.nights', { count: Number(b.nights) })}</span>}
        </>
      ),
    });
  } else if (b.nights) {
    rows.push({ label: t('detail.stay'), value: t('detail.nights', { count: Number(b.nights) }) });
  }
  const period = stayText(b.periodFrom, b.periodTo, loc);
  if (period && !stay) rows.push({ label: t('detail.period'), value: <span>{t('detail.periodAbout', { period: period.text })}</span> });
  if (b.roomNumber) rows.push({ label: t('detail.room'), value: b.roomNumber });
  if (b.invoiceNumber) rows.push({ label: t('detail.invoiceNumber'), value: <CopyValue value={b.invoiceNumber} /> });
  if (b.amount) rows.push({ label: t('detail.amount'), value: b.amount });
  if (b.companyName) rows.push({ label: t('detail.company'), value: b.companyName });
  return rows;
}

const RELATED_SHORT = 4;

/** Other tickets of the same guest, sender or reservation; nothing when there are none. */
export function RelatedCard({ ticket, loc }: { ticket: PuzzelTicketDetail; loc: string }) {
  const t = useTranslations('puzzle');
  const [all, setAll] = useState(false);
  const relatedQuery = useQuery({
    // A new analysis or new emails may point to other tickets.
    queryKey: ['puzzle', 'related', ticket.id, ticket.messagesLoadedAt, ticket.analysis?.updatedAt, ticket.analysis?.details?.reservationSearch?.searchedAt],
    queryFn: () => api<RelatedTicket[]>(`/puzzle/tickets/${encodeURIComponent(ticket.id)}/related`),
    staleTime: 60_000,
  });
  const tickets = relatedQuery.data ?? [];
  if (!tickets.length) return null;
  const shown = all ? tickets : tickets.slice(0, RELATED_SHORT);
  return (
    <SideCard title={t('related.title')} aside={<span className="text-xs tabular-nums text-sidebar-muted">{tickets.length}</span>}>
      <ul className="space-y-1">
        {shown.map((r) => (
          <li key={r.id}>
            <Link href={`/r/puzzle/${r.id}`} className="-mx-2 block rounded-md px-2 py-1.5 hover:bg-white/5">
              <span className="line-clamp-2 leading-snug text-slate-100">{r.subject}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-sidebar-muted">
                <span className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', STATUS_DOT[r.status])} />
                <span className="truncate">
                  {[t(`status.${r.status}`), formatActivity(r.lastActivityAt, loc), `#${r.reference}`, r.hotel].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="mt-0.5 block text-xs text-slate-300">{r.reasons.map((reason) => t(`related.reason.${reason}`)).join(' · ')}</span>
            </Link>
          </li>
        ))}
      </ul>
      {tickets.length > RELATED_SHORT && (
        <button type="button" className="mt-2 text-xs text-[#85B7EB] hover:underline" onClick={() => setAll((v) => !v)}>
          {all ? t('detail.showLess') : t('related.showAll', { count: tickets.length })}
        </button>
      )}
    </SideCard>
  );
}

/** Status, deadlines and where the ticket sits in Puzzel. */
export function TicketInfoCard({ ticket, takenOverBy, loc }: { ticket: PuzzelTicketDetail; takenOverBy: string | null; loc: string }) {
  const t = useTranslations('puzzle');
  const active = ACTIVE.includes(ticket.status);
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: t('detail.assigned'),
      value: (
        <>
          {ticket.assignedName ?? <span className="text-sidebar-muted">{t('detail.unassigned')}</span>}
          {takenOverBy && ticket.assignedName && (
            <span className="block text-xs text-sidebar-muted">{t('actions.takenOverBy', { name: takenOverBy })}</span>
          )}
        </>
      ),
    },
  ];
  if (ticket.respondBy) rows.push({ label: t('detail.respondBy'), value: <Deadline iso={ticket.respondBy} active={active} overdue={ticket.slaOverdue} loc={loc} /> });
  if (ticket.resolveBy) rows.push({ label: t('detail.resolveBy'), value: <Deadline iso={ticket.resolveBy} active={active} overdue={false} loc={loc} /> });
  if (ticket.team) rows.push({ label: t('detail.team'), value: ticket.team.name });
  if (ticket.priority) rows.push({ label: t('detail.priority'), value: ticket.priority });
  rows.push({ label: t('detail.opened'), value: formatDateTimeCompact(ticket.openedAt, loc) });
  rows.push({ label: t('detail.lastActivity'), value: formatDateTimeCompact(ticket.lastActivityAt, loc) });

  return (
    <SideCard title={t('detail.sectionTicket')} aside={<span className="text-xs tabular-nums text-sidebar-muted">#{ticket.reference}</span>}>
      <p className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-100">
        <span className={clsx('h-2 w-2 rounded-full', STATUS_DOT[ticket.status])} />
        {t(`status.${ticket.status}`)}
      </p>
      <Rows rows={rows} />
      {ticket.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-sidebar-border pt-3">
          {ticket.tags.map((tag) => (
            <Chip key={tag} tone="muted">
              {tag}
            </Chip>
          ))}
        </div>
      )}
    </SideCard>
  );
}

function Rows({ rows, tight }: { rows: { label: string; value: React.ReactNode }[]; tight?: boolean }) {
  return (
    <dl className={clsx('grid text-sm', tight ? 'grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5' : 'grid-cols-[6.75rem_minmax(0,1fr)] gap-x-3 gap-y-2')}>
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="text-sidebar-muted">{r.label}</dt>
          <dd className="break-words text-slate-200">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Deadline({ iso, active, overdue, loc }: { iso: string; active: boolean; overdue: boolean; loc: string }) {
  const t = useTranslations('puzzle');
  const late = active && (overdue || new Date(iso).getTime() < Date.now());
  const rel = active ? relativeTime(iso, loc) : null;
  return (
    <span className={clsx(late && 'text-[#E08A8A]')}>
      {formatDateTimeCompact(iso, loc)}
      {late ? (
        <span className="ml-1.5 rounded bg-danger/15 px-1.5 py-px text-[11px] font-medium">{t('detail.overdue')}</span>
      ) : (
        rel && <span className="block text-xs text-sidebar-muted">{rel}</span>
      )}
    </span>
  );
}

function CopyValue({ value }: { value: string }) {
  const t = useTranslations('puzzle');
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-[13px] text-slate-100">{value}</span>
      <button
        type="button"
        title={copied ? t('detail.copied') : t('detail.copy')}
        aria-label={copied ? t('detail.copied') : t('detail.copy')}
        className="rounded p-0.5 text-sidebar-muted hover:bg-white/10 hover:text-slate-200"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden>
            <path d="M5 12l5 5L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h8" strokeLinecap="round" />
          </svg>
        )}
      </button>
    </span>
  );
}

function Chip({ tone = 'neutral', children }: { tone?: 'neutral' | 'warn' | 'danger' | 'muted' | 'topic'; children: React.ReactNode }) {
  return (
    <span
      className={clsx(
        'rounded px-1.5 py-0.5 text-xs',
        tone === 'danger' && 'bg-danger/15 text-[#F0A3A3]',
        tone === 'warn' && 'bg-warning/15 text-[#F3D19B]',
        tone === 'muted' && 'bg-white/[0.05] text-sidebar-muted',
        tone === 'neutral' && 'bg-white/[0.08] text-slate-200',
        tone === 'topic' && 'bg-[#85B7EB]/15 text-[#B9D5F3]',
      )}
    >
      {children}
    </span>
  );
}

function stayText(checkIn: string | null | undefined, checkOut: string | null | undefined, loc: string) {
  if (!checkIn && !checkOut) return null;
  const from = parseLooseDate(checkIn);
  const to = parseLooseDate(checkOut);
  const fmt = (d: Date | null, raw: string | null | undefined, withYear: boolean) =>
    d ? d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: withYear ? 'numeric' : undefined }) : (raw ?? '');
  const sameYear = from && to && from.getFullYear() === to.getFullYear();
  const text = [fmt(from, checkIn, !sameYear), fmt(to, checkOut, true)].filter(Boolean).join(' – ');
  const nights = from && to ? Math.round((to.getTime() - from.getTime()) / 86_400_000) : null;
  return { text, nights: nights !== null && nights > 0 && nights < 400 ? nights : null };
}
