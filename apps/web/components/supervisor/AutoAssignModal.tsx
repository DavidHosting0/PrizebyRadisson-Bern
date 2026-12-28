'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AutoAssignPreviewResponse,
  DailyCleaningAssignee,
  DailyCleaningPlanResponse,
} from '@housekeeping/shared';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { DuoGuests, DuoSetup, DuoShift, IconX } from '@/components/nav/duotone-icons';
import { IconCheckedOut } from '@/components/reception/GuestStayTypeIcons';
import { useOverlayKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import {
  RoomAssignmentPaintView,
  type RoomAssignmentCrewOptions,
  type RoomAssignmentMode,
} from '@/components/supervisor/RoomAssignmentPaintView';
import {
  floorNumber,
  isOpenRoom,
  isSupervisor,
  roomFloor,
  useCrewTexts,
} from '@/components/supervisor/room-assignment-parts';

const DUTIES = ['late', 'restants', 'public', 'inspection'] as const;
type Duty = (typeof DUTIES)[number];
type Duties = Record<Duty, string[]>;

/** What the supervisor sets for one person for this day only. */
type DayRule = { roomDelta: number; floors: number[] };

const NO_DUTIES: Duties = { late: [], restants: [], public: [], inspection: [] };
const NO_RULE: DayRule = { roomDelta: 0, floors: [] };
const MAX_DELTA = 15;

function Box() {
  return (
    <span className="ra-box" aria-hidden>
      <IconCheckedOut />
    </span>
  );
}

/** Slider for fewer or more rooms, and the floors, of one person. */
function DayRulePanel({
  person,
  rule,
  usual,
  most,
  usualNote,
  floors,
  onChange,
}: {
  person: DailyCleaningAssignee;
  rule: DayRule;
  /** Rooms this person gets without a rule; undefined until it is worked out. */
  usual: number | undefined;
  /** All departures of the day. */
  most: number;
  usualNote: string;
  floors: number[];
  onChange: (rule: DayRule) => void;
}) {
  const t = useTranslations('supervisor.autoAssignModal');
  const tCommon = useTranslations('common');
  const { delta: deltaText } = useCrewTexts();
  const inRange = (n: number) =>
    usual === undefined ? n : Math.max(-usual, Math.min(n, most - usual));
  const delta = inRange(rule.roomDelta);
  const onlyMore = usual === 0;
  const rooms = usual === undefined ? null : tCommon('roomCount', { count: usual + delta });
  const note =
    delta === 0
      ? usualNote
      : delta < 0
        ? t('fewerThanUsual', { count: -delta })
        : t('moreThanUsual', { count: delta });
  const sliderId = `ra-rooms-${person.id}`;
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  function toggleFloor(floor: number) {
    const next = rule.floors.includes(floor)
      ? rule.floors.filter((f) => f !== floor)
      : [...rule.floors, floor].sort((a, b) => a - b);
    onChange({ ...rule, floors: next });
  }

  return (
    <div ref={panelRef} className="ra-rules">
      <div className="ra-rules-head">
        <p className="ra-today">
          <DuoShift />
          <span>
            <b>{t('onlyToday')}</b>
            {t('onlyTodayHint')}
          </span>
        </p>
        {(rule.roomDelta !== 0 || rule.floors.length > 0) && (
          <button type="button" className="ra-btn" onClick={() => onChange(NO_RULE)}>
            {tCommon('reset')}
          </button>
        )}
      </div>
      <label htmlFor={sliderId}>{t('rooms')}</label>
      <div className={clsx('ra-slider', onlyMore && 'is-more')}>
        <input
          id={sliderId}
          type="range"
          min={onlyMore ? 0 : -MAX_DELTA}
          max={MAX_DELTA}
          value={delta}
          aria-valuetext={[rooms, delta !== 0 && deltaText(delta)].filter(Boolean).join(', ')}
          onChange={(e) => onChange({ ...rule, roomDelta: inRange(Number(e.target.value)) })}
        />
        <p aria-hidden>
          {!onlyMore && <span>{t('fewer')}</span>}
          <span>{t('usual')}</span>
          <span>{t('more')}</span>
        </p>
      </div>
      <output htmlFor={sliderId}>
        <b>{rooms ?? '…'}</b>
        <small>{note}</small>
      </output>
      <span>{t('floors')}</span>
      <div className="ra-floor-pick" role="group" aria-label={t('floorsFor', { name: person.name })}>
        <button
          type="button"
          aria-pressed={rule.floors.length === 0}
          onClick={() => onChange({ ...rule, floors: [] })}
        >
          {t('anyFloor')}
        </button>
        {floors.map((floor) => (
          <button
            key={floor}
            type="button"
            aria-pressed={rule.floors.includes(floor)}
            onClick={() => toggleFloor(floor)}
          >
            {floorNumber(floor)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AutoAssignSetupModal({
  open,
  onClose,
  date,
  onRan,
}: {
  open: boolean;
  onClose: () => void;
  date?: string;
  onRan?: () => void;
}) {
  const t = useTranslations('supervisor.autoAssignModal');
  const tCommon = useTranslations('common');
  const { delta: deltaText } = useCrewTexts();
  const day = date?.trim() || undefined;

  const planQ = useQuery({
    queryKey: ['assignments', 'daily-plan', date ?? 'today'],
    queryFn: () =>
      api<DailyCleaningPlanResponse>(
        `/assignments/daily-plan${day ? `?date=${encodeURIComponent(day)}` : ''}`,
      ),
    enabled: open,
  });
  const plan = planQ.data;

  const [workingIds, setWorkingIds] = useState<string[]>([]);
  const [duties, setDuties] = useState<Duties>(NO_DUTIES);
  const [rules, setRules] = useState<Record<string, DayRule>>({});
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  const [paintCrew, setPaintCrew] = useState<RoomAssignmentCrewOptions | null>(null);
  const crewHydrated = useRef(false);

  useEffect(() => {
    if (!open) {
      crewHydrated.current = false;
      setPaintCrew(null);
      setOpenRuleId(null);
      return;
    }
    if (!plan || crewHydrated.current) return;
    crewHydrated.current = true;
    const onTasks = (workType: 'RESTANT' | 'PUBLIC') => [
      ...new Set(
        plan.tasks.flatMap((task) =>
          task.workType === workType && task.assigneeUserId ? [task.assigneeUserId] : [],
        ),
      ),
    ];
    const late = plan.workingToday.filter((c) => c.isLateShift).map((c) => c.id);
    const restants = onTasks('RESTANT');
    // On a new day the late shift also does the public cleaning, until someone changes it.
    const onPublic = onTasks('PUBLIC');
    const isPublic = onPublic.length > 0 || plan.status === 'SAVED' ? onPublic : late;
    const known = new Set(plan.allCleaners.map((c) => c.id));
    setWorkingIds(
      [...new Set([...plan.workingToday.map((c) => c.id), ...restants, ...isPublic])].filter((id) =>
        known.has(id),
      ),
    );
    setDuties({
      late,
      restants,
      public: isPublic,
      inspection: plan.inspectorsToday.map((i) => i.id),
    });
    setRules(
      Object.fromEntries(
        plan.workingToday.map((c) => [
          c.id,
          { roomDelta: c.roomDelta ?? 0, floors: c.floors ?? [] },
        ]),
      ),
    );
  }, [open, plan]);

  const panelRef = useRef<HTMLDivElement>(null);
  useOverlayKeyboard({ open: open && !paintCrew, onClose, containerRef: panelRef });

  const working = useMemo(() => new Set(workingIds), [workingIds]);
  const inspectors = useMemo(
    () => new Set(plan?.inspectorCandidates.map((c) => c.id) ?? []),
    [plan],
  );
  const dayRules = useMemo(
    () =>
      workingIds.flatMap((userId) => {
        const rule = rules[userId];
        return rule && (rule.roomDelta !== 0 || rule.floors.length > 0)
          ? [{ userId, ...rule }]
          : [];
      }),
    [workingIds, rules],
  );

  const work = useMemo(() => {
    const rooms = (plan?.tasks ?? []).filter(isOpenRoom);
    const departures = rooms.filter((task) => task.workType === 'DIRTY');
    const floors = new Set(rooms.map(roomFloor));
    return {
      departures: departures.length,
      stillIn: departures.filter((task) => task.isDepartureToday && !task.guestCheckedOut).length,
      restants: rooms.length - departures.length,
      floors: [...floors].filter((f): f is number => f !== null).sort((a, b) => a - b),
    };
  }, [plan]);

  const crew = {
    date: day,
    workingTodayUserIds: workingIds,
    restantAssigneeUserIds: duties.restants,
    lateShiftUserIds: duties.late,
    publicAssigneeUserIds: duties.public,
  };
  const usualQ = useQuery({
    queryKey: ['assignments', 'daily-plan', 'usual', crew],
    queryFn: () =>
      api<AutoAssignPreviewResponse>('/assignments/daily-plan/preview', {
        method: 'POST',
        body: JSON.stringify(crew),
      }),
    enabled: open && !paintCrew && openRuleId !== null && working.has(openRuleId),
    placeholderData: keepPreviousData,
  });

  function changeCrew(next: string[]) {
    const stays = new Set(next);
    setWorkingIds(next);
    setDuties((prev) => {
      const out = { ...prev };
      for (const duty of DUTIES) out[duty] = prev[duty].filter((id) => stays.has(id));
      return out;
    });
  }

  function toggleWorking(id: string) {
    changeCrew(working.has(id) ? workingIds.filter((x) => x !== id) : [...workingIds, id]);
  }

  function toggleDuty(duty: Duty, id: string) {
    const has = duties[duty].includes(id);
    setDuties({
      ...duties,
      [duty]: has ? duties[duty].filter((x) => x !== id) : [...duties[duty], id],
    });
    // Whoever only inspects does not get rooms, so that one stays off the crew.
    if (!has && duty !== 'inspection' && !working.has(id)) setWorkingIds([...workingIds, id]);
  }

  function startPaint(mode: RoomAssignmentMode) {
    setPaintCrew({ ...crew, mode, inspectorUserIds: duties.inspection, dayRules });
  }

  if (!open) return null;

  if (paintCrew) {
    return (
      <RoomAssignmentPaintView
        open
        crew={paintCrew}
        onClose={() => setPaintCrew(null)}
        onExit={onClose}
        onSaved={() => {
          onRan?.();
          onClose();
        }}
      />
    );
  }

  const canStart = !planQ.isLoading && workingIds.length > 0;
  const titles: Record<Duty, string> = {
    late: t('lateShift'),
    restants: t('restants'),
    public: t('public'),
    inspection: t('inspection'),
  };
  const everyone = plan?.allCleaners ?? [];
  const onShift = new Set(plan?.onShiftCleaners.map((c) => c.id) ?? []);
  const planned = everyone.filter((c) => onShift.has(c.id));
  const unplanned = everyone.filter((c) => !onShift.has(c.id));

  function row(person: DailyCleaningAssignee, index: number) {
    const { id, name } = person;
    const works = working.has(id);
    const hasDuty = DUTIES.some((duty) => duties[duty].includes(id));
    const rule = rules[id] ?? NO_RULE;
    const ruleOpen = works && openRuleId === id;
    const ruleText = [
      rule.roomDelta !== 0 && deltaText(rule.roomDelta),
      rule.floors.length > 0 && t('floorList', { floors: rule.floors.map(floorNumber).join(', ') }),
    ]
      .filter(Boolean)
      .join(' · ');
    const note = !works && hasDuty ? t('onlyInspection') : isSupervisor(person) && t('badgeSupervisor');
    const usual = usualQ.data?.people.find((p) => p.userId === id)?.dirtyRoomCount;
    return (
      <div key={id} className={clsx('ra-person', index % 2 === 1 && 'is-even')}>
        <div className={clsx('ra-row', !works && !hasDuty && 'is-off')}>
          <button
            type="button"
            className="ra-name"
            aria-pressed={works}
            onClick={() => toggleWorking(id)}
          >
            <Box />
            <b className="ra-cut">{name}</b>
            {works && ruleText ? (
              <small className="ra-cut is-rule">{ruleText}</small>
            ) : note ? (
              <small className="ra-cut">{note}</small>
            ) : null}
          </button>
          {DUTIES.map((duty) =>
            duty === 'inspection' && !inspectors.has(id) ? (
              <span key={duty} className="ra-duty" />
            ) : (
              <button
                key={duty}
                type="button"
                className="ra-duty"
                aria-pressed={duties[duty].includes(id)}
                aria-label={`${name}: ${titles[duty]}`}
                onClick={() => toggleDuty(duty, id)}
              >
                <Box />
                <em>{duty === 'late' ? t('lateShiftShort') : titles[duty]}</em>
              </button>
            ),
          )}
          <span className="ra-open">
            {works && (
              <button
                type="button"
                className={clsx(ruleText && 'is-set')}
                aria-expanded={ruleOpen}
                aria-label={t('rulesFor', { name })}
                title={t('rulesFor', { name })}
                onClick={() => setOpenRuleId(ruleOpen ? null : id)}
              >
                <DuoSetup />
                <em>{t('rules')}</em>
              </button>
            )}
          </span>
        </div>
        {ruleOpen && (
          <DayRulePanel
            person={person}
            rule={rule}
            usual={usual}
            most={usualQ.data?.dirtyRoomTotal ?? work.departures}
            usualNote={
              usual === 0 && duties.restants.includes(id)
                ? t('onlyRestants')
                : usual === 0 && duties.public.includes(id)
                  ? t('onlyPublic')
                  : t('asUsual')
            }
            floors={work.floors}
            onChange={(next) => setRules({ ...rules, [id]: next })}
          />
        )}
      </div>
    );
  }

  return (
    <div className="ra ra-veil" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="ra-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-assign-setup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ra-head">
          <span className="fo-tile is-here">
            <DuoGuests className="h-[22px] w-[22px]" />
          </span>
          <div>
            <h2 id="room-assign-setup-title">{t('title')}</h2>
            <p className="ra-sub">
              {plan
                ? t('daySummary', {
                    departures: work.departures,
                    gone: work.departures - work.stillIn,
                    stillIn: work.stillIn,
                    restants: work.restants,
                  })
                : t('loadingStaff')}
            </p>
          </div>
          <button type="button" className="ra-x" aria-label={tCommon('close')} onClick={onClose}>
            <IconX className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="ra-pick">
          <b>{t('peopleCount', { count: workingIds.length })}</b>
          <button
            type="button"
            className="ra-link"
            disabled={planned.length === 0}
            onClick={() => changeCrew(planned.map((c) => c.id))}
          >
            {t('asPlanned')}
          </button>
          <button
            type="button"
            className="ra-link"
            disabled={everyone.length === 0}
            onClick={() => changeCrew(everyone.map((c) => c.id))}
          >
            {tCommon('all')}
          </button>
          <button
            type="button"
            className="ra-link"
            disabled={workingIds.length === 0}
            onClick={() => changeCrew([])}
          >
            {t('nobody')}
          </button>
        </div>

        <div className="ra-scroll min-h-0 flex-1">
          <div className="ra-table-area">
            {plan && everyone.length === 0 ? (
              <p className="ra-sub">{t('noCleanersFound')}</p>
            ) : everyone.length > 0 ? (
              <div className="ra-table">
                <div className="ra-row is-titles" aria-hidden>
                  <span>{t('name')}</span>
                  {DUTIES.map((duty) => (
                    <span key={duty} className="ra-cut">
                      {titles[duty]}
                    </span>
                  ))}
                  <span className="ra-cut">{t('rules')}</span>
                </div>
                {planned.map(row)}
                {unplanned.length > 0 && <p className="ra-group">{t('notOnShift')}</p>}
                {unplanned.map(row)}
              </div>
            ) : null}
          </div>
        </div>

        <div className="ra-foot">
          <p className="ra-sub">
            {plan && workingIds.length === 0 ? t('selectCleanerHint') : t('autoHint')}
          </p>
          <button
            type="button"
            className="ra-btn"
            disabled={!canStart}
            onClick={() => startPaint('manual')}
          >
            {t('assignManual')}
          </button>
          <button
            type="button"
            className="ra-btn is-main"
            disabled={!canStart}
            onClick={() => startPaint('auto')}
          >
            {t('assignAuto')}
          </button>
        </div>
      </div>
    </div>
  );
}
