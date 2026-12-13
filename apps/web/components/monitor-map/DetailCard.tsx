'use client';

import clsx from 'clsx';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CloseGlyph } from './FeedPanel';
import type { MapItem } from './monitor-map-items';
import {
  bearingDeg,
  compassLabel,
  distanceKm,
  formatAgo,
  formatClock,
  formatCoordinates,
  formatDistance,
  formatEventWhen,
  formatMoment,
  itemIcon,
  KindIcon,
  panelStyle,
} from './monitor-map-ui';
import {
  positionAlongPath,
  travelHeading,
  TRANSIT_DELAY_MINUTES,
  TRANSIT_MAJOR_DELAY_MINUTES,
} from '@housekeeping/shared';
import { StationBoard } from './StationBoard';
import { TransitBoard } from './TransitBoard';
import { TrafficCounterBoard } from './TrafficCounterBoard';

type Props = {
  dark: boolean;
  item: MapItem;
  now: number;
  hotel: { latitude: number; longitude: number };
  /** Server clock minus device clock, for the position of a moving vehicle. */
  clockOffsetMs?: number;
  /** Vehicles on the map: a station's departures link to them. */
  vehicleIds?: Set<string>;
  onPickVehicle?: (vehicleId: string) => void;
  onClose: () => void;
  className?: string;
};

/** Re-render every few seconds while a vehicle is shown, so its position and speed stay current. */
function useTick(active: boolean, ms: number) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setTick((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
}

/** Details of the selected marker, in place of map popups. */
const NO_VEHICLES = new Set<string>();

export function DetailCard({
  dark,
  item,
  now,
  hotel,
  clockOffsetMs = 0,
  vehicleIds = NO_VEHICLES,
  onPickVehicle,
  onClose,
  className,
}: Props) {
  const t = useTranslations('monitorMap');
  const te = useTranslations('eventRadar');
  const locale = useLocale();
  const s = panelStyle(dark);
  const nf = new Intl.NumberFormat(locale);
  useTick(item.kind === 'vehicle', 2000);

  const facts: Array<[string, ReactNode]> = [];
  let link: { href: string; label: string } | null = null;

  if (item.kind === 'event' && item.event) {
    const e = item.event;
    facts.push([t('detail.time'), formatEventWhen(e, now, locale, (date) => t('when.until', { date }))]);
    if (e.venue) facts.push([t('detail.place'), `${e.venue} · ${te(`city.${e.city}`)}`]);
    facts.push([t('detail.size'), te(`size.${e.size}`)]);
    if (e.expectedVisitors) facts.push([t('detail.visitors'), t('detail.visitorsValue', { count: nf.format(e.expectedVisitors) })]);
    else if (e.venueCapacity) facts.push([t('detail.visitors'), te('detail.capacityValue', { count: nf.format(e.venueCapacity) })]);
    if (e.distanceKm != null) facts.push([t('detail.distance'), t('detail.km', { km: nf.format(e.distanceKm) })]);
    const url = e.url ?? e.sources.find((src) => src.url)?.url ?? null;
    if (url) link = { href: url, label: t('detail.openSource') };
  } else if (item.kind === 'disruption' && item.disruption) {
    const d = item.disruption;
    if (d.startsAt) facts.push([t('detail.since'), formatMoment(d.startsAt, now, locale)]);
    if (d.endsAt) facts.push([t('detail.until'), formatMoment(d.endsAt, now, locale)]);
    if (d.lines.length > 0) facts.push([t('detail.lines'), d.lines.join(', ')]);
    const places = d.stopNames.length > 0 ? d.stopNames.slice(0, 4).join(', ') : item.locationLabel;
    if (places) facts.push([t('detail.place'), places]);
  } else if (item.kind === 'vehicle' && item.vehicle) {
    const v = item.vehicle;
    if (v.nextStop) facts.push([t('vehicles.nextStop'), `${v.nextStop.name} · ${formatClock(v.nextStop.at, locale)}`]);
    const delay = v.delayMinutes;
    facts.push([
      t('vehicles.delay'),
      delay == null ? (
        <span className={s.muted}>{t('vehicles.noRealtime')}</span>
      ) : delay >= 1 ? (
        <span
          className={clsx(
            delay >= TRANSIT_MAJOR_DELAY_MINUTES
              ? dark
                ? 'text-rose-300'
                : 'text-danger'
              : delay >= TRANSIT_DELAY_MINUTES
                ? dark
                  ? 'text-amber-300'
                  : 'text-amber-700'
                : undefined,
          )}
        >
          {t('vehicles.late', { min: delay })}
        </span>
      ) : (
        t('vehicles.onTime')
      ),
    ]);
    if (v.operator) facts.push([t('vehicles.operator'), v.operator]);
  } else if (item.kind === 'roadSituation' && item.roadSituation) {
    const r = item.roadSituation;
    facts.push([
      t('traffic.directionLabel'),
      r.towards
        ? t('traffic.towards', { place: r.towards })
        : r.bothDirections
          ? t('traffic.bothDirections')
          : t('traffic.direction.unknown'),
    ]);
    if (r.delayMinutes) {
      facts.push([
        t('traffic.delay'),
        <span key="delay" className={clsx('font-medium', dark ? 'text-amber-300' : 'text-amber-700')}>
          {t('traffic.delayValue', { min: r.delayMinutes })}
        </span>,
      ]);
    }
    if (r.lengthMeters) facts.push([t('traffic.length'), formatDistance(r.lengthMeters, locale)]);
    if (r.startsAt) facts.push([r.upcoming ? t('traffic.starts') : t('detail.since'), formatMoment(r.startsAt, now, locale)]);
    if (r.endsAt) facts.push([t('detail.until'), formatMoment(r.endsAt, now, locale)]);
    if (r.updatedAt) facts.push([t('traffic.updated'), formatAgo(r.updatedAt, now, locale)]);
    facts.push([t('traffic.source'), t('traffic.sourceValue')]);
  } else if (item.kind === 'trafficCounter' && item.trafficCounter) {
    const c = item.trafficCounter;
    if (c.measuredAt) facts.push([t('traffic.measured'), formatAgo(c.measuredAt, now, locale)]);
    facts.push([t('traffic.station'), <span key="station" className="font-mono text-[12.5px]">{c.id}</span>]);
    facts.push([t('traffic.source'), t('traffic.sourceValue')]);
  } else if (item.kind === 'transit' || item.kind === 'station') {
    // The departure board below says it all.
  } else if ((item.kind === 'aircraft' || item.kind === 'helicopter') && item.aircraft) {
    const a = item.aircraft;
    if (a.baroAltitude != null) facts.push([t('detail.altitude'), t('detail.metres', { m: nf.format(Math.round(a.baroAltitude)) })]);
    if (a.velocity != null) facts.push([t('detail.speed'), t('detail.kmh', { kmh: nf.format(Math.round(a.velocity * 3.6)) })]);
    if (a.originCountry) facts.push([t('detail.origin'), a.originCountry]);
  } else {
    if (item.time) facts.push([t('detail.time'), formatAgo(item.time, now, locale)]);
    if (item.locationLabel) facts.push([t('detail.place'), item.locationLabel]);
    if (item.url) link = { href: item.url, label: item.kind === 'police' ? t('detail.openReport') : t('detail.openArticle') };
  }

  // Small data details: where exactly, how far and which way from the hotel; vehicles also how fast.
  const mono = (text: string) => <span className="font-mono text-[12.5px] tabular-nums">{text}</span>;
  // The board lists the next departures; the day's total says how big the station is.
  if (item.kind === 'station' && item.station) facts.push([t('stations.perDay'), mono(nf.format(item.station.departures))]);
  const at = Date.now() + clockOffsetMs;
  const position: [number, number] | null =
    item.kind === 'vehicle' && item.vehicle
      ? positionAlongPath(item.vehicle.path, at)
      : item.latitude != null && item.longitude != null
        ? [item.longitude, item.latitude]
        : null;
  if (item.kind === 'vehicle' && item.vehicle && position) {
    const [lon1, lat1] = positionAlongPath(item.vehicle.path, at + 3000);
    const kmh = (distanceKm(position[1], position[0], lat1, lon1) / 3) * 3600;
    facts.push([t('detail.speed'), mono(`≈ ${t('detail.kmh', { kmh: nf.format(Math.round(kmh)) })}`)]);
    const heading = travelHeading(item.vehicle.path, at);
    if (heading != null) {
      facts.push([t('detail.heading'), mono(`${compassLabel(heading, t('detail.compass'))} · ${Math.round(heading)}°`)]);
    }
  }
  if (position && item.kind !== 'transit') {
    const [lon, lat] = position;
    if (!(item.kind === 'event' && item.event?.distanceKm != null)) {
      const km = distanceKm(hotel.latitude, hotel.longitude, lat, lon);
      const dir = compassLabel(bearingDeg(hotel.latitude, hotel.longitude, lat, lon), t('detail.compass'));
      facts.push([
        t('detail.fromHotel'),
        mono(`${t('detail.km', { km: new Intl.NumberFormat(locale, { maximumFractionDigits: km < 10 ? 2 : 1 }).format(km) })} · ${dir}`),
      ]);
    }
    facts.push([t('detail.position'), mono(formatCoordinates(lat, lon))]);
  }

  return (
    <section className={clsx(s.panel, 'p-4', className)} aria-live="polite">
      <div className="flex items-start gap-3">
        <KindIcon {...itemIcon(item)} className="mt-0.5 h-7 w-7" />
        <div className="min-w-0 flex-1">
          <p className={clsx('text-[11px] font-medium uppercase tracking-wide', s.muted)}>
            {item.kind === 'event' && item.event
              ? te(`category.${item.event.category}`)
              : item.kind === 'vehicle' && item.vehicle
                ? t(`vehicles.mode.${item.vehicle.mode}`)
                : item.roadSituation
                  ? [t(`traffic.kind.${item.roadSituation.kind}`), item.roadSituation.upcoming ? t('traffic.upcoming') : null]
                      .filter(Boolean)
                      .join(' · ')
                  : t(`kind.${item.kind}`)}
          </p>
          <h2 className="mt-0.5 text-base font-semibold leading-snug">{item.title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={clsx('-mr-1 -mt-1 rounded-md p-1', s.muted, s.hover, s.focus)}
          aria-label={t('detail.close')}
        >
          <CloseGlyph />
        </button>
      </div>

      {item.dangerTypes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {item.dangerTypes.map((d) => (
            <span key={d} className={clsx('rounded-full px-2 py-0.5 text-[11px] font-medium', s.chip)}>
              {t(`dangerType.${d}` as 'dangerType.demo')}
            </span>
          ))}
        </div>
      )}

      {item.summary && item.summary !== item.title && (
        <p
          className={clsx(
            'mt-2 text-sm leading-relaxed',
            item.kind === 'disruption' || item.kind === 'roadSituation' ? 'line-clamp-[8]' : 'line-clamp-4',
            dark ? 'text-slate-300' : 'text-ink/80',
          )}
        >
          {item.summary}
        </p>
      )}

      {item.kind === 'transit' && item.stops && (
        <>
          <TransitBoard dark={dark} stops={item.stops} fetchedAt={item.time} now={now} />
          {(item.disruptionsStatus === 'no-key' || item.disruptionsStatus === 'error') && (
            <p className={clsx('mt-1 text-[11px]', s.muted)}>
              {t(item.disruptionsStatus === 'no-key' ? 'transit.disruptionsNoKey' : 'transit.disruptionsError')}
            </p>
          )}
        </>
      )}

      {item.kind === 'trafficCounter' && item.trafficCounter && (
        <TrafficCounterBoard dark={dark} counter={item.trafficCounter} />
      )}
      {item.kind === 'station' && item.station && (
        <StationBoard
          dark={dark}
          station={item.station}
          now={now}
          vehicleIds={vehicleIds}
          onPickVehicle={(id) => onPickVehicle?.(id)}
        />
      )}

      {facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className={s.muted}>{label}</dt>
              <dd className="min-w-0 truncate">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {item.kind === 'vehicle' && item.vehicle && (
        <p className={clsx('mt-2 text-[11px] leading-snug', s.muted)}>
          {t(item.vehicle.delayMinutes == null ? 'vehicles.estimatedTimetable' : 'vehicles.estimated')}
        </p>
      )}

      {link && (
        <a
          href={link.href}
          target="_blank"
          rel="noreferrer"
          className={clsx(
            'mt-3 inline-flex items-center gap-1.5 text-sm font-medium',
            dark ? 'text-[#8FB5DC] hover:text-white' : 'text-action hover:underline',
            s.focus,
          )}
        >
          {link.label}
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" />
          </svg>
        </a>
      )}
    </section>
  );
}
