'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { useTranslations } from 'next-intl';
import { DuoService } from '@/components/nav/duotone-icons';
import { RequestNote } from '@/components/RequestNote';
import { TaskLabel, TaskRow } from '@/components/tasks/TaskList';
import { useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';

/** A service request in the lists of housekeeping. */
export function RequestTaskRow({
  req,
  ...rest
}: { req: ServiceRequestRow } & Omit<ComponentPropsWithoutRef<typeof TaskRow>, 'icon' | 'tone' | 'title' | 'details' | 'labels' | 'note'>) {
  const t = useTranslations('housekeeper');
  const tPriority = useTranslations('notifications');
  const typeLabel = useRequestTypeLabel();
  const urgent = req.priority === 'URGENT';
  return (
    <TaskRow
      icon={DuoService}
      tone={urgent ? 'red' : undefined}
      title={t('room', { number: req.room.roomNumber })}
      details={[typeLabel(req.type)]}
      labels={urgent && <TaskLabel tone="red">{tPriority('priorityUrgent')}</TaskLabel>}
      note={<RequestNote req={req} className="tl-note" />}
      {...rest}
    />
  );
}
