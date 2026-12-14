'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import {
  LAYER_KEYS,
  RANGE_KEYS,
  VIEW_KEYS,
  type LayerKey,
  type LayerState,
  type MapItemKind,
  type RangeKey,
  type ViewKey,
} from './monitor-map-items';
import { KindIcon, panelStyle } from './monitor-map-ui';

type Props = {
  dark: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: ViewKey | null;
  onView: (view: ViewKey) => void;
  range: RangeKey;
  onRange: (range: RangeKey) => void;
  layers: LayerState;
  /** Layers the user may see (events need the Event-Radar permission). */
  available: LayerState;
  onToggle: (key: LayerKey) => void;
  dangerOnly: boolean;
  onDangerOnly: (value: boolean) => void;
  /** Null: not loaded (vehicles while their layer is off). */
  counts: Record<LayerKey, number | null>;
  /** Short hint under a layer, e.g. that the timetable is still being prepared. */
  notes?: Partial<Record<LayerKey, string>>;
  onHotel: () => void;
  className?: string;
};

const LAYER_ICON: Record<LayerKey, MapItemKind> = {
  police: 'police',
  news: 'news',
  events: 'event',
  transit: 'transit',
  stops: 'station',
  vehicles: 'vehicle',
  aviation: 'aircraft',
  traffic: 'roadSituation',
};

export function LayerPanel({
  dark,
  open,
  onOpenChange,
  view,
  onView,
  range,
  onRange,
  layers,
  available,
  onToggle,
  dangerOnly,
  onDangerOnly,
  counts,
  notes,
  onHotel,
  className,
}: Props) {
  const t = useTranslations('monitorMap');
  const s = panelStyle(dark);
  const views = VIEW_KEYS.filter((v) => v !== 'events' || available.events);
  const layerKeys = LAYER_KEYS.filter((k) => available[k]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        className={clsx(s.panel, s.hover, s.focus, 'flex items-center gap-2 px-3 py-2 text-sm font-medium', className)}
        aria-expanded={false}
      >
        <LayersGlyph />
        {t('layers.open')}
      </button>
    );
  }

  return (
    <section className={clsx(s.panel, 'w-[268px] p-3', className)} aria-label={t('layers.label')}>
      <div className="mb-2 flex items-center justify-between">
        <p className={clsx('text-[11px] font-medium uppercase tracking-wide', s.muted)}>{t('views.label')}</p>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className={clsx('-mr-1 rounded-md p-1', s.muted, s.hover, s.focus)}
          aria-label={t('layers.close')}
          aria-expanded
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M6 15l6-6 6 6" />
          </svg>
        </button>
      </div>
      <Segmented
        dark={dark}
        options={views.map((v) => ({ value: v, label: t(`views.${v}`) }))}
        value={view}
        onChange={onView}
      />

      <p className={clsx('mb-2 mt-3 text-[11px] font-medium uppercase tracking-wide', s.muted)}>{t('range.label')}</p>
      <Segmented
        dark={dark}
        options={RANGE_KEYS.map((r) => ({ value: r, label: t(`range.${r}`) }))}
        value={range}
        onChange={onRange}
      />

      <p className={clsx('mb-1 mt-3 text-[11px] font-medium uppercase tracking-wide', s.muted)}>{t('layers.label')}</p>
      <ul className="-mx-1">
        {layerKeys.map((key) => (
          <li key={key}>
            <label
              className={clsx(
                'flex cursor-pointer items-center gap-2.5 rounded-btn px-1 py-1.5 text-sm transition-colors duration-tap',
                s.hover,
                !layers[key] && 'opacity-60',
              )}
            >
              <KindIcon
                kind={LAYER_ICON[key]}
                traffic={key === 'traffic' ? 'congestion' : undefined}
                className={clsx('h-5 w-5', !layers[key] && 'grayscale')}
              />
              <span className="min-w-0 flex-1 truncate">{t(`layers.${key}`)}</span>
              <span className={clsx('text-xs tabular-nums', s.muted)}>{counts[key] ?? ''}</span>
              <Switch dark={dark} checked={layers[key]} onChange={() => onToggle(key)} />
            </label>
            {key === 'news' && layers.news && (
              <label className={clsx('ml-8 flex cursor-pointer items-center gap-2 py-1 text-xs', s.muted)}>
                <input
                  type="checkbox"
                  checked={dangerOnly}
                  onChange={(e) => onDangerOnly(e.target.checked)}
                  className={clsx('h-3.5 w-3.5 rounded', dark ? 'border-sidebar-border bg-transparent' : 'border-border')}
                />
                {t('layers.dangerOnly')}
              </label>
            )}
            {notes?.[key] && layers[key] && (
              <p className={clsx('ml-8 pb-1 text-[11px] leading-snug', s.muted)}>{notes[key]}</p>
            )}
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={onHotel}
        className={clsx(
          'mt-2 flex w-full items-center justify-center gap-2 rounded-btn border px-3 py-1.5 text-xs font-medium transition-colors duration-tap',
          s.divider,
          s.hover,
          s.focus,
        )}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
        {t('controls.hotel')}
      </button>
    </section>
  );
}

function Segmented<T extends string>({
  dark,
  options,
  value,
  onChange,
}: {
  dark: boolean;
  options: Array<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  const s = panelStyle(dark);
  return (
    <div
      role="radiogroup"
      className={clsx(
        'rounded-btn p-0.5',
        // Four choices do not fit one row in every language: two rows of two.
        options.length > 3 ? 'grid grid-cols-2 gap-0.5' : 'flex',
        dark ? 'bg-black/20' : 'bg-surface-muted',
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={clsx(
              'min-w-0 flex-1 truncate rounded-[8px] px-1.5 py-1 text-xs font-medium transition-colors duration-tap',
              s.focus,
              active
                ? dark
                  ? 'bg-white/[0.12] text-white'
                  : 'bg-white text-ink shadow-card'
                : clsx(s.muted, dark ? 'hover:text-white' : 'hover:text-ink'),
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Switch({ dark, checked, onChange }: { dark: boolean; checked: boolean; onChange: () => void }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={clsx(
          'h-[18px] w-8 rounded-full transition-colors duration-tap peer-focus-visible:ring-2 peer-focus-visible:ring-action/60',
          checked ? 'bg-action' : dark ? 'bg-white/15' : 'bg-slate-300',
        )}
      />
      <span
        aria-hidden="true"
        className={clsx(
          'absolute left-0.5 top-0.5 h-[14px] w-[14px] rounded-full bg-white transition-transform duration-tap',
          checked && 'translate-x-[14px]',
        )}
      />
    </span>
  );
}

function LayersGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4l8 4-8 4-8-4z" />
      <path d="M4 12l8 4 8-4" />
      <path d="M4 16l8 4 8-4" />
    </svg>
  );
}
