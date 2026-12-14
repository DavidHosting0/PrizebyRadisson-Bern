'use client';

import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { MapItem } from './monitor-map-items';
import { distanceKm, formatDistance, itemIcon, KindIcon, panelStyle } from './monitor-map-ui';

const MAX_RESULTS = 8;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Everything a search may match: title, place, summary and the details of each kind. */
function haystack(item: MapItem): string {
  const parts: Array<string | null | undefined> = [item.title, item.locationLabel, item.summary];
  if (item.event) parts.push(item.event.venue, item.event.city);
  if (item.disruption) parts.push(...item.disruption.lines, ...item.disruption.stopNames);
  if (item.vehicle) parts.push(item.vehicle.line, item.vehicle.destination, item.vehicle.nextStop?.name, item.vehicle.operator);
  if (item.stops) for (const s of item.stops) parts.push(s.name, ...s.departures.map((d) => `${d.line} ${d.destination}`));
  if (item.aircraft) parts.push(item.aircraft.callsign, item.aircraft.icao24);
  if (item.roadSituation) {
    const r = item.roadSituation;
    parts.push(r.road, r.from, r.to, r.towards, r.kind);
  }
  if (item.trafficCounter) parts.push(item.trafficCounter.road, item.trafficCounter.id, ...item.trafficCounter.directions.map((d) => d.towards));
  return normalize(parts.filter(Boolean).join(' '));
}

/** Items containing every word of the query; matches in the title rank first. */
export function searchItems(items: MapItem[], query: string, limit = MAX_RESULTS): MapItem[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: Array<[number, MapItem]> = [];
  for (const item of items) {
    const all = haystack(item);
    if (!words.every((w) => all.includes(w))) continue;
    const title = normalize(item.title);
    let score = item.rank;
    for (const w of words) score += title.startsWith(w) ? 6 : title.includes(w) ? 4 : 1;
    scored.push([score, item]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, item]) => item);
}

type Props = {
  dark: boolean;
  items: MapItem[];
  hotel: { latitude: number; longitude: number };
  onPick: (item: MapItem) => void;
  onClose: () => void;
  className?: string;
};

/** Search field over everything on the map; opens with "/", Enter jumps to the marked result. */
export function MapSearch({ dark, items, hotel, onPick, onClose, className }: Props) {
  const t = useTranslations('monitorMap');
  const locale = useLocale();
  const s = panelStyle(dark);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => searchItems(items, query), [items, query]);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [onClose]);

  const choose = (item: MapItem | undefined) => {
    if (!item) return;
    onPick(item);
    onClose();
  };

  return (
    <div ref={boxRef} className={clsx(s.panel, 'overflow-hidden', className)} role="dialog" aria-label={t('search.button')}>
      <div className={clsx('flex items-center gap-2 border-b px-3', s.divider)}>
        <svg viewBox="0 0 24 24" className={clsx('h-4 w-4 shrink-0', s.muted)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(results[active]);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder={t('search.placeholder')}
          aria-label={t('search.button')}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-current placeholder:opacity-40"
        />
        <kbd className={clsx('rounded border px-1 font-mono text-[10px] leading-4', s.divider, s.muted)}>esc</kbd>
      </div>

      {query.trim() && (
        <ul className="max-h-[50vh] overflow-y-auto py-1" role="listbox">
          {results.length === 0 && <li className={clsx('px-3 py-2 text-sm', s.muted)}>{t('search.empty')}</li>}
          {results.map((item, i) => {
            const km =
              item.latitude != null && item.longitude != null
                ? distanceKm(hotel.latitude, hotel.longitude, item.latitude, item.longitude)
                : null;
            return (
              <li key={item.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(item)}
                  className={clsx(
                    'flex w-full items-center gap-2.5 px-3 py-1.5 text-left',
                    i === active ? s.active : s.hover,
                  )}
                >
                  <KindIcon {...itemIcon(item)} small />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{item.title}</span>
                    <span className={clsx('block truncate text-[11px]', s.muted)}>
                      {[
                        item.vehicle
                          ? t(`vehicles.mode.${item.vehicle.mode}`)
                          : item.roadSituation
                            ? t(`traffic.kind.${item.roadSituation.kind}`)
                            : t(`kind.${item.kind}`),
                        item.locationLabel,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  {km != null && (
                    <span className={clsx('shrink-0 font-mono text-[11px] tabular-nums', s.muted)}>
                      {formatDistance(km * 1000, locale)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className={clsx('border-t px-3 py-1.5 font-mono text-[10px]', s.divider, s.muted)}>{t('search.hint')}</p>
    </div>
  );
}
