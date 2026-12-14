'use client';

import clsx from 'clsx';
import type {
  EventRadarEventDto,
  TrafficLevel,
  TrafficSituationKind,
  TransitStopStatus,
  VehicleMode,
} from '@housekeeping/shared';
import {
  GLYPH_PATHS,
  KIND_COLORS,
  PLANE_PATH,
  TRAFFIC_KIND_COLORS,
  TRAFFIC_KIND_GLYPH,
  TRAFFIC_LEVEL_COLORS,
  TRANSIT_STATUS_COLORS,
  VEHICLE_MODE_COLORS,
  type Glyph,
} from './map-icons';
import type { MapItem, MapItemKind } from './monitor-map-items';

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
  station: 'stop',
  roadSituation: 'alert',
  trafficCounter: 'gauge',
};

/** Pictogram of a vehicle or a station by its kind of transport. */
const MODE_GLYPH: Record<VehicleMode, Glyph> = { train: 'train', tram: 'tram', bus: 'bus', other: 'bus' };

/**
 * Same pin as on the map, for lists and cards. Transit takes the colour of its status, vehicles and
 * stations of their kind of transport; a station is square like its sign.
 */
/** What KindIcon needs to draw an item: its kind plus status, transport mode or traffic details. */
export function itemIcon(item: MapItem) {
  return {
    kind: item.kind,
    status: item.status,
    mode: item.vehicle?.mode ?? item.station?.modes[0],
    traffic: item.roadSituation?.kind,
    level: item.trafficCounter?.level,
  };
}

export function KindIcon({
  kind,
  status,
  mode,
  traffic,
  level,
  small,
  className,
}: {
  kind: MapItemKind;
  status?: TransitStopStatus;
  mode?: VehicleMode;
  /** Traffic message: the glyph and colour of its kind (accident, jam, roadworks …). */
  traffic?: TrafficSituationKind;
  /** Traffic counter: the colour of the measured flow. */
  level?: TrafficLevel;
  /** 16 px instead of 24 px, for one-line rows. */
  small?: boolean;
  className?: string;
}) {
  const byMode = (kind === 'vehicle' || kind === 'station') && mode;
  const glyph = byMode ? MODE_GLYPH[mode] : kind === 'roadSituation' && traffic ? TRAFFIC_KIND_GLYPH[traffic] : KIND_GLYPH[kind];
  const color =
    kind === 'transit' && status
      ? TRANSIT_STATUS_COLORS[status]
      : (kind === 'vehicle' || kind === 'station') && mode
        ? VEHICLE_MODE_COLORS[mode]
        : kind === 'roadSituation' && traffic
          ? TRAFFIC_KIND_COLORS[traffic]
          : kind === 'trafficCounter' && level
            ? TRAFFIC_LEVEL_COLORS[level]
            : KIND_COLORS[kind];
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'inline-flex shrink-0 items-center justify-center',
        kind === 'station' ? (small ? 'rounded' : 'rounded-md') : 'rounded-full',
        small ? 'h-4 w-4' : 'h-6 w-6',
        className,
      )}
      style={{ backgroundColor: color }}
    >
      <svg viewBox="0 0 24 24" className={small ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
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

const RAD = Math.PI / 180;

/** Distance in kilometres between two points (good enough at city scale). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = (lon2 - lon1) * RAD * Math.cos(((lat1 + lat2) / 2) * RAD);
  const y = (lat2 - lat1) * RAD;
  return Math.sqrt(x * x + y * y) * 6371;
}

/** Direction from the first point to the second, degrees clockwise from north. */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = (lon2 - lon1) * Math.cos(((lat1 + lat2) / 2) * RAD);
  const y = lat2 - lat1;
  return ((Math.atan2(x, y) / RAD) % 360 + 360) % 360;
}

/** "NO" for 45° with labels "N,NO,O,SO,S,SW,W,NW" (eight directions, from the messages). */
export function compassLabel(deg: number, labels: string): string {
  const list = labels.split(',');
  return list[Math.round(deg / 45) % 8] ?? '';
}

/** "75 m" or "1,5 km", in the format of the language. */
export function formatDistance(metres: number, locale: string): string {
  return metres < 1000
    ? new Intl.NumberFormat(locale, { style: 'unit', unit: 'meter' }).format(Math.round(metres / 10) * 10)
    : new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilometer', maximumFractionDigits: 1 }).format(metres / 1000);
}

/** Short age of data: "12 s", "3 min", "2 h", "4 d" (narrow units of the language). */
export function formatAge(ms: number, locale: string): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const [value, unit] =
    sec < 90 ? [sec, 'second'] : sec < 90 * 60 ? [Math.round(sec / 60), 'minute'] : sec < 36 * 3600 ? [Math.round(sec / 3600), 'hour'] : [Math.round(sec / 86400), 'day'];
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'narrow' }).format(value);
}

/** "46.95305, 7.45787" */
export function formatCoordinates(lat: number, lon: number): string {
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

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
