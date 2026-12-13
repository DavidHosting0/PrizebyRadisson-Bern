'use client';

import clsx from 'clsx';
import type { EventRadarEventDto, TransitStopStatus, VehicleMode } from '@housekeeping/shared';
import { GLYPH_PATHS, KIND_COLORS, PLANE_PATH, TRANSIT_STATUS_COLORS, VEHICLE_MODE_COLORS, type Glyph } from './map-icons';
import type { MapItemKind } from './monitor-map-items';

/** Shared look of the floating panels, light and dark. */
export function panelStyle(dark: boolean) {
  return {
    panel: dark
      ? 'rounded-card border border-sidebar-border/70 bg-[#1A2332]/95 text-slate-100 backdrop-blur-sm'
      : 'rounded-card border border-border bg-white/95 text-ink shadow-card backdrop-blur-sm',
    muted: dark ? 'text-sidebar-muted' : 'text-ink-muted',
    divider: dark ? 'border-sidebar-border/60' : 'border-border',
    hover: dark ? 'hover:bg-white/[0.05]' : 'hover:bg-surface-muted',
    active: dark ? 'bg-white/[0.09]' : 'bg-surface-muted',
    chip: dark ? 'bg-rose-400/10 text-rose-200' : 'bg-danger-muted text-danger',
    focus: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/60',
  };
}

const KIND_GLYPH: Record<MapItemKind, Glyph | 'plane' | 'heli'> = {
  police: 'shield',
  news: 'lines',
  event: 'star',
  aircraft: 'plane',
  helicopter: 'heli',
  transit: 'tram',
  disruption: 'alert',
  vehicle: 'tram',
};

/** Same round pin as on the map, for lists and cards. Transit takes the colour of its status, vehicles of their kind. */
export function KindIcon({
  kind,
  status,
  mode,
  className,
}: {
  kind: MapItemKind;
  status?: TransitStopStatus;
  mode?: VehicleMode;
  className?: string;
}) {
  const glyph = KIND_GLYPH[kind];
  const color =
    kind === 'transit' && status
      ? TRANSIT_STATUS_COLORS[status]
      : kind === 'vehicle' && mode
        ? VEHICLE_MODE_COLORS[mode]
        : KIND_COLORS[kind];
  return (
    <span
      aria-hidden="true"
      className={clsx('inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full', className)}
      style={{ backgroundColor: color }}
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {glyph === 'plane' ? (
          <path d={PLANE_PATH} fill="#fff" stroke="none" />
        ) : glyph === 'heli' ? (
          <>
            <path d="M4 4l16 16M20 4L4 20M12 16v6" />
            <circle cx="12" cy="12" r="3.5" fill="#fff" stroke="none" />
          </>
        ) : (
          GLYPH_PATHS[glyph].map((d) => <path key={d} d={d} />)
        )}
      </svg>
    </span>
  );
}

const ZONE = 'Europe/Zurich';

function dayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function capitalize(s: string): string {
  return s ? s[0].toLocaleUpperCase() + s.slice(1) : s;
}

export function formatClock(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/**
 * "14:30" today, otherwise "Morgen 14:30" or "Sa., 14.12. 14:30".
 * `inline` keeps "gestern"/"morgen" lower case for use inside a sentence ("seit gestern 23:44").
 */
export function formatMoment(iso: string, now: number, locale: string, inline = false): string {
  const date = new Date(iso);
  if (dayKey(date) === dayKey(new Date(now))) return formatClock(iso, locale);
  return `${formatDay(date, now, locale, !inline)} ${formatClock(iso, locale)}`;
}

/** "vor 25 Min.", "vor 3 Std." or a date for older reports. */
export function formatAgo(iso: string, now: number, locale: string): string {
  const diffMin = Math.round((now - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (diffMin < 60) return rtf.format(-Math.max(diffMin, 0), 'minute');
  if (diffMin < 24 * 60) return rtf.format(-Math.round(diffMin / 60), 'hour');
  return new Intl.DateTimeFormat(locale, {
    timeZone: ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** "Heute", "Morgen" or "Sa., 14.12." */
export function formatDay(date: Date, now: number, locale: string, capitalized = true): string {
  const days = Math.round(
    (Date.parse(`${dayKey(date)}T00:00:00Z`) - Date.parse(`${dayKey(new Date(now))}T00:00:00Z`)) / 86_400_000,
  );
  if (days >= -1 && days <= 1) {
    const word = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day');
    return capitalized ? capitalize(word) : word;
  }
  return new Intl.DateTimeFormat(locale, { timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'numeric' }).format(date);
}

/**
 * When an event takes place, short: "Heute 19:45", "Sa., 14.12." or "12.12. – 21.12.".
 * `untilLabel` turns a date into "läuft bis …" for running multi-day events.
 */
export function formatEventWhen(
  e: Pick<EventRadarEventDto, 'startsAt' | 'endsAt' | 'allDay'>,
  now: number,
  locale: string,
  untilLabel: (date: string) => string,
): string {
  const start = new Date(e.startsAt);
  // All-day events end at the very end of their last day.
  const end = new Date(new Date(e.endsAt).getTime() - 1);
  const shortDate = (d: Date) =>
    new Intl.DateTimeFormat(locale, { timeZone: ZONE, day: 'numeric', month: 'numeric' }).format(d);
  if (dayKey(start) === dayKey(end)) {
    const day = formatDay(start, now, locale);
    return e.allDay ? day : `${day} ${formatClock(e.startsAt, locale)}`;
  }
  if (start.getTime() <= now) return untilLabel(formatDay(end, now, locale));
  return `${shortDate(start)} – ${shortDate(end)}`;
}
