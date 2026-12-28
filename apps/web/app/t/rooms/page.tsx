'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { roomsListQueryOptions } from '@/lib/rooms-query';
import {
  downloadOccupancyReport,
  isRoomOccupied,
  summarizeRooms,
  type TechnicianRoomRow,
} from '@/lib/technician-room-occupancy';
import { Button } from '@/components/ui/Button';
import { useFloorLabel } from '@/lib/hooks/useFloorLabel';
import { useLocale } from '@/lib/locale-context';
import clsx from 'clsx';

export default function TechnicianRoomsPage() {
  const t = useTranslations('technician.roomsPage');
  const tTechnician = useTranslations('technician');
  const tStatus = useTranslations('room.status');
  const tCommon = useTranslations('common');
  const floorLabel = useFloorLabel();
  const { locale } = useLocale();
  const { data = [], isLoading, isFetching } = useQuery(roomsListQueryOptions<TechnicianRoomRow>());

  const { floors, occupiedCount, freeCount, oooCount } = useMemo(
    () => summarizeRooms(data, floorLabel),
    [data, floorLabel],
  );

  function onDownloadList() {
    if (data.length === 0) return;
    downloadOccupancyReport(data, {
      locale,
      floorLabel,
      text: {
        title: t('report.title'),
        generated: (when) => t('report.generated', { when }),
        basis: t('report.basis'),
        total: t('report.total'),
        legendFree: t('report.legendFree'),
        legendOccupied: t('report.legendOccupied'),
        room: t('report.room'),
        status: t('report.status'),
        free: t('free'),
        occupied: t('occupied'),
        ooo: tStatus('OUT_OF_ORDER'),
      },
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-[min(100%,16rem)] flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-white">{tTechnician('roomsTitle')}</h1>
          <p className="mt-1 text-sm text-sidebar-muted">
            {t('subtitle')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghostOnDark"
          className="shrink-0"
          disabled={isLoading || data.length === 0}
          onClick={onDownloadList}
        >
          {isFetching ? t('refreshing') : t('download')}
        </Button>
      </div>

      {!isLoading && data.length > 0 && (
        <div className="flex flex-wrap gap-3 text-sm">
          <span className="inline-flex items-center gap-2 rounded-full bg-green-500 px-3 py-1 font-medium text-white">
            <span className="h-2 w-2 rounded-full bg-white/90" aria-hidden />
            {t('free')} · {freeCount}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-red-500 px-3 py-1 font-medium text-white">
            <span className="h-2 w-2 rounded-full bg-white/90" aria-hidden />
            {t('occupied')} · {occupiedCount}
          </span>
          {oooCount > 0 && (
            <span className="inline-flex items-center gap-2 rounded-full bg-zinc-500 px-3 py-1 font-medium text-white">
              {tStatus('OUT_OF_ORDER')} · {oooCount}
            </span>
          )}
        </div>
      )}

      {isLoading && <p className="text-sm text-sidebar-muted">{tCommon('loading')}</p>}

      {!isLoading && floors.length === 0 && (
        <p className="text-sm text-sidebar-muted">{t('empty')}</p>
      )}

      {!isLoading &&
        floors.map((group, idx) => (
          <section key={group.floor}>
            {idx > 0 && (
              <div className="mb-4 flex items-center gap-3" role="separator" aria-label={group.label}>
                <div className="h-px flex-1 bg-sidebar-border" />
                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-sidebar-muted">
                  {group.label}
                </span>
                <div className="h-px flex-1 bg-sidebar-border" />
              </div>
            )}
            {idx === 0 && (
              <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-sidebar-muted">
                {group.label}
              </h2>
            )}
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {group.rooms.map((r) => {
                const occupied = isRoomOccupied(r);
                const ooo = r.outOfOrder;
                return (
                  <li key={r.id}>
                    <div
                      className={clsx(
                        'flex min-h-[52px] flex-col items-center justify-center rounded-xl px-2 py-2.5 text-center shadow-sm ring-1 ring-black/10',
                        ooo
                          ? 'bg-zinc-500 text-white'
                          : occupied
                            ? 'bg-red-500 text-white'
                            : 'bg-green-500 text-white',
                      )}
                      title={t('tile', {
                        roomNumber: r.roomNumber,
                        status: ooo ? tStatus('OUT_OF_ORDER') : occupied ? t('occupied') : t('free'),
                      })}
                    >
                      <span className="text-base font-bold tabular-nums leading-none">{r.roomNumber}</span>
                      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-white/90">
                        {ooo ? t('oooShort') : occupied ? t('occupied') : t('free')}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
