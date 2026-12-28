'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth, usePermission } from '@/lib/auth-context';
import { getHomePath } from '@/lib/permission-routes';
import { OccupancyForecastView } from './OccupancyForecastView';

export function OccupancyForecastPage({ onEnterMobile }: { onEnterMobile?: () => void }) {
  const t = useTranslations('common');
  const router = useRouter();
  const { user, loading } = useAuth();
  const canView = usePermission('OCCUPANCY_FORECAST_READ');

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

  return <OccupancyForecastView onEnterMobile={onEnterMobile} />;
}
