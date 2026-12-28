'use client';

import { useTranslations } from 'next-intl';
import { RequestNote } from '@/components/RequestNote';
import { Card } from '@/components/ui/Card';
import { useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';
import { formatUserRef } from '@/lib/userTitlePrefix';

/** The request a notification leads to when the list no longer has it: done, cancelled or taken by someone else. */
export function UnlistedRequest({ req, onClose }: { req: ServiceRequestRow; onClose: () => void }) {
  const t = useTranslations('housekeeper');
  const tStatus = useTranslations('supervisor.requestStatus');
  const tCommon = useTranslations('common');
  const typeLabel = useRequestTypeLabel();
  return (
    <Card tone="dark" className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-lg font-semibold text-white">{t('room', { number: req.room.roomNumber })}</p>
        <p className="mt-1 text-sm text-sidebar-muted">{typeLabel(req.type)}</p>
        <RequestNote req={req} className="mt-2" />
        <p className="mt-2 text-sm font-medium text-white">
          {[tStatus(req.status), req.claimedBy && formatUserRef(req.claimedBy)].filter(Boolean).join(' · ')}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={tCommon('close')}
        className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sidebar-muted hover:bg-white/10 hover:text-white"
      >
        ✕
      </button>
    </Card>
  );
}
