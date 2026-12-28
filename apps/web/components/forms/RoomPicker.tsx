'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { compareRoomNumbers, floorFromRoomNumber } from '@housekeeping/shared';
import { DuoCheck, DuoRooms } from '@/components/nav/duotone-icons';
import { useFloorLabel } from '@/lib/hooks/useFloorLabel';

export type RoomOption = { id: string; roomNumber: string; floor?: number | null };

/** Rooms that belong to no floor are listed last. */
const NO_FLOOR = 99;
const floorOf = (r: RoomOption) => r.floor ?? floorFromRoomNumber(r.roomNumber) ?? NO_FLOOR;
const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

/**
 * The room of a form, two ways to the same field: type the number (one that exists counts right away)
 * or tap the floor and then the room, all rooms of a floor are visible at once.
 */
export function RoomPicker({
  rooms,
  loading,
  value,
  onChange,
  error,
}: {
  rooms: RoomOption[];
  loading: boolean;
  /** Id of the chosen room, empty while there is none. */
  value: string;
  onChange: (roomId: string) => void;
  error?: string;
}) {
  const t = useTranslations('reception.newRequest');
  const floorLabel = useFloorLabel();
  const id = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const chosen = rooms.find((r) => r.id === value);
  const [text, setText] = useState('');
  /** What is open under the field: rooms that fit the typed number, one floor, or nothing. */
  const [open, setOpen] = useState<'typed' | number | null>(null);
  const [active, setActive] = useState(0);
  const [left, setLeft] = useState(false);

  const all = useMemo(() => [...rooms].sort((a, b) => compareRoomNumbers(a.roomNumber, b.roomNumber)), [rooms]);
  const floors = useMemo(() => [...new Set(all.map(floorOf))].sort((a, b) => a - b), [all]);
  const digitsOnly = useMemo(() => rooms.length > 0 && rooms.every((r) => /^\d+$/.test(r.roomNumber)), [rooms]);
  const q = text.trim().toLowerCase();
  const matches = useMemo(() => {
    const starts = all.filter((r) => r.roomNumber.toLowerCase().startsWith(q));
    return starts.length > 0 ? starts : all.filter((r) => r.roomNumber.toLowerCase().includes(q));
  }, [all, q]);

  // Escape closes the list first, only then the dialog; a click anywhere else closes it too.
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      setOpen(null);
      inputRef.current?.focus({ preventScroll: true });
    };
    const onPress = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPress, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPress, true);
    };
  }, [open]);

  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('.is-active');
    if (!list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop - 8;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop + item.offsetHeight + 8 - list.clientHeight;
    }
  }, [open, active]);

  function pick(room: RoomOption) {
    onChange(room.id);
    setText(room.roomNumber);
    setOpen(null);
    // On the phone the keyboard goes away, the next step is a tap.
    if (isTouch()) inputRef.current?.blur();
    else inputRef.current?.focus({ preventScroll: true });
  }

  function goOn() {
    const input = inputRef.current;
    if (!input || isTouch()) return input?.blur();
    const fields = Array.from(input.form?.elements ?? []) as HTMLElement[];
    fields
      .slice(fields.indexOf(input) + 1)
      .find((el) => el.matches('input, textarea'))
      ?.focus();
  }

  function onType(next: string) {
    const typed = next.trim().toLowerCase();
    const possible = rooms.filter((r) => r.roomNumber.toLowerCase().startsWith(typed));
    const exact = possible.find((r) => r.roomNumber.toLowerCase() === typed);
    setText(next);
    onChange(exact?.id ?? '');
    setLeft(false);
    setActive(0);
    // Nothing typed or the number is complete: no need for a list over the next field.
    setOpen(!typed || (exact && possible.length === 1) ? null : 'typed');
  }

  function onKeyDown(e: KeyboardEvent) {
    const listed = open === 'typed' ? matches : [];
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && listed.length > 0) {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : listed.length - 1)) % listed.length);
    } else if (e.key === 'Enter') {
      // Never sends the form from here: takes the room and goes to the next field.
      e.preventDefault();
      const room = listed[active] ?? chosen;
      if (!room) return;
      pick(room);
      goOn();
    }
  }

  /** Left and right move between the floors, so that Tab does not have to stop at each of them. */
  function onFloorKey(e: KeyboardEvent<HTMLButtonElement>) {
    const step = e.key === 'ArrowRight' ? 'nextElementSibling' : e.key === 'ArrowLeft' ? 'previousElementSibling' : null;
    const next = step && e.currentTarget[step];
    if (!(next instanceof HTMLButtonElement)) return;
    e.preventDefault();
    next.focus();
    if (typeof open === 'number') setOpen(Number(next.value));
  }

  const unknown = left && open === null && !chosen && q !== '';
  const message = unknown ? t('noSuchRoom', { number: text.trim() }) : error;
  const currentFloor = typeof open === 'number' ? open : chosen ? floorOf(chosen) : null;

  return (
    <div className="fd-field">
      <label className="fd-label" htmlFor={id}>
        {t('room')}
      </label>
      <div ref={boxRef} className="fd-room">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open === 'typed'}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open === 'typed' && matches[active] ? `${id}-${matches[active].id}` : undefined}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          inputMode={digitsOnly ? 'numeric' : 'text'}
          autoComplete="off"
          enterKeyHint="next"
          data-autofocus
          className={clsx('fd-input', chosen && 'is-chosen')}
          placeholder={rooms.length === 0 && !loading ? t('noRooms') : t('roomPlaceholder')}
          value={chosen?.roomNumber ?? text}
          onChange={(e) => onType(e.target.value)}
          onFocus={(e) => {
            e.target.select();
            setOpen((o) => (o === 'typed' ? o : null));
          }}
          // A new number replaces the chosen room instead of being added to it.
          onClick={(e) => chosen && open === null && e.currentTarget.select()}
          onBlur={() => setLeft(true)}
          onKeyDown={onKeyDown}
        />
        <DuoRooms className="fd-room-icon" />
        {chosen && open !== 'typed' && <DuoCheck className="fd-room-ok" />}
        {open === 'typed' && (
          // Keep the cursor in the field while something in the list is pressed.
          <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label={t('room')} className="fd-list is-typed" onMouseDown={(e) => e.preventDefault()}>
            {matches.length === 0 && <li className="fd-none">{t('noSuchRoom', { number: text.trim() })}</li>}
            {matches.map((r, i) => (
              <li
                key={r.id}
                id={`${id}-${r.id}`}
                role="option"
                aria-selected={r.id === value}
                className={clsx('fd-pick', i === active && 'is-active')}
                onClick={() => pick(r)}
              >
                {r.roomNumber}
              </li>
            ))}
          </ul>
        )}
        {floors.length > 0 && (
          <div className="fd-floors" role="group" aria-label={t('floor')}>
            <span aria-hidden>{t('floor')}</span>
            {floors.map((f, i) => (
              <button
                key={f}
                type="button"
                value={f}
                tabIndex={f === currentFloor || (currentFloor === null && i === 0) ? 0 : -1}
                className={clsx(f === currentFloor && 'is-on')}
                aria-label={f === NO_FLOOR ? t('otherRooms') : floorLabel(f)}
                aria-expanded={open === f}
                onKeyDown={onFloorKey}
                onClick={() => {
                  setText(chosen?.roomNumber ?? '');
                  setOpen(open === f ? null : f);
                }}
              >
                {f === NO_FLOOR ? '…' : String(f).replace('-', '−')}
              </button>
            ))}
          </div>
        )}
        {typeof open === 'number' && (
          <div className="fd-list" role="group" aria-label={open === NO_FLOOR ? t('otherRooms') : floorLabel(open)}>
            {all
              .filter((r) => floorOf(r) === open)
              .map((r) => (
                <button key={r.id} type="button" className="fd-pick" aria-pressed={r.id === value} onClick={() => pick(r)}>
                  {r.roomNumber}
                </button>
              ))}
          </div>
        )}
      </div>
      {message && (
        <p id={`${id}-error`} className="fd-error">
          {message}
        </p>
      )}
    </div>
  );
}
