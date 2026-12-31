'use client';

/**
 * Several reservations for one request of a mail: "all my invoices of October",
 * or all rooms of one booking. A person ticks the right ones and confirms them
 * together.
 */

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DECIDE_BTN, DECIDE_LINK, NumberEntry } from '@/components/puzzle/ReservationDecision';
import { MAX_STAYS, parseLooseDate, type ReservationHit } from '@/lib/puzzel';
import { OWN_ENTER } from '@/lib/puzzel-review';

/** "Berger, Lukas · 12.11. – 14.11.2026 · Zimmer 412 · 70412233" */
export function StayLine({ hit, loc }: { hit: ReservationHit; loc: string }) {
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
      <span className="font-medium text-slate-100">{s?.guestName ?? `${t('detail.reservation')} ${hit.reservationId}`}</span>
      {rest.length > 0 && <span className="tabular-nums text-slate-300"> · {rest.join(' · ')}</span>}
    </>
  );
}

/** Why the sender may not belong to this one of several stays; nothing when they do. */
export function StayDoubt({ hit }: { hit: ReservationHit }) {
  const t = useTranslations('puzzle');
  if (!hit.sender || hit.sender.fits) return null;
  return <span className="mt-0.5 block text-xs text-[#F3D19B]">{t(`search.sender.${hit.sender.reason ?? 'hidden'}`)}</span>;
}

const sameNumber = (a: string, b: string) => a.padStart(10, '0') === b.padStart(10, '0');

/** The reservations that come into question, to tick. Ticked from the start is only what is known to be the sender's. */
export function StayChoice({ candidates, busy, onConfirm, loc }: { candidates: ReservationHit[]; busy: boolean; onConfirm: (reservationIds: string[]) => void; loc: string }) {
  const t = useTranslations('puzzle');
  // Numbers a person typed in, below those the search offers.
  const [typed, setTyped] = useState<ReservationHit[]>([]);
  // Each number taken closes the entry field again.
  const [entry, setEntry] = useState(0);
  const fitting = candidates.filter((c) => c.sender?.fits && c.sender.reason !== 'stranger').map((c) => c.reservationId);
  const [ticked, setTicked] = useState<readonly string[]>(fitting);
  const all = [...candidates, ...typed];
  const full = ticked.length >= MAX_STAYS;
  const set = (id: string, on: boolean) => setTicked((ids) => (on ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id)));
  const confirmTicked = () => onConfirm(all.map((c) => c.reservationId).filter((id) => ticked.includes(id)));
  const addNumber = (value: string) => {
    const id = value.replace(/\D/g, '');
    const known = all.find((c) => sameNumber(c.reservationId, id));
    if (!known) setTyped((list) => [...list, { reservationId: id, label: id }]);
    set(known?.reservationId ?? id, true);
    setEntry((n) => n + 1);
  };
  return (
    <>
      <p className="mt-0.5 text-xs text-sidebar-muted">
        {t(fitting.length ? 'decide.pickFitting' : 'decide.pick')}
        {candidates.length >= MAX_STAYS && ` ${t('decide.pickLimit', { max: MAX_STAYS })}`}
      </p>
      <ul
        className="mt-2 divide-y divide-sidebar-border/60 rounded-md border border-sidebar-border bg-[#141C28]"
        // Enter after ticking means "confirm these", never "send the reply".
        {...{ [OWN_ENTER]: '' }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.repeat || busy || !ticked.length) return;
          e.preventDefault();
          confirmTicked();
        }}
      >
        {all.map((c) => {
          const on = ticked.includes(c.reservationId);
          return (
            <li key={c.reservationId}>
              <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-action" checked={on} disabled={busy || (full && !on)} onChange={(e) => set(c.reservationId, e.target.checked)} />
                <span className="min-w-0">
                  <StayLine hit={c} loc={loc} />
                  <StayDoubt hit={c} />
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className={DECIDE_BTN} disabled={busy || !ticked.length} onClick={confirmTicked}>
          {ticked.length ? t('decide.confirmCount', { count: ticked.length }) : t('decide.confirmNone')}
        </button>
        {ticked.length > 0 ? (
          <button type="button" className={DECIDE_LINK} disabled={busy} onClick={() => setTicked([])}>
            {t('decide.tickNone')}
          </button>
        ) : (
          <button type="button" className={DECIDE_LINK} disabled={busy} onClick={() => setTicked(all.slice(0, MAX_STAYS).map((c) => c.reservationId))}>
            {t('decide.tickAll')}
          </button>
        )}
        {!full && <NumberEntry key={entry} disabled={busy} onTake={addNumber} />}
      </div>
    </>
  );
}

/** Several confirmed stays, each of which can be taken back. */
export function ConfirmedStays({ stays, busy, onTakeBack, loc }: { stays: ReservationHit[]; busy: boolean; onTakeBack?: (reservationId: string) => void; loc: string }) {
  const t = useTranslations('puzzle');
  return (
    <ul className="space-y-1.5">
      {stays.map((s) => (
        <li key={s.reservationId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <span className="min-w-0 flex-1 basis-56 text-slate-100">
            <StayLine hit={s} loc={loc} />
            <StayDoubt hit={s} />
            {!s.stay && <span className="mt-0.5 block text-xs text-[#F3D19B]">{t('decide.noData')}</span>}
          </span>
          {onTakeBack && (
            <button type="button" className={DECIDE_LINK} disabled={busy} onClick={() => onTakeBack(s.reservationId)}>
              {t('decide.undo')}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
