'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth, usePermission } from '@/lib/auth-context';
import { getHomePath } from '@/lib/permission-routes';
import { EventRadarView } from './EventRadarView';

export function EventRadarPage({ onEnterMobile }: { onEnterMobile?: () => void } = {}) {
  const router = useRouter();
  const t = useTranslations('common');
  const { user, loading } = useAuth();
  const canView = usePermission('EVENT_RADAR_READ');

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
    else if (!canView) router.replace(getHomePath(user));
  }, [user, loading, canView, router]);

  if (loading || !user || !canView) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-sidebar-muted">{t('loading')}</p>
      </div>
    );
  }

  return <EventRadarView onEnterMobile={onEnterMobile} />;
}
