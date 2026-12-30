'use client';

import { useId, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  MORNING_BRIEF_HIGHLIGHTS_TITLE,
  morningBriefLineDrafts,
  morningBriefSectionDrafts,
  normalizeMorningBriefTime,
  type MorningBrief,
  type MorningBriefEdits,
  type MorningBriefFigures,
  type MorningBriefLineDraft,
  type MorningBriefRowDraft,
  type MorningBriefSection,
} from '@housekeeping/shared';
import { APP_DARK_INPUT } from '@/components/nav/AppPageChrome';

const FIELD = clsx(APP_DARK_INPUT, 'min-w-0 py-2');

/** Labels as on the card, which is always German. */
const FIGURES: { key: keyof MorningBriefFigures; label: string }[] = [
  { key: 'arrivals', label: 'Anreisen' },
  { key: 'departures', label: 'Abreisen' },
  { key: 'stayovers', label: 'Bleiber' },
  { key: 'departuresTomorrow', label: 'Abreisen morgen' },
  { key: 'occupancyPercent', label: 'Belegung in %' },
  { key: 'occupiedRooms', label: 'Belegte Zimmer' },
];

const ROW_LABELS: Record<MorningBriefSection['key'], string[]> = {
  RECEPTION: ['Duty', 'Früh', 'Mittel', 'Spät', 'Nacht'],
  TEAMS: ['Küche', 'Rooftopbar', 'Housekeeping', 'Technik'],
};

function newId(): string {
  return `new-${Date.now()}`;
}

function moved<T>(list: T[], from: number, by: -1 | 1): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(from + by, 0, item);
  return next;
}

/** Form for everything on the morning post: roster, "Heute wichtig" lines and figures. */
export function MorningBriefEditor({
  brief,
  edits,
  onChange,
}: {
  brief: MorningBrief;
  edits: MorningBriefEdits;
  onChange: (edits: MorningBriefEdits) => void;
}) {
  const t = useTranslations('reception.arrivalCheck');
  const listId = useId();
  const sections = edits.sections ?? morningBriefSectionDrafts(brief);
  const lines = edits.highlights ?? morningBriefLineDrafts(brief);

  const setRows = (key: MorningBriefSection['key'], rows: MorningBriefRowDraft[]) =>
    onChange({ ...edits, sections: sections.map((s) => (s.key === key ? { ...s, rows } : s)) });
  const setLines = (highlights: MorningBriefLineDraft[]) => onChange({ ...edits, highlights });
  const figureText = (key: keyof MorningBriefFigures) => {
    const typed = edits.figures?.[key];
    if (typed !== undefined) return typed;
    const value = brief.figures?.[key];
    return value == null ? '' : String(value).replace('.', ',');
  };

  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <EditorSection
          key={section.key}
          title={section.title}
          onAdd={() =>
            setRows(section.key, [...section.rows, { id: newId(), label: '', start: '', end: '', names: '' }])
          }
        >
          <datalist id={`${listId}-${section.key}`}>
            {ROW_LABELS[section.key].map((label) => (
              <option key={label} value={label} />
            ))}
          </datalist>
          {section.rows.map((row, i) => {
            const set = (patch: Partial<MorningBriefRowDraft>) =>
              setRows(section.key, section.rows.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
            return (
              <li key={row.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={row.label}
                    onChange={(e) => set({ label: e.target.value })}
                    list={`${listId}-${section.key}`}
                    maxLength={40}
                    placeholder={t('morningBriefRowLabel')}
                    aria-label={t('morningBriefRowLabel')}
                    className={clsx(FIELD, 'basis-full sm:basis-32 sm:flex-1')}
                  />
                  <TimeInput label={t('morningBriefFrom')} value={row.start} onChange={(start) => set({ start })} />
                  <span className="text-sidebar-muted" aria-hidden>
                    –
                  </span>
                  <TimeInput label={t('morningBriefTo')} value={row.end} onChange={(end) => set({ end })} />
                  <RowButtons
                    index={i}
                    count={section.rows.length}
                    onMove={(by) => setRows(section.key, moved(section.rows, i, by))}
                    onRemove={() => setRows(section.key, section.rows.filter((r) => r.id !== row.id))}
                  />
                </div>
                <input
                  value={row.names}
                  onChange={(e) => set({ names: e.target.value })}
                  placeholder={t('morningBriefNames')}
                  aria-label={t('morningBriefNames')}
                  className={clsx(FIELD, 'w-full')}
                />
              </li>
            );
          })}
        </EditorSection>
      ))}

      <EditorSection
        title={MORNING_BRIEF_HIGHLIGHTS_TITLE}
        onAdd={() => setLines([...lines, { id: newId(), label: '', value: '' }])}
      >
        {lines.map((line, i) => {
          const set = (patch: Partial<MorningBriefLineDraft>) =>
            setLines(lines.map((l) => (l.id === line.id ? { ...l, ...patch } : l)));
          return (
            <li key={line.id} className="flex flex-wrap items-center gap-2 py-3">
              <input
                value={line.label}
                onChange={(e) => set({ label: e.target.value })}
                maxLength={40}
                placeholder={t('morningBriefLineLabel')}
                aria-label={t('morningBriefLineLabel')}
                className={clsx(FIELD, 'w-32')}
              />
              <input
                value={line.value}
                onChange={(e) => set({ value: e.target.value })}
                maxLength={300}
                placeholder={t('morningBriefLineText')}
                aria-label={t('morningBriefLineText')}
                className={clsx(FIELD, 'w-40 flex-1')}
              />
              <RowButtons
                index={i}
                count={lines.length}
                onMove={(by) => setLines(moved(lines, i, by))}
                onRemove={() => setLines(lines.filter((l) => l.id !== line.id))}
              />
            </li>
          );
        })}
      </EditorSection>

      <section>
        <h3 className="text-sm font-semibold text-white">{t('morningBriefFigures')}</h3>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {FIGURES.map(({ key, label }) => (
            <label key={key} className="block">
              <span className="mb-1 block text-xs text-sidebar-muted">{label}</span>
              <input
                value={figureText(key)}
                onChange={(e) => onChange({ ...edits, figures: { ...edits.figures, [key]: e.target.value } })}
                inputMode="decimal"
                maxLength={8}
                className={clsx(FIELD, 'w-full tabular-nums')}
              />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}

function EditorSection({
  title,
  onAdd,
  children,
}: {
  title: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('reception.arrivalCheck');
  return (
    <section>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <ul className="mt-1 divide-y divide-sidebar-border/60">{children}</ul>
      <button
        type="button"
        onClick={onAdd}
        className="mt-1 rounded-lg border border-sidebar-border px-3 py-1.5 text-sm font-medium text-white transition hover:bg-white/10"
      >
        {t('morningBriefAddRow')}
      </button>
    </section>
  );
}

/** 24-hour text field; the browser's own time field shows AM/PM on English devices. */
function TimeInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => {
        const time = normalizeMorningBriefTime(value);
        if (time !== value) onChange(time);
      }}
      maxLength={5}
      placeholder="00:00"
      aria-label={label}
      className={clsx(FIELD, 'w-20 text-center tabular-nums')}
    />
  );
}

function RowButtons({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('reception.arrivalCheck');
  return (
    <span className="ml-auto flex shrink-0">
      <IconButton label={t('morningBriefMoveUp')} disabled={index === 0} onClick={() => onMove(-1)}>
        <path d="M12 19V5M6 11l6-6 6 6" />
      </IconButton>
      <IconButton label={t('morningBriefMoveDown')} disabled={index === count - 1} onClick={() => onMove(1)}>
        <path d="M12 5v14M6 13l6 6 6-6" />
      </IconButton>
      <IconButton label={t('morningBriefRemoveRow')} onClick={onRemove}>
        <path d="M6 6l12 12M18 6L6 18" />
      </IconButton>
    </span>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-lg p-2 text-sidebar-muted transition hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}
