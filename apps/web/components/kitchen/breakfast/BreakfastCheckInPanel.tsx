'use client';

import clsx from 'clsx';
import { useFormatter, useTranslations } from 'next-intl';
import type { BreakfastDayEntryDto } from '@housekeeping/shared';
import type { BreakfastRoomWishes } from '@/lib/breakfast-board';
import { BreakfastPersonDots } from './BreakfastPersonDots';
import { BreakfastWishChips } from './BreakfastWishChips';
import {
  IconCheck,
  IconCheckCircleSolid,
  IconDatabase,
  IconInfoCircle,
  IconKeypad,
  IconMinus,
  IconPencil,
  IconPlus,
  IconUndo,
  IconUsers,
} from './BreakfastIcons';

export const BREAKFAST_MIN_PERSONS = 1;
export const BREAKFAST_MAX_PERSONS = 20;
/** Room numbers shorter than this are treated as "still typing" rather than "not booked". */
const MIN_BOOKABLE_DIGITS = 3;

const STEP_BTN =
  'flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] border border-white/15 bg-white/[0.08] text-white transition duration-tap active:scale-[0.96] disabled:opacity-40';

/** Big read-out of the typed room number, with where the booking came from. */
export function BreakfastRoomDisplay({
  input,
  match,
}: {
  input: string;
  match: BreakfastDayEntryDto | null;
}) {
  const t = useTranslations('kitchen.checkIn');
  return (
    <div className="flex h-16 shrink-0 items-center justify-between rounded-2xl border border-white/10 bg-black/25 px-4 light:border-[var(--fo-line)] light:bg-[var(--fo-active)]">
      <span className="flex flex-col items-start gap-1">
        <span className="text-xs font-semibold uppercase tracking-[0.04em] text-sidebar-muted">
          {t('room')}
        </span>
        {match && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] py-0.5 pl-1.5 pr-2 text-[11px] font-semibold text-slate-300">
            {match.source === 'EMMA' ? (
              <IconDatabase className="h-3 w-3" strokeWidth={2.2} />
            ) : (
              <IconPencil className="h-3 w-3" strokeWidth={2.2} />
            )}
            {match.source === 'EMMA' ? t('sourceEmma') : t('sourceManual')}
          </span>
        )}
      </span>
      <span
        aria-live="polite"
        className={clsx(
          'text-[40px] font-bold tracking-[0.14em] tabular-nums',
          input ? 'text-white' : 'text-slate-600',
        )}
      >
        {input || '—'}
      </span>
    </div>
  );
}

type PanelProps = {
  input: string;
  match: BreakfastDayEntryDto | null;
  suggestions: BreakfastDayEntryDto[];
  wishes: BreakfastRoomWishes | undefined;
  genericWish: boolean;
  canWrite: boolean;
  bookPersons: number;
  onBookPersonsChange: (n: number) => void;
  onBook: () => void;
  booking: boolean;
  onPick: (roomNumber: string) => void;
  onArrive: (entry: BreakfastDayEntryDto) => void;
  onReset: (entry: BreakfastDayEntryDto) => void;
  error: string | null;
};

/** Context card under the room read-out: hint, suggestions, booking for unbooked rooms, or the room itself. */
export function BreakfastCheckInCard(props: PanelProps) {
  const { input, match, suggestions, canWrite, error } = props;
  const t = useTranslations('kitchen.checkIn');

  let body: JSX.Element;
  if (!input) {
    body = (
      <div className="my-auto flex flex-col items-center gap-2.5 py-4 text-sidebar-muted">
        <IconKeypad className="h-[34px] w-[34px] text-slate-600" strokeWidth={1.6} />
        <p className="whitespace-pre-line text-center text-[15px] leading-normal">{t('idle')}</p>
      </div>
    );
  } else if (match) {
    body = <MatchState {...props} match={match} />;
  } else if (suggestions.length > 0) {
    body = (
      <>
        <p className="text-xs font-semibold uppercase tracking-[0.04em] text-sidebar-muted">
          {t('suggestions')}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {suggestions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => props.onPick(s.room.roomNumber)}
              className={clsx(
                'min-h-[56px] rounded-xl border text-xl font-bold tabular-nums transition duration-tap active:scale-[0.97]',
                s.servedAt
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-white/15 bg-white/[0.08] text-white',
              )}
            >
              {s.room.roomNumber}
            </button>
          ))}
        </div>
      </>
    );
  } else if (input.length >= MIN_BOOKABLE_DIGITS) {
    body = <NotBookedState {...props} />;
  } else {
    body = (
      <p className="my-auto text-center text-[15px] text-sidebar-muted">{t('noPrefix', { input })}</p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3 light:bg-white text-white">
      {error && (
        <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-200">
          {error}
        </p>
      )}
      {body}
      {!canWrite && input && (match || input.length >= MIN_BOOKABLE_DIGITS) && (
        <p className="mt-auto text-xs text-sidebar-muted">{t('readOnly')}</p>
      )}
    </div>
  );
}

function MatchState({
  match,
  wishes,
  genericWish,
  canWrite,
  onArrive,
  onReset,
}: PanelProps & { match: BreakfastDayEntryDto }) {
  const t = useTranslations('kitchen');
  const format = useFormatter();
  const served = match.servedAt != null;
  const tags = wishes?.tags ?? [];
  const notes = wishes?.notes ?? [];
  const allergy = Boolean(wishes?.hasAllergy);
  const showWishBox = tags.length > 0 || notes.length > 0 || (genericWish && match.hasOpenWish);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-base font-semibold text-slate-200">
          <IconUsers className="h-[18px] w-[18px] text-sidebar-muted" />
          {t('checkIn.booked', { count: match.persons })}
        </span>
        <BreakfastPersonDots total={match.persons} arrived={served ? match.persons : 0} size="md" />
      </div>

      {showWishBox && (
        <div
          className={clsx(
            'flex flex-col gap-1.5 rounded-xl border px-2.5 py-2',
            allergy ? 'border-red-400/40 bg-red-500/10' : 'border-amber-400/25 bg-amber-500/[0.08]',
          )}
        >
          <BreakfastWishChips tags={tags} fallbackWish={genericWish && match.hasOpenWish} size="md" />
          {notes.map((note) => (
            <span
              key={note}
              className={clsx(
                'text-sm leading-snug',
                allergy ? 'font-semibold text-red-200' : 'text-amber-200',
              )}
            >
              {note}
            </span>
          ))}
        </div>
      )}

      {served ? (
        <>
          <p className="mt-1 flex items-center gap-2 rounded-xl bg-emerald-500/[0.14] px-3 py-2.5 text-[15px] font-semibold text-emerald-200">
            <IconCheckCircleSolid className="h-5 w-5 shrink-0" />
            <span className="min-w-0">
              {t('checkIn.arrivedSince', {
                count: match.persons,
                time: format.dateTime(new Date(match.servedAt!), { hour: '2-digit', minute: '2-digit' }),
              })}
              {match.servedBy && (
                <span className="block text-xs font-medium text-emerald-300/80">
                  {t('checkIn.arrivedBy', { name: match.servedBy.name })}
                </span>
              )}
            </span>
          </p>
          {canWrite && (
            <button
              type="button"
              onClick={() => onReset(match)}
              className="mt-auto flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] border border-white/15 text-[15px] font-semibold text-slate-300 transition duration-tap hover:bg-white/[0.05] active:scale-[0.98]"
            >
              <IconUndo className="h-[17px] w-[17px]" />
              {t('checkIn.reset')}
            </button>
          )}
        </>
      ) : (
        canWrite && (
          <button
            type="button"
            onClick={() => onArrive(match)}
            className="mt-auto flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl bg-action text-[19px] font-bold text-white shadow-[0_6px_18px_rgba(59,111,160,0.35)] transition duration-tap hover:bg-[#447bb0] active:scale-[0.98]"
          >
            <IconCheck className="h-6 w-6" strokeWidth={2.6} />
            {t('checkIn.markAllArrived', { count: match.persons })}
          </button>
        )
      )}
    </>
  );
}

function NotBookedState({
  input,
  canWrite,
  bookPersons,
  onBookPersonsChange,
  onBook,
  booking,
}: PanelProps) {
  const t = useTranslations('kitchen');
  return (
    <>
      <p className="flex items-center gap-2 text-base font-bold text-amber-300">
        <IconInfoCircle className="h-[18px] w-[18px] shrink-0" />
        {t('checkIn.notBooked', { room: input })}
      </p>
      {canWrite && (
        <>
          <div className="mt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              className={STEP_BTN}
              aria-label={t('checkIn.personsLess')}
              disabled={bookPersons <= BREAKFAST_MIN_PERSONS || booking}
              onClick={() => onBookPersonsChange(bookPersons - 1)}
            >
              <IconMinus className="h-[22px] w-[22px]" />
            </button>
            <span className="text-lg font-semibold text-white tabular-nums" aria-live="polite">
              {t('persons', { count: bookPersons })}
            </span>
            <button
              type="button"
              className={STEP_BTN}
              aria-label={t('checkIn.personsMore')}
              disabled={bookPersons >= BREAKFAST_MAX_PERSONS || booking}
              onClick={() => onBookPersonsChange(bookPersons + 1)}
            >
              <IconPlus className="h-[22px] w-[22px]" />
            </button>
          </div>
          <button
            type="button"
            onClick={onBook}
            disabled={booking}
            className="mt-auto min-h-[58px] rounded-[14px] bg-action text-[17px] font-bold text-white transition duration-tap hover:bg-[#447bb0] active:scale-[0.98] disabled:opacity-60"
          >
            {t('checkIn.bookFor', { count: bookPersons })}
          </button>
        </>
      )}
    </>
  );
}
