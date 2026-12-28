'use client';

import type { NotificationDto } from '@housekeeping/shared';
import { useTranslations } from 'next-intl';
import { IconX } from '@/components/nav/duotone-icons';
import { NotificationIcon } from '@/components/notifications/NotificationIcon';

/** A new notification at the top of the screen. */
export function NotificationToast({
  n,
  title,
  body,
  onOpen,
  onClose,
}: {
  n: NotificationDto;
  title: string;
  body: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('toast');
  return (
    <div className="nt-toast">
      <button type="button" className="nt-open" onClick={onOpen}>
        <NotificationIcon n={n} />
        <span className="nt-text">
          <b>{title}</b>
          {body && <span className="nt-body">{body}</span>}
          {n.photoUrl && <img src={n.photoUrl} alt="" className="nt-photo" />}
        </span>
      </button>
      <button type="button" className="nt-x" onClick={onClose} aria-label={t('dismiss')}>
        <IconX />
      </button>
    </div>
  );
}
