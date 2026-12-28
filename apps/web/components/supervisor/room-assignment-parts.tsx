'use client';

import './room-assignment.css';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import {
  compareRoomNumbers,
  floorFromRoomNumber,
  type DailyCleaningAssignee,
  type DailyCleaningTaskDto,
} from '@housekeeping/shared';
import { IconX } from '@/components/nav/duotone-icons';
import {
  IconCheckedOut,
  IconDeparture,
  IconRestant,
} from '@/components/reception/GuestStayTypeIcons';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';

/** What stands in a room: guest leaves today but is still in, free to clean, or a stayover. */
export type StayKind = 'guest' | 'free' | 'restant' | 'extensive';
export type RoomCounts = Record<StayKind, number>;

const STAY_ICONS = {
  guest: IconDeparture,
  free: IconCheckedOut,
  restant: IconRestant,
  extensive: IconRestant,
};

export function StayChip({ kind }: { kind: StayKind }) {
  const Icon = STAY_ICONS[kind];
  return (
    <span className={`ra-chip is-${kind}`} aria-hidden>
      <Icon />
    </span>
  );
}

export function stayKind(room: {
  isRestant?: boolean;
  isExtensiveRestant?: boolean;
  isDepartureToday?: boolean;
  checkedOut?: boolean;
}): StayKind {
  if (room.isRestant) return room.isExtensiveRestant ? 'extensive' : 'restant';
  return room.isDepartureToday && !room.checkedOut ? 'guest' : 'free';
}

export function countKinds(kinds: StayKind[]): RoomCounts {
  const counts: RoomCounts = { guest: 0, free: 0, restant: 0, extensive: 0 };
  for (const kind of kinds) counts[kind] += 1;
  return counts;
}

type FloorRoom = { floor: number | null; roomNumber: string | null };

export function roomFloor(room: FloorRoom): number | null {
  return room.floor ?? floorFromRoomNumber(room.roomNumber ?? '');
}

/** Floors from the bottom up, rooms in the order of their numbers; unknown floors at the end. */
export function groupByFloor<T extends FloorRoom>(rooms: T[]): Array<[number | null, T[]]> {
  const floors = new Map<number | null, T[]>();
  for (const room of rooms) {
    const floor = roomFloor(room);
    floors.set(floor, [...(floors.get(floor) ?? []), room]);
  }
  return [...floors]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([floor, list]) => [
      floor,
      list.sort((a, b) => compareRoomNumbers(a.roomNumber ?? '', b.roomNumber ?? '')),
    ]);
}

/** Floor as a bare number, with a real minus sign. */
export function floorNumber(floor: number | null): string {
  return floor === null ? '–' : String(floor).replace('-', '−');
}

/** A room of the plan that nobody has started yet, so it can be handed out. */
export function isOpenRoom(task: DailyCleaningTaskDto): boolean {
  return task.roomId !== null && !task.completedAt && !task.isStarted;
}

/** Has the supervisor role and also works as one. */
export function isSupervisor(person: DailyCleaningAssignee): boolean {
  return (
    (person.role === 'SUPERVISOR' || person.titlePrefix === 'HOUSEKEEPING_SUPERVISOR') &&
    !person.plannedAsCleaner
  );
}

export type CrewMember = {
  id: string;
  name: string;
  isSupervisor: boolean;
  isLate: boolean;
  isPublic: boolean;
  isInspector: boolean;
  /** Today only: departures more (or fewer, below zero) than usual. */
  roomDelta: number;
};

/** Cleaners, supervisors, late shift, public cleaning; by name within each. */
export function compareCrew(a: CrewMember, b: CrewMember): number {
  const rank = (p: CrewMember) => (p.isPublic ? 3 : p.isLate ? 2 : p.isSupervisor ? 1 : 0);
  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words.map((w) => w[0]).join('') : name.trim();
  return letters.slice(0, 2).toUpperCase();
}

export function PersonPhoto({ name, color }: { name: string; color?: string }) {
  return (
    <span className="ra-photo" style={color ? { background: color } : undefined} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** Short texts that the three views share. */
export function useCrewTexts() {
  const t = useTranslations('supervisor.autoAssignModal');

  const delta = (n: number) =>
    n < 0 ? t('fewerRooms', { count: -n }) : t('moreRooms', { count: n });

  /** Next to the name: what is special about this person today. */
  const tags = (p: CrewMember) => {
    const duties = [
      p.isLate && t('lateShift'),
      p.isPublic && t('public'),
      p.isInspector && t('inspection'),
    ].filter(Boolean);
    return [
      duties.length > 0 ? duties.join(', ') : p.isSupervisor ? t('badgeSupervisor') : '',
      p.roomDelta ? delta(p.roomDelta) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };

  /** Below the name: how many rooms are free already, and how many still have a guest. */
  const rooms = (c: RoomCounts) => {
    const departures = c.guest + c.free;
    const restants = c.restant + c.extensive;
    if (departures + restants === 0) return t('noRoomsYet');
    if (restants === 0) {
      return `${t('guestsGone', { count: c.free })} · ${t('guestsStillIn', { count: c.guest })}`;
    }
    if (departures === 0) {
      const extensive = c.extensive > 0 ? ` · ${t('extensiveCount', { count: c.extensive })}` : '';
      return t('restantCount', { count: restants }) + extensive;
    }
    return `${t('departureCount', { count: departures })} · ${t('restantCount', { count: restants })}`;
  };

  const stay = (kind: StayKind, isDepartureToday = true) =>
    ({
      guest: t('stateGuest'),
      free: isDepartureToday ? t('stateCheckedOut') : t('stateFree'),
      restant: t('stateRestant'),
      extensive: t('stateExtensive'),
    })[kind];

  return { delta, tags, rooms, stay };
}

/** A question with two answers, on top of everything else. */
export function AskDialog({
  title,
  text,
  confirm,
  disabled,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirm: string;
  disabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const tCommon = useTranslations('common');
  return (
    <div className="ra ra-veil" style={{ zIndex: 80 }}>
      <div
        className="ra-dialog ra-ask"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ra-ask-title"
        aria-describedby="ra-ask-text"
      >
        <h2 id="ra-ask-title">{title}</h2>
        <p id="ra-ask-text" className="ra-sub">
          {text}
        </p>
        <div>
          <button type="button" className="ra-btn" autoFocus onClick={onCancel}>
            {tCommon('back')}
          </button>
          <button type="button" className="ra-btn is-main" disabled={disabled} onClick={onConfirm}>
            {confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

export type RoomPopoverPerson = { id: string; name: string; rooms: number; color?: string };

const POPOVER_WIDTH = 272;
const EDGE = 10;

/**
 * One room: what is up with it and who gets it. Stands at the room on a computer and comes
 * from the bottom on a phone.
 */
export function RoomPopover({
  anchor,
  roomNumber,
  subtitle,
  state,
  people,
  others = [],
  currentId,
  onAssign,
  extra,
  noneLabel,
  noneDisabled,
  details,
  onClose,
  ownKeyboard,
}: {
  anchor: DOMRect;
  roomNumber: string;
  subtitle: string;
  state: ReactNode;
  people: RoomPopoverPerson[];
  /** People who are not on today's crew, below a line of their own. */
  others?: RoomPopoverPerson[];
  currentId: string | null;
  /** null takes the room away from everyone. */
  onAssign: (userId: string | null) => void;
  /** Another button in the footer. */
  extra?: { label: string; onClick: () => void };
  noneLabel: string;
  noneDisabled?: boolean;
  details?: { label: string; onClick: () => void };
  onClose: () => void;
  /** Handles Escape and Tab itself; off inside a dialog that already does. */
  ownKeyboard?: boolean;
}) {
  const t = useTranslations('supervisor.autoAssignModal');
  const tCommon = useTranslations('common');
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useOverlayKeyboard({ open: !!ownKeyboard, onClose, containerRef: ref, initialFocus: false });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const height = el.offsetHeight;
    const left = Math.min(anchor.left, window.innerWidth - POPOVER_WIDTH - EDGE);
    const below = anchor.bottom + 6;
    const above = anchor.top - height - 6;
    const lowest = window.innerHeight - height - EDGE;
    el.style.left = `${Math.max(EDGE, left)}px`;
    el.style.top = `${below <= lowest ? below : above >= EDGE ? above : Math.max(EDGE, lowest)}px`;
  }, [anchor]);

  useEffect(() => {
    const el = ref.current;
    const before = document.activeElement;
    const first =
      el?.querySelector<HTMLElement>('.ra-give [aria-pressed="true"]') ??
      el?.querySelector<HTMLElement>('.ra-give button');
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'nearest' });
    function onDown(e: PointerEvent) {
      if (!el?.contains(e.target as Node)) closeRef.current();
    }
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [anchor]);

  const row = (p: RoomPopoverPerson) => (
    <button
      key={p.id}
      type="button"
      aria-pressed={p.id === currentId}
      onClick={() => onAssign(p.id)}
    >
      <PersonPhoto name={p.name} color={p.color} />
      <span className="ra-cut">{p.name}</span>
      <small>{p.rooms}</small>
    </button>
  );

  return (
    <div
      ref={ref}
      className="ra ra-pop"
      role="dialog"
      aria-label={t('roomTitle', { room: roomNumber })}
    >
      <header>
        <div>
          <h2>{t('roomTitle', { room: roomNumber })}</h2>
          <p className="ra-sub">{subtitle}</p>
          <p className="ra-state">{state}</p>
        </div>
        {details && (
          <button type="button" className="ra-link" onClick={details.onClick}>
            {details.label}
          </button>
        )}
        <button type="button" className="ra-x" aria-label={tCommon('close')} onClick={onClose}>
          <IconX className="h-[18px] w-[18px]" />
        </button>
      </header>
      <div className="ra-give ra-scroll">
        {people.map(row)}
        {others.length > 0 && <p>{t('notOnCrew')}</p>}
        {others.map(row)}
      </div>
      <footer>
        {extra && (
          <button type="button" className="ra-btn" onClick={extra.onClick}>
            {extra.label}
          </button>
        )}
        <button
          type="button"
          className="ra-btn"
          disabled={noneDisabled}
          onClick={() => onAssign(null)}
        >
          {noneLabel}
        </button>
      </footer>
    </div>
  );
}
