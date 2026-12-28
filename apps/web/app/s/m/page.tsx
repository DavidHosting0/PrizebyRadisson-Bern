'use client';

import { useTranslations } from 'next-intl';
import { CleaningTasksHome } from '@/components/CleaningTasksHome';
import { AppPageChrome } from '@/components/nav/AppPageChrome';

export default function SupervisorMobileHomePage() {
  const tNav = useTranslations('nav');
  return (
    <>
      <AppPageChrome title={tNav('rooms')} />
      <CleaningTasksHome
        paths={{
          room: (id) => `/s/m/room/${id}`,
          inspect: (id) => `/s/m/inspections/${id}`,
          requests: '/s/m/requests',
        }}
      />
    </>
  );
}
